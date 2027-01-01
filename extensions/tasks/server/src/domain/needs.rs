//! Pure "Needs You" counting, ranking, grouping, and urgency computation.
//!
//! Covers waiting task asks, owner-actionable hard failures, overdue/blocked tasks, pending
//! owner approvals, standalone thread asks, and open task proposals — producing both
//! [`NeedsCount`] / [`NeedsSummary`] API summaries and [`NeedsYouItem`] plugin socket items.

use std::collections::BTreeSet;

use jiff::Timestamp;
use jiff::civil::Date;
use opensecond_api::approvals::{Approval, ApprovalState};
use opensecond_api::needs_you::UrgencyTier as ApiUrgencyTier;
use opensecond_api::task_filter::{NeedsCount, TaskState};
use opensecond_api::tasks::{Issue, TaskStatus};
use opensecond_api::work::{WorkKind, WorkRow};
use opensecond_core::approvals::ActionKind as CoreActionKind;
use opensecond_core::needs_you::{
    UrgencyTier as CoreUrgencyTier, effective_approval_urgency, named_task_key, normalize_ask_text,
};
use opensecond_core::{RoomId, SpaceId};
use opensecond_plugin_sdk::NeedsYouItem;
use serde::{Deserialize, Serialize};

use super::filter::state_of;
use super::working::{is_actionable_failure, is_system_start_failure_issue};
use super::{parse_api_day, parse_api_timestamp, timestamp_to_api, urgency_to_api};

/// Plugin identifier stamped onto emitted [`NeedsYouItem`] entries.
pub const TASKS_PLUGIN_ID: &str = "tasks";

/// The task whose ask `task` stands for: itself, or the task its action names (`"One yes on
/// T-12"`) while that one still waits; `None` when it is closed, a legacy system start-failure
/// escalation, or stands for an ask that no longer waits.
#[must_use]
pub fn ask_of<'a>(task: &'a Issue, issues: &'a [Issue]) -> Option<&'a Issue> {
    if matches!(task.status, TaskStatus::Done | TaskStatus::Canceled)
        || is_system_start_failure_issue(task)
    {
        return None;
    }
    if task.decision.is_some() {
        return Some(task);
    }
    let named = task.action.as_deref().and_then(named_task_key);
    let Some(other) = named
        .filter(|id| *id != task.id.get())
        .and_then(|id| issues.iter().find(|i| i.id.get() == id))
    else {
        return Some(task);
    };
    (other.status == TaskStatus::Waiting
        && !is_system_start_failure_issue(other)
        && (other.decision.is_some() || other.action.is_some()))
    .then_some(other)
}

fn waits(row: &WorkRow, issues: &[Issue]) -> bool {
    let Some(task) = row.task else {
        return true;
    };
    issues
        .iter()
        .find(|i| i.id == task)
        .is_none_or(|issue| ask_of(issue, issues).is_some())
}

fn active_owner_approvals<'a>(
    approvals: &'a [Approval],
    closed_tasks: &BTreeSet<i64>,
) -> (Vec<&'a Approval>, BTreeSet<i64>) {
    let mut seen_approvals: BTreeSet<i64> = BTreeSet::new();
    let mut seen_approval_content: BTreeSet<(String, String)> = BTreeSet::new();
    let mut approval_tasks: BTreeSet<i64> = BTreeSet::new();
    let mut kept = Vec::new();
    for approval in approvals {
        if approval.state != ApprovalState::Pending || !approval.waits_on_owner {
            continue;
        }
        if approval
            .task
            .is_some_and(|tid| closed_tasks.contains(&tid.get()))
        {
            continue;
        }
        if !seen_approvals.insert(approval.id.get()) {
            continue;
        }
        let summary_norm = normalize_ask_text(&approval.summary);
        let agent_norm = normalize_ask_text(
            approval
                .agent_name
                .as_deref()
                .unwrap_or(approval.agent.as_str()),
        );
        if !summary_norm.is_empty() && !seen_approval_content.insert((agent_norm, summary_norm)) {
            continue;
        }
        if let Some(tid) = approval.task {
            approval_tasks.insert(tid.get());
        }
        kept.push(approval);
    }
    (kept, approval_tasks)
}

