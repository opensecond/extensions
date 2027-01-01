//! Pure "Working Now" projection and active worker summary computation.
//!
//! Derives in-flight [`WorkRow`]s from live task and coding-thread facts (never stale intent),
//! pages worker transcript steps, and aggregates active worker execution metrics.

use std::collections::BTreeMap;

use jiff::Timestamp;
use jiff::civil::Date;
use jiff::tz::TimeZone;
use opensecond_api::ids::WorkId;
use opensecond_api::needs_you::UrgencyTier as ApiUrgencyTier;
use opensecond_api::task_live::IdleCode;
use opensecond_api::tasks::{AskKind, Issue, TaskStatus};
use opensecond_api::threads::CodingThread;
use opensecond_api::work::{Waiting, WaitingDeadline, WorkKind, WorkRow, WorkState};
use opensecond_core::needs_you::{
    AskUrgencyInput, UrgencyTier as CoreUrgencyTier, apply_stale_age_downgrade,
    classify_ask_urgency, is_system_start_failure_ask,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::needs::ask_of;
use super::urgency_to_api;

/// Canonical ordering of [`WorkRow`] states in the Working Now projection.
const ORDER: [&str; 9] = [
    "waiting",
    "running",
    "queued",
    "between",
    "stuck",
    "limit",
    "stalled",
    "scheduled",
    "stopped",
];

fn clean(text: Option<&str>) -> Option<String> {
    let text = text?.split_whitespace().collect::<Vec<_>>().join(" ");
    (!text.is_empty()).then(|| text.chars().take(220).collect())
}

fn state_word(state: &WorkState) -> String {
    serde_json::to_value(state)
        .ok()
        .and_then(|v| v.as_str().map(str::to_owned))
        .unwrap_or_default()
}

/// Whether an issue's idle diagnostic represents an owner-actionable hard failure.
#[must_use]
pub fn is_actionable_failure(issue: &Issue) -> bool {
    if matches!(issue.status, TaskStatus::Done | TaskStatus::Canceled) {
        return false;
    }
    issue
        .live
        .as_ref()
        .and_then(|l| l.idle.as_ref())
        .is_some_and(|idle| {
            matches!(
                idle.code,
                IdleCode::PlacementFailed | IdleCode::HutOffline | IdleCode::AgentDisabled
            )
        })
}

/// Whether `issue` carries a legacy system start-failure escalation ask that belongs with Main
/// rather than the owner's Needs You queue.
#[must_use]
pub fn is_system_start_failure_issue(issue: &Issue) -> bool {
    is_system_start_failure_ask(
        issue.action.as_deref(),
        issue.decision.as_ref().and_then(|d| d.context.as_deref()),
    )
}

/// Projects in-flight work rows from `issues` and `threads` using the current wall-clock time.
#[must_use]
pub fn working(issues: &[Issue], threads: &[CodingThread]) -> Vec<WorkRow> {
    let now = Timestamp::now();
    let today = now.to_zoned_datetime(TimeZone::UTC).date();
    working_at(issues, threads, now, today)
}

/// Projects in-flight work rows from `issues` and `threads` at explicit `now` and `today`.
#[must_use]
#[expect(
    clippy::too_many_lines,
    reason = "single cohesive projection over issues and runner threads"
)]
pub fn working_at(
    issues: &[Issue],
    threads: &[CodingThread],
    now: Timestamp,
    today: Date,
) -> Vec<WorkRow> {
    let mut rows = Vec::new();
    for t in issues {
        if matches!(t.status, TaskStatus::Done | TaskStatus::Canceled) {
            continue;
        }
        let assistant = t.owner == opensecond_core::task::wire::ASSISTANT;
        let queued_work = t.status == TaskStatus::Todo
            && assistant
            && !t.tracked
            && t.body.as_deref().is_some_and(|b| !b.trim().is_empty());
        let in_flight =
            t.status == TaskStatus::Waiting || t.status == TaskStatus::Working || queued_work;
        if !in_flight || t.kind.as_deref() == Some("finding") {
            continue;
        }
        if t.parent.is_some() && t.status == TaskStatus::Working {
            continue;
        }
        let live_ref = t.live.as_ref();
        let live_state = live_ref.map_or_default(|l| l.state.as_str());
        let system_start_failure = is_system_start_failure_issue(t);
        let resolved_proxy = t.status == TaskStatus::Waiting && ask_of(t, issues).is_none();
        let asks = !system_start_failure
            && !resolved_proxy
            && (t.status == TaskStatus::Waiting || live_state == "waiting");
        let waits_on_agent = asks && t.agent.is_some() && t.decision.is_none();
        let failed = is_actionable_failure(t);
        let state = if system_start_failure {
            WorkState::Stalled
        } else if resolved_proxy {
            if live_state == "between" {
                WorkState::Between
            } else {
                WorkState::Stalled
            }
        } else if waits_on_agent {
            WorkState::Between
        } else if asks {
            WorkState::Waiting
        } else if live_state == "running" {
            WorkState::Running
        } else if failed {
            WorkState::Stalled
        } else if live_state == "queued" || queued_work {
            WorkState::Queued
        } else if live_state == "between" {
            WorkState::Between
        } else if live_state == "stalled" {
            WorkState::Stalled
        } else if live_state == "scheduled" {
            WorkState::Scheduled
        } else {
            WorkState::Stopped
        };
        let waiting = state == WorkState::Waiting;
        let failure_msg = live_ref
            .and_then(|l| l.idle.as_ref())
            .map(|idle| idle.message.clone());
        let who = match &state {
            WorkState::Waiting if assistant => "You, then the assistant carries on".to_owned(),
            WorkState::Waiting => "You".to_owned(),
            WorkState::Between if asks => {
                format!("Waiting on {}", t.agent.as_deref().unwrap_or("its agent"))
            }
            WorkState::Stalled if system_start_failure => "Escalated to Main".to_owned(),
            WorkState::Stalled if failed => "Action needed".to_owned(),
            WorkState::Stalled => "Nothing running".to_owned(),
            WorkState::Between => live_ref.and_then(|l| l.waiting_on.as_deref()).map_or_else(
                || "Between turns".to_owned(),
                |what| {
                    if live_ref.is_some_and(|l| l.blocked) {
                        format!("Blocked: {what}")
                    } else {
                        format!("Waiting on {what}")
                    }
                },
            ),
            WorkState::Scheduled => "Scheduled to start".to_owned(),
            _ if live_ref.and_then(|l| l.run.as_ref()).is_some() => {
                let run = live_ref.and_then(|l| l.run.as_ref());
                format!(
                    "A session on {}",
                    run.and_then(|r| r.place.clone()).unwrap_or_default()
                )
            }
            _ if !assistant => "You".to_owned(),
            _ if t.status == TaskStatus::Todo => "Scheduled on an available runner".to_owned(),
            _ if t.tracked => "Done elsewhere · the assistant follows".to_owned(),
            _ => "You and the assistant, talking it through".to_owned(),
        };
        let progress = match &t.sub {
            Some(sub) => Some(format!("{}/{} done", sub.done, sub.total)),
            None => t.total.filter(|n| *n != 0).map(|total| {
                format!(
                    "{}/{total} {}",
                    t.progress.unwrap_or(0),
                    t.unit.as_deref().unwrap_or("")
                )
                .trim_end()
                .to_owned()
            }),
        };
        let line = if waiting {
            clean(
                t.decision
                    .as_ref()
                    .map(|d| d.question.as_str())
                    .or(t.last.as_deref()),
            )
        } else if failed {
            clean(failure_msg.as_deref())
        } else {
            clean(
                t.last
                    .as_deref()
                    .or_else(|| t.body.as_deref().and_then(|b| b.lines().next())),
            )
        };
        let at = match (&state, live_ref.and_then(|l| l.since.clone())) {
            (WorkState::Running | WorkState::Between, Some(since)) => Some(since),
            _ => Some(t.updated.clone()),
        };
        let need =
            t.decision
                .as_ref()
                .and_then(|d| d.kind.clone())
                .unwrap_or(if t.decision.is_some() {
                    AskKind::Choose
                } else {
                    AskKind::Do
                });
        let deadline = t
            .decide_by
            .clone()
            .into_iter()
            .chain(t.deadline.clone())
            .min();
        let waiting_block = waiting.then(|| {
            let waiting_since = t
                .decision
                .as_ref()
                .and_then(|d| d.asked.as_ref())
                .unwrap_or(&t.updated)
                .as_str()
                .parse::<Timestamp>()
                .ok();
            let waiting_age = waiting_since.map(|at| now.duration_since(at));
            let decide_by_days = t
                .decide_by
                .as_ref()
                .or(t.deadline.as_ref())
                .and_then(|d| d.as_str().get(..10)?.parse::<Date>().ok())
                .map(|d| i64::from((d - today).get_days()));
            let hard = t.hard_deadline || t.hard;
            let base_urgency = t
                .decision
                .as_ref()
                .and_then(|d| d.urgency.as_ref())
                .and_then(|u| CoreUrgencyTier::parse(u.as_str()))
                .unwrap_or_else(|| {
                    classify_ask_urgency(AskUrgencyInput {
                        kind: t
                            .decision
                            .as_ref()
                            .and_then(|d| d.kind.as_ref())
                            .map(AskKind::as_str),
                        priority: t.priority,
                        hard_deadline: hard,
                        decide_by_days,
                        blocks_active_work: assistant,
                        paused: false,
                        waiting_age,
                    })
                });
            let effective_urgency =
                apply_stale_age_downgrade(base_urgency, waiting_age, hard, decide_by_days);
            Waiting {
                need,
                asked: t
                    .decision
                    .as_ref()
                    .and_then(|d| d.asked.clone())
                    .or_else(|| Some(t.updated.clone())),
                checked: t
                    .decision
                    .as_ref()
                    .and_then(|d| d.checked.clone())
                    .or_else(|| Some(t.updated.clone())),
                deadline: Some(WaitingDeadline {
                    decide_by: deadline,
                    hard_by: t.hard_deadline,
                }),
                urgency: Some(urgency_to_api(effective_urgency)),
            }
        });
        rows.push(WorkRow {
            id: WorkId::from(format!("task:{}", t.id.get())),
            area: None,
            thumb: None,
            reply: None,
            kind: WorkKind::Task,
            task: Some(t.id),
            machine: None,
            thread: None,
            title: t.title.clone(),
            pid: t.pid,
            who,
            state,
            progress,
            line,
            at,
            eta: t.eta.clone(),
            ask: None,
            last: clean(t.last.as_deref()),
            action: if waiting {
                t.action.clone()
            } else if failed && !system_start_failure && !resolved_proxy {
                failure_msg
            } else {
                None
            },
            options: if waiting {
                t.decision.as_ref().map(|d| d.options.clone())
            } else {
                None
            },
            draft: waiting
                && t.decision
                    .as_ref()
                    .is_some_and(|d| d.draft.as_deref().is_some_and(|d| !d.is_empty())),
            waiting: waiting_block,
            paused: false,
        });
    }
    for th in threads.iter().filter(|th| th.parent.is_none()) {
        let state = match th.status.as_str() {
            "running" => WorkState::Running,
            "waiting" => WorkState::Waiting,
            _ => continue,
        };
        let waiting = state == WorkState::Waiting;
        rows.push(WorkRow {
            id: WorkId::from(format!("thread:{}", th.id)),
            area: None,
            thumb: None,
            reply: None,
            kind: WorkKind::Thread,
            task: None,
            machine: Some(th.machine.clone()),
            thread: Some(th.id.clone()),
            title: th.title.clone(),
            pid: None,
            who: format!(
                "A thread on {}",
                serde_json::to_value(&th.machine)
                    .unwrap_or_default()
                    .as_str()
                    .unwrap_or("its machine")
            ),
            state,
            progress: None,
            line: clean(th.last.as_deref()),
            at: Some(th.updated_at.clone()),
            eta: None,
            ask: clean(th.ask.as_deref()),
            last: clean(th.last.as_deref()),
            action: waiting.then(|| "Answer it in its session".to_owned()),
            options: None,
            draft: false,
            waiting: waiting.then(|| Waiting {
                need: AskKind::Do,
                asked: Some(th.updated_at.clone()),
                checked: Some(th.updated_at.clone()),
                deadline: None,
                urgency: Some(ApiUrgencyTier::Soon),
            }),
            paused: false,
        });
    }
    rows.sort_by(|a, b| {
        let rank = |r: &WorkRow| {
            ORDER
                .iter()
                .position(|s| *s == state_word(&r.state))
                .unwrap_or(ORDER.len())
        };
        rank(a).cmp(&rank(b)).then_with(|| {
            let at = |r: &WorkRow| r.at.as_ref().map_or_default(|t| t.as_str().to_owned());
            at(b).cmp(&at(a))
        })
    });
    rows
}

