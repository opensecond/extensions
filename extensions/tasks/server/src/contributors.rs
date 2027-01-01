//! Cross-plugin [`StateContributor`] and [`NeedsYouContributor`] implementations for
//! `opensecond-plugin-tasks`.
//!
//! Both contributors wrap an `Arc<OnceLock<TasksStore>>` bound during plugin initialization and
//! fail open to empty snapshots when unbound or when a storage read fails.

use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use jiff::civil::Date;
use jiff::tz::TimeZone;
use opensecond_api::chat::{ChatMessage, MessageBlock};
use opensecond_api::ids::{AreaId, GoalId, ProjectId, RoomId as ApiRoomId, TaskId as ApiTaskId};
use opensecond_api::task_plan::{CurrentStep, PlanSummary, StepState};
use opensecond_api::tasks::{Decision, Issue, Landed, TaskSize, TaskStatus};
use opensecond_api::time::Day;
use opensecond_core::SpaceId;
use opensecond_plugin_sdk::{
    MessageBlockDecorator, NeedsYouContributor, NeedsYouItem, PluginError, StateContributor,
};
use serde_json::{Value, json};

use crate::TASKS_PLUGIN_ID;
use crate::domain::filter::state_of;
use crate::domain::needs::{OpenProposalInput, needs_you_items};
use crate::domain::timestamp_to_api;
use crate::domain::working::working_at;
use crate::host::TasksSummary;
use crate::store::TasksStore;
use crate::store::plan::PlanStepRow;
use crate::store::proposals::ProposalRow;
use crate::store::tasks::{ThreadWorkFilter, ThreadWorkRow};

/// Publishes the Tasks plugin's live state slice (`summary`, `tasks`, `projects`, `goals`,
/// `savedViews`, `openProposals`) into aggregated kernel state snapshots.
#[derive(Clone, Debug, Default)]
pub struct TasksStateContributor {
    store: Arc<OnceLock<TasksStore>>,
}

impl TasksStateContributor {
    /// Creates an unbound [`TasksStateContributor`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Creates a [`TasksStateContributor`] pre-bound to `store`.
    #[must_use]
    pub fn with_store(store: TasksStore) -> Self {
        let contributor = Self::new();
        contributor.bind_store(store);
        contributor
    }

    /// Binds the backing [`TasksStore`].
    pub fn bind_store(&self, store: TasksStore) {
        drop(self.store.set(store));
    }
}

impl StateContributor for TasksStateContributor {
    fn plugin_id(&self) -> &'static str {
        TASKS_PLUGIN_ID
    }

    fn state_slice(&self) -> BoxFuture<'_, Value> {
        Box::pin(async move {
            let Some(store) = self.store.get() else {
                return empty_state_slice();
            };

            let summary = match store.summary_counts().await {
                Ok(counts) => counts,
                Err(err) => {
                    tracing::warn!(%err, "failed to load tasks summary for state slice");
                    TasksSummary::default()
                }
            };
            let tasks = match store
                .list_thread_work(&ThreadWorkFilter {
                    include_done: true,
                    ..ThreadWorkFilter::default()
                })
                .await
            {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load tasks for state slice");
                    Vec::new()
                }
            };
            let projects = match store.list_projects(None).await {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load projects for state slice");
                    Vec::new()
                }
            };
            let goals = match store.list_goals(None, None).await {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load goals for state slice");
                    Vec::new()
                }
            };
            let saved_views = match store.list_saved_views().await {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load saved views for state slice");
                    Vec::new()
                }
            };
            let open_proposals = match store.list_open().await {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load open proposals for state slice");
                    Vec::new()
                }
            };

            json!({
                "summary": summary,
                "tasks": tasks,
                "projects": projects,
                "goals": goals,
                "savedViews": saved_views,
                "openProposals": open_proposals,
            })
        })
    }
}

/// Contributes owner-actionable "Needs You" items from `TasksStore` (waiting tasks/asks,
/// overdue tasks, blocked tasks, and open proposals), optionally scoped to a single Space.
#[derive(Clone, Debug, Default)]
pub struct TasksNeedsYouContributor {
    store: Arc<OnceLock<TasksStore>>,
}

