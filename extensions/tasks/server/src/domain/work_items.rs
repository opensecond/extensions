//! Pure work-item stage transition state machine, Definition-of-Done (`DoD`) check gating,
//! duplicate issue similarity scoring, and issues board column bucketing.
//!
//! Wraps and extends `opensecond_core::work_item` and `opensecond_core::issues` into a cohesive
//! zero-I/O domain module for `opensecond-plugin-tasks`.

use jiff::{SignedDuration, Timestamp};
use opensecond_api::work_items::{
    IssuesBoardColumns, WorkItemSummary, WorkKind as ApiWorkKind, WorkStatus as ApiWorkStatus,
};
use opensecond_core::issues::{DuplicateCandidate, DuplicateScore, find_duplicates};
use opensecond_core::work_item::{
    ChildWorkItem, DodOutcome, DoneResolution, PreShipRevertPlan, TransitionPlan, WorkActor,
    WorkCheck, WorkRefusal, WorkStatus, evaluate_dod, is_structurally_valid_transition,
    plan_pre_ship_revert, plan_transition, resolve_done_request,
};

use super::parse_api_timestamp;

/// Default trailing days included in the board's `Done` column.
pub const DEFAULT_DONE_WINDOW_DAYS: u32 = 14;

/// Maximum allowed trailing days for the board's `Done` column.
pub const MAX_DONE_WINDOW_DAYS: u32 = 365;

/// Seconds in one calendar day.
const SECONDS_PER_DAY: i64 = 86_400;

/// Parses a canonical 6-state work-item stage word
/// (`backlog | todo | working | in_review | done | canceled`).
#[must_use]
pub fn parse_work_status(raw: &str) -> Option<WorkStatus> {
    WorkStatus::parse(raw.trim())
}

/// Returns whether `(from, to)` is a structurally valid edge in the 6-state work-item machine
/// (`backlog | todo | working | in_review | done | canceled`).
#[must_use]
pub const fn is_valid_stage_transition(from: WorkStatus, to: WorkStatus) -> bool {
    is_structurally_valid_transition(from, to)
}

/// Plans a stage transition enforcing structural edges, `DoD`, pre-ship revert lock, and actor
/// authorization.
///
/// # Errors
///
/// Returns [`WorkRefusal`] when the transition is structurally invalid, unauthorized, blocked by
/// unmet required checks/children, or attempts to revert a shipped item.
pub fn plan_stage_transition(
    from: WorkStatus,
    to: WorkStatus,
    is_shipped: bool,
    dod: &DodOutcome,
    actor: &WorkActor,
    manual_close_requested: bool,
) -> Result<TransitionPlan, WorkRefusal> {
    plan_transition(from, to, is_shipped, dod, actor, manual_close_requested)
}

/// Plans an explicit pre-ship revert (`done -> in_review`).
///
/// # Errors
///
/// Returns [`WorkRefusal`] when `current != WorkStatus::Done`, the item is already shipped, or
/// `actor` lacks revert authorization.
pub fn plan_revert_to_in_review(
    current: WorkStatus,
    is_shipped: bool,
    actor: &WorkActor,
    reason: Option<&str>,
) -> Result<PreShipRevertPlan, WorkRefusal> {
    plan_pre_ship_revert(current, is_shipped, actor, reason)
}

/// Returns `true` when all required `DoD` checks and required children are validly satisfied so
/// the item can close with [`opensecond_core::work_item::ClosureKind::Verified`].
#[must_use]
pub fn can_close_verified(
    checks: &[WorkCheck],
    children: &[ChildWorkItem],
    actor: &WorkActor,
) -> bool {
    evaluate_dod(checks, children, actor, false) == DodOutcome::SatisfiedVerified
}

/// Evaluates an agent or lead `done` request through the 4-layer `DoD` gate, demoting to
/// [`WorkStatus::InReview`] whenever required checks or required children remain unmet instead of
/// allowing a `DoD` bypass.
///
/// # Errors
///
/// Returns [`WorkRefusal`] when closing from a non-closable stage (`Backlog`, `Done`,
/// `Canceled`), when all required children were canceled, or when a 0-check manual close lacks
/// authorization or a non-blank reason for an agent lead.
pub fn demote_agent_done_to_in_review(
    from: WorkStatus,
    checks: &[WorkCheck],
    children: &[ChildWorkItem],
    actor: &WorkActor,
    manual_close_requested: bool,
    manual_close_reason: Option<&str>,
) -> Result<DoneResolution, WorkRefusal> {
    resolve_done_request(
        from,
        checks,
        children,
        actor,
        manual_close_requested,
        manual_close_reason,
    )
}

