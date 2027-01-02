//! CRUD operations over `plugin_agents_scope_roster` and `plugin_agents_cursors`, plus lifecycle
//! cleanup helpers for `OnRoomDeleted` and `OnSpaceDeleted`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{
    AgentsStore, opt_i64_param, opt_text_param, row_bool, row_i64, row_opt_i64, row_opt_str,
    row_str,
};

const SCOPE_AGENT_COLS: &str = "\
    scope_id, agent, mode, lane_policy, role, added_by, added_at, \
    share_past_messages, history_cutoff_message_id";

const CURSOR_COLS: &str = "scope_id, agent, last_seen_msg_id, updated_at";

/// Personal Space identifier (`SpaceId::PERSONAL = 1`).
const PERSONAL_SPACE_ID: i64 = 1;

/// Row representation of `plugin_agents_scope_roster`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScopeAgentRow {
    /// Scope (room) identifier.
    pub scope_id: i64,
    /// Agent identifier in this scope's roster.
    pub agent: String,
    /// Participation mode (`"active"`, `"listen"`, or `"mention"`).
    pub mode: String,
    /// Lane policy (`"per_channel"` or `"per_agent"`).
    pub lane_policy: String,
    /// Scope role (`"member"`, `"thread_guest"`, or `"channel_guest"`).
    pub role: String,
    /// Optional identifier of who added this agent.
    pub added_by: Option<String>,
    /// Timestamp when the agent was added (epoch ms).
    pub added_at: i64,
    /// Whether this member may read messages sent before joining.
    pub share_past_messages: bool,
    /// Optional message id cutoff captured on join when `share_past_messages` is `false`.
    pub history_cutoff_message_id: Option<i64>,
}

/// Row representation of `plugin_agents_cursors`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentCursorRow {
    /// Scope (room) identifier.
    pub scope_id: i64,
    /// Agent identifier.
    pub agent: String,
    /// Newest message id shown to this agent's session in this scope.
    pub last_seen_msg_id: i64,
    /// Timestamp when the cursor last moved (epoch ms).
    pub updated_at: i64,
}

fn decode_scope_agent(row: &SqlRow) -> Result<ScopeAgentRow, PluginError> {
    Ok(ScopeAgentRow {
        scope_id: row_i64(row, "scope_id")?,
        agent: row_str(row, "agent")?,
        mode: row_str(row, "mode")?,
        lane_policy: row_str(row, "lane_policy")?,
        role: row_str(row, "role")?,
        added_by: row_opt_str(row, "added_by")?,
        added_at: row_i64(row, "added_at")?,
        share_past_messages: row_bool(row, "share_past_messages")?,
        history_cutoff_message_id: row_opt_i64(row, "history_cutoff_message_id")?,
    })
}

fn decode_cursor(row: &SqlRow) -> Result<AgentCursorRow, PluginError> {
    Ok(AgentCursorRow {
        scope_id: row_i64(row, "scope_id")?,
        agent: row_str(row, "agent")?,
        last_seen_msg_id: row_i64(row, "last_seen_msg_id")?,
        updated_at: row_i64(row, "updated_at")?,
    })
}

