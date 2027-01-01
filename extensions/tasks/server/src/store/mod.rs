//! `PluginStoreHandle`-backed persistence layer for `opensecond-plugin-tasks`.
//!
//! Every SQL statement executed through [`TasksStore`] targets only plugin-private
//! `plugin_tasks_*` tables and avoids `ON CONFLICT` syntax so it passes strict
//! `PluginStore` namespace validation.

pub mod plan;
pub mod proposals;
pub mod scopes;
pub mod tasks;
#[cfg(test)]
pub(crate) mod test_sqlite;
pub mod work_items;
pub mod workers;

use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

use crate::host::TasksSummary;

/// Maximum bind parameters per `IN (...)` chunk to stay well below `SQLite`'s variable limit.
pub(crate) const SQL_IN_CHUNK_SIZE: usize = 500;

/// Maximum optimistic-retry attempts when bumping `plugin_tasks_seq`.
const SEQ_MAX_ATTEMPTS: usize = 16;

/// Cloneable handle providing typed CRUD operations over all `plugin_tasks_*` tables.
#[derive(Clone, Debug)]
pub struct TasksStore {
    handle: PluginStoreHandle,
}

impl TasksStore {
    /// Creates a new [`TasksStore`] backed by `handle`.
    #[must_use]
    pub const fn new(handle: PluginStoreHandle) -> Self {
        Self { handle }
    }

    /// Returns a reference to the underlying [`PluginStoreHandle`].
    #[must_use]
    pub const fn handle(&self) -> &PluginStoreHandle {
        &self.handle
    }