/// Counts of in-flight [`WorkRow`]s grouped by state.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkingSummary {
    /// Total in-flight work rows.
    pub total: u32,
    /// Rows waiting on the owner.
    pub waiting: u32,
    /// Rows actively running.
    pub running: u32,
    /// Rows queued to start.
    pub queued: u32,
    /// Rows between turns or waiting on another party.
    pub between: u32,
    /// Rows currently stalled.
    pub stalled: u32,
    /// Rows scheduled for a future time.
    pub scheduled: u32,
    /// Rows stopped or in another state.
    pub other: u32,
}

/// Summarizes a slice of [`WorkRow`]s into per-state counts.
#[must_use]
pub fn summarize_working(rows: &[WorkRow]) -> WorkingSummary {
    let mut summary = WorkingSummary::default();
    for row in rows {
        summary.total = summary.total.saturating_add(1);
        match row.state {
            WorkState::Waiting => summary.waiting = summary.waiting.saturating_add(1),
            WorkState::Running => summary.running = summary.running.saturating_add(1),
            WorkState::Queued => summary.queued = summary.queued.saturating_add(1),
            WorkState::Between => summary.between = summary.between.saturating_add(1),
            WorkState::Stalled | WorkState::Stuck => {
                summary.stalled = summary.stalled.saturating_add(1);
            }
            WorkState::Scheduled => summary.scheduled = summary.scheduled.saturating_add(1),
            _ => summary.other = summary.other.saturating_add(1),
        }
    }
    summary
}

