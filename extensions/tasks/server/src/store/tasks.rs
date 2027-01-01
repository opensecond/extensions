//! CRUD operations over `plugin_tasks_thread_work`, `plugin_tasks_artifacts`,
//! `plugin_tasks_links`, and `plugin_tasks_dependencies`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{
    TasksStore, row_bool, row_i32, row_i64, row_opt_i32, row_opt_i64, row_opt_str, row_str,
};

const THREAD_WORK_COLS: &str = "\
    room_id, task_id, title, space_id, body, owner, status, goal, project, pid, \
    hard, size, priority, due, today, parked_until, decide_by, decision, last_ask, action, \
    created, updated, done_at, last_note, parent_thread_id, progress, total, count_unit, \
    tracked, eta, ultra, ultra_parallel, ultra_budget, model, area, kind, landed, \
    fixed_by_thread_id, runner, next, unit, session, requested, origin_room, ultra_run, \
    turn_file, requested_by, verified_requester, plan_updated, plan_last_step, unplanned_turn, \
    made_for_session, assignee_kind, assignee_agent_id, delegated_by_agent_id, root_thread_id, \
    delegation_depth, delegation_state, fanout_group_id, rollup_policy, \
    child_rollup_notified_at, budget_allocated_cents, budget_spent_cents, fence_token, \
    work_status, first_done_at, child_required, work_kind, closure_kind";

const ARTIFACT_COLS: &str = "\
    id, thread_id, issue, ref, kind, caption, at, data, round, round_label, position";

const LINK_COLS: &str = "thread_id, issue, kind, ref, machine";

const DEPENDENCY_COLS: &str = "\
    subject_kind, subject_id, connection_id, capability, origin, thread_id, \
    created_at_ms, last_used_at_ms";

/// Full row representation of `plugin_tasks_thread_work`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "mirrors plugin_tasks_thread_work boolean flag columns"
)]
pub struct ThreadWorkRow {
    /// Primary key: thread room identifier.
    pub room_id: i64,
    /// Monotonic human-facing task number.
    pub task_id: i64,
    /// Short task title.
    pub title: String,
    /// Owning Space identifier.
    pub space_id: i64,
    /// Optional detailed markdown body.
    pub body: Option<String>,
    /// Owner identifier (`assistant`, `owner`, etc.).
    pub owner: String,
    /// Lifecycle status (`open`, `todo`, `working`, `waiting`, `done`, `canceled`).
    pub status: String,
    /// Optional linked goal identifier.
    pub goal: Option<i64>,
    /// Optional legacy project name.
    pub project: Option<String>,
    /// Optional linked project identifier.
    pub pid: Option<i64>,
    /// Whether the deadline is hard.
    pub hard: bool,
    /// Optional effort size estimate.
    pub size: Option<String>,
    /// Numeric priority (higher = more urgent).
    pub priority: i32,
    /// Optional due date string.
    pub due: Option<String>,
    /// Whether pinned to the Today focus list.
    pub today: bool,
    /// Optional date/time string until which the task is parked.
    pub parked_until: Option<String>,
    /// Optional decision deadline string.
    pub decide_by: Option<String>,
    /// Optional recorded decision text.
    pub decision: Option<String>,
    /// Timestamp (ms) of the last ask raised on this task.
    pub last_ask: Option<i64>,
    /// Current action or question waiting on the user.
    pub action: Option<String>,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
    /// Completion timestamp (ms).
    pub done_at: Option<i64>,
    /// Optional short latest note.
    pub last_note: Option<String>,
    /// Optional parent thread room identifier.
    pub parent_thread_id: Option<i64>,
    /// Optional numeric progress numerator.
    pub progress: Option<i32>,
    /// Optional numeric progress denominator.
    pub total: Option<i32>,
    /// Optional label for counted progress units.
    pub count_unit: Option<String>,
    /// Whether progress is explicitly tracked.
    pub tracked: bool,
    /// Optional estimated time of completion string.
    pub eta: Option<String>,
    /// Whether ultra-mode execution is enabled.
    pub ultra: bool,
    /// Optional ultra-mode parallelism limit.
    pub ultra_parallel: Option<i32>,
    /// Optional ultra-mode budget cap.
    pub ultra_budget: Option<i32>,
    /// Optional preferred model override.
    pub model: Option<String>,
    /// Optional linked area identifier.
    pub area: Option<i64>,
    /// Optional task classification kind.
    pub kind: Option<String>,
    /// Optional landed artifact or commit summary.
    pub landed: Option<String>,
    /// Optional thread room identifier that fixed this task.
    pub fixed_by_thread_id: Option<i64>,
    /// Optional runner identifier.
    pub runner: Option<String>,
    /// Optional next step summary.
    pub next: Option<String>,
    /// Optional work unit label.
    pub unit: Option<String>,
    /// Optional active session identifier.
    pub session: Option<String>,
    /// Optional original request text.
    pub requested: Option<String>,
    /// Optional originating room identifier.
    pub origin_room: Option<i64>,
    /// Optional active ultra run identifier.
    pub ultra_run: Option<String>,
    /// Optional turn transcript file path or key.
    pub turn_file: Option<String>,
    /// Optional requester identifier.
    pub requested_by: Option<String>,
    /// Optional verified requester identifier.
    pub verified_requester: Option<String>,
    /// Optional timestamp (ms) when the plan was last updated.
    pub plan_updated: Option<i64>,
    /// Optional last completed plan step number.
    pub plan_last_step: Option<i32>,
    /// Optional timestamp (ms) or counter for the last unplanned turn.
    pub unplanned_turn: Option<i64>,
    /// Optional session identifier this task was created for.
    pub made_for_session: Option<String>,
    /// Assignee kind (`agent`, `user`, etc.).
    pub assignee_kind: String,
    /// Optional assigned agent identifier.
    pub assignee_agent_id: Option<String>,
    /// Optional delegating agent identifier.
    pub delegated_by_agent_id: Option<String>,
    /// Optional root thread room identifier for delegated trees.
    pub root_thread_id: Option<i64>,
    /// Delegation nesting depth (`0` for root).
    pub delegation_depth: i32,
    /// Optional delegation lifecycle state.
    pub delegation_state: Option<String>,
    /// Optional fan-out group identifier.
    pub fanout_group_id: Option<String>,
    /// Rollup policy for child completion notifications.
    pub rollup_policy: String,
    /// Optional timestamp (ms) when child rollup notification was emitted.
    pub child_rollup_notified_at: Option<i64>,
    /// Optional allocated budget in cents.
    pub budget_allocated_cents: Option<i64>,
    /// Cumulative spent budget in cents.
    pub budget_spent_cents: i64,
    /// Monotonic optimistic concurrency / execution fence token.
    pub fence_token: i64,
    /// Optional work-item board status (`backlog`, `todo`, `working`, `in_review`, `done`, `canceled`).
    pub work_status: Option<String>,
    /// Optional first-time completion timestamp (ms).
    pub first_done_at: Option<i64>,
    /// Whether this child work item is required before parent completion.
    pub child_required: bool,
    /// Work item classification (`issue`, `subtask`, `personal_todo`, `finding`, `session_task`).
    pub work_kind: String,
    /// Optional closure kind (`completed`, `duplicate`, `wont_do`, etc.).
    pub closure_kind: Option<String>,
}

