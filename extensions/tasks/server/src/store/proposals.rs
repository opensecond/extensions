//! CRUD operations over `plugin_tasks_message_proposals`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{SQL_IN_CHUNK_SIZE, TasksStore, row_i64, row_str, sql_placeholders};

const PROPOSAL_COLS: &str = "id, message_id, body";

/// Row representation of `plugin_tasks_message_proposals`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProposalRow {
    /// Autoincrement proposal identifier.
    pub id: i64,
    /// Owning chat message identifier.
    pub message_id: i64,
    /// Serialized `JSON` proposal body.
    pub body: String,
}

/// Returns `true` when `body` decodes as a `JSON` object whose `"state"` field is `"proposed"`
/// or `"open"`.
pub(crate) fn is_proposal_open(body: &str) -> bool {
    serde_json::from_str::<Value>(body).is_ok_and(|val| {
        matches!(
            val.get("state").and_then(Value::as_str),
            Some("proposed" | "open")
        )
    })
}

impl TasksStore {
    /// Inserts a proposal for `message_id` into `plugin_tasks_message_proposals` and returns the
    /// created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn create_proposal(
        &self,
        message_id: i64,
        body: &str,
    ) -> Result<ProposalRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_message_proposals (message_id, body) \
             VALUES (?, ?) RETURNING {PROPOSAL_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(message_id),
                    SqlParam::Text(body.to_owned()),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_message_proposals returned no row".to_owned(),
            ));
        };
        decode_proposal(row)
    }

    /// Fetches a single proposal by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_proposal(&self, id: i64) -> Result<Option<ProposalRow>, PluginError> {
        let sql =
            format!("SELECT {PROPOSAL_COLS} FROM plugin_tasks_message_proposals WHERE id = ?");
        let rows = self.handle.query(&sql, vec![SqlParam::Integer(id)]).await?;
        rows.first().map(decode_proposal).transpose()
    }

    /// Lists all proposals attached to any message in `message_ids`, ordered by `id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if any query or decode fails.
    pub async fn list_for_messages(
        &self,
        message_ids: &[i64],
    ) -> Result<Vec<ProposalRow>, PluginError> {
        if message_ids.is_empty() {
            return Ok(Vec::new());
        }

        let mut out = Vec::new();
        for chunk in message_ids.chunks(SQL_IN_CHUNK_SIZE) {
            let placeholders = sql_placeholders(chunk.len());
            let sql = format!(
                "SELECT {PROPOSAL_COLS} FROM plugin_tasks_message_proposals \
                 WHERE message_id IN ({placeholders}) ORDER BY id ASC"
            );
            let params: Vec<SqlParam> = chunk.iter().copied().map(SqlParam::Integer).collect();
            let rows = self.handle.query(&sql, params).await?;
            for row in &rows {
                out.push(decode_proposal(row)?);
            }
        }
        out.sort_unstable_by_key(|row| row.id);
        Ok(out)
    }

    /// Lists all currently open (`"proposed"` or `"open"`) proposals, ordered by `id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_open(&self) -> Result<Vec<ProposalRow>, PluginError> {
        let sql =
            format!("SELECT {PROPOSAL_COLS} FROM plugin_tasks_message_proposals ORDER BY id ASC");
        let rows = self.handle.query(&sql, Vec::new()).await?;
        let mut out = Vec::new();
        for row in &rows {
            let decoded = decode_proposal(row)?;
            if is_proposal_open(&decoded.body) {
                out.push(decoded);
            }
        }
        Ok(out)
    }

    /// Replaces the `body` payload of proposal `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update fails.
    pub async fn update_proposal_body(&self, id: i64, body: &str) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_tasks_message_proposals SET body = ? WHERE id = ?",
                vec![SqlParam::Text(body.to_owned()), SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Deletes proposal `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_proposal(&self, id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_message_proposals WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }
}

fn decode_proposal(row: &SqlRow) -> Result<ProposalRow, PluginError> {
    Ok(ProposalRow {
        id: row_i64(row, "id")?,
        message_id: row_i64(row, "message_id")?,
        body: row_str(row, "body")?,
    })
}