/// Pure snapshot of one assistant worker or sub-agent run for summary aggregation.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ActiveWorkerRecord {
    /// Backing task identifier.
    pub task_id: i64,
    /// Run identifier.
    pub run_id: String,
    /// Worker key within the run.
    pub key: String,
    /// Optional human-readable worker name.
    pub name: Option<String>,
    /// Optional worker kind.
    pub kind: Option<String>,
    /// Lifecycle state word (`running`, `queued`, `waiting`, `done`, `failed`, `stopped`, ...).
    pub state: String,
    /// Latest status line emitted by the worker.
    pub last: Option<String>,
    /// Machine hosting the worker.
    pub machine: Option<String>,
    /// Tokens consumed by the worker.
    pub tokens: u64,
    /// Tool calls invoked by the worker.
    pub tools: u64,
    /// Start timestamp, when started.
    pub started: Option<Timestamp>,
    /// End timestamp, when ended.
    pub ended: Option<Timestamp>,
}

/// Aggregated worker rollup for a single task.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskWorkersSummary {
    /// Currently running or queued workers on this task.
    pub active: u32,
    /// Completed workers on this task.
    pub done: u32,
    /// Failed or errored workers on this task.
    pub failed: u32,
    /// Total workers tracked for this task.
    pub total: u32,
    /// Total tokens across workers on this task.
    pub tokens: u64,
    /// Total tool invocations across workers on this task.
    pub tools: u64,
    /// Most recent non-empty status line across workers on this task.
    pub latest_line: Option<String>,
}

