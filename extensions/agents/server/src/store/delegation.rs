//! CRUD and two-phase outbox CAS operations over `plugin_agents_delegation_groups`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{
    AgentsStore, opt_i64_param, opt_text_param, row_bool, row_i32, row_i64, row_opt_i64,
    row_opt_str, row_str,
};

const DELEGATION_GROUP_COLS: &str = "\
    id, parent_thread_id, delegated_by_agent_id, rollup_policy, dependency_failure_policy, \
    fail_fast, expected_count, summary_title, total_reserved_cents, rollup_claimed_at, \
    rollup_message_id, rollup_wake_acked_at, created_at, closed_at";

/// Full 14-column row representation of `plugin_agents_delegation_groups`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct DelegationGroupRow {
    /// Primary key: delegation fan-out group identifier.
    pub id: String,
    /// Parent bounded thread room identifier.
    pub parent_thread_id: i64,
    /// Agent identifier that initiated the delegation batch.
    pub delegated_by_agent_id: String,
    /// Rollup delivery policy (`"on_all_siblings_terminal"`, `"on_each_terminal"`, or `"manual"`).
    pub rollup_policy: String,
    /// Downstream dependency failure policy (`"cancel_dependents"` or `"block_dependents"`).
    pub dependency_failure_policy: String,
    /// Whether the first failure cancels remaining siblings.
    pub fail_fast: bool,
    /// Number of child threads in this fan-out batch (`1..=12`).
    pub expected_count: i32,
    /// Optional concise group title.
    pub summary_title: Option<String>,
    /// Total reserved budget hold in USD cents.
    pub total_reserved_cents: i64,
    /// Phase-1 CAS timestamp claiming rollup delivery (epoch ms).
    pub rollup_claimed_at: Option<i64>,
    /// Inserted rollup message identifier posted into the parent thread.
    pub rollup_message_id: Option<i64>,
    /// Phase-2 acknowledgement timestamp stamped once the parent turn claims its slot (epoch ms).
    pub rollup_wake_acked_at: Option<i64>,
    /// Creation timestamp (epoch ms).
    pub created_at: i64,
    /// Closure timestamp (epoch ms).
    pub closed_at: Option<i64>,
}

fn decode_delegation_group(row: &SqlRow) -> Result<DelegationGroupRow, PluginError> {
    Ok(DelegationGroupRow {
        id: row_str(row, "id")?,
        parent_thread_id: row_i64(row, "parent_thread_id")?,
        delegated_by_agent_id: row_str(row, "delegated_by_agent_id")?,
        rollup_policy: row_str(row, "rollup_policy")?,
        dependency_failure_policy: row_str(row, "dependency_failure_policy")?,
        fail_fast: row_bool(row, "fail_fast")?,
        expected_count: row_i32(row, "expected_count")?,
        summary_title: row_opt_str(row, "summary_title")?,
        total_reserved_cents: row_i64(row, "total_reserved_cents")?,
        rollup_claimed_at: row_opt_i64(row, "rollup_claimed_at")?,
        rollup_message_id: row_opt_i64(row, "rollup_message_id")?,
        rollup_wake_acked_at: row_opt_i64(row, "rollup_wake_acked_at")?,
        created_at: row_i64(row, "created_at")?,
        closed_at: row_opt_i64(row, "closed_at")?,
    })
}

