//! Pure staleness and stalled-run detection helpers.
//!
//! Evaluates whether an open thread or worker run is stale (using `opensecond_core::task::live::stale_end`),
//! identifies stalled assistant tasks and missing handlers, and checks 2-minute start-deadline
//! eligibility with zero database or server dependencies.

use jiff::{SignedDuration, Timestamp};
use opensecond_core::durable::{
    stall_idempotency_key as core_stall_idempotency_key, task_has_brief,
};
use opensecond_core::task::lifecycle::{
    PlacementDecision, StartDeadlineAction, StartDeadlineEligibility, TaskFailureCause,
    TaskLifecycleInput, derive_unfinished_state, evaluate_start_deadline,
    is_start_deadline_eligible,
};
use opensecond_core::task::live::{
    EndClues, Live, LiveState, Run, RunKind, StaleEnd, stale_end, stall_began, stall_news,
    wakes_on_stall,
};
use opensecond_core::task::{Owner, RunId, Status, Task, TaskId};
use opensecond_core::thread::ThreadStatus;

/// Outcome recorded when an open run whose end was never heard is closed as stale.
pub const LOST_OUTCOME: &str = "lost";

/// Grace window after a session's last event once the session record says it is not working
/// (or is unknown), or after a worker run opened when judged outside the live server process.
pub const LOST_AFTER: SignedDuration = SignedDuration::from_mins(10);

/// Silence window after which an open thread run whose session record still claims to be working
/// is treated as stale because its end event was missed.
pub const SILENT_AFTER: SignedDuration = SignedDuration::from_hours(12);

/// Event kind emitted when a stalled task wakes its assistant.
pub const STALLED_EVENT_KIND: &str = "stalled";

/// Event kind emitted when a task misses its start deadline or fails placement.
pub const START_DEADLINE_EVENT_KIND: &str = "start_deadline";

/// Minimal thread record state needed to judge whether an open thread run is stale.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ThreadRecordSnapshot {
    /// Last reported thread status.
    pub status: ThreadStatus,
    /// When the thread record was last updated.
    pub updated_at: Timestamp,
    /// Last text line reported by the thread.
    pub last: Option<String>,
}

/// Live worker-process visibility when judging whether a worker run is stale.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WorkerLiveness {
    /// Confirmed running in the active server process.
    Live,
    /// Confirmed not running in the active server process.
    Dead,
    /// Judged outside the server process (e.g., offline sweep); `task_names_worker` is `true`
    /// when the task row still points at this worker unit.
    Outside {
        /// Whether the task row still names this run's worker unit.
        task_names_worker: bool,
    },
}

/// Pure inputs to [`evaluate_run_staleness`].
#[derive(Clone, Debug)]
pub struct RunStalenessContext<'a> {
    /// Open run being judged.
    pub run: &'a Run,
    /// Whether the run was imported from another installation.
    pub imported: bool,
    /// Thread record for `RunKind::Thread` runs, if still present.
    pub thread_record: Option<&'a ThreadRecordSnapshot>,
    /// Live worker status for `RunKind::Worker` runs.
    pub worker_liveness: WorkerLiveness,
    /// Worker history lines `(timestamp, text)` for `RunKind::Worker` end estimation.
    pub agent_lines: &'a [(Timestamp, &'a str)],
    /// Earliest start timestamp of any subsequent run on the same task.
    pub next_run_opened: Option<Timestamp>,
    /// Task completion timestamp, if done.
    pub task_done_at: Option<Timestamp>,
    /// Task last-updated timestamp, if known.
    pub task_updated: Option<Timestamp>,
}

/// Result of judging an open run's staleness at a given timestamp.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RunStalenessVerdict {
    /// Run is still live or within its grace window.
    Live,
    /// Worker run judged from outside the server that the live server may still own.
    LeftForServer,
    /// Run is stale and should be closed with [`LOST_OUTCOME`] at `end`.
    Stale {
        /// Estimated end timestamp, provenance, and last line.
        end: StaleEnd,
    },
}

/// Returns when `run` opened (`started`, else `requested`, else Unix epoch).
#[must_use]
pub fn run_opened_at(run: &Run) -> Timestamp {
    run.started
        .or(run.requested)
        .unwrap_or(Timestamp::UNIX_EPOCH)
}