impl AgentsStore {
    /// Lists all roster entries for `scope_id`, ordered by ascending `agent`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_scope_roster(
        &self,
        scope_id: i64,
    ) -> Result<Vec<ScopeAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {SCOPE_AGENT_COLS} FROM plugin_agents_scope_roster \
             WHERE scope_id = ? ORDER BY agent ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(scope_id)])
            .await?;
        rows.iter().map(decode_scope_agent).collect()
    }

    /// Lists all scope memberships for `agent_id`, ordered by ascending `scope_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_agent_scopes(
        &self,
        agent_id: &str,
    ) -> Result<Vec<ScopeAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {SCOPE_AGENT_COLS} FROM plugin_agents_scope_roster \
             WHERE agent = ? ORDER BY scope_id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(agent_id.to_owned())])
            .await?;
        rows.iter().map(decode_scope_agent).collect()
    }

    /// Inserts or updates a scope roster entry without using `ON CONFLICT`.
    ///
    /// When updating an existing `(scope_id, agent)` row, `added_by` and `added_at` are preserved
    /// while `mode`, `lane_policy`, `role`, `share_past_messages`, and `history_cutoff_message_id`
    /// are updated.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if updating or inserting fails.
    pub async fn upsert_scope_agent(&self, row: &ScopeAgentRow) -> Result<(), PluginError> {
        let updated = self
            .handle
            .execute(
                "UPDATE plugin_agents_scope_roster \
                 SET mode = ?, lane_policy = ?, role = ?, share_past_messages = ?, \
                     history_cutoff_message_id = ? \
                 WHERE scope_id = ? AND agent = ?",
                vec![
                    SqlParam::Text(row.mode.clone()),
                    SqlParam::Text(row.lane_policy.clone()),
                    SqlParam::Text(row.role.clone()),
                    SqlParam::Integer(i64::from(row.share_past_messages)),
                    opt_i64_param(row.history_cutoff_message_id),
                    SqlParam::Integer(row.scope_id),
                    SqlParam::Text(row.agent.clone()),
                ],
            )
            .await?;
        if updated > 0 {
            return Ok(());
        }

        let insert_sql = format!(
            "INSERT INTO plugin_agents_scope_roster ({SCOPE_AGENT_COLS}) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        self.handle
            .execute(
                &insert_sql,
                vec![
                    SqlParam::Integer(row.scope_id),
                    SqlParam::Text(row.agent.clone()),
                    SqlParam::Text(row.mode.clone()),
                    SqlParam::Text(row.lane_policy.clone()),
                    SqlParam::Text(row.role.clone()),
                    opt_text_param(row.added_by.as_deref()),
                    SqlParam::Integer(row.added_at),
                    SqlParam::Integer(i64::from(row.share_past_messages)),
                    opt_i64_param(row.history_cutoff_message_id),
                ],
            )
            .await?;
        Ok(())
    }

    /// Removes `agent_id` from `scope_id`'s roster.
    ///
    /// Returns `Ok(true)` if a row was deleted.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete statement fails.
    pub async fn remove_scope_agent(
        &self,
        scope_id: i64,
        agent_id: &str,
    ) -> Result<bool, PluginError> {
        let deleted = self
            .handle
            .execute(
                "DELETE FROM plugin_agents_scope_roster WHERE scope_id = ? AND agent = ?",
                vec![
                    SqlParam::Integer(scope_id),
                    SqlParam::Text(agent_id.to_owned()),
                ],
            )
            .await?;
        Ok(deleted > 0)
    }

    /// Cleans all plugin state referencing a deleted room (`OnRoomDeleted` hook): removes scope
    /// roster rows, read cursors, delegation groups rooted in `scope_id`, and clears any matching
    /// `dm_room_id` references on `plugin_agents_configured`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if any cleanup statement fails.
    pub async fn clear_scope(&self, scope_id: i64) -> Result<(), PluginError> {
        let param = || vec![SqlParam::Integer(scope_id)];
        for sql in [
            "DELETE FROM plugin_agents_scope_roster WHERE scope_id = ?",
            "DELETE FROM plugin_agents_cursors WHERE scope_id = ?",
            "DELETE FROM plugin_agents_delegation_groups WHERE parent_thread_id = ?",
        ] {
            self.handle.execute(sql, param()).await?;
        }
        self.clear_dm_room_refs(scope_id).await?;
        Ok(())
    }

    /// Clears `dm_room_id = NULL` on any configured agent pointing to `room_id`.
    ///
    /// Returns the number of updated agent rows.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update statement fails.
    pub async fn clear_dm_room_refs(&self, room_id: i64) -> Result<u64, PluginError> {
        self.handle
            .execute(
                "UPDATE plugin_agents_configured SET dm_room_id = NULL WHERE dm_room_id = ?",
                vec![SqlParam::Integer(room_id)],
            )
            .await
    }

    /// Reassigns agents whose `home_space` equals a deleted non-Personal `space_id` back to the
    /// Personal Space (`1`) and clears their `dm_room_id` (`OnSpaceDeleted` hook).
    ///
    /// Returns the number of updated agent rows (`0` if `space_id == 1`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update statement fails.
    pub async fn reset_space_agents(&self, space_id: i64) -> Result<u64, PluginError> {
        if space_id == PERSONAL_SPACE_ID {
            return Ok(0);
        }
        self.handle
            .execute(
                "UPDATE plugin_agents_configured \
                 SET home_space = ?, dm_room_id = NULL \
                 WHERE home_space = ?",
                vec![
                    SqlParam::Integer(PERSONAL_SPACE_ID),
                    SqlParam::Integer(space_id),
                ],
            )
            .await
    }

    /// Fetches `agent_id`'s stored read cursor in `scope_id`, or `None` if absent.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn get_cursor(
        &self,
        scope_id: i64,
        agent_id: &str,
    ) -> Result<Option<AgentCursorRow>, PluginError> {
        let sql = format!(
            "SELECT {CURSOR_COLS} FROM plugin_agents_cursors \
             WHERE scope_id = ? AND agent = ? LIMIT 1"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(scope_id),
                    SqlParam::Text(agent_id.to_owned()),
                ],
            )
            .await?;
        rows.first().map(decode_cursor).transpose()
    }

    /// Monotonically advances `agent_id`'s read cursor in `scope_id` to `last_seen_msg_id` without
    /// using `ON CONFLICT`.
    ///
    /// Never moves a cursor backwards; returns `Ok(true)` if the cursor was inserted or advanced.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or writing fails.
    pub async fn advance_cursor(
        &self,
        scope_id: i64,
        agent_id: &str,
        last_seen_msg_id: i64,
        updated_at: i64,
    ) -> Result<bool, PluginError> {
        if let Some(existing) = self.get_cursor(scope_id, agent_id).await? {
            if existing.last_seen_msg_id >= last_seen_msg_id {
                return Ok(false);
            }
            let updated = self
                .handle
                .execute(
                    "UPDATE plugin_agents_cursors \
                     SET last_seen_msg_id = ?, updated_at = ? \
                     WHERE scope_id = ? AND agent = ? AND last_seen_msg_id < ?",
                    vec![
                        SqlParam::Integer(last_seen_msg_id),
                        SqlParam::Integer(updated_at),
                        SqlParam::Integer(scope_id),
                        SqlParam::Text(agent_id.to_owned()),
                        SqlParam::Integer(last_seen_msg_id),
                    ],
                )
                .await?;
            return Ok(updated > 0);
        }

        let inserted = self
            .handle
            .execute(
                "INSERT OR IGNORE INTO plugin_agents_cursors \
                 (scope_id, agent, last_seen_msg_id, updated_at) \
                 VALUES (?, ?, ?, ?)",
                vec![
                    SqlParam::Integer(scope_id),
                    SqlParam::Text(agent_id.to_owned()),
                    SqlParam::Integer(last_seen_msg_id),
                    SqlParam::Integer(updated_at),
                ],
            )
            .await?;
        if inserted > 0 {
            return Ok(true);
        }

        // Concurrent insert raced ahead; apply monotonic forward update.
        let updated = self
            .handle
            .execute(
                "UPDATE plugin_agents_cursors \
                 SET last_seen_msg_id = ?, updated_at = ? \
                 WHERE scope_id = ? AND agent = ? AND last_seen_msg_id < ?",
                vec![
                    SqlParam::Integer(last_seen_msg_id),
                    SqlParam::Integer(updated_at),
                    SqlParam::Integer(scope_id),
                    SqlParam::Text(agent_id.to_owned()),
                    SqlParam::Integer(last_seen_msg_id),
                ],
            )
            .await?;
        Ok(updated > 0)
    }

    /// Deletes `agent_id`'s read cursor in `scope_id`.
    ///
    /// Returns `Ok(true)` if a row existed and was deleted.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete statement fails.
    pub async fn clear_cursor(&self, scope_id: i64, agent_id: &str) -> Result<bool, PluginError> {
        let deleted = self
            .handle
            .execute(
                "DELETE FROM plugin_agents_cursors WHERE scope_id = ? AND agent = ?",
                vec![
                    SqlParam::Integer(scope_id),
                    SqlParam::Text(agent_id.to_owned()),
                ],
            )
            .await?;
        Ok(deleted > 0)
    }

    /// Lists stored read cursors, optionally filtered to a single `scope_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_cursors(
        &self,
        scope_id: Option<i64>,
    ) -> Result<Vec<AgentCursorRow>, PluginError> {
        let rows = if let Some(sid) = scope_id {
            let sql = format!(
                "SELECT {CURSOR_COLS} FROM plugin_agents_cursors \
                 WHERE scope_id = ? ORDER BY agent ASC"
            );
            self.handle
                .query(&sql, vec![SqlParam::Integer(sid)])
                .await?
        } else {
            let sql = format!(
                "SELECT {CURSOR_COLS} FROM plugin_agents_cursors \
                 ORDER BY scope_id ASC, agent ASC"
            );
            self.handle.query(&sql, Vec::new()).await?
        };
        rows.iter().map(decode_cursor).collect()
    }
}