/// Counts what waits on the owner at `today`, deduplicating proxy asks and approvals so every
/// client surface agrees on one number.
#[must_use]
pub fn needs_count(
    working: &[WorkRow],
    issues: &[Issue],
    approvals: &[Approval],
    today: Date,
) -> NeedsCount {
    let closed_tasks: BTreeSet<i64> = issues
        .iter()
        .filter(|i| matches!(i.status, TaskStatus::Done | TaskStatus::Canceled))
        .map(|i| i.id.get())
        .collect();
    let (active_approvals, approval_tasks) = active_owner_approvals(approvals, &closed_tasks);

    let rows: Vec<&WorkRow> = working
        .iter()
        .filter(|r| {
            if let Some(tid) = r.task {
                if closed_tasks.contains(&tid.get()) || approval_tasks.contains(&tid.get()) {
                    return false;
                }
                if issues
                    .iter()
                    .find(|i| i.id == tid)
                    .is_some_and(is_system_start_failure_issue)
                {
                    return false;
                }
            }
            (r.needs_you() && waits(r, issues))
                || r.task.is_some_and(|tid| {
                    issues
                        .iter()
                        .find(|i| i.id == tid)
                        .is_some_and(is_actionable_failure)
                })
        })
        .collect();
    let copy = |row: &WorkRow| {
        let Some(issue) = row.task.and_then(|t| issues.iter().find(|i| i.id == t)) else {
            return false;
        };
        ask_of(issue, issues)
            .is_some_and(|ask| ask.id != issue.id && rows.iter().any(|r| r.task == Some(ask.id)))
    };
    let mut seen_tasks: BTreeSet<i64> = BTreeSet::new();
    let mut seen_content: BTreeSet<(bool, String, String)> = BTreeSet::new();
    let mut needs = NeedsCount::default();
    for row in rows.iter().filter(|r| !copy(r)) {
        if let Some(tid) = row.task
            && !seen_tasks.insert(tid.get())
        {
            continue;
        }
        let issue = row.task.and_then(|t| issues.iter().find(|i| i.id == t));
        let decide = row
            .waiting
            .as_ref()
            .and_then(|w| w.deadline.as_ref())
            .and_then(|d| d.decide_by.as_ref())
            .and_then(parse_api_day);
        let later = row.paused || decide.is_some_and(|d| (d - today).get_days() > 30);
        let who_norm =
            normalize_ask_text(issue.and_then(|i| i.agent.as_deref()).unwrap_or(&row.who));
        let text_norm = normalize_ask_text(
            issue
                .and_then(|i| {
                    i.action
                        .as_deref()
                        .or_else(|| i.decision.as_ref().map(|d| d.question.as_str()))
                })
                .or(row.action.as_deref())
                .or(row.ask.as_deref())
                .unwrap_or(&row.title),
        );
        if !text_norm.is_empty() && !seen_content.insert((later, who_norm, text_norm)) {
            continue;
        }
        if later {
            needs.later = needs.later.saturating_add(1);
        } else if row.kind == WorkKind::Thread {
            needs.sessions = needs.sessions.saturating_add(1);
        } else {
            needs.tasks = needs.tasks.saturating_add(1);
            if issue.is_some_and(|i| i.parent.is_some()) {
                needs.subtasks = needs.subtasks.saturating_add(1);
            }
        }
    }
    needs.approvals = u32::try_from(active_approvals.len()).unwrap_or(u32::MAX);
    needs.total = needs
        .tasks
        .saturating_add(needs.sessions)
        .saturating_add(needs.approvals);
    needs
}

/// Pure input representing an open task proposal awaiting owner review.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OpenProposalInput {
    /// Proposal identifier.
    pub id: i64,
    /// Headline of the proposed task or action.
    pub title: String,
    /// Optional supporting explanation.
    pub detail: Option<String>,
    /// Optional Space scope.
    pub space_id: Option<i64>,
    /// Optional origin room identifier.
    pub room_id: Option<i64>,
    /// Last update timestamp.
    pub updated_at: Timestamp,
}

/// Category of an item surfaced in the ranked "Needs You" summary.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NeedsKind {
    /// Waiting task ask or decision card.
    TaskAsk,
    /// Owner-actionable runner/host/agent failure.
    ActionableFailure,
    /// Open task whose due date has passed.
    OverdueTask,
    /// Open task currently blocked on a plan step or turn blocker.
    BlockedTask,
    /// Pending approval waiting on the owner.
    Approval,
    /// Standalone runner thread waiting on owner input.
    SessionAsk,
    /// Open task proposal awaiting acceptance or dismissal.
    Proposal,
}