    /// Allocates the next monotonically increasing task identifier from `plugin_tasks_seq`.
    ///
    /// If the sequence row (`id = 1`) does not exist yet, it is initialized from
    /// `COALESCE(MAX(task_id), 0) + 1` in `plugin_tasks_thread_work`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if reading or updating `plugin_tasks_seq` fails or if
    /// optimistic compare-and-swap retries are exhausted.
    pub async fn next_task_id(&self) -> Result<i64, PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT next_task_id FROM plugin_tasks_seq WHERE id = 1",
                Vec::new(),
            )
            .await?;

        if existing.is_empty() {
            let max_rows = self
                .handle
                .query(
                    "SELECT COALESCE(MAX(task_id), 0) AS max_id FROM plugin_tasks_thread_work",
                    Vec::new(),
                )
                .await?;
            let max_id = match max_rows.first() {
                Some(row) => row_i64(row, "max_id")?,
                None => 0,
            };
            let seed = max_id.saturating_add(1).max(1);
            self.handle
                .execute(
                    "INSERT OR IGNORE INTO plugin_tasks_seq (id, next_task_id) VALUES (1, ?)",
                    vec![SqlParam::Integer(seed)],
                )
                .await?;
        }

        for _ in 0..SEQ_MAX_ATTEMPTS {
            let rows = self
                .handle
                .query(
                    "SELECT next_task_id FROM plugin_tasks_seq WHERE id = 1",
                    Vec::new(),
                )
                .await?;
            let Some(row) = rows.first() else {
                return Err(PluginError::Storage(
                    "plugin_tasks_seq row id=1 missing after initialization".to_owned(),
                ));
            };
            let current = row_i64(row, "next_task_id")?.max(1);
            let next = current.checked_add(1).ok_or_else(|| {
                PluginError::Storage("plugin_tasks_seq overflowed i64".to_owned())
            })?;
            let affected = self
                .handle
                .execute(
                    "UPDATE plugin_tasks_seq SET next_task_id = ? WHERE id = 1 AND next_task_id = ?",
                    vec![SqlParam::Integer(next), SqlParam::Integer(current)],
                )
                .await?;
            if affected > 0 {
                return Ok(current);
            }
        }

        Err(PluginError::Storage(
            "failed to allocate task_id from plugin_tasks_seq after retries".to_owned(),
        ))
    }

    /// Computes live aggregate counts across `plugin_tasks_thread_work`, `plugin_tasks_goals`,
    /// and `plugin_tasks_message_proposals`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if any summary query or row decode fails.
    pub async fn summary_counts(&self) -> Result<TasksSummary, PluginError> {
        let task_rows = self
            .handle
            .query(
                "SELECT \
                 COALESCE(SUM(CASE WHEN status NOT IN ('done', 'canceled', 'cancelled', 'waiting') THEN 1 ELSE 0 END), 0) AS active_count, \
                 COALESCE(SUM(CASE WHEN status = 'waiting' THEN 1 ELSE 0 END), 0) AS waiting_count, \
                 COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS done_count, \
                 COALESCE(SUM(CASE WHEN work_kind = 'issue' THEN 1 ELSE 0 END), 0) AS issues_count \
                 FROM plugin_tasks_thread_work",
                Vec::new(),
            )
            .await?;

        let (active_count, waiting_count, done_count, issues_count) = match task_rows.first() {
            Some(row) => (
                row_u64(row, "active_count")?,
                row_u64(row, "waiting_count")?,
                row_u64(row, "done_count")?,
                row_u64(row, "issues_count")?,
            ),
            None => (0, 0, 0, 0),
        };

        let goal_rows = self
            .handle
            .query("SELECT COUNT(*) AS cnt FROM plugin_tasks_goals", Vec::new())
            .await?;
        let goals_count = match goal_rows.first() {
            Some(row) => row_u64(row, "cnt")?,
            None => 0,
        };

        let proposal_rows = self
            .handle
            .query(
                "SELECT body FROM plugin_tasks_message_proposals",
                Vec::new(),
            )
            .await?;
        let mut open_proposals_count: u64 = 0;
        for row in &proposal_rows {
            let body = row_str(row, "body")?;
            if proposals::is_proposal_open(&body) {
                open_proposals_count = open_proposals_count.saturating_add(1);
            }
        }

        Ok(TasksSummary {
            active_count,
            waiting_count,
            done_count,
            goals_count,
            issues_count,
            open_proposals_count,
        })
    }

    /// Removes or detaches all `plugin_tasks_*` rows referencing `room_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if any cleanup query or mutation fails.
    pub async fn on_room_deleted(&self, room_id: i64) -> Result<(), PluginError> {
        let task_rows = self
            .handle
            .query(
                "SELECT task_id FROM plugin_tasks_thread_work WHERE room_id = ?",
                vec![SqlParam::Integer(room_id)],
            )
            .await?;
        let task_id = match task_rows.first() {
            Some(row) => Some(row_i64(row, "task_id")?),
            None => None,
        };

        let room_param = || vec![SqlParam::Integer(room_id)];
        for sql in [
            "DELETE FROM plugin_tasks_plan_steps WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_artifacts WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_links WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_goal_links WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_work_assignments WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_work_evidence WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_work_checks WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_work_events WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_chrome_tasks WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_dependencies WHERE thread_id = ?",
            "DELETE FROM plugin_tasks_items WHERE room_id = ?",
            "DELETE FROM plugin_tasks_work_items WHERE room_id = ?",
            "DELETE FROM plugin_tasks_proposals WHERE room_id = ?",
            "DELETE FROM plugin_tasks_room_links WHERE room_id = ?",
            "UPDATE plugin_tasks_goals SET room_id = NULL WHERE room_id = ?",
            "UPDATE plugin_tasks_thread_work SET origin_room = NULL WHERE origin_room = ?",
            "UPDATE plugin_tasks_thread_work SET parent_thread_id = NULL WHERE parent_thread_id = ?",
            "UPDATE plugin_tasks_thread_work SET fixed_by_thread_id = NULL WHERE fixed_by_thread_id = ?",
            "UPDATE plugin_tasks_thread_work SET root_thread_id = NULL WHERE root_thread_id = ?",
        ] {
            self.handle.execute(sql, room_param()).await?;
        }

        self.handle
            .execute(
                "DELETE FROM plugin_tasks_work_relations WHERE from_thread_id = ? OR to_thread_id = ?",
                vec![SqlParam::Integer(room_id), SqlParam::Integer(room_id)],
            )
            .await?;

        if let Some(tid) = task_id {
            for sql in [
                "DELETE FROM plugin_tasks_workers WHERE task = ?",
                "DELETE FROM plugin_tasks_streams WHERE task = ?",
                "DELETE FROM plugin_tasks_chrome_tasks WHERE task = ?",
            ] {
                self.handle
                    .execute(sql, vec![SqlParam::Integer(tid)])
                    .await?;
            }
        }

        self.handle
            .execute(
                "DELETE FROM plugin_tasks_thread_work WHERE room_id = ?",
                room_param(),
            )
            .await?;

        Ok(())
    }

    /// Removes all `plugin_tasks_*` rows owned by `space_id`, cascading through thread rows and
    /// goal links belonging to that space.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if any cleanup query or mutation fails.
    pub async fn on_space_deleted(&self, space_id: i64) -> Result<(), PluginError> {
        let room_rows = self
            .handle
            .query(
                "SELECT room_id FROM plugin_tasks_thread_work WHERE space_id = ?",
                vec![SqlParam::Integer(space_id)],
            )
            .await?;
        for row in &room_rows {
            let room_id = row_i64(row, "room_id")?;
            self.on_room_deleted(room_id).await?;
        }

        let goal_rows = self
            .handle
            .query(
                "SELECT id FROM plugin_tasks_goals WHERE space_id = ?",
                vec![SqlParam::Integer(space_id)],
            )
            .await?;
        for row in &goal_rows {
            let goal_id = row_i64(row, "id")?;
            self.handle
                .execute(
                    "DELETE FROM plugin_tasks_goal_links WHERE goal_id = ?",
                    vec![SqlParam::Integer(goal_id)],
                )
                .await?;
        }

        let space_param = || vec![SqlParam::Integer(space_id)];
        for sql in [
            "DELETE FROM plugin_tasks_goals WHERE space_id = ?",
            "DELETE FROM plugin_tasks_items WHERE space_id = ?",
            "DELETE FROM plugin_tasks_work_items WHERE space_id = ?",
            "DELETE FROM plugin_tasks_views WHERE space_id = ?",
            "DELETE FROM plugin_tasks_room_links WHERE space_id = ?",
            "DELETE FROM plugin_tasks_thread_work WHERE space_id = ?",
        ] {
            self.handle.execute(sql, space_param()).await?;
        }

        Ok(())
    }

    /// Filters `open_room_ids` to rooms that have a non-done, non-canceled row in
    /// `plugin_tasks_thread_work`, ordered by `updated` descending then `room_id` descending.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying `plugin_tasks_thread_work` or decoding rows
    /// fails.
    pub async fn active_thread_ids_from(
        &self,
        open_room_ids: &[i64],
    ) -> Result<Vec<i64>, PluginError> {
        if open_room_ids.is_empty() {
            return Ok(Vec::new());
        }

        let mut active: Vec<(i64, i64)> = Vec::new();
        for chunk in open_room_ids.chunks(SQL_IN_CHUNK_SIZE) {
            let placeholders = sql_placeholders(chunk.len());
            let sql = format!(
                "SELECT room_id, updated FROM plugin_tasks_thread_work \
                 WHERE room_id IN ({placeholders}) \
                 AND status NOT IN ('done', 'canceled', 'cancelled')"
            );
            let params: Vec<SqlParam> = chunk.iter().copied().map(SqlParam::Integer).collect();
            let rows = self.handle.query(&sql, params).await?;
            for row in &rows {
                let room_id = row_i64(row, "room_id")?;
                let updated = row_i64(row, "updated")?;
                active.push((updated, room_id));
            }
        }

        active.sort_unstable_by(|a, b| b.cmp(a));
        active.dedup_by_key(|(_, room_id)| *room_id);
        Ok(active.into_iter().map(|(_, room_id)| room_id).collect())
    }
}

