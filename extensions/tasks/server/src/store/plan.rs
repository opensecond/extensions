//! CRUD operations over `plugin_tasks_plan_steps`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{TasksStore, row_i32, row_i64, row_opt_i32, row_opt_i64, row_opt_str, row_str};

const PLAN_STEP_COLS: &str = "\
    id, thread_id, issue, step, parent, position, title, state, note, link, \
    started, finished, created, updated, blocked_reason, pre_block_state, pre_block_note";

/// Row representation of `plugin_tasks_plan_steps`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlanStepRow {
    /// Autoincrement step row identifier.
    pub id: i64,
    /// Owning thread room identifier.
    pub thread_id: i64,
    /// Linked task number.
    pub issue: i64,
    /// Step number within the task's plan.
    pub step: i32,
    /// Optional parent step number.
    pub parent: Option<i32>,
    /// Display order position.
    pub position: i32,
    /// Step title.
    pub title: String,
    /// Lifecycle state (`todo`, `doing`, `done`, `blocked`, `skipped`).
    pub state: String,
    /// Optional step note.
    pub note: Option<String>,
    /// Optional reference link.
    pub link: Option<String>,
    /// Optional start timestamp (ms).
    pub started: Option<i64>,
    /// Optional finish timestamp (ms).
    pub finished: Option<i64>,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
    /// Optional explanation when blocked.
    pub blocked_reason: Option<String>,
    /// Optional state saved prior to blocking.
    pub pre_block_state: Option<String>,
    /// Optional note saved prior to blocking.
    pub pre_block_note: Option<String>,
}

/// Input payload for creating or replacing a plan step in `plugin_tasks_plan_steps`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewPlanStep {
    /// Step number within the plan.
    pub step: i32,
    /// Optional parent step number.
    pub parent: Option<i32>,
    /// Display order position.
    pub position: i32,
    /// Step title.
    pub title: String,
    /// Initial state (defaults to `"todo"`).
    pub state: String,
    /// Optional note.
    pub note: Option<String>,
    /// Optional link.
    pub link: Option<String>,
    /// Optional start timestamp (ms).
    pub started: Option<i64>,
    /// Optional finish timestamp (ms).
    pub finished: Option<i64>,
    /// Optional blocked reason.
    pub blocked_reason: Option<String>,
    /// Optional saved pre-block state.
    pub pre_block_state: Option<String>,
    /// Optional saved pre-block note.
    pub pre_block_note: Option<String>,
}

impl Default for NewPlanStep {
    fn default() -> Self {
        Self {
            step: 0,
            parent: None,
            position: 0,
            title: String::new(),
            state: "todo".to_owned(),
            note: None,
            link: None,
            started: None,
            finished: None,
            blocked_reason: None,
            pre_block_state: None,
            pre_block_note: None,
        }
    }
}

/// Partial state transition payload for [`TasksStore::update_step_state`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PlanStepStateUpdate {
    /// New lifecycle state.
    pub state: String,
    /// Optional note override (`Some(None)` clears).
    pub note: Option<Option<String>>,
    /// Optional start timestamp override.
    pub started: Option<Option<i64>>,
    /// Optional finish timestamp override.
    pub finished: Option<Option<i64>>,
    /// Optional blocked reason override.
    pub blocked_reason: Option<Option<String>>,
    /// Optional pre-block state override.
    pub pre_block_state: Option<Option<String>>,
    /// Optional pre-block note override.
    pub pre_block_note: Option<Option<String>>,
    /// Modification timestamp (ms).
    pub updated: i64,
}

impl TasksStore {
    /// Lists all plan steps for `thread_id`, ordered by `position ASC, step ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_plan_steps(&self, thread_id: i64) -> Result<Vec<PlanStepRow>, PluginError> {
        let sql = format!(
            "SELECT {PLAN_STEP_COLS} FROM plugin_tasks_plan_steps \
             WHERE thread_id = ? ORDER BY position ASC, step ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(thread_id)])
            .await?;
        rows.iter().map(decode_plan_step).collect()
    }