/// One ranked entry in [`NeedsSummary`].
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NeedsEntry {
    /// Stable deduplication identifier (for example `"task:42"`, `"approval:7"`, `"proposal:3"`).
    pub item_id: String,
    /// Category of the attention item.
    pub kind: NeedsKind,
    /// Wire urgency tier (`now`, `soon`, `quiet`).
    pub urgency: ApiUrgencyTier,
    /// Short headline shown to the owner.
    pub title: String,
    /// Optional supporting detail text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    /// Optional Space scope.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub space_id: Option<i64>,
    /// Optional related room identifier.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub room_id: Option<i64>,
    /// Optional related task identifier.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub task_id: Option<i64>,
    /// Optional related approval identifier.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub approval_id: Option<i64>,
    /// Optional client deep-link route to resolve the item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub action_route: Option<String>,
    /// Canonical RFC 3339 millisecond update timestamp.
    pub updated_at: String,
    /// Optional `YYYY-MM-DD` decision or due date.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub decide_by: Option<String>,
    /// Whether this item is deferred to the Later section (paused or >30 days out).
    pub later: bool,
}

/// Grouped, ranked "Needs You" summary across waiting tasks, approvals, overdue/blocked tasks,
/// and open proposals.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NeedsSummary {
    /// Canonical top-level counts matching [`needs_count`].
    pub counts: NeedsCount,
    /// Items requiring immediate attention (`Now`).
    pub now: Vec<NeedsEntry>,
    /// Items to review soon (`Soon`).
    pub soon: Vec<NeedsEntry>,
    /// Lower-urgency items (`Quiet`).
    pub quiet: Vec<NeedsEntry>,
    /// Deferred items (paused or decide-by > 30 days away).
    pub later: Vec<NeedsEntry>,
    /// Count of open proposals included.
    pub proposals_count: u32,
    /// Count of overdue tasks surfaced in addition to active asks.
    pub overdue_count: u32,
    /// Count of blocked tasks surfaced in addition to active asks.
    pub blocked_count: u32,
}

fn urgency_rank(tier: &ApiUrgencyTier) -> u8 {
    match tier {
        ApiUrgencyTier::Now => 0,
        ApiUrgencyTier::Soon => 1,
        _ => 2,
    }
}

fn kind_rank(kind: NeedsKind) -> u8 {
    match kind {
        NeedsKind::Approval => 0,
        NeedsKind::ActionableFailure => 1,
        NeedsKind::TaskAsk => 2,
        NeedsKind::SessionAsk => 3,
        NeedsKind::OverdueTask => 4,
        NeedsKind::BlockedTask => 5,
        NeedsKind::Proposal => 6,
    }
}

fn plugin_urgency_word(tier: &ApiUrgencyTier) -> &'static str {
    match tier {
        ApiUrgencyTier::Now => "high",
        ApiUrgencyTier::Soon => "normal",
        _ => "low",
    }
}

fn sort_entries(entries: &mut [NeedsEntry]) {
    entries.sort_by(|a, b| {
        urgency_rank(&a.urgency)
            .cmp(&urgency_rank(&b.urgency))
            .then_with(|| a.decide_by.is_none().cmp(&b.decide_by.is_none()))
            .then_with(|| a.decide_by.cmp(&b.decide_by))
            .then_with(|| kind_rank(a.kind).cmp(&kind_rank(b.kind)))
            .then_with(|| b.updated_at.cmp(&a.updated_at))
            .then_with(|| a.item_id.cmp(&b.item_id))
    });
}

fn approval_urgency(approval: &Approval, now: Timestamp) -> ApiUrgencyTier {
    if let Some(ref existing) = approval.urgency {
        return existing.clone();
    }
    let kind = CoreActionKind::parse(approval.kind.as_str()).unwrap_or(CoreActionKind::Other);
    let created = parse_api_timestamp(&approval.created_at).unwrap_or(now);
    let expires = approval.expires_at.as_ref().and_then(parse_api_timestamp);
    let tier = effective_approval_urgency(kind, created, expires, approval.amount_cents, now);
    urgency_to_api(tier)
}