/// Re-exports evidence trust and check satisfaction predicates for plugin callers.
pub mod checks {
    pub use opensecond_core::work_item::{
        can_evidence_satisfy_check, does_evidence_fail_check, evaluate_dod,
        validate_evidence_trust_for_check,
    };
}

/// Computes the duplicate similarity score in basis points (`0..=10_000`) between `query` and a
/// candidate issue's `candidate_title` / optional `candidate_body`.
///
/// Returns `0` when the candidate does not qualify as a likely duplicate.
#[must_use]
pub fn score_duplicate_title(
    query: &str,
    candidate_title: &str,
    candidate_body: Option<&str>,
) -> u32 {
    let candidate = [DuplicateCandidate {
        id: 1,
        title: candidate_title,
        body: candidate_body,
    }];
    find_duplicates(query, &candidate)
        .first()
        .map_or(0, |hit| hit.score_bps)
}

/// Ranks up to 3 likely duplicate open issues for `query` sorted by descending `score_bps`.
#[must_use]
pub fn rank_duplicate_candidates(
    query: &str,
    candidates: &[DuplicateCandidate<'_>],
) -> Vec<DuplicateScore> {
    find_duplicates(query, candidates)
}

/// One top-level board candidate passed into [`bucket_issues_board`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BoardBucketInput {
    /// Projected work-item summary card.
    pub summary: WorkItemSummary,
    /// Optional completion timestamp (`done_at`) used when `first_done_at` is absent.
    pub done_at: Option<Timestamp>,
    /// Last updated timestamp fallback for `Done` window filtering.
    pub updated_at: Timestamp,
}

/// Filtering options controlling [`bucket_issues_board`].
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct BoardBucketOptions {
    /// Whether `backlog` items appear in `columns.backlog` and `needs_you`.
    pub include_backlog: bool,
    /// Lower timestamp bound for the `Done` column; older `Done` items increment
    /// `older_done_count`.
    pub done_since: Timestamp,
}

/// Output of [`bucket_issues_board`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BucketedBoard {
    /// Active top-level issues pinned to the attention banner.
    pub needs_you: Vec<WorkItemSummary>,
    /// Stage columns (`backlog`, `todo`, `working`, `in_review`, `done`).
    pub columns: IssuesBoardColumns,
    /// Count of top-level issues in `canceled`.
    pub canceled_count: u32,
    /// Count of top-level issues in `done` older than `done_since`.
    pub older_done_count: u32,
}

/// Computes the lower timestamp bound for the board's `Done` column given `done_window_days`
/// (clamped to `1..=MAX_DONE_WINDOW_DAYS`).
#[must_use]
pub fn compute_done_since(now: Timestamp, done_window_days: u32) -> Timestamp {
    let clamped = done_window_days.clamp(1, MAX_DONE_WINDOW_DAYS);
    let secs = i64::from(clamped).saturating_mul(SECONDS_PER_DAY);
    now - SignedDuration::from_secs(secs)
}

/// Partitions work-item summaries into [`IssuesBoardColumns`], the `needs_you` banner, and
/// `canceled_count` / `older_done_count` counters.
///
/// Only top-level [`ApiWorkKind::Issue`] items appear on the board; subtasks, findings, personal
/// todos, and session tasks are filtered out.
#[must_use]
pub fn bucket_issues_board(
    items: Vec<BoardBucketInput>,
    options: &BoardBucketOptions,
) -> BucketedBoard {
    let mut needs_you = Vec::new();
    let mut backlog = Vec::new();
    let mut todo = Vec::new();
    let mut working = Vec::new();
    let mut in_review = Vec::new();
    let mut done = Vec::new();
    let mut canceled_count = 0u32;
    let mut older_done_count = 0u32;

    for item in items {
        if item.summary.work_kind != ApiWorkKind::Issue {
            continue;
        }
        let stage = item.summary.stage;
        if item.summary.needs_you
            && stage != ApiWorkStatus::Canceled
            && (options.include_backlog || stage != ApiWorkStatus::Backlog)
        {
            needs_you.push(item.summary.clone());
        }
        match stage {
            ApiWorkStatus::Backlog => {
                if options.include_backlog {
                    backlog.push(item.summary);
                }
            }
            ApiWorkStatus::Todo => todo.push(item.summary),
            ApiWorkStatus::Working => working.push(item.summary),
            ApiWorkStatus::InReview => in_review.push(item.summary),
            ApiWorkStatus::Done => {
                let effective_done_at = item
                    .summary
                    .first_done_at
                    .as_ref()
                    .and_then(parse_api_timestamp)
                    .or(item.done_at)
                    .unwrap_or(item.updated_at);
                if effective_done_at >= options.done_since {
                    done.push(item.summary);
                } else {
                    older_done_count = older_done_count.saturating_add(1);
                }
            }
            ApiWorkStatus::Canceled => {
                canceled_count = canceled_count.saturating_add(1);
            }
        }
    }

    BucketedBoard {
        needs_you,
        columns: IssuesBoardColumns {
            backlog,
            todo,
            working,
            in_review,
            done,
        },
        canceled_count,
        older_done_count,
    }
}