impl TasksNeedsYouContributor {
    /// Creates an unbound [`TasksNeedsYouContributor`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Creates a [`TasksNeedsYouContributor`] pre-bound to `store`.
    #[must_use]
    pub fn with_store(store: TasksStore) -> Self {
        let contributor = Self::new();
        contributor.bind_store(store);
        contributor
    }

    /// Binds the backing [`TasksStore`].
    pub fn bind_store(&self, store: TasksStore) {
        drop(self.store.set(store));
    }

    /// Computes ranked [`NeedsYouItem`] entries at explicit `now` and `today`.
    pub fn items_at(
        &self,
        space_id: Option<SpaceId>,
        now: Timestamp,
        today: Date,
    ) -> BoxFuture<'_, Vec<NeedsYouItem>> {
        Box::pin(async move {
            let Some(store) = self.store.get() else {
                return Vec::new();
            };

            let open_tasks = match store
                .list_thread_work(&ThreadWorkFilter {
                    space_id: space_id.map(SpaceId::get),
                    status: None,
                    work_kind: None,
                    include_done: false,
                })
                .await
            {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load open tasks for needs-you contributor");
                    return Vec::new();
                }
            };

            let mut issues = Vec::with_capacity(open_tasks.len());
            for row in &open_tasks {
                let plan_steps = match store.list_plan_steps(row.room_id).await {
                    Ok(steps) => steps,
                    Err(err) => {
                        tracing::warn!(
                            room_id = row.room_id,
                            %err,
                            "failed to load plan steps for needs-you contributor"
                        );
                        Vec::new()
                    }
                };
                issues.push(thread_work_to_issue(row, &plan_steps, now));
            }

            let open_proposals = match store.list_open().await {
                Ok(rows) => rows
                    .iter()
                    .map(|row| proposal_row_to_input(row, now))
                    .collect::<Vec<_>>(),
                Err(err) => {
                    tracing::warn!(
                        %err,
                        "failed to load open proposals for needs-you contributor"
                    );
                    Vec::new()
                }
            };

            let working = working_at(&issues, &[], now, today);
            needs_you_items(
                &working,
                &issues,
                &[],
                &open_proposals,
                space_id,
                now,
                today,
            )
        })
    }
}

impl NeedsYouContributor for TasksNeedsYouContributor {
    fn items(&self, space_id: Option<SpaceId>) -> BoxFuture<'_, Vec<NeedsYouItem>> {
        let now = Timestamp::now();
        let today = now.to_zoned_datetime(TimeZone::UTC).date();
        self.items_at(space_id, now, today)
    }
}

fn empty_state_slice() -> Value {
    json!({
        "summary": TasksSummary::default(),
        "tasks": [],
        "projects": [],
        "goals": [],
        "savedViews": [],
        "openProposals": [],
    })
}

fn ms_to_timestamp(ms: i64) -> Option<Timestamp> {
    (ms > 0)
        .then(|| Timestamp::from_millisecond(ms).ok())
        .flatten()
}

fn build_plan_summary(row: &ThreadWorkRow, plan_steps: &[PlanStepRow]) -> Option<PlanSummary> {
    let explicit_blocked = row.status == "blocked" || row.work_status.as_deref() == Some("blocked");

    if plan_steps.is_empty() && !explicit_blocked {
        return None;
    }

    let total = u32::try_from(plan_steps.iter().filter(|s| s.state != "skipped").count())
        .unwrap_or(u32::MAX);
    let done =
        u32::try_from(plan_steps.iter().filter(|s| s.state == "done").count()).unwrap_or(u32::MAX);

    let step_blocker = plan_steps.iter().find(|s| s.state == "blocked").map(|s| {
        s.blocked_reason
            .clone()
            .or_else(|| s.note.clone())
            .unwrap_or_else(|| s.title.clone())
    });
    let blocker = step_blocker.or_else(|| {
        explicit_blocked.then(|| {
            row.last_note
                .clone()
                .unwrap_or_else(|| "Blocked".to_owned())
        })
    });

    let current = plan_steps
        .iter()
        .find(|s| s.state == "doing")
        .or_else(|| plan_steps.iter().find(|s| s.state == "blocked"))
        .or_else(|| plan_steps.iter().find(|s| s.state == "todo"))
        .map(|s| CurrentStep {
            id: u32::try_from(s.step).unwrap_or(0),
            title: s.title.clone(),
            state: StepState::from(s.state.as_str()),
        });

    Some(PlanSummary {
        done,
        total,
        current,
        blocker,
        eta: row.eta.clone(),
        updated: row
            .plan_updated
            .and_then(ms_to_timestamp)
            .map(timestamp_to_api),
        unplanned_turn: None,
    })
}