/// Input payload for inserting a new row into `plugin_tasks_thread_work`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewThreadWork {
    /// Primary key: thread room identifier.
    pub room_id: i64,
    /// Explicit task number; when `None`, allocated via [`TasksStore::next_task_id`].
    pub task_id: Option<i64>,
    /// Short task title.
    pub title: String,
    /// Owning Space identifier (defaults to `1`).
    pub space_id: i64,
    /// Optional detailed body.
    pub body: Option<String>,
    /// Owner identifier (defaults to `"assistant"`).
    pub owner: String,
    /// Initial lifecycle status (defaults to `"open"`).
    pub status: String,
    /// Optional goal identifier.
    pub goal: Option<i64>,
    /// Optional legacy project name.
    pub project: Option<String>,
    /// Optional project identifier.
    pub pid: Option<i64>,
    /// Whether the deadline is hard.
    pub hard: bool,
    /// Optional effort size estimate.
    pub size: Option<String>,
    /// Numeric priority.
    pub priority: i32,
    /// Optional due date string.
    pub due: Option<String>,
    /// Whether pinned to Today.
    pub today: bool,
    /// Optional parent thread room identifier.
    pub parent_thread_id: Option<i64>,
    /// Optional area identifier.
    pub area: Option<i64>,
    /// Optional kind tag.
    pub kind: Option<String>,
    /// Optional originating room identifier.
    pub origin_room: Option<i64>,
    /// Assignee kind (defaults to `"agent"`).
    pub assignee_kind: String,
    /// Optional assigned agent identifier.
    pub assignee_agent_id: Option<String>,
    /// Optional delegating agent identifier.
    pub delegated_by_agent_id: Option<String>,
    /// Optional root thread room identifier.
    pub root_thread_id: Option<i64>,
    /// Delegation nesting depth.
    pub delegation_depth: i32,
    /// Rollup policy (defaults to `"on_all_siblings_terminal"`).
    pub rollup_policy: String,
    /// Optional work-item board status.
    pub work_status: Option<String>,
    /// Whether child completion is required (defaults to `true`).
    pub child_required: bool,
    /// Work item kind (defaults to `"issue"`).
    pub work_kind: String,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

impl Default for NewThreadWork {
    fn default() -> Self {
        Self {
            room_id: 0,
            task_id: None,
            title: String::new(),
            space_id: 1,
            body: None,
            owner: "assistant".to_owned(),
            status: "open".to_owned(),
            goal: None,
            project: None,
            pid: None,
            hard: false,
            size: None,
            priority: 0,
            due: None,
            today: false,
            parent_thread_id: None,
            area: None,
            kind: None,
            origin_room: None,
            assignee_kind: "agent".to_owned(),
            assignee_agent_id: None,
            delegated_by_agent_id: None,
            root_thread_id: None,
            delegation_depth: 0,
            rollup_policy: "on_all_siblings_terminal".to_owned(),
            work_status: None,
            child_required: true,
            work_kind: "issue".to_owned(),
            created: 0,
            updated: 0,
        }
    }
}