/// Builds a comma-separated list of `count` positional `?` placeholders.
pub(crate) fn sql_placeholders(count: usize) -> String {
    let mut out = String::with_capacity(count.saturating_mul(2));
    for idx in 0..count {
        if idx > 0 {
            out.push(',');
        }
        out.push('?');
    }
    out
}

fn require_col<'a>(row: &'a SqlRow, col: &str) -> Result<&'a Value, PluginError> {
    row.get(col)
        .ok_or_else(|| PluginError::Storage(format!("missing column '{col}'")))
}

/// Decodes a required `i64` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is not an integer.
pub fn row_i64(row: &SqlRow, col: &str) -> Result<i64, PluginError> {
    let val = require_col(row, col)?;
    val.as_i64()
        .ok_or_else(|| PluginError::Storage(format!("column '{col}' expected integer, got {val}")))
}

/// Decodes a nullable `i64` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is neither `NULL` nor an integer.
pub fn row_opt_i64(row: &SqlRow, col: &str) -> Result<Option<i64>, PluginError> {
    let val = require_col(row, col)?;
    if val.is_null() {
        return Ok(None);
    }
    val.as_i64().map(Some).ok_or_else(|| {
        PluginError::Storage(format!(
            "column '{col}' expected nullable integer, got {val}"
        ))
    })
}

/// Decodes a required `i32` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing, is not an integer, or overflows `i32`.
pub fn row_i32(row: &SqlRow, col: &str) -> Result<i32, PluginError> {
    let raw = row_i64(row, col)?;
    i32::try_from(raw)
        .map_err(|_| PluginError::Storage(format!("column '{col}' value {raw} out of i32 range")))
}

/// Decodes a nullable `i32` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing, is not an integer/`NULL`, or overflows
/// `i32`.
pub fn row_opt_i32(row: &SqlRow, col: &str) -> Result<Option<i32>, PluginError> {
    let Some(raw) = row_opt_i64(row, col)? else {
        return Ok(None);
    };
    i32::try_from(raw)
        .map(Some)
        .map_err(|_| PluginError::Storage(format!("column '{col}' value {raw} out of i32 range")))
}

/// Decodes a required `String` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is not text.
pub fn row_str(row: &SqlRow, col: &str) -> Result<String, PluginError> {
    let val = require_col(row, col)?;
    val.as_str()
        .map(ToOwned::to_owned)
        .ok_or_else(|| PluginError::Storage(format!("column '{col}' expected text, got {val}")))
}

/// Decodes a nullable `String` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is neither `NULL` nor text.
pub fn row_opt_str(row: &SqlRow, col: &str) -> Result<Option<String>, PluginError> {
    let val = require_col(row, col)?;
    if val.is_null() {
        return Ok(None);
    }
    let Some(s) = val.as_str() else {
        return Err(PluginError::Storage(format!(
            "column '{col}' expected nullable text, got {val}"
        )));
    };
    Ok(Some(s.to_owned()))
}

/// Decodes a required boolean column (`0`/`1` integer or JSON boolean) from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is not a boolean/integer.
pub fn row_bool(row: &SqlRow, col: &str) -> Result<bool, PluginError> {
    let val = require_col(row, col)?;
    if let Some(b) = val.as_bool() {
        return Ok(b);
    }
    if let Some(n) = val.as_i64() {
        return Ok(n != 0);
    }
    Err(PluginError::Storage(format!(
        "column '{col}' expected boolean or integer, got {val}"
    )))
}

/// Decodes a nullable `f64` column from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is neither `NULL` nor numeric.
pub fn row_opt_f64(row: &SqlRow, col: &str) -> Result<Option<f64>, PluginError> {
    let val = require_col(row, col)?;
    if val.is_null() {
        return Ok(None);
    }
    val.as_f64().map(Some).ok_or_else(|| {
        PluginError::Storage(format!(
            "column '{col}' expected nullable number, got {val}"
        ))
    })
}

/// Decodes a required `f64` column from a [`SqlRow`].
pub(crate) fn row_f64(row: &SqlRow, col: &str) -> Result<f64, PluginError> {
    let val = require_col(row, col)?;
    val.as_f64()
        .ok_or_else(|| PluginError::Storage(format!("column '{col}' expected number, got {val}")))
}