#[cfg(test)]
mod tests {
    use opensecond_api::ids::RoomId;
    use opensecond_api::work_items::ProofSummary;
    use opensecond_core::work_item::{
        ActorKind, CheckKind, CheckStatus, ClosureKind, EvidenceTrustLevel, WorkEventKind,
    };

    use super::*;

    fn ts(iso: &str) -> Timestamp {
        iso.parse().unwrap()
    }

    fn check(
        id: i64,
        kind: CheckKind,
        status: CheckStatus,
        trust: Option<EvidenceTrustLevel>,
    ) -> WorkCheck {
        WorkCheck {
            id,
            kind,
            label: format!("Check {id}"),
            target_ref: None,
            required: true,
            status,
            satisfied_by_evidence_id: None,
            satisfied_trust_level: trust,
            satisfied_by_actor_kind: trust.map(|_| ActorKind::Plugin),
            waive_reason: None,
        }
    }

    fn board_summary(
        id: i64,
        work_kind: ApiWorkKind,
        stage: ApiWorkStatus,
        needs_you: bool,
        first_done_at: Option<&str>,
    ) -> WorkItemSummary {
        WorkItemSummary {
            thread_id: RoomId::new(id),
            key: format!("T-{id}"),
            work_kind,
            stage,
            child_required: true,
            closure_kind: None,
            first_done_at: first_done_at.map(Into::into),
            needs_you,
            needs_decision: false,
            needs_decision_reason: None,
            blocked: false,
            blocked_reason: None,
            blocked_since: None,
            build_tracking_enabled: false,
            build_label: None,
            shipped_label: None,
            regression_found: false,
            regressions: Vec::new(),
            regression_of: None,
            lead: None,
            helpers: Vec::new(),
            proof_summary: ProofSummary {
                required_total: 0,
                required_passed: 0,
                required_failed: 0,
                required_waived: 0,
                children_required_total: 0,
                children_done: 0,
                children_canceled: 0,
                next_missing_proof: None,
            },
            starts_after: Vec::new(),
            blocks: Vec::new(),
            latest_status_event: None,
            status_line: "Working".to_owned(),
        }
    }

    #[test]
    fn validates_canonical_stage_transitions() {
        assert_eq!(parse_work_status("in_review"), Some(WorkStatus::InReview));
        assert_eq!(parse_work_status("unknown"), None);

        assert!(is_valid_stage_transition(
            WorkStatus::Backlog,
            WorkStatus::Todo
        ));
        assert!(is_valid_stage_transition(
            WorkStatus::Working,
            WorkStatus::InReview
        ));
        assert!(is_valid_stage_transition(
            WorkStatus::InReview,
            WorkStatus::Done
        ));
        assert!(is_valid_stage_transition(
            WorkStatus::Done,
            WorkStatus::InReview
        ));
        assert!(!is_valid_stage_transition(
            WorkStatus::Backlog,
            WorkStatus::Done
        ));
        assert!(!is_valid_stage_transition(
            WorkStatus::Done,
            WorkStatus::Canceled
        ));
    }