/// Partial patch applied to an existing row in `plugin_tasks_thread_work`.
///
/// For nullable columns, `None` leaves the column unchanged, `Some(None)` clears it to `NULL`,
/// and `Some(Some(val))` sets it to `val`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ThreadWorkPatch {
    /// Updated title.
    pub title: Option<String>,
    /// Updated Space identifier.
    pub space_id: Option<i64>,
    /// Updated body (`Some(None)` clears).
    pub body: Option<Option<String>>,
    /// Updated owner.
    pub owner: Option<String>,
    /// Updated status.
    pub status: Option<String>,
    /// Updated goal identifier.
    pub goal: Option<Option<i64>>,
    /// Updated legacy project name.
    pub project: Option<Option<String>>,
    /// Updated project identifier.
    pub pid: Option<Option<i64>>,
    /// Updated hard-deadline flag.
    pub hard: Option<bool>,
    /// Updated size estimate.
    pub size: Option<Option<String>>,
    /// Updated priority.
    pub priority: Option<i32>,
    /// Updated due date string.
    pub due: Option<Option<String>>,
    /// Updated Today flag.
    pub today: Option<bool>,
    /// Updated parked-until string.
    pub parked_until: Option<Option<String>>,
    /// Updated decide-by string.
    pub decide_by: Option<Option<String>>,
    /// Updated decision text.
    pub decision: Option<Option<String>>,
    /// Updated last-ask timestamp (ms).
    pub last_ask: Option<Option<i64>>,
    /// Updated action prompt.
    pub action: Option<Option<String>>,
    /// Updated modification timestamp (ms).
    pub updated: Option<i64>,
    /// Updated completion timestamp (ms).
    pub done_at: Option<Option<i64>>,
    /// Updated latest note.
    pub last_note: Option<Option<String>>,
    /// Updated parent thread room identifier.
    pub parent_thread_id: Option<Option<i64>>,
    /// Updated progress numerator.
    pub progress: Option<Option<i32>>,
    /// Updated progress denominator.
    pub total: Option<Option<i32>>,
    /// Updated count unit label.
    pub count_unit: Option<Option<String>>,
    /// Updated tracked flag.
    pub tracked: Option<bool>,
    /// Updated ETA string.
    pub eta: Option<Option<String>>,
    /// Updated ultra flag.
    pub ultra: Option<bool>,
    /// Updated ultra parallelism cap.
    pub ultra_parallel: Option<Option<i32>>,
    /// Updated ultra budget cap.
    pub ultra_budget: Option<Option<i32>>,
    /// Updated preferred model override.
    pub model: Option<Option<String>>,
    /// Updated area identifier.
    pub area: Option<Option<i64>>,
    /// Updated kind tag.
    pub kind: Option<Option<String>>,
    /// Updated landed summary.
    pub landed: Option<Option<String>>,
    /// Updated fixed-by thread identifier.
    pub fixed_by_thread_id: Option<Option<i64>>,
    /// Updated runner identifier.
    pub runner: Option<Option<String>>,
    /// Updated next step text.
    pub next: Option<Option<String>>,
    /// Updated unit label.
    pub unit: Option<Option<String>>,
    /// Updated active session identifier.
    pub session: Option<Option<String>>,
    /// Updated original request text.
    pub requested: Option<Option<String>>,
    /// Updated originating room identifier.
    pub origin_room: Option<Option<i64>>,
    /// Updated ultra run identifier.
    pub ultra_run: Option<Option<String>>,
    /// Updated turn file reference.
    pub turn_file: Option<Option<String>>,
    /// Updated requester identifier.
    pub requested_by: Option<Option<String>>,
    /// Updated verified requester identifier.
    pub verified_requester: Option<Option<String>>,
    /// Updated plan-updated timestamp (ms).
    pub plan_updated: Option<Option<i64>>,
    /// Updated last plan step number.
    pub plan_last_step: Option<Option<i32>>,
    /// Updated unplanned turn timestamp (ms) or counter.
    pub unplanned_turn: Option<Option<i64>>,
    /// Updated made-for-session identifier.
    pub made_for_session: Option<Option<String>>,
    /// Updated assignee kind.
    pub assignee_kind: Option<String>,
    /// Updated assignee agent identifier.
    pub assignee_agent_id: Option<Option<String>>,
    /// Updated delegating agent identifier.
    pub delegated_by_agent_id: Option<Option<String>>,
    /// Updated root thread identifier.
    pub root_thread_id: Option<Option<i64>>,
    /// Updated delegation depth.
    pub delegation_depth: Option<i32>,
    /// Updated delegation state.
    pub delegation_state: Option<Option<String>>,
    /// Updated fanout group identifier.
    pub fanout_group_id: Option<Option<String>>,
    /// Updated rollup policy.
    pub rollup_policy: Option<String>,
    /// Updated child rollup notification timestamp (ms).
    pub child_rollup_notified_at: Option<Option<i64>>,
    /// Updated allocated budget in cents.
    pub budget_allocated_cents: Option<Option<i64>>,
    /// Updated spent budget in cents.
    pub budget_spent_cents: Option<i64>,
    /// Updated work-item status.
    pub work_status: Option<Option<String>>,
    /// Updated first-done timestamp (ms).
    pub first_done_at: Option<Option<i64>>,
    /// Updated child-required flag.
    pub child_required: Option<bool>,
    /// Updated work kind.
    pub work_kind: Option<String>,
    /// Updated closure kind.
    pub closure_kind: Option<Option<String>>,
}

/// Query filter for [`TasksStore::list_thread_work`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ThreadWorkFilter {
    /// Restrict results to a single Space identifier.
    pub space_id: Option<i64>,
    /// Restrict results to an exact `status` value.
    pub status: Option<String>,
    /// Restrict results to an exact `work_kind` value.
    pub work_kind: Option<String>,
    /// When `false` (and `status` is `None`), excludes `done`, `canceled`, and `cancelled` rows.
    pub include_done: bool,
}

/// Row representation of `plugin_tasks_artifacts`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArtifactRow {
    /// Autoincrement artifact identifier.
    pub id: i64,
    /// Owning thread room identifier.
    pub thread_id: i64,
    /// Linked task number.
    pub issue: i64,
    /// Artifact reference URI or path (column `ref`).
    #[serde(rename = "ref")]
    pub reference: String,
    /// Artifact kind (`file`, `image`, `report`, `link`, etc.).
    pub kind: String,
    /// Optional human-readable caption.
    pub caption: Option<String>,
    /// Creation timestamp (ms).
    pub at: i64,
    /// Optional inline metadata or payload string.
    pub data: Option<String>,
    /// Optional review/execution round number.
    pub round: Option<i32>,
    /// Optional round label.
    pub round_label: Option<String>,
    /// Ordering position within the issue/round.
    pub position: i32,
}

/// Input payload for inserting a row into `plugin_tasks_artifacts`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewArtifact {
    /// Owning thread room identifier.
    pub thread_id: i64,
    /// Linked task number.
    pub issue: i64,
    /// Artifact reference URI or path.
    pub reference: String,
    /// Artifact kind.
    pub kind: String,
    /// Optional caption.
    pub caption: Option<String>,
    /// Creation timestamp (ms).
    pub at: i64,
    /// Optional inline data.
    pub data: Option<String>,
    /// Optional round number.
    pub round: Option<i32>,
    /// Optional round label.
    pub round_label: Option<String>,
    /// Ordering position.
    pub position: i32,
}