fn thread_work_to_issue(row: &ThreadWorkRow, plan_steps: &[PlanStepRow], now: Timestamp) -> Issue {
    let has_ask = row
        .action
        .as_deref()
        .is_some_and(|text| !text.trim().is_empty());
    let status = match row.status.as_str() {
        "done" => TaskStatus::Done,
        "canceled" | "cancelled" => TaskStatus::Canceled,
        "waiting" => TaskStatus::Waiting,
        _ if has_ask => TaskStatus::Waiting,
        "working" => TaskStatus::Working,
        _ => TaskStatus::Todo,
    };
    let decision = row
        .decision
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Decision>(raw).ok());
    let updated_ts = ms_to_timestamp(row.updated).unwrap_or(now);
    let plan = build_plan_summary(row, plan_steps);

    let mut issue = Issue {
        id: ApiTaskId::new(row.task_id),
        key: format!("T-{}", row.task_id),
        title: row.title.clone(),
        owner: row.owner.clone(),
        status,
        goal: row.goal.map(GoalId::new),
        project: row.project.clone(),
        pid: row.pid.map(ProjectId::new),
        priority: row.priority,
        due: row.due.as_ref().map(|d| Day::new(d.clone())),
        today: row.today,
        decide_by: row.decide_by.as_ref().map(|d| Day::new(d.clone())),
        decision,
        action: row.action.clone(),
        updated: timestamp_to_api(updated_ts),
        done_at: row.done_at.and_then(ms_to_timestamp).map(timestamp_to_api),
        parent: None,
        artifacts: Vec::new(),
        deadline: row.due.as_ref().map(|d| Day::new(d.clone())),
        hard_deadline: row.hard,
        score: 0.0,
        parked_until: row.parked_until.clone(),
        created: ms_to_timestamp(row.created).map(timestamp_to_api),
        last: row.last_note.clone(),
        tracked: row.tracked,
        body: row.body.clone(),
        hard: row.hard,
        size: row.size.as_deref().map(TaskSize::from),
        progress: row.progress.and_then(|v| u32::try_from(v).ok()),
        total: row.total.and_then(|v| u32::try_from(v).ok()),
        unit: row.count_unit.clone().or_else(|| row.unit.clone()),
        sub: None,
        eta: row.eta.clone(),
        ultra: row.ultra,
        model: row.model.clone(),
        agents: None,
        live: None,
        kind: row.kind.clone(),
        landed: row.landed.as_deref().map(Landed::from),
        fixed_by: None,
        area: row.area.map(AreaId::new),
        requested: None,
        requested_by: None,
        send: None,
        plan,
        section: None,
        thread_room: Some(ApiRoomId::new(row.room_id)),
        agent: None,
        assignee_agent_id: row.assignee_agent_id.clone(),
        space_id: Some(row.space_id),
        channel_id: row.origin_room.map(ApiRoomId::new),
    };
    issue.section = Some(state_of(&issue));
    issue
}