/// Evaluates whether an open [`Run`] is stale as of `now` and computes its [`StaleEnd`].
#[must_use]
pub fn evaluate_run_staleness(
    ctx: &RunStalenessContext<'_>,
    now: Timestamp,
) -> RunStalenessVerdict {
    let opened = run_opened_at(ctx.run);
    match ctx.run.kind {
        RunKind::Thread => {
            let heard = ctx
                .thread_record
                .map_or(opened, |record| opened.max(record.updated_at));
            let working = ctx.thread_record.is_some_and(|record| {
                matches!(
                    record.status,
                    ThreadStatus::Queued | ThreadStatus::Running | ThreadStatus::Other(_)
                )
            });
            let wait = if working { SILENT_AFTER } else { LOST_AFTER };
            if now.duration_since(heard) < wait {
                return RunStalenessVerdict::Live;
            }
            let last = ctx.thread_record.and_then(|record| record.last.as_deref());
            let end = stale_end(
                ctx.run,
                &EndClues {
                    heard: ctx.thread_record.map(|_| heard),
                    agent_lines: &[],
                    next: ctx.next_run_opened,
                    done_at: ctx.task_done_at,
                    updated: ctx.task_updated,
                    last,
                    now,
                },
            );
            RunStalenessVerdict::Stale { end }
        }
        RunKind::Worker => {
            if ctx.run.task.is_some() && !ctx.imported {
                match ctx.worker_liveness {
                    WorkerLiveness::Live => return RunStalenessVerdict::Live,
                    WorkerLiveness::Dead => {}
                    WorkerLiveness::Outside { task_names_worker } => {
                        if task_names_worker || now.duration_since(opened) < LOST_AFTER {
                            return RunStalenessVerdict::LeftForServer;
                        }
                    }
                }
            }
            let end = stale_end(
                ctx.run,
                &EndClues {
                    heard: None,
                    agent_lines: ctx.agent_lines,
                    next: ctx.next_run_opened,
                    done_at: ctx.task_done_at,
                    updated: ctx.task_updated,
                    last: None,
                    now,
                },
            );
            RunStalenessVerdict::Stale { end }
        }
    }
}

/// Computes the persistent idempotency key (`stalled:<task_id>:<run_id>`) for a stalled task wake.
#[must_use]
pub fn stall_idempotency_key(task_id: TaskId, last_run: Option<&Run>) -> String {
    let run_id = last_run.map(|run| run.id);
    core_stall_idempotency_key(task_id, run_id).map_or_else(
        |_| {
            format!(
                "{STALLED_EVENT_KIND}:{}:{}",
                task_id.get(),
                run_id.map_or(0, RunId::get)
            )
        },
        |key| key.to_string(),
    )
}

/// Computes the persistent idempotency key for a start-deadline Main escalation.
#[must_use]
pub fn start_deadline_idempotency_key(task_id: TaskId) -> String {
    format!("start_deadline_main:{}", task_id.get())
}

/// Returns `true` when `parked_until` (an RFC 3339 timestamp or `YYYY-MM-DD` date) is still in
/// the future relative to `now`.
#[must_use]
pub fn is_parked_now(parked_until: Option<&str>, now: Timestamp) -> bool {
    let Some(until) = parked_until.map(str::trim).filter(|s| !s.is_empty()) else {
        return false;
    };
    if let Ok(ts) = until.parse::<Timestamp>() {
        return ts > now;
    }
    let today = now.to_string();
    let today_day = today.get(..10).unwrap_or(today.as_str());
    until.get(..10).unwrap_or(until) > today_day
}

/// Returns whether `task` is an eligible candidate for stalled-task detection.
#[must_use]
pub fn is_stall_candidate(task: &Task) -> bool {
    if task.status.is_closed() {
        return false;
    }
    match task.status {
        Status::Working => wakes_on_stall(task, None) || task.tracked,
        Status::Todo => {
            wakes_on_stall(task, None)
                && !task_has_brief(task)
                && (task.next.is_some() || task.requested.is_some())
        }
        _ => false,
    }
}