/// Computes a ranked and grouped [`NeedsSummary`] over waiting work rows, issues (including
/// overdue and blocked items), pending approvals, and open proposals.
#[must_use]
#[expect(
    clippy::too_many_lines,
    reason = "cohesive aggregation across approvals, asks, failures, overdue/blocked tasks, and proposals"
)]
pub fn rank_and_group(
    working: &[WorkRow],
    issues: &[Issue],
    approvals: &[Approval],
    proposals: &[OpenProposalInput],
    now: Timestamp,
    today: Date,
) -> NeedsSummary {
    let counts = needs_count(working, issues, approvals, today);
    let closed_tasks: BTreeSet<i64> = issues
        .iter()
        .filter(|i| matches!(i.status, TaskStatus::Done | TaskStatus::Canceled))
        .map(|i| i.id.get())
        .collect();
    let (active_approvals, approval_tasks) = active_owner_approvals(approvals, &closed_tasks);

    let mut entries: Vec<NeedsEntry> = Vec::new();
    let mut covered_tasks: BTreeSet<i64> = BTreeSet::new();
    let now_str = timestamp_to_api(now).as_str().to_owned();

    // 1. Pending owner approvals.
    for approval in active_approvals {
        let linked_issue = approval
            .task
            .and_then(|tid| issues.iter().find(|i| i.id == tid));
        if let Some(tid) = approval.task {
            covered_tasks.insert(tid.get());
        }
        let room_id = linked_issue
            .and_then(|i| i.thread_room.or(i.channel_id))
            .map(opensecond_api::ids::RoomId::get);
        let space_id = linked_issue.and_then(|i| i.space_id);
        let urgency = approval_urgency(approval, now);
        entries.push(NeedsEntry {
            item_id: format!("approval:{}", approval.id.get()),
            kind: NeedsKind::Approval,
            urgency,
            title: approval.summary.clone(),
            detail: Some(format!(
                "{} · {}",
                approval
                    .agent_name
                    .as_deref()
                    .unwrap_or(approval.agent.as_str()),
                approval.target
            )),
            space_id,
            room_id,
            task_id: approval.task.map(opensecond_api::ids::TaskId::get),
            approval_id: Some(approval.id.get()),
            action_route: Some(format!("/approvals/{}", approval.id.get())),
            updated_at: approval.created_at.as_str().to_owned(),
            decide_by: approval
                .expires_at
                .as_ref()
                .and_then(|ts| ts.as_str().get(..10).map(str::to_owned)),
            later: false,
        });
    }

    // 2. Waiting work rows (task asks, actionable failures, standalone thread asks).
    let rows: Vec<&WorkRow> = working
        .iter()
        .filter(|r| {
            if let Some(tid) = r.task {
                if closed_tasks.contains(&tid.get()) || approval_tasks.contains(&tid.get()) {
                    return false;
                }
                if issues
                    .iter()
                    .find(|i| i.id == tid)
                    .is_some_and(is_system_start_failure_issue)
                {
                    return false;
                }
            }
            (r.needs_you() && waits(r, issues))
                || r.task.is_some_and(|tid| {
                    issues
                        .iter()
                        .find(|i| i.id == tid)
                        .is_some_and(is_actionable_failure)
                })
        })
        .collect();
    let is_proxy_copy = |row: &WorkRow| {
        let Some(issue) = row.task.and_then(|t| issues.iter().find(|i| i.id == t)) else {
            return false;
        };
        ask_of(issue, issues)
            .is_some_and(|ask| ask.id != issue.id && rows.iter().any(|r| r.task == Some(ask.id)))
    };
    let mut seen_content: BTreeSet<(bool, String, String)> = BTreeSet::new();
    for row in rows.iter().filter(|r| !is_proxy_copy(r)) {
        if let Some(tid) = row.task
            && !covered_tasks.insert(tid.get())
        {
            continue;
        }
        let issue = row.task.and_then(|t| issues.iter().find(|i| i.id == t));
        let decide_date = row
            .waiting
            .as_ref()
            .and_then(|w| w.deadline.as_ref())
            .and_then(|d| d.decide_by.as_ref())
            .and_then(parse_api_day);
        let later = row.paused || decide_date.is_some_and(|d| (d - today).get_days() > 30);
        let who_norm =
            normalize_ask_text(issue.and_then(|i| i.agent.as_deref()).unwrap_or(&row.who));
        let text_norm = normalize_ask_text(
            issue
                .and_then(|i| {
                    i.action
                        .as_deref()
                        .or_else(|| i.decision.as_ref().map(|d| d.question.as_str()))
                })
                .or(row.action.as_deref())
                .or(row.ask.as_deref())
                .unwrap_or(&row.title),
        );
        if !text_norm.is_empty() && !seen_content.insert((later, who_norm, text_norm)) {
            continue;
        }

        let failure = issue.is_some_and(is_actionable_failure) && !row.needs_you();
        let kind = if row.kind == WorkKind::Thread {
            NeedsKind::SessionAsk
        } else if failure {
            NeedsKind::ActionableFailure
        } else {
            NeedsKind::TaskAsk
        };
        let urgency = if failure {
            ApiUrgencyTier::Now
        } else {
            row.waiting
                .as_ref()
                .and_then(|w| w.urgency.clone())
                .unwrap_or(ApiUrgencyTier::Soon)
        };
        let room_id = issue
            .and_then(|i| i.thread_room.or(i.channel_id))
            .map(opensecond_api::ids::RoomId::get);
        let action_route = if let Some(tid) = row.task {
            Some(format!("/tasks/{}", tid.get()))
        } else {
            row.thread.as_ref().map(|th| format!("/threads/{th}"))
        };
        let detail = row
            .action
            .clone()
            .or_else(|| row.ask.clone())
            .or_else(|| row.line.clone());

        entries.push(NeedsEntry {
            item_id: row.id.as_str().to_owned(),
            kind,
            urgency,
            title: row.title.clone(),
            detail,
            space_id: issue.and_then(|i| i.space_id),
            room_id,
            task_id: row.task.map(opensecond_api::ids::TaskId::get),
            approval_id: None,
            action_route,
            updated_at: row
                .at
                .as_ref()
                .map_or_else(|| now_str.clone(), |t| t.as_str().to_owned()),
            decide_by: decide_date.map(|d| d.to_string()),
            later,
        });
    }

    // 3. Overdue and blocked open tasks not already covered by an approval or ask.
    let mut overdue_count = 0u32;
    let mut blocked_count = 0u32;
    for issue in issues {
        if !issue.is_open() || issue.is_finding() || covered_tasks.contains(&issue.id.get()) {
            continue;
        }
        let due_date = issue
            .due
            .as_ref()
            .and_then(parse_api_day)
            .or_else(|| issue.deadline.as_ref().and_then(parse_api_day));
        let overdue = due_date.is_some_and(|d| d < today);
        let blocked = state_of(issue) == TaskState::Blocked;
        if !overdue && !blocked {
            continue;
        }
        covered_tasks.insert(issue.id.get());
        let (kind, urgency, detail) = if overdue {
            overdue_count = overdue_count.saturating_add(1);
            let tier = if issue.hard || issue.hard_deadline || issue.priority == 1 {
                CoreUrgencyTier::Now
            } else {
                CoreUrgencyTier::Soon
            };
            let days_late = due_date.map_or(0, |d| (today - d).get_days());
            (
                NeedsKind::OverdueTask,
                urgency_to_api(tier),
                Some(format!("Overdue by {days_late}d")),
            )
        } else {
            blocked_count = blocked_count.saturating_add(1);
            let blocker_reason = issue
                .plan
                .as_ref()
                .and_then(|p| p.blocker.clone())
                .or_else(|| issue.live.as_ref().and_then(|l| l.waiting_on.clone()))
                .unwrap_or_else(|| "Blocked".to_owned());
            (
                NeedsKind::BlockedTask,
                ApiUrgencyTier::Soon,
                Some(blocker_reason),
            )
        };
        entries.push(NeedsEntry {
            item_id: format!("task:{}", issue.id.get()),
            kind,
            urgency,
            title: issue.title.clone(),
            detail,
            space_id: issue.space_id,
            room_id: issue
                .thread_room
                .or(issue.channel_id)
                .map(opensecond_api::ids::RoomId::get),
            task_id: Some(issue.id.get()),
            approval_id: None,
            action_route: Some(format!("/tasks/{}", issue.id.get())),
            updated_at: issue.updated.as_str().to_owned(),
            decide_by: due_date.map(|d| d.to_string()),
            later: false,
        });
    }

    // 4. Open proposals awaiting review.
    let mut seen_proposals: BTreeSet<i64> = BTreeSet::new();
    let mut proposals_count = 0u32;
    for proposal in proposals {
        if !seen_proposals.insert(proposal.id) {
            continue;
        }
        proposals_count = proposals_count.saturating_add(1);
        entries.push(NeedsEntry {
            item_id: format!("proposal:{}", proposal.id),
            kind: NeedsKind::Proposal,
            urgency: ApiUrgencyTier::Quiet,
            title: proposal.title.clone(),
            detail: proposal.detail.clone(),
            space_id: proposal.space_id,
            room_id: proposal.room_id,
            task_id: None,
            approval_id: None,
            action_route: proposal
                .room_id
                .map(|r| format!("/rooms/{r}?proposal={}", proposal.id)),
            updated_at: timestamp_to_api(proposal.updated_at).as_str().to_owned(),
            decide_by: None,
            later: false,
        });
    }

    let mut summary = NeedsSummary {
        counts,
        proposals_count,
        overdue_count,
        blocked_count,
        ..NeedsSummary::default()
    };
    for entry in entries {
        if entry.later {
            summary.later.push(entry);
        } else {
            match entry.urgency {
                ApiUrgencyTier::Now => summary.now.push(entry),
                ApiUrgencyTier::Soon => summary.soon.push(entry),
                _ => summary.quiet.push(entry),
            }
        }
    }
    sort_entries(&mut summary.now);
    sort_entries(&mut summary.soon);
    sort_entries(&mut summary.quiet);
    sort_entries(&mut summary.later);
    summary
}