fn proposal_row_to_input(row: &ProposalRow, now: Timestamp) -> OpenProposalInput {
    let parsed = serde_json::from_str::<Value>(&row.body).ok();
    let get_str = |keys: &[&str]| -> Option<String> {
        let obj = parsed.as_ref()?.as_object()?;
        for key in keys {
            if let Some(s) = obj.get(*key).and_then(Value::as_str)
                && !s.trim().is_empty()
            {
                return Some(s.to_owned());
            }
        }
        None
    };
    let get_i64 = |keys: &[&str]| -> Option<i64> {
        let obj = parsed.as_ref()?.as_object()?;
        for key in keys {
            if let Some(n) = obj.get(*key).and_then(Value::as_i64) {
                return Some(n);
            }
        }
        None
    };

    let title = get_str(&["title", "summary"]).unwrap_or_else(|| format!("Proposal #{}", row.id));
    let detail = get_str(&["detail", "description", "reason"]);
    let space_id = get_i64(&["spaceId", "space_id"]);
    let room_id = get_i64(&["roomId", "room_id"]);
    let updated_at = get_str(&["updatedAt", "updated_at"])
        .and_then(|s| s.parse::<Timestamp>().ok())
        .or_else(|| get_i64(&["updatedAtMs", "updated_at_ms"]).and_then(ms_to_timestamp))
        .unwrap_or(now);

    OpenProposalInput {
        id: row.id,
        title,
        detail,
        space_id,
        room_id,
        updated_at,
    }
}

/// Hydrates task-domain [`MessageBlock`]s (such as `Decision` cards and message-attached
/// proposals) from [`TasksStore`] before chat history or live messages are returned.
#[derive(Clone, Debug, Default)]
pub struct TasksMessageBlockDecorator {
    store: Arc<OnceLock<TasksStore>>,
}

impl TasksMessageBlockDecorator {
    /// Creates an unbound [`TasksMessageBlockDecorator`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Creates a [`TasksMessageBlockDecorator`] pre-bound to `store`.
    #[must_use]
    pub fn with_store(store: TasksStore) -> Self {
        let decorator = Self::new();
        decorator.bind_store(store);
        decorator
    }

    /// Binds the backing [`TasksStore`].
    pub fn bind_store(&self, store: TasksStore) {
        drop(self.store.set(store));
    }
}