/// Row representation of `plugin_tasks_links`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TaskLinkRow {
    /// Owning thread room identifier.
    pub thread_id: i64,
    /// Optional linked task number.
    pub issue: Option<i64>,
    /// Link kind (`pr`, `repo`, `url`, `branch`, etc.).
    pub kind: String,
    /// Link target reference (column `ref`).
    #[serde(rename = "ref")]
    pub reference: String,
    /// Optional machine identifier for local links.
    pub machine: Option<String>,
}

/// Row representation of `plugin_tasks_dependencies`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct DependencyRow {
    /// Dependent subject kind (`task`, `routine`, `goal`, etc.).
    pub subject_kind: String,
    /// Dependent subject identifier.
    pub subject_id: String,
    /// Required external connection identifier.
    pub connection_id: String,
    /// Required capability name on that connection.
    pub capability: String,
    /// Provenance of the dependency record.
    pub origin: String,
    /// Optional associated thread room identifier.
    pub thread_id: Option<i64>,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
    /// Optional timestamp (ms) when last used.
    pub last_used_at_ms: Option<i64>,
}

impl TasksStore {
    /// Inserts a new row into `plugin_tasks_thread_work` and returns the stored row.
    ///
    /// If `input.task_id` is `None`, allocates a fresh ID via [`Self::next_task_id`].
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if ID allocation, insertion, or readback fails.
    pub async fn create_thread_work(
        &self,
        input: &NewThreadWork,
    ) -> Result<ThreadWorkRow, PluginError> {
        let task_id = match input.task_id {
            Some(id) => id,
            None => self.next_task_id().await?,
        };

        self.handle
            .execute(
                "INSERT INTO plugin_tasks_thread_work ( \
                 room_id, task_id, title, space_id, body, owner, status, goal, project, pid, \
                 hard, size, priority, due, today, parent_thread_id, area, kind, origin_room, \
                 assignee_kind, assignee_agent_id, delegated_by_agent_id, root_thread_id, \
                 delegation_depth, rollup_policy, work_status, child_required, work_kind, \
                 created, updated \
                 ) VALUES ( \
                 ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \
                 ?, ?, ?, ?, ?, ?, ?, ?, ?, \
                 ?, ?, ?, ?, \
                 ?, ?, ?, ?, ?, \
                 ?, ? \
                 )",
                vec![
                    SqlParam::Integer(input.room_id),
                    SqlParam::Integer(task_id),
                    SqlParam::Text(input.title.clone()),
                    SqlParam::Integer(input.space_id),
                    SqlParam::from(input.body.clone()),
                    SqlParam::Text(input.owner.clone()),
                    SqlParam::Text(input.status.clone()),
                    SqlParam::from(input.goal),
                    SqlParam::from(input.project.clone()),
                    SqlParam::from(input.pid),
                    SqlParam::from(input.hard),
                    SqlParam::from(input.size.clone()),
                    SqlParam::from(input.priority),
                    SqlParam::from(input.due.clone()),
                    SqlParam::from(input.today),
                    SqlParam::from(input.parent_thread_id),
                    SqlParam::from(input.area),
                    SqlParam::from(input.kind.clone()),
                    SqlParam::from(input.origin_room),
                    SqlParam::Text(input.assignee_kind.clone()),
                    SqlParam::from(input.assignee_agent_id.clone()),
                    SqlParam::from(input.delegated_by_agent_id.clone()),
                    SqlParam::from(input.root_thread_id),
                    SqlParam::from(input.delegation_depth),
                    SqlParam::Text(input.rollup_policy.clone()),
                    SqlParam::from(input.work_status.clone()),
                    SqlParam::from(input.child_required),
                    SqlParam::Text(input.work_kind.clone()),
                    SqlParam::Integer(input.created),
                    SqlParam::Integer(input.updated),
                ],
            )
            .await?;

        self.get_by_room(input.room_id).await?.ok_or_else(|| {
            PluginError::Storage(format!(
                "inserted plugin_tasks_thread_work row for room {} not found",
                input.room_id
            ))
        })
    }