/// Converts a grouped [`NeedsSummary`] into cross-plugin [`NeedsYouItem`] socket items
/// (`now` -> `soon` -> `quiet`), optionally scoped to `space_filter`.
#[must_use]
pub fn to_plugin_needs_you_items(
    summary: &NeedsSummary,
    space_filter: Option<SpaceId>,
) -> Vec<NeedsYouItem> {
    summary
        .now
        .iter()
        .chain(summary.soon.iter())
        .chain(summary.quiet.iter())
        .filter(|entry| space_filter.is_none_or(|space| entry.space_id == Some(space.get())))
        .map(|entry| NeedsYouItem {
            plugin_id: TASKS_PLUGIN_ID.to_owned(),
            item_id: entry.item_id.clone(),
            space_id: entry.space_id.map(SpaceId::new),
            room_id: entry.room_id.map(RoomId::new),
            title: entry.title.clone(),
            detail: entry.detail.clone(),
            urgency: plugin_urgency_word(&entry.urgency).to_owned(),
            action_route: entry.action_route.clone(),
            updated_at: entry.updated_at.clone(),
        })
        .collect()
}

/// Convenience helper computing [`NeedsYouItem`] items directly from raw inputs.
#[must_use]
pub fn needs_you_items(
    working: &[WorkRow],
    issues: &[Issue],
    approvals: &[Approval],
    proposals: &[OpenProposalInput],
    space_filter: Option<SpaceId>,
    now: Timestamp,
    today: Date,
) -> Vec<NeedsYouItem> {
    let summary = rank_and_group(working, issues, approvals, proposals, now, today);
    to_plugin_needs_you_items(&summary, space_filter)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(id: &str, kind: &str, task: Option<i64>, extra: &serde_json::Value) -> WorkRow {
        let mut row = serde_json::json!({
            "id": id, "kind": kind, "task": task, "machine": null, "thread": null,
            "title": "Work", "pid": null, "who": "assistant", "state": "waiting",
            "progress": null, "line": null, "at": null, "eta": null, "ask": "Pick one",
            "last": null, "action": null, "options": null, "draft": false,
            "need": "choose", "asked": null, "checked": null
        });
        if let (Some(row), Some(extra)) = (row.as_object_mut(), extra.as_object()) {
            row.extend(extra.clone());
        }
        serde_json::from_value(row).unwrap()
    }

    fn issue(id: i64, extra: &serde_json::Value) -> Issue {
        let mut task = serde_json::json!({
            "id": id, "key": format!("T-{id}"), "title": format!("Task {id}"), "owner": "assistant",
            "status": "waiting", "goal": null, "project": null, "pid": null, "priority": 0,
            "due": null, "today": false, "decision": { "question": "Which?", "options": [] },
            "action": null, "updated": "2026-11-28T10:00:00Z", "doneAt": null
        });
        if let (Some(task), Some(extra)) = (task.as_object_mut(), extra.as_object()) {
            task.extend(extra.clone());
        }
        serde_json::from_value(task).unwrap()
    }

    #[test]
    fn asks_sessions_and_approvals_add_up_and_later_is_separated() {
        let today: Date = "2026-11-28".parse().unwrap();
        let issues = [
            issue(1, &serde_json::json!({})),
            issue(2, &serde_json::json!({})),
            issue(
                3,
                &serde_json::json!({ "decision": null, "action": "One yes on T-1, then go" }),
            ),
        ];
        let working = [
            row("t1", "task", Some(1), &serde_json::json!({})),
            row(
                "t2",
                "task",
                Some(2),
                &serde_json::json!({ "decideBy": "2027-03-01", "hardBy": false }),
            ),
            row("t3", "task", Some(3), &serde_json::json!({})),
            row("s1", "thread", None, &serde_json::json!({})),
            row("s2", "thread", None, &serde_json::json!({ "paused": true })),
            row(
                "r",
                "thread",
                None,
                &serde_json::json!({ "state": "running" }),
            ),
        ];
        let approval: Approval = serde_json::from_value(serde_json::json!({
            "id": 1, "agent": "a", "kind": "send", "target": "a chat", "summary": "Send it",
            "payloadHash": "h", "approver": "owner", "waitsOnOwner": true, "state": "pending",
            "createdAt": "2026-11-28T09:00:00Z"
        }))
        .unwrap();
        let needs = needs_count(&working, &issues, &[approval], today);
        assert_eq!(
            needs,
            NeedsCount {
                total: 3,
                tasks: 1,
                subtasks: 0,
                sessions: 1,
                approvals: 1,
                later: 2
            }
        );
    }

    #[test]
    fn ranks_groups_and_emits_plugin_needs_you_items() {
        let now: Timestamp = "2026-11-28T12:00:00Z".parse().unwrap();
        let today: Date = "2026-11-28".parse().unwrap();
        let issues = vec![
            issue(
                1,
                &serde_json::json!({
                    "spaceId": 2,
                    "threadRoom": 20,
                    "title": "Overdue migration",
                    "status": "todo",
                    "due": "2026-11-25",
                    "hard": true,
                    "decision": null
                }),
            ),
            issue(
                2,
                &serde_json::json!({
                    "spaceId": 2,
                    "threadRoom": 21,
                    "title": "Blocked release",
                    "status": "working",
                    "decision": null,
                    "plan": { "done": 1, "total": 2, "blocker": "Needs API key" }
                }),
            ),
            issue(
                3,
                &serde_json::json!({
                    "spaceId": 1,
                    "title": "Deploy prod",
                    "status": "waiting"
                }),
            ),
        ];
        let approval: Approval = serde_json::from_value(serde_json::json!({
            "id": 9, "agent": "lead", "kind": "deploy", "target": "prod",
            "summary": "Deploy v2", "payloadHash": "h", "approver": "owner",
            "waitsOnOwner": true, "state": "pending", "task": 3,
            "createdAt": "2026-11-28T11:00:00Z"
        }))
        .unwrap();
        let proposals = vec![OpenProposalInput {
            id: 77,
            title: "Track mobile crash".to_owned(),
            detail: Some("Suggested from #ops".to_owned()),
            space_id: Some(2),
            room_id: Some(30),
            updated_at: now,
        }];

        let summary = rank_and_group(&[], &issues, &[approval], &proposals, now, today);
        assert_eq!(summary.now.len(), 2);
        assert_eq!(summary.now[0].kind, NeedsKind::OverdueTask);
        assert_eq!(summary.now[1].kind, NeedsKind::Approval);
        assert_eq!(summary.soon.len(), 1);
        assert_eq!(summary.soon[0].kind, NeedsKind::BlockedTask);
        assert_eq!(summary.quiet.len(), 1);
        assert_eq!(summary.quiet[0].kind, NeedsKind::Proposal);
        assert_eq!(summary.overdue_count, 1);
        assert_eq!(summary.blocked_count, 1);
        assert_eq!(summary.proposals_count, 1);

        let space2_items = to_plugin_needs_you_items(&summary, Some(SpaceId::new(2)));
        assert_eq!(space2_items.len(), 3);
        assert_eq!(space2_items[0].plugin_id, TASKS_PLUGIN_ID);
        assert_eq!(space2_items[0].urgency, "high");
        assert_eq!(space2_items[1].urgency, "normal");
        assert_eq!(space2_items[2].urgency, "low");
    }
}