    /// Replaces the entire plan for `thread_id` (and `issue`) with `steps`, returning the stored
    /// rows in order.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if deleting old steps or inserting new steps fails.
    pub async fn replace_plan(
        &self,
        thread_id: i64,
        issue: i64,
        steps: &[NewPlanStep],
        now_ms: i64,
    ) -> Result<Vec<PlanStepRow>, PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_tasks_plan_steps WHERE thread_id = ? OR issue = ?",
                vec![SqlParam::Integer(thread_id), SqlParam::Integer(issue)],
            )
            .await?;

        let mut inserted = Vec::with_capacity(steps.len());
        let mut max_step: Option<i32> = None;
        for step in steps {
            let row = self
                .insert_plan_step(thread_id, issue, step, now_ms)
                .await?;
            max_step = Some(max_step.map_or(row.step, |cur| cur.max(row.step)));
            inserted.push(row);
        }

        self.handle
            .execute(
                "UPDATE plugin_tasks_thread_work \
                 SET plan_updated = ?, plan_last_step = ? WHERE room_id = ?",
                vec![
                    SqlParam::Integer(now_ms),
                    SqlParam::from(max_step),
                    SqlParam::Integer(thread_id),
                ],
            )
            .await?;

        Ok(inserted)
    }

    /// Inserts or updates a single plan step keyed by `(issue, step)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or mutating `plugin_tasks_plan_steps` fails.
    pub async fn upsert_step(
        &self,
        thread_id: i64,
        issue: i64,
        step: &NewPlanStep,
        now_ms: i64,
    ) -> Result<PlanStepRow, PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT id FROM plugin_tasks_plan_steps WHERE issue = ? AND step = ?",
                vec![SqlParam::Integer(issue), SqlParam::from(step.step)],
            )
            .await?;

        if let Some(row) = existing.first() {
            let id = row_i64(row, "id")?;
            let sql = format!(
                "UPDATE plugin_tasks_plan_steps \
                 SET thread_id = ?, parent = ?, position = ?, title = ?, state = ?, note = ?, \
                     link = ?, started = ?, finished = ?, updated = ?, blocked_reason = ?, \
                     pre_block_state = ?, pre_block_note = ? \
                 WHERE id = ? RETURNING {PLAN_STEP_COLS}"
            );
            let rows = self
                .handle
                .query(
                    &sql,
                    vec![
                        SqlParam::Integer(thread_id),
                        SqlParam::from(step.parent),
                        SqlParam::from(step.position),
                        SqlParam::Text(step.title.clone()),
                        SqlParam::Text(step.state.clone()),
                        SqlParam::from(step.note.clone()),
                        SqlParam::from(step.link.clone()),
                        SqlParam::from(step.started),
                        SqlParam::from(step.finished),
                        SqlParam::Integer(now_ms),
                        SqlParam::from(step.blocked_reason.clone()),
                        SqlParam::from(step.pre_block_state.clone()),
                        SqlParam::from(step.pre_block_note.clone()),
                        SqlParam::Integer(id),
                    ],
                )
                .await?;
            let Some(updated) = rows.first() else {
                return Err(PluginError::Storage(
                    "update plugin_tasks_plan_steps returned no row".to_owned(),
                ));
            };
            return decode_plan_step(updated);
        }

        self.insert_plan_step(thread_id, issue, step, now_ms).await
    }

    /// Transitions the state (and optional metadata) of `step` in `thread_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn update_step_state(
        &self,
        thread_id: i64,
        step: i32,
        update: &PlanStepStateUpdate,
    ) -> Result<Option<PlanStepRow>, PluginError> {
        let mut sets: Vec<&'static str> = vec!["state = ?", "updated = ?"];
        let mut params: Vec<SqlParam> = vec![
            SqlParam::Text(update.state.clone()),
            SqlParam::Integer(update.updated),
        ];

        if let Some(note) = &update.note {
            sets.push("note = ?");
            params.push(SqlParam::from(note.clone()));
        }
        if let Some(started) = update.started {
            sets.push("started = ?");
            params.push(SqlParam::from(started));
        }
        if let Some(finished) = update.finished {
            sets.push("finished = ?");
            params.push(SqlParam::from(finished));
        }
        if let Some(reason) = &update.blocked_reason {
            sets.push("blocked_reason = ?");
            params.push(SqlParam::from(reason.clone()));
        }
        if let Some(pre_state) = &update.pre_block_state {
            sets.push("pre_block_state = ?");
            params.push(SqlParam::from(pre_state.clone()));
        }
        if let Some(pre_note) = &update.pre_block_note {
            sets.push("pre_block_note = ?");
            params.push(SqlParam::from(pre_note.clone()));
        }

        let sql = format!(
            "UPDATE plugin_tasks_plan_steps SET {} \
             WHERE thread_id = ? AND step = ? RETURNING {PLAN_STEP_COLS}",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(thread_id));
        params.push(SqlParam::from(step));

        let rows = self.handle.query(&sql, params).await?;
        rows.first().map(decode_plan_step).transpose()
    }

    /// Deletes all plan steps belonging to `thread_id`, returning the number of deleted rows.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_plan_for_room(&self, thread_id: i64) -> Result<u64, PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_tasks_plan_steps WHERE thread_id = ?",
                vec![SqlParam::Integer(thread_id)],
            )
            .await
    }

    async fn insert_plan_step(
        &self,
        thread_id: i64,
        issue: i64,
        step: &NewPlanStep,
        now_ms: i64,
    ) -> Result<PlanStepRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_plan_steps \
             (thread_id, issue, step, parent, position, title, state, note, link, \
              started, finished, created, updated, blocked_reason, pre_block_state, \
              pre_block_note) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) \
             RETURNING {PLAN_STEP_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(thread_id),
                    SqlParam::Integer(issue),
                    SqlParam::from(step.step),
                    SqlParam::from(step.parent),
                    SqlParam::from(step.position),
                    SqlParam::Text(step.title.clone()),
                    SqlParam::Text(step.state.clone()),
                    SqlParam::from(step.note.clone()),
                    SqlParam::from(step.link.clone()),
                    SqlParam::from(step.started),
                    SqlParam::from(step.finished),
                    SqlParam::Integer(now_ms),
                    SqlParam::Integer(now_ms),
                    SqlParam::from(step.blocked_reason.clone()),
                    SqlParam::from(step.pre_block_state.clone()),
                    SqlParam::from(step.pre_block_note.clone()),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_plan_steps returned no row".to_owned(),
            ));
        };
        decode_plan_step(row)
    }
}

fn decode_plan_step(row: &SqlRow) -> Result<PlanStepRow, PluginError> {
    Ok(PlanStepRow {
        id: row_i64(row, "id")?,
        thread_id: row_i64(row, "thread_id")?,
        issue: row_i64(row, "issue")?,
        step: row_i32(row, "step")?,
        parent: row_opt_i32(row, "parent")?,
        position: row_i32(row, "position")?,
        title: row_str(row, "title")?,
        state: row_str(row, "state")?,
        note: row_opt_str(row, "note")?,
        link: row_opt_str(row, "link")?,
        started: row_opt_i64(row, "started")?,
        finished: row_opt_i64(row, "finished")?,
        created: row_i64(row, "created")?,
        updated: row_i64(row, "updated")?,
        blocked_reason: row_opt_str(row, "blocked_reason")?,
        pre_block_state: row_opt_str(row, "pre_block_state")?,
        pre_block_note: row_opt_str(row, "pre_block_note")?,
    })
}