    /// Loads a `plugin_tasks_thread_work` row by `room_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or row decode fails.
    pub async fn get_by_room(&self, room_id: i64) -> Result<Option<ThreadWorkRow>, PluginError> {
        let sql =
            format!("SELECT {THREAD_WORK_COLS} FROM plugin_tasks_thread_work WHERE room_id = ?");
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(room_id)])
            .await?;
        rows.first().map(decode_thread_work).transpose()
    }

    /// Loads a `plugin_tasks_thread_work` row by its unique `task_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or row decode fails.
    pub async fn get_by_task_id(&self, task_id: i64) -> Result<Option<ThreadWorkRow>, PluginError> {
        let sql =
            format!("SELECT {THREAD_WORK_COLS} FROM plugin_tasks_thread_work WHERE task_id = ?");
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(task_id)])
            .await?;
        rows.first().map(decode_thread_work).transpose()
    }

    /// Lists rows in `plugin_tasks_thread_work` matching `filter`, ordered by `updated DESC`,
    /// `room_id DESC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or row decode fails.
    pub async fn list_thread_work(
        &self,
        filter: &ThreadWorkFilter,
    ) -> Result<Vec<ThreadWorkRow>, PluginError> {
        let mut clauses: Vec<&str> = Vec::new();
        let mut params: Vec<SqlParam> = Vec::new();

        if let Some(space_id) = filter.space_id {
            clauses.push("space_id = ?");
            params.push(SqlParam::Integer(space_id));
        }
        if let Some(status) = &filter.status {
            clauses.push("status = ?");
            params.push(SqlParam::Text(status.clone()));
        } else if !filter.include_done {
            clauses.push("status NOT IN ('done', 'canceled', 'cancelled')");
        }
        if let Some(work_kind) = &filter.work_kind {
            clauses.push("work_kind = ?");
            params.push(SqlParam::Text(work_kind.clone()));
        }

        let mut sql = format!("SELECT {THREAD_WORK_COLS} FROM plugin_tasks_thread_work");
        if !clauses.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&clauses.join(" AND "));
        }
        sql.push_str(" ORDER BY updated DESC, room_id DESC");

        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_thread_work).collect()
    }

    /// Applies `patch` to the `plugin_tasks_thread_work` row identified by `room_id`, returning
    /// the updated row if it exists.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or readback fails.
    pub async fn update_thread_work(
        &self,
        room_id: i64,
        patch: &ThreadWorkPatch,
    ) -> Result<Option<ThreadWorkRow>, PluginError> {
        let (sets, mut params) = build_thread_work_patch(patch);
        if sets.is_empty() {
            return self.get_by_room(room_id).await;
        }
        let sql = format!(
            "UPDATE plugin_tasks_thread_work SET {} WHERE room_id = ?",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(room_id));
        let affected = self.handle.execute(&sql, params).await?;
        if affected == 0 {
            return Ok(None);
        }
        self.get_by_room(room_id).await
    }

    /// Deletes the `plugin_tasks_thread_work` row for `room_id`, returning `true` if a row was
    /// removed.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_by_room(&self, room_id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_thread_work WHERE room_id = ?",
                vec![SqlParam::Integer(room_id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Marks `room_id` as waiting on a user ask/action.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update fails.
    pub async fn set_ask(
        &self,
        room_id: i64,
        action: &str,
        decide_by: Option<&str>,
        last_ask_ms: i64,
        updated_ms: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_tasks_thread_work \
                 SET action = ?, decide_by = ?, last_ask = ?, status = 'waiting', updated = ? \
                 WHERE room_id = ?",
                vec![
                    SqlParam::Text(action.to_owned()),
                    SqlParam::from(decide_by.map(ToOwned::to_owned)),
                    SqlParam::Integer(last_ask_ms),
                    SqlParam::Integer(updated_ms),
                    SqlParam::Integer(room_id),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Clears the pending ask on `room_id`, optionally recording a `decision` and transitioning
    /// `status`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update fails.
    pub async fn clear_ask(
        &self,
        room_id: i64,
        decision: Option<&str>,
        next_status: Option<&str>,
        updated_ms: i64,
    ) -> Result<bool, PluginError> {
        let affected = if let Some(status) = next_status {
            self.handle
                .execute(
                    "UPDATE plugin_tasks_thread_work \
                     SET action = NULL, decide_by = NULL, decision = ?, status = ?, updated = ? \
                     WHERE room_id = ?",
                    vec![
                        SqlParam::from(decision.map(ToOwned::to_owned)),
                        SqlParam::Text(status.to_owned()),
                        SqlParam::Integer(updated_ms),
                        SqlParam::Integer(room_id),
                    ],
                )
                .await?
        } else {
            self.handle
                .execute(
                    "UPDATE plugin_tasks_thread_work \
                     SET action = NULL, decide_by = NULL, decision = ?, updated = ? \
                     WHERE room_id = ?",
                    vec![
                        SqlParam::from(decision.map(ToOwned::to_owned)),
                        SqlParam::Integer(updated_ms),
                        SqlParam::Integer(room_id),
                    ],
                )
                .await?
        };
        Ok(affected > 0)
    }

    /// Atomically increments `fence_token` on `room_id` and returns the new token if the row
    /// exists.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn bump_fence(
        &self,
        room_id: i64,
        updated_ms: i64,
    ) -> Result<Option<i64>, PluginError> {
        let rows = self
            .handle
            .query(
                "UPDATE plugin_tasks_thread_work \
                 SET fence_token = fence_token + 1, updated = ? \
                 WHERE room_id = ? \
                 RETURNING fence_token",
                vec![SqlParam::Integer(updated_ms), SqlParam::Integer(room_id)],
            )
            .await?;
        rows.first()
            .map(|row| row_i64(row, "fence_token"))
            .transpose()
    }

    /// Updates assignee fields on `plugin_tasks_thread_work` for `room_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update fails.
    pub async fn assign_room(
        &self,
        room_id: i64,
        assignee_kind: &str,
        assignee_agent_id: Option<&str>,
        delegated_by_agent_id: Option<&str>,
        updated_ms: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_tasks_thread_work \
                 SET assignee_kind = ?, assignee_agent_id = ?, delegated_by_agent_id = ?, updated = ? \
                 WHERE room_id = ?",
                vec![
                    SqlParam::Text(assignee_kind.to_owned()),
                    SqlParam::from(assignee_agent_id.map(ToOwned::to_owned)),
                    SqlParam::from(delegated_by_agent_id.map(ToOwned::to_owned)),
                    SqlParam::Integer(updated_ms),
                    SqlParam::Integer(room_id),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Appends an artifact to `plugin_tasks_artifacts` and returns the created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn add_artifact(&self, input: &NewArtifact) -> Result<ArtifactRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_artifacts \
             (thread_id, issue, ref, kind, caption, at, data, round, round_label, position) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) \
             RETURNING {ARTIFACT_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Integer(input.issue),
                    SqlParam::Text(input.reference.clone()),
                    SqlParam::Text(input.kind.clone()),
                    SqlParam::from(input.caption.clone()),
                    SqlParam::Integer(input.at),
                    SqlParam::from(input.data.clone()),
                    SqlParam::from(input.round),
                    SqlParam::from(input.round_label.clone()),
                    SqlParam::from(input.position),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_artifacts returned no row".to_owned(),
            ));
        };
        decode_artifact(row)
    }

    /// Fetches a single artifact by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_artifact(&self, id: i64) -> Result<Option<ArtifactRow>, PluginError> {
        let sql = format!("SELECT {ARTIFACT_COLS} FROM plugin_tasks_artifacts WHERE id = ?");
        let rows = self.handle.query(&sql, vec![SqlParam::Integer(id)]).await?;
        rows.first().map(decode_artifact).transpose()
    }

    /// Lists artifacts attached to `thread_id`, ordered by `at DESC, id DESC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_artifacts_for_room(
        &self,
        thread_id: i64,
    ) -> Result<Vec<ArtifactRow>, PluginError> {
        let sql = format!(
            "SELECT {ARTIFACT_COLS} FROM plugin_tasks_artifacts \
             WHERE thread_id = ? ORDER BY at DESC, id DESC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(thread_id)])
            .await?;
        rows.iter().map(decode_artifact).collect()
    }

    /// Lists artifacts attached to task number `issue`, ordered by `position ASC, id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_artifacts_for_task(
        &self,
        issue: i64,
    ) -> Result<Vec<ArtifactRow>, PluginError> {
        let sql = format!(
            "SELECT {ARTIFACT_COLS} FROM plugin_tasks_artifacts \
             WHERE issue = ? ORDER BY position ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(issue)])
            .await?;
        rows.iter().map(decode_artifact).collect()
    }

    /// Upserts a row in `plugin_tasks_links` keyed by `(thread_id, kind, ref)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the upsert fails.
    pub async fn upsert_link(&self, link: &TaskLinkRow) -> Result<(), PluginError> {
        self.handle
            .execute(
                "INSERT OR REPLACE INTO plugin_tasks_links \
                 (thread_id, issue, kind, ref, machine) VALUES (?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Integer(link.thread_id),
                    SqlParam::from(link.issue),
                    SqlParam::Text(link.kind.clone()),
                    SqlParam::Text(link.reference.clone()),
                    SqlParam::from(link.machine.clone()),
                ],
            )
            .await?;
        Ok(())
    }

    /// Lists all links associated with `thread_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_links_for_room(
        &self,
        thread_id: i64,
    ) -> Result<Vec<TaskLinkRow>, PluginError> {
        let sql = format!(
            "SELECT {LINK_COLS} FROM plugin_tasks_links \
             WHERE thread_id = ? ORDER BY kind ASC, ref ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(thread_id)])
            .await?;
        rows.iter().map(decode_link).collect()
    }

    /// Deletes a link identified by `(thread_id, kind, reference)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_link(
        &self,
        thread_id: i64,
        kind: &str,
        reference: &str,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_links WHERE thread_id = ? AND kind = ? AND ref = ?",
                vec![
                    SqlParam::Integer(thread_id),
                    SqlParam::Text(kind.to_owned()),
                    SqlParam::Text(reference.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Upserts a row in `plugin_tasks_dependencies` keyed by
    /// `(subject_kind, subject_id, connection_id, capability)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the upsert fails.
    pub async fn upsert_dependency(&self, dep: &DependencyRow) -> Result<(), PluginError> {
        self.handle
            .execute(
                "INSERT OR REPLACE INTO plugin_tasks_dependencies \
                 (subject_kind, subject_id, connection_id, capability, origin, thread_id, \
                  created_at_ms, last_used_at_ms) \
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(dep.subject_kind.clone()),
                    SqlParam::Text(dep.subject_id.clone()),
                    SqlParam::Text(dep.connection_id.clone()),
                    SqlParam::Text(dep.capability.clone()),
                    SqlParam::Text(dep.origin.clone()),
                    SqlParam::from(dep.thread_id),
                    SqlParam::Integer(dep.created_at_ms),
                    SqlParam::from(dep.last_used_at_ms),
                ],
            )
            .await?;
        Ok(())
    }

    /// Lists all dependencies referencing `connection_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_dependencies_for_connection(
        &self,
        connection_id: &str,
    ) -> Result<Vec<DependencyRow>, PluginError> {
        let sql = format!(
            "SELECT {DEPENDENCY_COLS} FROM plugin_tasks_dependencies \
             WHERE connection_id = ? \
             ORDER BY subject_kind ASC, subject_id ASC, capability ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(connection_id.to_owned())])
            .await?;
        rows.iter().map(decode_dependency).collect()
    }

    /// Lists all dependencies declared by `(subject_kind, subject_id)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_dependencies_for_subject(
        &self,
        subject_kind: &str,
        subject_id: &str,
    ) -> Result<Vec<DependencyRow>, PluginError> {
        let sql = format!(
            "SELECT {DEPENDENCY_COLS} FROM plugin_tasks_dependencies \
             WHERE subject_kind = ? AND subject_id = ? \
             ORDER BY connection_id ASC, capability ASC"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Text(subject_kind.to_owned()),
                    SqlParam::Text(subject_id.to_owned()),
                ],
            )
            .await?;
        rows.iter().map(decode_dependency).collect()
    }

    /// Deletes a dependency identified by `(subject_kind, subject_id, connection_id, capability)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_dependency(
        &self,
        subject_kind: &str,
        subject_id: &str,
        connection_id: &str,
        capability: &str,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_dependencies \
                 WHERE subject_kind = ? AND subject_id = ? AND connection_id = ? AND capability = ?",
                vec![
                    SqlParam::Text(subject_kind.to_owned()),
                    SqlParam::Text(subject_id.to_owned()),
                    SqlParam::Text(connection_id.to_owned()),
                    SqlParam::Text(capability.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }
}