/// Decodes a required non-negative `u64` column (such as `COUNT(*)` or `SUM(...)`) from a
/// [`SqlRow`].
pub(crate) fn row_u64(row: &SqlRow, col: &str) -> Result<u64, PluginError> {
    let raw = row_i64(row, col)?;
    u64::try_from(raw).map_err(|_| {
        PluginError::Storage(format!(
            "column '{col}' expected non-negative integer, got {raw}"
        ))
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::plan::{NewPlanStep, PlanStepStateUpdate};
    use super::scopes::{
        AreaPatch, GoalLinkRow, GoalPatch, NewArea, NewGoal, NewProject, NewSavedView,
        ProjectPatch, SavedViewPatch,
    };
    use super::tasks::{
        DependencyRow, NewArtifact, NewThreadWork, TaskLinkRow, ThreadWorkFilter, ThreadWorkPatch,
    };
    use super::test_sqlite::test_store;
    use super::work_items::{
        NewWorkAssignment, NewWorkCheck, NewWorkEvent, NewWorkEvidence, NewWorkRelation,
        WorkCheckPatch,
    };
    use super::workers::{ChromeTaskRow, NewWorker, StreamRow};
    use super::*;

    #[tokio::test]
    async fn next_task_id_seeds_from_max_and_increments() -> Result<(), PluginError> {
        let store = test_store().await?;

        // First allocation on an empty table starts at 1.
        assert_eq!(store.next_task_id().await?, 1);
        assert_eq!(store.next_task_id().await?, 2);

        // Fresh store with an existing thread_work row at task_id = 41 seeds at 42.
        let seeded = test_store().await?;
        seeded
            .create_thread_work(&NewThreadWork {
                room_id: 100,
                task_id: Some(41),
                title: "Pre-existing".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;
        assert_eq!(seeded.next_task_id().await?, 42);
        assert_eq!(seeded.next_task_id().await?, 43);
        Ok(())
    }

    #[tokio::test]
    async fn summary_counts_and_active_thread_ids() -> Result<(), PluginError> {
        let store = test_store().await?;

        store
            .create_thread_work(&NewThreadWork {
                room_id: 10,
                title: "Active work".to_owned(),
                status: "working".to_owned(),
                work_kind: "issue".to_owned(),
                updated: 300,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 11,
                title: "Waiting task".to_owned(),
                status: "waiting".to_owned(),
                work_kind: "issue".to_owned(),
                updated: 500,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 12,
                title: "Done subtask".to_owned(),
                status: "done".to_owned(),
                work_kind: "subtask".to_owned(),
                updated: 700,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 13,
                title: "Canceled issue".to_owned(),
                status: "canceled".to_owned(),
                work_kind: "issue".to_owned(),
                updated: 800,
                ..NewThreadWork::default()
            })
            .await?;

        store
            .create_goal(&NewGoal {
                space_id: Some(1),
                room_id: Some(10),
                title: "Ship v1".to_owned(),
                status: "active".to_owned(),
                created_at_ms: 100,
                updated_at_ms: 100,
                ..NewGoal::default()
            })
            .await?;

        store
            .create_proposal(1000, r#"{"state":"proposed","title":"Do A"}"#)
            .await?;
        store
            .create_proposal(1001, r#"{"state":"accepted","title":"Done B"}"#)
            .await?;

        let summary = store.summary_counts().await?;
        assert_eq!(summary.active_count, 1);
        assert_eq!(summary.waiting_count, 1);
        assert_eq!(summary.done_count, 1);
        assert_eq!(summary.goals_count, 1);
        assert_eq!(summary.issues_count, 3);
        assert_eq!(summary.open_proposals_count, 1);

        let active = store.active_thread_ids_from(&[10, 11, 12, 13, 999]).await?;
        assert_eq!(active, vec![11, 10]);
        assert_eq!(store.active_thread_ids_from(&[]).await?.len(), 0);
        Ok(())
    }

    #[tokio::test]
    async fn room_deletion_cascades() -> Result<(), PluginError> {
        let store = test_store().await?;

        let work = store
            .create_thread_work(&NewThreadWork {
                room_id: 50,
                space_id: 7,
                title: "Scoped room".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;
        store
            .replace_plan(
                50,
                work.task_id,
                &[NewPlanStep {
                    step: 1,
                    title: "Step one".to_owned(),
                    ..NewPlanStep::default()
                }],
                1000,
            )
            .await?;
        store
            .add_artifact(&NewArtifact {
                thread_id: 50,
                issue: work.task_id,
                reference: "file://a.txt".to_owned(),
                kind: "file".to_owned(),
                at: 1000,
                ..NewArtifact::default()
            })
            .await?;
        store
            .upsert_link(&TaskLinkRow {
                thread_id: 50,
                issue: Some(work.task_id),
                kind: "pr".to_owned(),
                reference: "https://example.invalid/pr/1".to_owned(),
                machine: None,
            })
            .await?;
        store
            .upsert_assignment(&NewWorkAssignment {
                thread_id: 50,
                principal_kind: "agent".to_owned(),
                agent_id: Some("a1".to_owned()),
                role: "owner".to_owned(),
                assigned_by: None,
                assigned_at_ms: 1000,
            })
            .await?;
        store
            .upsert_worker(&NewWorker {
                task: work.task_id,
                run: "run-1".to_owned(),
                key: "k1".to_owned(),
                state: "running".to_owned(),
                ..NewWorker::default()
            })
            .await?;

        store.on_room_deleted(50).await?;
        assert!(store.get_by_room(50).await?.is_none());
        assert_eq!(store.list_plan_steps(50).await?.len(), 0);
        assert_eq!(store.list_artifacts_for_room(50).await?.len(), 0);
        assert_eq!(store.list_links_for_room(50).await?.len(), 0);
        assert_eq!(store.list_assignments(50).await?.len(), 0);
        assert_eq!(store.list_workers(Some(work.task_id), None).await?.len(), 0);
        Ok(())
    }

    #[tokio::test]
    async fn space_deletion_cascades() -> Result<(), PluginError> {
        let store = test_store().await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 60,
                space_id: 9,
                title: "Space 9 work".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;
        let goal = store
            .create_goal(&NewGoal {
                space_id: Some(9),
                title: "Space 9 goal".to_owned(),
                status: "active".to_owned(),
                created_at_ms: 100,
                updated_at_ms: 100,
                ..NewGoal::default()
            })
            .await?;
        store
            .link_goal(&GoalLinkRow {
                goal_id: goal.id,
                target_kind: "thread".to_owned(),
                target_id: "60".to_owned(),
                thread_id: Some(60),
                created_at_ms: 100,
            })
            .await?;

        store.on_space_deleted(9).await?;
        assert!(store.get_by_room(60).await?.is_none());
        assert!(store.get_goal(goal.id).await?.is_none());
        assert_eq!(store.list_goal_links(goal.id).await?.len(), 0);
        Ok(())
    }

    #[tokio::test]
    async fn tasks_thread_work_crud() -> Result<(), PluginError> {
        let store = test_store().await?;

        let created = store
            .create_thread_work(&NewThreadWork {
                room_id: 200,
                title: "Initial".to_owned(),
                space_id: 2,
                body: Some("Details".to_owned()),
                status: "todo".to_owned(),
                priority: 2,
                created: 10,
                updated: 10,
                ..NewThreadWork::default()
            })
            .await?;
        assert_eq!(created.room_id, 200);
        assert_eq!(created.task_id, 1);
        assert_eq!(created.fence_token, 1);
        assert_eq!(store.get_by_task_id(created.task_id).await?, Some(created));

        let patched = store
            .update_thread_work(
                200,
                &ThreadWorkPatch {
                    title: Some("Renamed".to_owned()),
                    body: Some(None),
                    priority: Some(5),
                    today: Some(true),
                    updated: Some(25),
                    ..ThreadWorkPatch::default()
                },
            )
            .await?;
        let Some(patched) = patched else {
            return Err(PluginError::Storage("expected patched row".to_owned()));
        };
        assert_eq!(patched.title, "Renamed");
        assert_eq!(patched.body, None);
        assert_eq!(patched.priority, 5);
        assert!(patched.today);

        assert!(
            store
                .set_ask(200, "Approve deploy?", Some("2027-01-02"), 30, 30)
                .await?
        );
        let asked = store.get_by_room(200).await?;
        assert_eq!(asked.as_ref().map(|r| r.status.as_str()), Some("waiting"));
        assert_eq!(
            asked.as_ref().and_then(|r| r.action.as_deref()),
            Some("Approve deploy?")
        );

        assert!(
            store
                .clear_ask(200, Some("Approved"), Some("working"), 40)
                .await?
        );
        let cleared = store.get_by_room(200).await?;
        assert_eq!(cleared.as_ref().map(|r| r.status.as_str()), Some("working"));
        assert_eq!(cleared.as_ref().and_then(|r| r.action.as_deref()), None);
        assert_eq!(
            cleared.as_ref().and_then(|r| r.decision.as_deref()),
            Some("Approved")
        );

        assert_eq!(store.bump_fence(200, 50).await?, Some(2));
        assert_eq!(store.bump_fence(200, 51).await?, Some(3));
        assert_eq!(store.bump_fence(999, 51).await?, None);

        assert!(
            store
                .assign_room(200, "agent", Some("worker-1"), Some("lead-1"), 60)
                .await?
        );
        let assigned = store.get_by_room(200).await?;
        assert_eq!(
            assigned
                .as_ref()
                .and_then(|r| r.assignee_agent_id.as_deref()),
            Some("worker-1")
        );

        let listed = store
            .list_thread_work(&ThreadWorkFilter {
                space_id: Some(2),
                status: Some("working".to_owned()),
                work_kind: Some("issue".to_owned()),
                include_done: false,
            })
            .await?;
        assert_eq!(listed.len(), 1);
        assert!(store.delete_by_room(200).await?);
        assert!(!store.delete_by_room(200).await?);
        Ok(())
    }

    #[tokio::test]
    async fn tasks_artifacts_links_and_dependencies_crud() -> Result<(), PluginError> {
        let store = test_store().await?;
        let created = store
            .create_thread_work(&NewThreadWork {
                room_id: 201,
                title: "Artifacts host".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;

        let art = store
            .add_artifact(&NewArtifact {
                thread_id: 201,
                issue: created.task_id,
                reference: "blob://1".to_owned(),
                kind: "report".to_owned(),
                caption: Some("Build output".to_owned()),
                at: 70,
                data: Some("{}".to_owned()),
                round: Some(1),
                round_label: Some("r1".to_owned()),
                position: 0,
            })
            .await?;
        assert_eq!(store.get_artifact(art.id).await?, Some(art));
        assert_eq!(store.list_artifacts_for_room(201).await?.len(), 1);
        assert_eq!(
            store.list_artifacts_for_task(created.task_id).await?.len(),
            1
        );

        let link = TaskLinkRow {
            thread_id: 201,
            issue: Some(created.task_id),
            kind: "repo".to_owned(),
            reference: "opensecond/extensions".to_owned(),
            machine: Some("box-1".to_owned()),
        };
        store.upsert_link(&link).await?;
        assert_eq!(store.list_links_for_room(201).await?, vec![link]);
        assert!(
            store
                .delete_link(201, "repo", "opensecond/extensions")
                .await?
        );
        assert_eq!(store.list_links_for_room(201).await?.len(), 0);

        let dep = DependencyRow {
            subject_kind: "task".to_owned(),
            subject_id: "1".to_owned(),
            connection_id: "conn-gh".to_owned(),
            capability: "read_pr".to_owned(),
            origin: "auto".to_owned(),
            thread_id: Some(201),
            created_at_ms: 80,
            last_used_at_ms: Some(90),
        };
        store.upsert_dependency(&dep).await?;
        assert_eq!(
            store.list_dependencies_for_connection("conn-gh").await?,
            vec![dep.clone()]
        );
        assert_eq!(
            store.list_dependencies_for_subject("task", "1").await?,
            vec![dep]
        );
        assert!(
            store
                .delete_dependency("task", "1", "conn-gh", "read_pr")
                .await?
        );
        assert_eq!(
            store
                .list_dependencies_for_connection("conn-gh")
                .await?
                .len(),
            0
        );
        Ok(())
    }

    #[tokio::test]
    async fn work_items_assignments_and_evidence() -> Result<(), PluginError> {
        let store = test_store().await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 300,
                title: "Work item".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;

        let a1 = store
            .upsert_assignment(&NewWorkAssignment {
                thread_id: 300,
                principal_kind: "agent".to_owned(),
                agent_id: Some("coder".to_owned()),
                role: "executor".to_owned(),
                assigned_by: Some("owner".to_owned()),
                assigned_at_ms: 100,
            })
            .await?;
        let a2 = store
            .upsert_assignment(&NewWorkAssignment {
                thread_id: 300,
                principal_kind: "agent".to_owned(),
                agent_id: Some("coder".to_owned()),
                role: "executor".to_owned(),
                assigned_by: Some("lead".to_owned()),
                assigned_at_ms: 200,
            })
            .await?;
        assert_eq!(a1.id, a2.id);
        assert_eq!(a2.assigned_by.as_deref(), Some("lead"));
        assert_eq!(store.list_assignments(300).await?.len(), 1);
        assert!(
            store
                .remove_assignment(300, "executor", "agent", Some("coder"))
                .await?
        );
        assert_eq!(store.list_assignments(300).await?.len(), 0);

        let e1 = store
            .upsert_evidence(&NewWorkEvidence {
                thread_id: 300,
                kind: "pr".to_owned(),
                external_uri: "https://example.invalid/pr/42".to_owned(),
                external_id: Some("42".to_owned()),
                commit_sha: Some("abc".to_owned()),
                state: "open".to_owned(),
                trust_level: "verified".to_owned(),
                source_plugin: "github".to_owned(),
                payload_json: "{}".to_owned(),
                observed_at_ms: 100,
                updated_at_ms: 100,
            })
            .await?;
        let e2 = store
            .upsert_evidence(&NewWorkEvidence {
                thread_id: 300,
                kind: "pr".to_owned(),
                external_uri: "https://example.invalid/pr/42".to_owned(),
                external_id: Some("42".to_owned()),
                commit_sha: Some("def".to_owned()),
                state: "merged".to_owned(),
                trust_level: "verified".to_owned(),
                source_plugin: "github".to_owned(),
                payload_json: r#"{"merged":true}"#.to_owned(),
                observed_at_ms: 100,
                updated_at_ms: 200,
            })
            .await?;
        assert_eq!(e1.id, e2.id);
        assert_eq!(e2.state, "merged");
        assert_eq!(store.list_evidence(300).await?.len(), 1);
        Ok(())
    }

    #[tokio::test]
    async fn work_items_checks_crud() -> Result<(), PluginError> {
        let store = test_store().await?;
        let chk = store
            .add_check(&NewWorkCheck {
                thread_id: 300,
                kind: "ci".to_owned(),
                label: "Unit tests".to_owned(),
                target_ref: Some("cargo test".to_owned()),
                required: true,
                status: "pending".to_owned(),
                created_at_ms: 100,
                updated_at_ms: 100,
            })
            .await?;
        let updated_chk = store
            .update_check(
                chk.id,
                &WorkCheckPatch {
                    status: Some("passed".to_owned()),
                    satisfied_by_evidence_id: Some(Some(1)),
                    satisfied_at_ms: Some(Some(250)),
                    updated_at_ms: 250,
                    ..WorkCheckPatch::default()
                },
            )
            .await?;
        assert_eq!(
            updated_chk.as_ref().map(|c| c.status.as_str()),
            Some("passed")
        );
        assert_eq!(store.list_checks(300).await?.len(), 1);
        assert!(store.delete_check(chk.id).await?);
        assert_eq!(store.list_checks(300).await?.len(), 0);
        Ok(())
    }

    #[tokio::test]
    async fn work_items_relations_events_and_status() -> Result<(), PluginError> {
        let store = test_store().await?;
        store
            .create_thread_work(&NewThreadWork {
                room_id: 301,
                title: "Work events".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;

        let rel = store
            .add_relation(&NewWorkRelation {
                from_thread_id: 301,
                to_thread_id: 302,
                kind: "blocks".to_owned(),
                note: Some("API dependency".to_owned()),
                created_by: "owner".to_owned(),
                created_at_ms: 100,
            })
            .await?;
        assert_eq!(store.list_relations(301).await?, vec![rel.clone()]);
        assert_eq!(store.list_relations(302).await?, vec![rel]);
        assert!(store.remove_relation(301, 302, "blocks").await?);
        assert_eq!(store.list_relations(301).await?.len(), 0);

        let ev1 = store
            .append_event(&NewWorkEvent {
                thread_id: 301,
                kind: "transition".to_owned(),
                from_status: Some("todo".to_owned()),
                to_status: Some("working".to_owned()),
                actor_kind: "agent".to_owned(),
                actor_id: Some("coder".to_owned()),
                reason: Some("started".to_owned()),
                evidence_id: None,
                payload_json: "{}".to_owned(),
                idempotency_key: Some("idem-1".to_owned()),
                at_ms: 300,
            })
            .await?;
        let ev2 = store
            .append_event(&NewWorkEvent {
                thread_id: 301,
                kind: "transition".to_owned(),
                from_status: Some("todo".to_owned()),
                to_status: Some("working".to_owned()),
                actor_kind: "agent".to_owned(),
                actor_id: Some("coder".to_owned()),
                reason: Some("duplicate".to_owned()),
                evidence_id: None,
                payload_json: "{}".to_owned(),
                idempotency_key: Some("idem-1".to_owned()),
                at_ms: 301,
            })
            .await?;
        assert_eq!(ev1.id, ev2.id);
        assert_eq!(store.list_events(301, Some(10)).await?.len(), 1);

        assert!(
            store
                .set_work_status(301, "done", Some("completed"), 400)
                .await?
        );
        let row = store.get_by_room(301).await?;
        assert_eq!(
            row.as_ref().and_then(|r| r.work_status.as_deref()),
            Some("done")
        );
        assert_eq!(
            row.as_ref().and_then(|r| r.closure_kind.as_deref()),
            Some("completed")
        );
        assert_eq!(row.as_ref().and_then(|r| r.first_done_at), Some(400));
        Ok(())
    }

    #[tokio::test]
    async fn plan_steps_crud() -> Result<(), PluginError> {
        let store = test_store().await?;
        let replaced = store
            .replace_plan(
                400,
                10,
                &[
                    NewPlanStep {
                        step: 1,
                        position: 0,
                        title: "Design".to_owned(),
                        state: "done".to_owned(),
                        ..NewPlanStep::default()
                    },
                    NewPlanStep {
                        step: 2,
                        position: 1,
                        title: "Implement".to_owned(),
                        state: "todo".to_owned(),
                        ..NewPlanStep::default()
                    },
                ],
                100,
            )
            .await?;
        assert_eq!(replaced.len(), 2);
        let upserted = store
            .upsert_step(
                400,
                10,
                &NewPlanStep {
                    step: 2,
                    position: 1,
                    title: "Implement cleanly".to_owned(),
                    state: "doing".to_owned(),
                    ..NewPlanStep::default()
                },
                200,
            )
            .await?;
        assert_eq!(upserted.id, replaced[1].id);
        let moved = store
            .update_step_state(
                400,
                2,
                &PlanStepStateUpdate {
                    state: "done".to_owned(),
                    note: Some(Some("Shipped".to_owned())),
                    finished: Some(Some(300)),
                    updated: 300,
                    ..PlanStepStateUpdate::default()
                },
            )
            .await?;
        assert_eq!(moved.as_ref().map(|s| s.state.as_str()), Some("done"));
        assert_eq!(store.list_plan_steps(400).await?.len(), 2);
        assert_eq!(store.delete_plan_for_room(400).await?, 2);
        Ok(())
    }

    #[tokio::test]
    async fn scopes_projects_and_areas_crud() -> Result<(), PluginError> {
        let store = test_store().await?;

        let proj = store
            .create_project(&NewProject {
                name: "Microkernel".to_owned(),
                priority: 1,
                created: 100,
                updated: 100,
                ..NewProject::default()
            })
            .await?;
        let Some(proj) = store
            .update_project(
                proj.id,
                &ProjectPatch {
                    status: Some("paused".to_owned()),
                    updated: 150,
                    ..ProjectPatch::default()
                },
            )
            .await?
        else {
            return Err(PluginError::Storage("expected project".to_owned()));
        };
        assert_eq!(proj.status, "paused");
        assert_eq!(store.list_projects(Some("paused")).await?.len(), 1);

        let area = store
            .create_area(&NewArea {
                pid: proj.id,
                name: "Storage".to_owned(),
                created: 100,
                updated: 100,
                ..NewArea::default()
            })
            .await?;
        assert!(
            store
                .update_area(
                    area.id,
                    &AreaPatch {
                        about: Some(Some("Plugin SQLite".to_owned())),
                        updated: 160,
                        ..AreaPatch::default()
                    },
                )
                .await?
                .is_some()
        );
        assert_eq!(store.list_areas(Some(proj.id), None).await?.len(), 1);
        assert!(store.delete_area(area.id).await?);
        assert!(store.delete_project(proj.id).await?);
        Ok(())
    }

    #[tokio::test]
    async fn scopes_goals_links_and_views_crud() -> Result<(), PluginError> {
        let store = test_store().await?;
        let goal = store
            .create_goal(&NewGoal {
                space_id: Some(1),
                title: "Zero core DB".to_owned(),
                status: "active".to_owned(),
                progress: 0.25,
                created_at_ms: 100,
                updated_at_ms: 100,
                ..NewGoal::default()
            })
            .await?;
        let Some(goal) = store
            .update_goal(
                goal.id,
                &GoalPatch {
                    progress: Some(0.75),
                    updated_at_ms: 200,
                    ..GoalPatch::default()
                },
            )
            .await?
        else {
            return Err(PluginError::Storage("expected goal".to_owned()));
        };
        assert!((goal.progress - 0.75).abs() < f64::EPSILON);
        store
            .link_goal(&GoalLinkRow {
                goal_id: goal.id,
                target_kind: "project".to_owned(),
                target_id: "1".to_owned(),
                thread_id: None,
                created_at_ms: 200,
            })
            .await?;
        let replaced_links = store
            .replace_goal_links(
                goal.id,
                &[GoalLinkRow {
                    goal_id: goal.id,
                    target_kind: "thread".to_owned(),
                    target_id: "400".to_owned(),
                    thread_id: Some(400),
                    created_at_ms: 210,
                }],
            )
            .await?;
        assert_eq!(replaced_links.len(), 1);
        assert!(store.unlink_goal(goal.id, "thread", "400").await?);
        assert!(store.delete_goal(goal.id).await?);

        let view = store
            .create_saved_view(&NewSavedView {
                name: "Today".to_owned(),
                filter: "today:true".to_owned(),
                pinned: true,
                position: 1,
                created: 100,
                updated: 100,
                ..NewSavedView::default()
            })
            .await?;
        assert!(
            store
                .update_saved_view(
                    view.id,
                    &SavedViewPatch {
                        name: Some("Focus".to_owned()),
                        updated: 120,
                        ..SavedViewPatch::default()
                    },
                )
                .await?
                .is_some()
        );
        assert_eq!(store.list_saved_views().await?.len(), 1);
        assert!(store.delete_saved_view(view.id).await?);
        Ok(())
    }

    #[tokio::test]
    async fn proposals_workers_and_settings_crud() -> Result<(), PluginError> {
        let store = test_store().await?;

        let p1 = store
            .create_proposal(77, r#"{"state":"proposed","kind":"task"}"#)
            .await?;
        assert_eq!(store.get_proposal(p1.id).await?, Some(p1.clone()));
        assert_eq!(store.list_for_messages(&[77]).await?.len(), 1);
        assert_eq!(store.list_open().await?.len(), 1);
        assert!(
            store
                .update_proposal_body(p1.id, r#"{"state":"accepted"}"#)
                .await?
        );
        assert_eq!(store.list_open().await?.len(), 0);
        assert!(store.delete_proposal(p1.id).await?);

        let w1 = store
            .upsert_worker(&NewWorker {
                task: 10,
                run: "r1".to_owned(),
                key: "w1".to_owned(),
                state: "running".to_owned(),
                part: Some(0.5),
                tokens: Some(1200),
                ..NewWorker::default()
            })
            .await?;
        let w2 = store
            .upsert_worker(&NewWorker {
                task: 10,
                run: "r1".to_owned(),
                key: "w1".to_owned(),
                state: "done".to_owned(),
                part: Some(1.0),
                tokens: Some(2400),
                ..NewWorker::default()
            })
            .await?;
        assert_eq!(w1.id, w2.id);
        assert_eq!(w2.state, "done");
        assert_eq!(store.list_workers(Some(10), Some("done")).await?.len(), 1);
        assert!(store.delete_worker(w1.id).await?);

        let stream = StreamRow {
            file: "turn-1.jsonl".to_owned(),
            offset: 512,
            task: Some(10),
            doing: Some("compiling".to_owned()),
            tokens: Some(42.5),
        };
        store.upsert_stream(&stream).await?;
        assert_eq!(store.get_stream("turn-1.jsonl").await?, Some(stream));
        assert_eq!(store.list_streams(Some(10)).await?.len(), 1);
        assert!(store.delete_stream("turn-1.jsonl").await?);

        let chrome = ChromeTaskRow {
            task: 10,
            device: 3,
            at: 500,
            thread_id: Some(400),
        };
        store.upsert_chrome_task(&chrome).await?;
        assert_eq!(store.get_chrome_task(10).await?, Some(chrome));
        assert_eq!(store.list_chrome_tasks(Some(3)).await?.len(), 1);
        assert!(store.delete_chrome_task(10).await?);

        store.handle().set_setting("k", json!({"ok": true})).await?;
        assert_eq!(
            store.handle().get_setting("k").await?,
            Some(json!({"ok": true}))
        );
        store.handle().delete_setting("k").await?;
        assert_eq!(store.handle().get_setting("k").await?, None);
        Ok(())
    }
}