/// Workspace-wide active worker summary computed purely from [`ActiveWorkerRecord`]s.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveWorkerSummary {
    /// Workers currently running.
    pub running_count: u32,
    /// Workers queued to start.
    pub queued_count: u32,
    /// Workers waiting for input.
    pub waiting_count: u32,
    /// Workers completed cleanly.
    pub done_count: u32,
    /// Workers that failed or errored.
    pub failed_count: u32,
    /// Total tokens across all workers.
    pub total_tokens: u64,
    /// Total tool calls across all workers.
    pub total_tools: u64,
    /// Per-task rollups keyed by task id.
    pub by_task: BTreeMap<i64, TaskWorkersSummary>,
}

/// Aggregates [`ActiveWorkerRecord`] rows into a workspace-wide [`ActiveWorkerSummary`].
#[must_use]
pub fn summarize_active_workers(workers: &[ActiveWorkerRecord]) -> ActiveWorkerSummary {
    let mut summary = ActiveWorkerSummary::default();
    let mut latest_at: BTreeMap<i64, Option<Timestamp>> = BTreeMap::new();

    for w in workers {
        let state = w.state.trim().to_ascii_lowercase();
        summary.total_tokens = summary.total_tokens.saturating_add(w.tokens);
        summary.total_tools = summary.total_tools.saturating_add(w.tools);

        let entry = summary.by_task.entry(w.task_id).or_default();
        entry.total = entry.total.saturating_add(1);
        entry.tokens = entry.tokens.saturating_add(w.tokens);
        entry.tools = entry.tools.saturating_add(w.tools);

        match state.as_str() {
            "running" | "working" => {
                summary.running_count = summary.running_count.saturating_add(1);
                entry.active = entry.active.saturating_add(1);
            }
            "queued" | "pending" => {
                summary.queued_count = summary.queued_count.saturating_add(1);
                entry.active = entry.active.saturating_add(1);
            }
            "waiting" => {
                summary.waiting_count = summary.waiting_count.saturating_add(1);
                entry.active = entry.active.saturating_add(1);
            }
            "done" | "completed" => {
                summary.done_count = summary.done_count.saturating_add(1);
                entry.done = entry.done.saturating_add(1);
            }
            "failed" | "error" | "lost" => {
                summary.failed_count = summary.failed_count.saturating_add(1);
                entry.failed = entry.failed.saturating_add(1);
            }
            _ => {}
        }

        if let Some(line) = clean(w.last.as_deref()) {
            let candidate_ts = w.ended.or(w.started);
            let prev = latest_at.get(&w.task_id).copied().flatten();
            if entry.latest_line.is_none() || candidate_ts >= prev {
                entry.latest_line = Some(line);
                latest_at.insert(w.task_id, candidate_ts);
            }
        }
    }

    summary
}