/// Returns whether `task` is an eligible candidate for the 2-minute start-deadline sweep.
#[must_use]
pub fn is_start_deadline_candidate(task: &Task, now: Timestamp) -> bool {
    !task.status.is_closed()
        && task.owner == Owner::Assistant
        && !task.tracked
        && !task.finding
        && matches!(task.status, Status::Todo | Status::Working)
        && task_has_brief(task)
        && task.runner.is_none()
        && !is_parked_now(task.parked_until.as_deref(), now)
}

/// Pure input pairing a task with its live projection and last ended run.
#[derive(Clone, Debug)]
pub struct StalledTaskCandidate<'a> {
    /// Open task being checked.
    pub task: &'a Task,
    /// Computed live state for `task`.
    pub live: &'a Live,
    /// Most recent ended run for `task`, if any.
    pub last_run: Option<&'a Run>,
    /// Optional title of `last_run`'s session, when known.
    pub session_title: Option<&'a str>,
}

/// A detected stall requiring a one-time wake notification.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DetectedStall {
    /// Stalled task identifier.
    pub task_id: TaskId,
    /// Persistent idempotency key (`stalled:<task_id>:<run_id>`).
    pub idempotency_key: String,
    /// How long the task has been idle since its last run/change.
    pub idle: SignedDuration,
    /// `true` when the task lacks both a brief and any active runner/worker/unit.
    pub missing_handler: bool,
    /// Human- and assistant-readable stall summary line.
    pub summary: String,
}

/// Pure stalled-task detector over `candidates` given `stall_after` and `now`.
#[must_use]
pub fn detect_stalled_tasks(
    candidates: &[StalledTaskCandidate<'_>],
    stall_after: SignedDuration,
    now: Timestamp,
) -> Vec<DetectedStall> {
    let mut detected = Vec::new();
    for c in candidates {
        if !is_stall_candidate(c.task) || !wakes_on_stall(c.task, c.last_run) {
            continue;
        }
        if matches!(
            c.live.state,
            LiveState::Running
                | LiveState::Queued
                | LiveState::Waiting
                | LiveState::Parked
                | LiveState::Held
        ) {
            continue;
        }
        let missing_handler = !task_has_brief(c.task)
            && c.task.worker.is_none()
            && c.task.runner.is_none()
            && c.live.run.is_none()
            && c.last_run.is_none();
        let past_sla = stall_began(c.live, stall_after).is_some_and(|began| now >= began);
        if !missing_handler && !past_sla {
            continue;
        }
        let idle = now.duration_since(c.live.since.unwrap_or(c.task.created));
        let summary = if missing_handler {
            format!(
                "Thread \"{}\" ({}) is stalled (missing handler): marked {}, has no brief and no active runner session, worker, or unit.",
                c.task.title,
                c.task.key(),
                c.task.status.as_str(),
            )
        } else {
            stall_news(c.task, c.last_run, c.session_title, idle)
        };
        detected.push(DetectedStall {
            task_id: c.task.id,
            idempotency_key: stall_idempotency_key(c.task.id, c.last_run),
            idle,
            missing_handler,
            summary,
        });
    }
    detected
}

/// Inputs for evaluating the 2-minute start-deadline rule on one candidate task.
#[derive(Clone, Debug)]
pub struct StartDeadlineCheckInput<'a> {
    /// Task under inspection.
    pub task: &'a Task,
    /// Task's current live state.
    pub live: &'a Live,
    /// Most recent run, if any.
    pub last_run: Option<&'a Run>,
    /// Whether a worker is currently starting for this task.
    pub is_starting: bool,
    /// Explicit dispatch timestamp, if dispatched after baseline.
    pub dispatched_at: Option<Timestamp>,
    /// Recorded placement/dispatch failure cause, if any.
    pub failure: Option<TaskFailureCause>,
    /// Persistent sweeper baseline timestamp.
    pub baseline: Timestamp,
    /// Whether all worker slots are currently busy.
    pub slots_busy: bool,
    /// Reference timestamp ("now").
    pub now: Timestamp,
}