fn push_req<T: Into<SqlParam>>(
    sets: &mut Vec<&'static str>,
    params: &mut Vec<SqlParam>,
    assignment: &'static str,
    value: Option<T>,
) {
    if let Some(v) = value {
        sets.push(assignment);
        params.push(v.into());
    }
}

#[expect(
    clippy::too_many_lines,
    reason = "maps every mutable column of plugin_tasks_thread_work explicitly"
)]
fn build_thread_work_patch(patch: &ThreadWorkPatch) -> (Vec<&'static str>, Vec<SqlParam>) {
    let mut sets = Vec::new();
    let mut params = Vec::new();

    push_req(&mut sets, &mut params, "title = ?", patch.title.clone());
    push_req(&mut sets, &mut params, "space_id = ?", patch.space_id);
    push_req(&mut sets, &mut params, "body = ?", patch.body.clone());
    push_req(&mut sets, &mut params, "owner = ?", patch.owner.clone());
    push_req(&mut sets, &mut params, "status = ?", patch.status.clone());
    push_req(&mut sets, &mut params, "goal = ?", patch.goal);
    push_req(&mut sets, &mut params, "project = ?", patch.project.clone());
    push_req(&mut sets, &mut params, "pid = ?", patch.pid);
    push_req(&mut sets, &mut params, "hard = ?", patch.hard);
    push_req(&mut sets, &mut params, "size = ?", patch.size.clone());
    push_req(&mut sets, &mut params, "priority = ?", patch.priority);
    push_req(&mut sets, &mut params, "due = ?", patch.due.clone());
    push_req(&mut sets, &mut params, "today = ?", patch.today);
    push_req(
        &mut sets,
        &mut params,
        "parked_until = ?",
        patch.parked_until.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "decide_by = ?",
        patch.decide_by.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "decision = ?",
        patch.decision.clone(),
    );
    push_req(&mut sets, &mut params, "last_ask = ?", patch.last_ask);
    push_req(&mut sets, &mut params, "action = ?", patch.action.clone());
    push_req(&mut sets, &mut params, "updated = ?", patch.updated);
    push_req(&mut sets, &mut params, "done_at = ?", patch.done_at);
    push_req(
        &mut sets,
        &mut params,
        "last_note = ?",
        patch.last_note.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "parent_thread_id = ?",
        patch.parent_thread_id,
    );
    push_req(&mut sets, &mut params, "progress = ?", patch.progress);
    push_req(&mut sets, &mut params, "total = ?", patch.total);
    push_req(
        &mut sets,
        &mut params,
        "count_unit = ?",
        patch.count_unit.clone(),
    );
    push_req(&mut sets, &mut params, "tracked = ?", patch.tracked);
    push_req(&mut sets, &mut params, "eta = ?", patch.eta.clone());
    push_req(&mut sets, &mut params, "ultra = ?", patch.ultra);
    push_req(
        &mut sets,
        &mut params,
        "ultra_parallel = ?",
        patch.ultra_parallel,
    );
    push_req(
        &mut sets,
        &mut params,
        "ultra_budget = ?",
        patch.ultra_budget,
    );
    push_req(&mut sets, &mut params, "model = ?", patch.model.clone());
    push_req(&mut sets, &mut params, "area = ?", patch.area);
    push_req(&mut sets, &mut params, "kind = ?", patch.kind.clone());
    push_req(&mut sets, &mut params, "landed = ?", patch.landed.clone());
    push_req(
        &mut sets,
        &mut params,
        "fixed_by_thread_id = ?",
        patch.fixed_by_thread_id,
    );
    push_req(&mut sets, &mut params, "runner = ?", patch.runner.clone());
    push_req(&mut sets, &mut params, "next = ?", patch.next.clone());
    push_req(&mut sets, &mut params, "unit = ?", patch.unit.clone());
    push_req(&mut sets, &mut params, "session = ?", patch.session.clone());
    push_req(
        &mut sets,
        &mut params,
        "requested = ?",
        patch.requested.clone(),
    );
    push_req(&mut sets, &mut params, "origin_room = ?", patch.origin_room);
    push_req(
        &mut sets,
        &mut params,
        "ultra_run = ?",
        patch.ultra_run.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "turn_file = ?",
        patch.turn_file.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "requested_by = ?",
        patch.requested_by.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "verified_requester = ?",
        patch.verified_requester.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "plan_updated = ?",
        patch.plan_updated,
    );
    push_req(
        &mut sets,
        &mut params,
        "plan_last_step = ?",
        patch.plan_last_step,
    );
    push_req(
        &mut sets,
        &mut params,
        "unplanned_turn = ?",
        patch.unplanned_turn,
    );
    push_req(
        &mut sets,
        &mut params,
        "made_for_session = ?",
        patch.made_for_session.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "assignee_kind = ?",
        patch.assignee_kind.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "assignee_agent_id = ?",
        patch.assignee_agent_id.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "delegated_by_agent_id = ?",
        patch.delegated_by_agent_id.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "root_thread_id = ?",
        patch.root_thread_id,
    );
    push_req(
        &mut sets,
        &mut params,
        "delegation_depth = ?",
        patch.delegation_depth,
    );
    push_req(
        &mut sets,
        &mut params,
        "delegation_state = ?",
        patch.delegation_state.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "fanout_group_id = ?",
        patch.fanout_group_id.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "rollup_policy = ?",
        patch.rollup_policy.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "child_rollup_notified_at = ?",
        patch.child_rollup_notified_at,
    );
    push_req(
        &mut sets,
        &mut params,
        "budget_allocated_cents = ?",
        patch.budget_allocated_cents,
    );
    push_req(
        &mut sets,
        &mut params,
        "budget_spent_cents = ?",
        patch.budget_spent_cents,
    );
    push_req(
        &mut sets,
        &mut params,
        "work_status = ?",
        patch.work_status.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "first_done_at = ?",
        patch.first_done_at,
    );
    push_req(
        &mut sets,
        &mut params,
        "child_required = ?",
        patch.child_required,
    );
    push_req(
        &mut sets,
        &mut params,
        "work_kind = ?",
        patch.work_kind.clone(),
    );
    push_req(
        &mut sets,
        &mut params,
        "closure_kind = ?",
        patch.closure_kind.clone(),
    );

    (sets, params)
}