impl MessageBlockDecorator for TasksMessageBlockDecorator {
    fn plugin_id(&self) -> &'static str {
        TASKS_PLUGIN_ID
    }

    fn decorate<'a>(
        &'a self,
        lines: &'a mut [ChatMessage],
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            let Some(store) = self.store.get() else {
                return Ok(());
            };
            if lines.is_empty() {
                return Ok(());
            }

            // 1. Hydrate live Decision blocks with the latest task ask state from plugin_tasks_thread_work.
            let mut task_ids: Vec<i64> = Vec::new();
            for line in lines.iter() {
                for block in &line.blocks {
                    if let MessageBlock::Decision(dec) = block
                        && let Some(tid) = dec.task_id
                        && !task_ids.contains(&tid.get())
                    {
                        task_ids.push(tid.get());
                    }
                }
            }
            if !task_ids.is_empty() {
                let mut rows_by_task = std::collections::BTreeMap::new();
                for tid in task_ids {
                    if let Ok(Some(row)) = store.get_by_task_id(tid).await {
                        rows_by_task.insert(tid, row);
                    }
                }
                for line in lines.iter_mut() {
                    for block in &mut line.blocks {
                        if let MessageBlock::Decision(dec) = block
                            && let Some(tid) = dec.task_id
                            && let Some(row) = rows_by_task.get(&tid.get())
                            && let Some(raw_decision) = row.decision.as_deref()
                            && let Ok(live) = serde_json::from_str::<Decision>(raw_decision)
                        {
                            dec.question = live.question;
                            dec.options = live.options;
                            if live.choices.is_some() {
                                dec.choices = live.choices;
                            }
                            if live.notes.is_some() {
                                dec.notes = live.notes;
                            }
                            if live.brief.is_some() {
                                dec.brief = live.brief;
                            }
                            if live.recommend.is_some() {
                                dec.recommend = live.recommend;
                            }
                        }
                    }
                }
            }

            // 2. Attach persisted proposals for these message IDs when not already populated.
            let msg_ids: Vec<i64> = lines.iter().map(|m| m.id.get()).collect();
            if !msg_ids.is_empty()
                && let Ok(proposals) = store.list_for_messages(&msg_ids).await
                && !proposals.is_empty()
            {
                let mut by_msg: std::collections::BTreeMap<
                    i64,
                    Vec<opensecond_api::proposals::TaskProposal>,
                > = std::collections::BTreeMap::new();
                for row in proposals {
                    if let Ok(mut proposal) =
                        serde_json::from_str::<opensecond_api::proposals::TaskProposal>(&row.body)
                    {
                        proposal.id = opensecond_api::ids::ProposalId::new(row.id);
                        by_msg.entry(row.message_id).or_default().push(proposal);
                    }
                }
                for line in lines.iter_mut() {
                    if line.proposals.is_empty()
                        && let Some(attached) = by_msg.remove(&line.id.get())
                    {
                        line.proposals = attached;
                    }
                }
            }

            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::plan::NewPlanStep;
    use crate::store::scopes::{NewGoal, NewProject, NewSavedView};
    use crate::store::tasks::NewThreadWork;
    use crate::store::test_sqlite::test_store;

    fn parse_ts(raw: &str) -> Result<Timestamp, PluginError> {
        raw.parse::<Timestamp>()
            .map_err(|err| PluginError::Internal(format!("invalid timestamp: {err}")))
    }

    fn parse_date(raw: &str) -> Result<Date, PluginError> {
        raw.parse::<Date>()
            .map_err(|err| PluginError::Internal(format!("invalid date: {err}")))
    }

    #[tokio::test]
    async fn state_contributor_returns_empty_when_unbound_and_full_snapshot_when_bound()
    -> Result<(), PluginError> {
        let contributor = TasksStateContributor::new();
        assert_eq!(contributor.plugin_id(), TASKS_PLUGIN_ID);

        let unbound = contributor.state_slice().await;
        assert_eq!(unbound["summary"]["activeCount"], 0);
        assert_eq!(unbound["tasks"].as_array().map(Vec::len), Some(0));
        assert_eq!(unbound["projects"].as_array().map(Vec::len), Some(0));
        assert_eq!(unbound["goals"].as_array().map(Vec::len), Some(0));
        assert_eq!(unbound["savedViews"].as_array().map(Vec::len), Some(0));
        assert_eq!(unbound["openProposals"].as_array().map(Vec::len), Some(0));

        let store = test_store().await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 101,
                space_id: 1,
                title: "Build contributors".to_owned(),
                status: "working".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;
        store
            .create_project(&NewProject {
                name: "Tasks Plugin".to_owned(),
                created: 100,
                updated: 100,
                ..NewProject::default()
            })
            .await?;
        store
            .create_goal(&NewGoal {
                space_id: Some(1),
                title: "Ship phase 1".to_owned(),
                status: "active".to_owned(),
                created_at_ms: 100,
                updated_at_ms: 100,
                ..NewGoal::default()
            })
            .await?;
        store
            .create_saved_view(&NewSavedView {
                name: "Today".to_owned(),
                filter: "today:true".to_owned(),
                pinned: true,
                created: 100,
                updated: 100,
                ..NewSavedView::default()
            })
            .await?;
        store
            .create_proposal(501, r#"{"state":"proposed","title":"Add caching"}"#)
            .await?;
        store
            .create_proposal(502, r#"{"state":"accepted","title":"Already merged"}"#)
            .await?;

        contributor.bind_store(store);
        let slice = contributor.state_slice().await;
        assert_eq!(slice["summary"]["activeCount"], 1);
        assert_eq!(slice["summary"]["goalsCount"], 1);
        assert_eq!(slice["summary"]["openProposalsCount"], 1);
        assert_eq!(slice["tasks"].as_array().map(Vec::len), Some(1));
        assert_eq!(slice["projects"].as_array().map(Vec::len), Some(1));
        assert_eq!(slice["goals"].as_array().map(Vec::len), Some(1));
        assert_eq!(slice["savedViews"].as_array().map(Vec::len), Some(1));
        assert_eq!(slice["openProposals"].as_array().map(Vec::len), Some(1));
        Ok(())
    }

    async fn seed_needs_you_fixture(store: &TasksStore, now_ms: i64) -> Result<(), PluginError> {
        let waiting = store
            .create_thread_work(&NewThreadWork {
                room_id: 201,
                space_id: 1,
                title: "Approve release notes".to_owned(),
                status: "todo".to_owned(),
                updated: now_ms,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .set_ask(
                waiting.room_id,
                "Approve publishing v1.0?",
                Some("2027-01-11"),
                now_ms,
                now_ms,
            )
            .await?;

        store
            .create_thread_work(&NewThreadWork {
                room_id: 202,
                space_id: 1,
                title: "Rotate TLS cert".to_owned(),
                status: "todo".to_owned(),
                due: Some("2027-01-08".to_owned()),
                hard: true,
                priority: 1,
                updated: now_ms,
                ..NewThreadWork::default()
            })
            .await?;

        let blocked = store
            .create_thread_work(&NewThreadWork {
                room_id: 203,
                space_id: 1,
                title: "Migrate billing webhook".to_owned(),
                status: "working".to_owned(),
                updated: now_ms,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .replace_plan(
                blocked.room_id,
                blocked.task_id,
                &[NewPlanStep {
                    step: 1,
                    title: "Configure webhook secret".to_owned(),
                    state: "blocked".to_owned(),
                    blocked_reason: Some("Waiting for Stripe key".to_owned()),
                    ..NewPlanStep::default()
                }],
                now_ms,
            )
            .await?;

        let other_space = store
            .create_thread_work(&NewThreadWork {
                room_id: 204,
                space_id: 2,
                title: "Space 2 ask".to_owned(),
                status: "todo".to_owned(),
                updated: now_ms,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .set_ask(other_space.room_id, "Confirm budget?", None, now_ms, now_ms)
            .await?;

        store
            .create_thread_work(&NewThreadWork {
                room_id: 205,
                space_id: 1,
                title: "Completed cleanup".to_owned(),
                status: "done".to_owned(),
                due: Some("2027-01-01".to_owned()),
                updated: now_ms,
                ..NewThreadWork::default()
            })
            .await?;

        store
            .create_proposal(
                701,
                r#"{"state":"proposed","title":"Create monitoring task","spaceId":1,"roomId":201}"#,
            )
            .await?;
        store
            .create_proposal(
                702,
                r#"{"state":"accepted","title":"Done proposal","spaceId":1}"#,
            )
            .await?;
        Ok(())
    }

    #[tokio::test]
    async fn needs_you_contributor_surfaces_asks_overdue_blocked_proposals_and_filters_space()
    -> Result<(), PluginError> {
        let now = parse_ts("2027-01-10T12:00:00Z")?;
        let today = parse_date("2027-01-10")?;

        let contributor = TasksNeedsYouContributor::new();
        assert_eq!(
            NeedsYouContributor::items(&contributor, None).await.len(),
            0
        );
        assert_eq!(contributor.items_at(None, now, today).await.len(), 0);

        let store = test_store().await?;
        seed_needs_you_fixture(&store, now.as_millisecond()).await?;
        contributor.bind_store(store);

        let all_items = contributor.items_at(None, now, today).await;
        assert_eq!(all_items.len(), 5);
        assert!(
            all_items
                .iter()
                .all(|item| item.plugin_id == TASKS_PLUGIN_ID)
        );

        let space_one = contributor
            .items_at(Some(SpaceId::new(1)), now, today)
            .await;
        assert_eq!(space_one.len(), 4);
        assert!(
            space_one
                .iter()
                .all(|item| item.space_id == Some(SpaceId::new(1)))
        );
        assert!(space_one.iter().any(|i| i.title == "Approve release notes"));
        assert!(space_one.iter().any(|i| i.title == "Rotate TLS cert"));
        assert!(
            space_one
                .iter()
                .any(|i| i.title == "Migrate billing webhook")
        );
        assert!(
            space_one
                .iter()
                .any(|i| i.title == "Create monitoring task")
        );

        let space_two = contributor
            .items_at(Some(SpaceId::new(2)), now, today)
            .await;
        assert_eq!(space_two.len(), 1);
        assert_eq!(space_two[0].title, "Space 2 ask");
        Ok(())
    }
}