impl AgentsStore {
    /// Inserts a new delegation fan-out group row into `plugin_agents_delegation_groups`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if `expected_count` is outside `1..=12`,
    /// `total_reserved_cents` is negative, `id` is empty, or `SQLite` rejects the insert.
    pub async fn create_delegation_group(
        &self,
        row: &DelegationGroupRow,
    ) -> Result<(), PluginError> {
        if row.id.trim().is_empty() {
            return Err(PluginError::Storage(
                "delegation group id cannot be empty".to_owned(),
            ));
        }
        if !(1..=12).contains(&row.expected_count) {
            return Err(PluginError::Storage(format!(
                "expected_count {} must be between 1 and 12",
                row.expected_count
            )));
        }
        if row.total_reserved_cents < 0 {
            return Err(PluginError::Storage(format!(
                "total_reserved_cents {} cannot be negative",
                row.total_reserved_cents
            )));
        }

        let sql = format!(
            "INSERT INTO plugin_agents_delegation_groups ({DELEGATION_GROUP_COLS}) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        self.handle
            .execute(
                &sql,
                vec![
                    SqlParam::Text(row.id.clone()),
                    SqlParam::Integer(row.parent_thread_id),
                    SqlParam::Text(row.delegated_by_agent_id.clone()),
                    SqlParam::Text(row.rollup_policy.clone()),
                    SqlParam::Text(row.dependency_failure_policy.clone()),
                    SqlParam::Integer(i64::from(row.fail_fast)),
                    SqlParam::Integer(i64::from(row.expected_count)),
                    opt_text_param(row.summary_title.as_deref()),
                    SqlParam::Integer(row.total_reserved_cents),
                    opt_i64_param(row.rollup_claimed_at),
                    opt_i64_param(row.rollup_message_id),
                    opt_i64_param(row.rollup_wake_acked_at),
                    SqlParam::Integer(row.created_at),
                    opt_i64_param(row.closed_at),
                ],
            )
            .await?;
        Ok(())
    }

    /// Fetches a single delegation group by `id`, or `None` if absent.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn get_delegation_group(
        &self,
        id: &str,
    ) -> Result<Option<DelegationGroupRow>, PluginError> {
        let sql = format!(
            "SELECT {DELEGATION_GROUP_COLS} FROM plugin_agents_delegation_groups \
             WHERE id = ? LIMIT 1"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(id.to_owned())])
            .await?;
        rows.first().map(decode_delegation_group).transpose()
    }

    /// Lists all delegation groups created under `parent_thread_id`, ordered by ascending
    /// `created_at` then `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_delegation_groups_for_parent(
        &self,
        parent_thread_id: i64,
    ) -> Result<Vec<DelegationGroupRow>, PluginError> {
        let sql = format!(
            "SELECT {DELEGATION_GROUP_COLS} FROM plugin_agents_delegation_groups \
             WHERE parent_thread_id = ? ORDER BY created_at ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(parent_thread_id)])
            .await?;
        rows.iter().map(decode_delegation_group).collect()
    }

    /// Atomically claims Phase-1 rollup delivery (`rollup_claimed_at IS NULL -> now_ms`).
    ///
    /// Returns `Ok(true)` only for the single winner of the compare-and-swap transition.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update statement fails.
    pub async fn claim_rollup_cas(&self, group_id: &str, now_ms: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_delegation_groups \
                 SET rollup_claimed_at = ? \
                 WHERE id = ? AND rollup_claimed_at IS NULL",
                vec![
                    SqlParam::Integer(now_ms),
                    SqlParam::Text(group_id.to_owned()),
                ],
            )
            .await?;
        Ok(affected == 1)
    }

    /// Records the parent-thread rollup `message_id` after Phase-1 claim posts the rollup event.
    ///
    /// Returns `Ok(true)` if the delegation group existed and was updated.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update statement fails.
    pub async fn record_rollup_message(
        &self,
        group_id: &str,
        message_id: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_delegation_groups \
                 SET rollup_message_id = ? \
                 WHERE id = ?",
                vec![
                    SqlParam::Integer(message_id),
                    SqlParam::Text(group_id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Stamps Phase-2 wake acknowledgement (`rollup_wake_acked_at IS NULL -> now_ms`).
    ///
    /// Returns `Ok(true)` if the acknowledgement transitioned from `NULL` to `now_ms`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update statement fails.
    pub async fn ack_rollup_wake(&self, group_id: &str, now_ms: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_delegation_groups \
                 SET rollup_wake_acked_at = ? \
                 WHERE id = ? AND rollup_wake_acked_at IS NULL",
                vec![
                    SqlParam::Integer(now_ms),
                    SqlParam::Text(group_id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Marks `group_id` closed (`closed_at IS NULL -> now_ms`).
    ///
    /// Returns `Ok(true)` if the group transitioned from open to closed.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update statement fails.
    pub async fn close_delegation_group(
        &self,
        group_id: &str,
        now_ms: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_delegation_groups \
                 SET closed_at = ? \
                 WHERE id = ? AND closed_at IS NULL",
                vec![
                    SqlParam::Integer(now_ms),
                    SqlParam::Text(group_id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Lists every delegation group with `closed_at IS NULL`, ordered oldest first.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_unclosed_groups(&self) -> Result<Vec<DelegationGroupRow>, PluginError> {
        let sql = format!(
            "SELECT {DELEGATION_GROUP_COLS} FROM plugin_agents_delegation_groups \
             WHERE closed_at IS NULL ORDER BY created_at ASC, id ASC"
        );
        let rows = self.handle.query(&sql, Vec::new()).await?;
        rows.iter().map(decode_delegation_group).collect()
    }

    /// Lists delegation groups whose rollup message was posted (`rollup_message_id IS NOT NULL`)
    /// but whose Phase-2 parent wake has not yet been acknowledged (`rollup_wake_acked_at IS NULL`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_unacked_rollup_groups(&self) -> Result<Vec<DelegationGroupRow>, PluginError> {
        let sql = format!(
            "SELECT {DELEGATION_GROUP_COLS} FROM plugin_agents_delegation_groups \
             WHERE rollup_message_id IS NOT NULL AND rollup_wake_acked_at IS NULL \
             ORDER BY created_at ASC, id ASC"
        );
        let rows = self.handle.query(&sql, Vec::new()).await?;
        rows.iter().map(decode_delegation_group).collect()
    }
}