fn decode_thread_work(row: &SqlRow) -> Result<ThreadWorkRow, PluginError> {
    Ok(ThreadWorkRow {
        room_id: row_i64(row, "room_id")?,
        task_id: row_i64(row, "task_id")?,
        title: row_str(row, "title")?,
        space_id: row_i64(row, "space_id")?,
        body: row_opt_str(row, "body")?,
        owner: row_str(row, "owner")?,
        status: row_str(row, "status")?,
        goal: row_opt_i64(row, "goal")?,
        project: row_opt_str(row, "project")?,
        pid: row_opt_i64(row, "pid")?,
        hard: row_bool(row, "hard")?,
        size: row_opt_str(row, "size")?,
        priority: row_i32(row, "priority")?,
        due: row_opt_str(row, "due")?,
        today: row_bool(row, "today")?,
        parked_until: row_opt_str(row, "parked_until")?,
        decide_by: row_opt_str(row, "decide_by")?,
        decision: row_opt_str(row, "decision")?,
        last_ask: row_opt_i64(row, "last_ask")?,
        action: row_opt_str(row, "action")?,
        created: row_i64(row, "created")?,
        updated: row_i64(row, "updated")?,
        done_at: row_opt_i64(row, "done_at")?,
        last_note: row_opt_str(row, "last_note")?,
        parent_thread_id: row_opt_i64(row, "parent_thread_id")?,
        progress: row_opt_i32(row, "progress")?,
        total: row_opt_i32(row, "total")?,
        count_unit: row_opt_str(row, "count_unit")?,
        tracked: row_bool(row, "tracked")?,
        eta: row_opt_str(row, "eta")?,
        ultra: row_bool(row, "ultra")?,
        ultra_parallel: row_opt_i32(row, "ultra_parallel")?,
        ultra_budget: row_opt_i32(row, "ultra_budget")?,
        model: row_opt_str(row, "model")?,
        area: row_opt_i64(row, "area")?,
        kind: row_opt_str(row, "kind")?,
        landed: row_opt_str(row, "landed")?,
        fixed_by_thread_id: row_opt_i64(row, "fixed_by_thread_id")?,
        runner: row_opt_str(row, "runner")?,
        next: row_opt_str(row, "next")?,
        unit: row_opt_str(row, "unit")?,
        session: row_opt_str(row, "session")?,
        requested: row_opt_str(row, "requested")?,
        origin_room: row_opt_i64(row, "origin_room")?,
        ultra_run: row_opt_str(row, "ultra_run")?,
        turn_file: row_opt_str(row, "turn_file")?,
        requested_by: row_opt_str(row, "requested_by")?,
        verified_requester: row_opt_str(row, "verified_requester")?,
        plan_updated: row_opt_i64(row, "plan_updated")?,
        plan_last_step: row_opt_i32(row, "plan_last_step")?,
        unplanned_turn: row_opt_i64(row, "unplanned_turn")?,
        made_for_session: row_opt_str(row, "made_for_session")?,
        assignee_kind: row_str(row, "assignee_kind")?,
        assignee_agent_id: row_opt_str(row, "assignee_agent_id")?,
        delegated_by_agent_id: row_opt_str(row, "delegated_by_agent_id")?,
        root_thread_id: row_opt_i64(row, "root_thread_id")?,
        delegation_depth: row_i32(row, "delegation_depth")?,
        delegation_state: row_opt_str(row, "delegation_state")?,
        fanout_group_id: row_opt_str(row, "fanout_group_id")?,
        rollup_policy: row_str(row, "rollup_policy")?,
        child_rollup_notified_at: row_opt_i64(row, "child_rollup_notified_at")?,
        budget_allocated_cents: row_opt_i64(row, "budget_allocated_cents")?,
        budget_spent_cents: row_i64(row, "budget_spent_cents")?,
        fence_token: row_i64(row, "fence_token")?,
        work_status: row_opt_str(row, "work_status")?,
        first_done_at: row_opt_i64(row, "first_done_at")?,
        child_required: row_bool(row, "child_required")?,
        work_kind: row_str(row, "work_kind")?,
        closure_kind: row_opt_str(row, "closure_kind")?,
    })
}