/// Slices a worker transcript's steps for a page view: after step `after`, returns the first
/// `limit` items; when `after == 0`, returns the newest `limit` items and whether earlier steps
/// exist.
#[must_use]
pub fn page_steps(all: Vec<Value>, after: u64, limit: usize) -> (Vec<Value>, bool) {
    if after != 0 {
        return (all.into_iter().take(limit).collect(), false);
    }
    let earlier = all.len() > limit;
    let skip = all.len().saturating_sub(limit);
    (all.into_iter().skip(skip).collect(), earlier)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn issue(id: i64, extra: &Value) -> Issue {
        let mut task = json!({
            "id": id, "key": format!("T-{id}"), "title": format!("Task {id}"),
            "owner": "assistant", "status": "working", "goal": null, "project": null,
            "pid": null, "priority": 2, "due": null, "today": false, "decision": null,
            "action": null, "updated": "2026-11-28T10:00:00Z", "doneAt": null
        });
        if let (Some(task), Some(extra)) = (task.as_object_mut(), extra.as_object()) {
            task.extend(extra.clone());
        }
        serde_json::from_value(task).unwrap()
    }

    #[test]
    fn projects_and_orders_in_flight_work_rows() {
        let now: Timestamp = "2026-11-28T12:00:00Z".parse().unwrap();
        let today: Date = "2026-11-28".parse().unwrap();
        let issues = vec![
            issue(
                1,
                &json!({
                    "live": { "state": "running", "since": "2026-11-28T11:30:00Z", "alarm": false }
                }),
            ),
            issue(
                2,
                &json!({
                    "status": "waiting",
                    "action": "Approve deploy",
                    "decision": { "question": "Deploy now?", "options": ["Yes", "No"], "kind": "approve" }
                }),
            ),
            issue(3, &json!({ "status": "done" })),
            issue(
                4,
                &json!({
                    "status": "todo",
                    "body": "Run smoke tests against staging"
                }),
            ),
        ];

        let rows = working_at(&issues, &[], now, today);
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[0].state, WorkState::Waiting);
        assert_eq!(rows[0].task.map(opensecond_api::ids::TaskId::get), Some(2));
        assert_eq!(rows[1].state, WorkState::Running);
        assert_eq!(rows[1].task.map(opensecond_api::ids::TaskId::get), Some(1));
        assert_eq!(rows[2].state, WorkState::Queued);
        assert_eq!(rows[2].task.map(opensecond_api::ids::TaskId::get), Some(4));

        let summary = summarize_working(&rows);
        assert_eq!(summary.total, 3);
        assert_eq!(summary.waiting, 1);
        assert_eq!(summary.running, 1);
        assert_eq!(summary.queued, 1);
    }

    #[test]
    fn summarizes_active_workers_and_pages_steps() {
        let t1: Timestamp = "2026-11-28T10:00:00Z".parse().unwrap();
        let t2: Timestamp = "2026-11-28T10:05:00Z".parse().unwrap();
        let workers = vec![
            ActiveWorkerRecord {
                task_id: 10,
                run_id: "r1".to_owned(),
                key: "w1".to_owned(),
                name: Some("Coder".to_owned()),
                kind: Some("agent".to_owned()),
                state: "running".to_owned(),
                last: Some("Running unit tests".to_owned()),
                machine: Some("pc".to_owned()),
                tokens: 1_200,
                tools: 4,
                started: Some(t2),
                ended: None,
            },
            ActiveWorkerRecord {
                task_id: 10,
                run_id: "r1".to_owned(),
                key: "w0".to_owned(),
                name: Some("Planner".to_owned()),
                kind: Some("agent".to_owned()),
                state: "done".to_owned(),
                last: Some("Wrote plan".to_owned()),
                machine: Some("pc".to_owned()),
                tokens: 400,
                tools: 1,
                started: Some(t1),
                ended: Some(t1),
            },
        ];

        let summary = summarize_active_workers(&workers);
        assert_eq!(summary.running_count, 1);
        assert_eq!(summary.done_count, 1);
        assert_eq!(summary.total_tokens, 1_600);
        assert_eq!(summary.total_tools, 5);
        let task_rollup = &summary.by_task[&10];
        assert_eq!(task_rollup.active, 1);
        assert_eq!(task_rollup.done, 1);
        assert_eq!(task_rollup.total, 2);
        assert_eq!(
            task_rollup.latest_line.as_deref(),
            Some("Running unit tests")
        );

        let all: Vec<Value> = (1..=5).map(|n| json!({ "seq": n })).collect();
        let (newest, earlier) = page_steps(all.clone(), 0, 2);
        assert_eq!(newest, [json!({ "seq": 4 }), json!({ "seq": 5 })]);
        assert!(earlier);
        let (after, earlier) = page_steps(all[2..].to_vec(), 2, 2);
        assert_eq!(after, [json!({ "seq": 3 }), json!({ "seq": 4 })]);
        assert!(!earlier);
    }
}