/// Pure evaluation of the 2-minute start-deadline rule for a single task.
#[must_use]
pub fn evaluate_task_start_deadline(input: &StartDeadlineCheckInput<'_>) -> StartDeadlineAction {
    if !is_start_deadline_candidate(input.task, input.now)
        || input.is_starting
        || matches!(input.live.state, LiveState::Running | LiveState::Waiting)
    {
        return StartDeadlineAction::NoAction;
    }
    let last_run_at = input
        .last_run
        .and_then(|run| run.started.or(run.requested).or(run.ended));
    if !is_start_deadline_eligible(StartDeadlineEligibility {
        is_closed: input.task.status.is_closed(),
        created_at: input.task.created,
        dispatched_at: input.dispatched_at,
        sweeper_baseline: Some(input.baseline),
        last_run_at,
        slots_busy: input.slots_busy,
        has_hard_failure: input.failure.is_some(),
    }) {
        return StartDeadlineAction::NoAction;
    }
    let placement = input.failure.clone().map(PlacementDecision::Fail);
    let state = derive_unfinished_state(
        &TaskLifecycleInput {
            live_session_or_unit: None,
            waiting_party: None,
            waiting_reason: None,
            waiting_since: None,
            failure: input.failure.clone(),
            scheduled_start_by: None,
            queued_since: input
                .dispatched_at
                .unwrap_or(input.task.updated)
                .max(input.baseline),
        },
        input.now,
    );
    evaluate_start_deadline(&state, placement.as_ref(), false, input.now)
}

#[cfg(test)]
mod tests {
    use opensecond_core::task::live::{EndFrom, STALL_AFTER, live_of};

    use super::*;

    fn ts(iso: &str) -> Timestamp {
        iso.parse().unwrap()
    }

    fn make_run(id: i64, kind: RunKind, started: Timestamp) -> Run {
        Run {
            id: RunId::new(id),
            task: Some(TaskId::new(1)),
            machine: "runner".to_owned(),
            thread: "r-1".to_owned(),
            kind,
            asked: None,
            requested: Some(started),
            started: Some(started),
            ended: None,
            outcome: None,
            last: None,
            status_line: None,
            inferred: false,
            applied: false,
        }
    }

    fn make_task(id: i64, status: Status, created: Timestamp) -> Task {
        Task {
            id: TaskId::new(id),
            title: format!("Task {id}"),
            body: Some("Detailed brief".to_owned()),
            owner: Owner::Assistant,
            status,
            goal: None,
            project: None,
            pid: None,
            hard: false,
            size: None,
            priority: 2,
            due: None,
            today: false,
            parked_until: None,
            decide_by: None,
            decision: None,
            action: None,
            created,
            updated: created,
            done_at: None,
            last: None,
            parent: None,
            progress: None,
            total: None,
            unit: None,
            tracked: false,
            eta: None,
            ultra: false,
            model: None,
            area: None,
            finding: false,
            landed: None,
            fixed_by: None,
            runner: None,
            next: None,
            worker: None,
            session: None,
            requested: None,
            requested_by: None,
            verified_requester: None,
            space: None,
            room: None,
            assignee_agent_id: None,
            fence_token: 1,
        }
    }

    #[test]
    fn thread_run_staleness_respects_10m_and_12h_thresholds() {
        let start = ts("2026-12-01T00:00:00Z");
        let run = make_run(1, RunKind::Thread, start);
        let working_rec = ThreadRecordSnapshot {
            status: ThreadStatus::Running,
            updated_at: start,
            last: Some("Working...".to_owned()),
        };
        let done_rec = ThreadRecordSnapshot {
            status: ThreadStatus::Completed,
            updated_at: start,
            last: Some("Finished".to_owned()),
        };

        // Working record stays live before 12h, becomes stale at 12h.
        let ctx_working = RunStalenessContext {
            run: &run,
            imported: false,
            thread_record: Some(&working_rec),
            worker_liveness: WorkerLiveness::Dead,
            agent_lines: &[],
            next_run_opened: None,
            task_done_at: None,
            task_updated: Some(start),
        };
        assert_eq!(
            evaluate_run_staleness(&ctx_working, ts("2026-12-01T11:59:00Z")),
            RunStalenessVerdict::Live
        );
        match evaluate_run_staleness(&ctx_working, ts("2026-12-01T12:00:00Z")) {
            RunStalenessVerdict::Stale { end } => {
                assert_eq!(end.from, EndFrom::Heard);
                assert_eq!(end.last.as_deref(), Some("Working..."));
            }
            other => panic!("expected stale verdict, got {other:?}"),
        }

        // Done record becomes stale after 10m.
        let ctx_done = RunStalenessContext {
            thread_record: Some(&done_rec),
            ..ctx_working
        };
        assert_eq!(
            evaluate_run_staleness(&ctx_done, ts("2026-12-01T00:09:59Z")),
            RunStalenessVerdict::Live
        );
        assert!(matches!(
            evaluate_run_staleness(&ctx_done, ts("2026-12-01T00:10:00Z")),
            RunStalenessVerdict::Stale { .. }
        ));
    }