fn decode_artifact(row: &SqlRow) -> Result<ArtifactRow, PluginError> {
    Ok(ArtifactRow {
        id: row_i64(row, "id")?,
        thread_id: row_i64(row, "thread_id")?,
        issue: row_i64(row, "issue")?,
        reference: row_str(row, "ref")?,
        kind: row_str(row, "kind")?,
        caption: row_opt_str(row, "caption")?,
        at: row_i64(row, "at")?,
        data: row_opt_str(row, "data")?,
        round: row_opt_i32(row, "round")?,
        round_label: row_opt_str(row, "round_label")?,
        position: row_i32(row, "position")?,
    })
}

fn decode_link(row: &SqlRow) -> Result<TaskLinkRow, PluginError> {
    Ok(TaskLinkRow {
        thread_id: row_i64(row, "thread_id")?,
        issue: row_opt_i64(row, "issue")?,
        kind: row_str(row, "kind")?,
        reference: row_str(row, "ref")?,
        machine: row_opt_str(row, "machine")?,
    })
}

fn decode_dependency(row: &SqlRow) -> Result<DependencyRow, PluginError> {
    Ok(DependencyRow {
        subject_kind: row_str(row, "subject_kind")?,
        subject_id: row_str(row, "subject_id")?,
        connection_id: row_str(row, "connection_id")?,
        capability: row_str(row, "capability")?,
        origin: row_str(row, "origin")?,
        thread_id: row_opt_i64(row, "thread_id")?,
        created_at_ms: row_i64(row, "created_at_ms")?,
        last_used_at_ms: row_opt_i64(row, "last_used_at_ms")?,
    })
}