    #[test]
    fn dod_gating_closes_verified_and_demotes_unmet_agent_done_to_in_review() {
        let agent = WorkActor::agent("coder", true);
        let passed_ci = check(
            1,
            CheckKind::CiGreen,
            CheckStatus::Passed,
            Some(EvidenceTrustLevel::VerifiedExternal),
        );
        let pending_pr = check(2, CheckKind::PrMerged, CheckStatus::Pending, None);

        assert!(can_close_verified(
            std::slice::from_ref(&passed_ci),
            &[],
            &agent
        ));
        assert!(!can_close_verified(
            &[passed_ci.clone(), pending_pr.clone()],
            &[],
            &agent
        ));

        let demoted = demote_agent_done_to_in_review(
            WorkStatus::Working,
            &[passed_ci.clone(), pending_pr],
            &[],
            &agent,
            false,
            None,
        )
        .unwrap();
        assert_eq!(
            demoted,
            DoneResolution::DemotedToInReview {
                to: WorkStatus::InReview,
                already_in_review: false,
                pending_check_ids: vec![2],
                failed_check_ids: vec![],
                open_child_ids: vec![],
            }
        );

        let verified = demote_agent_done_to_in_review(
            WorkStatus::InReview,
            &[passed_ci],
            &[],
            &agent,
            false,
            None,
        )
        .unwrap();
        assert_eq!(
            verified,
            DoneResolution::Closed {
                to: WorkStatus::Done,
                closure_kind: ClosureKind::Verified,
                event_kind: WorkEventKind::StatusChanged,
            }
        );
    }

    #[test]
    fn scores_duplicate_titles_accurately() {
        let high = score_duplicate_title(
            "iOS push notification stopped expiring",
            "Push tokens expire overnight on iOS",
            Some("iOS push notifications stop arriving after midnight."),
        );
        assert!(high >= 3_500, "expected strong duplicate score, got {high}");

        let exact = score_duplicate_title("Search vendor pricing", "Search vendor pricing", None);
        assert_eq!(exact, 10_000);

        let unrelated = score_duplicate_title(
            "Dark mode border contrast on settings",
            "Push tokens expire overnight on iOS",
            None,
        );
        assert_eq!(unrelated, 0);
    }

    #[test]
    fn buckets_issues_board_columns_and_done_window() {
        let now = ts("2026-12-20T12:00:00Z");
        let done_since = compute_done_since(now, DEFAULT_DONE_WINDOW_DAYS);
        let items = vec![
            BoardBucketInput {
                summary: board_summary(1, ApiWorkKind::Issue, ApiWorkStatus::Backlog, true, None),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(2, ApiWorkKind::Issue, ApiWorkStatus::Todo, false, None),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(3, ApiWorkKind::Issue, ApiWorkStatus::Working, true, None),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(4, ApiWorkKind::Issue, ApiWorkStatus::InReview, true, None),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(
                    5,
                    ApiWorkKind::Issue,
                    ApiWorkStatus::Done,
                    false,
                    Some("2026-12-18T10:00:00.000Z"),
                ),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(
                    6,
                    ApiWorkKind::Issue,
                    ApiWorkStatus::Done,
                    false,
                    Some("2026-11-01T10:00:00.000Z"),
                ),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(7, ApiWorkKind::Issue, ApiWorkStatus::Canceled, true, None),
                done_at: None,
                updated_at: now,
            },
            BoardBucketInput {
                summary: board_summary(8, ApiWorkKind::Subtask, ApiWorkStatus::Working, true, None),
                done_at: None,
                updated_at: now,
            },
        ];

        let board = bucket_issues_board(
            items.clone(),
            &BoardBucketOptions {
                include_backlog: false,
                done_since,
            },
        );
        assert_eq!(board.columns.backlog, []);
        assert_eq!(board.columns.todo.len(), 1);
        assert_eq!(board.columns.working.len(), 1);
        assert_eq!(board.columns.in_review.len(), 1);
        assert_eq!(board.columns.done.len(), 1);
        assert_eq!(board.canceled_count, 1);
        assert_eq!(board.older_done_count, 1);
        // Only working(3) and in_review(4) appear in needs_you when backlog is excluded and canceled/subtask ignored.
        assert_eq!(board.needs_you.len(), 2);

        let with_backlog = bucket_issues_board(
            items,
            &BoardBucketOptions {
                include_backlog: true,
                done_since,
            },
        );
        assert_eq!(with_backlog.columns.backlog.len(), 1);
        assert_eq!(with_backlog.needs_you.len(), 3);
    }
}