    #[test]
    fn worker_run_staleness_handles_live_dead_and_outside_modes() {
        let start = ts("2026-12-01T00:00:00Z");
        let run = make_run(2, RunKind::Worker, start);
        let base = RunStalenessContext {
            run: &run,
            imported: false,
            thread_record: None,
            worker_liveness: WorkerLiveness::Live,
            agent_lines: &[],
            next_run_opened: None,
            task_done_at: None,
            task_updated: Some(start),
        };
        assert_eq!(
            evaluate_run_staleness(&base, ts("2026-12-01T02:00:00Z")),
            RunStalenessVerdict::Live
        );

        let outside_named = RunStalenessContext {
            worker_liveness: WorkerLiveness::Outside {
                task_names_worker: true,
            },
            ..base.clone()
        };
        assert_eq!(
            evaluate_run_staleness(&outside_named, ts("2026-12-01T02:00:00Z")),
            RunStalenessVerdict::LeftForServer
        );

        let dead = RunStalenessContext {
            worker_liveness: WorkerLiveness::Dead,
            ..base
        };
        assert!(matches!(
            evaluate_run_staleness(&dead, ts("2026-12-01T00:01:00Z")),
            RunStalenessVerdict::Stale { .. }
        ));
    }

    #[test]
    fn detects_stalled_tasks_and_parked_status() {
        let start = ts("2026-12-01T10:00:00Z");
        let now = ts("2026-12-01T11:00:00Z");
        assert!(is_parked_now(Some("2026-12-02"), now));
        assert!(!is_parked_now(Some("2026-12-01"), now));
        assert!(is_parked_now(Some("2026-12-01T12:00:00Z"), now));

        let task = make_task(7, Status::Working, start);
        let live = live_of(&task, None, None, None, now, Some(STALL_AFTER), None);
        let detected = detect_stalled_tasks(
            &[StalledTaskCandidate {
                task: &task,
                live: &live,
                last_run: None,
                session_title: None,
            }],
            STALL_AFTER,
            now,
        );
        assert_eq!(detected.len(), 1);
        assert_eq!(detected[0].task_id, TaskId::new(7));
        assert!(!detected[0].missing_handler);
        assert_eq!(detected[0].idempotency_key, "stalled:7:0");
    }

    #[test]
    fn start_deadline_escalates_after_two_minutes() {
        let baseline = ts("2026-12-01T10:00:00Z");
        let created = ts("2026-12-01T10:01:00Z");
        let task = make_task(8, Status::Todo, created);
        let live = live_of(&task, None, None, None, created, Some(STALL_AFTER), None);

        let before = evaluate_task_start_deadline(&StartDeadlineCheckInput {
            task: &task,
            live: &live,
            last_run: None,
            is_starting: false,
            dispatched_at: Some(created),
            failure: None,
            baseline,
            slots_busy: false,
            now: ts("2026-12-01T10:02:00Z"),
        });
        assert_eq!(before, StartDeadlineAction::NoAction);

        let after = evaluate_task_start_deadline(&StartDeadlineCheckInput {
            task: &task,
            live: &live,
            last_run: None,
            is_starting: false,
            dispatched_at: Some(created),
            failure: None,
            baseline,
            slots_busy: false,
            now: ts("2026-12-01T10:03:05Z"),
        });
        assert!(matches!(
            after,
            StartDeadlineAction::EscalateToMainAndFail { .. }
        ));
    }
}
