//! CRUD operations over `plugin_agents_channels`, `plugin_agents_tools`,
//! `plugin_agents_accounts`, and `plugin_agents_threads`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{AgentsStore, opt_text_param, row_i32, row_i64, row_opt_str, row_str};

const CHANNEL_COLS: &str = "id, agent_id, position, kind, workspace, address, token_secret";
const TOOL_COLS: &str = "id, agent_id, position, kind, name, config";
const ACCOUNT_COLS: &str = "id, agent_id, position, label, secret";
const THREAD_COLS: &str = "agent_id, channel, thread, last_seen, last_speaker, workspace";

/// Row representation of `plugin_agents_channels`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentChannelRow {
    /// Autoincrement row identifier (ignored on insert during [`AgentsStore::replace_channels`]).
    pub id: i64,
    /// Owning agent identifier.
    pub agent_id: String,
    /// Zero-based ordering position within the agent's channel list.
    pub position: i32,
    /// Channel kind (`"slack"`, `"whatsapp"`, or `"app"`).
    pub kind: String,
    /// Optional Slack workspace/team identifier.
    pub workspace: Option<String>,
    /// Channel, chat, or app-bridge address.
    pub address: String,
    /// Optional secret name holding a channel bot token.
    pub token_secret: Option<String>,
}

/// Row representation of `plugin_agents_tools`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentToolRow {
    /// Autoincrement row identifier (ignored on insert during [`AgentsStore::replace_tools`]).
    pub id: i64,
    /// Owning agent identifier.
    pub agent_id: String,
    /// Zero-based ordering position within the agent's tool list.
    pub position: i32,
    /// Tool kind (`"server"` or `"mcp"`).
    pub kind: String,
    /// Server tool name or MCP server name.
    pub name: String,
    /// Optional MCP server configuration reference.
    pub config: Option<String>,
}

/// Row representation of `plugin_agents_accounts`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentAccountRow {
    /// Autoincrement row identifier (ignored on insert during [`AgentsStore::replace_accounts`]).
    pub id: i64,
    /// Owning agent identifier.
    pub agent_id: String,
    /// Zero-based ordering position within the agent's account list.
    pub position: i32,
    /// Credential label unique per agent.
    pub label: String,
    /// Secret name storing the credential.
    pub secret: String,
}

/// Row representation of `plugin_agents_threads`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentThreadRow {
    /// Owning agent identifier.
    pub agent_id: String,
    /// Channel identifier.
    pub channel: String,
    /// Thread identifier (such as a Slack thread timestamp or chat thread id).
    pub thread: String,
    /// Last activity timestamp (epoch ms).
    pub last_seen: i64,
    /// Optional last speaker identifier.
    pub last_speaker: Option<String>,
    /// Optional Slack workspace/team identifier.
    pub workspace: Option<String>,
}

fn position_i32(index: usize) -> i32 {
    i32::try_from(index).unwrap_or(i32::MAX)
}

fn decode_channel(row: &SqlRow) -> Result<AgentChannelRow, PluginError> {
    Ok(AgentChannelRow {
        id: row_i64(row, "id")?,
        agent_id: row_str(row, "agent_id")?,
        position: row_i32(row, "position")?,
        kind: row_str(row, "kind")?,
        workspace: row_opt_str(row, "workspace")?,
        address: row_str(row, "address")?,
        token_secret: row_opt_str(row, "token_secret")?,
    })
}

fn decode_tool(row: &SqlRow) -> Result<AgentToolRow, PluginError> {
    Ok(AgentToolRow {
        id: row_i64(row, "id")?,
        agent_id: row_str(row, "agent_id")?,
        position: row_i32(row, "position")?,
        kind: row_str(row, "kind")?,
        name: row_str(row, "name")?,
        config: row_opt_str(row, "config")?,
    })
}

fn decode_account(row: &SqlRow) -> Result<AgentAccountRow, PluginError> {
    Ok(AgentAccountRow {
        id: row_i64(row, "id")?,
        agent_id: row_str(row, "agent_id")?,
        position: row_i32(row, "position")?,
        label: row_str(row, "label")?,
        secret: row_str(row, "secret")?,
    })
}

fn decode_thread(row: &SqlRow) -> Result<AgentThreadRow, PluginError> {
    Ok(AgentThreadRow {
        agent_id: row_str(row, "agent_id")?,
        channel: row_str(row, "channel")?,
        thread: row_str(row, "thread")?,
        last_seen: row_i64(row, "last_seen")?,
        last_speaker: row_opt_str(row, "last_speaker")?,
        workspace: row_opt_str(row, "workspace")?,
    })
}

impl AgentsStore {
    /// Lists all configured channels for `agent_id`, ordered by ascending `position` then `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_channels(&self, agent_id: &str) -> Result<Vec<AgentChannelRow>, PluginError> {
        let sql = format!(
            "SELECT {CHANNEL_COLS} FROM plugin_agents_channels \
             WHERE agent_id = ? ORDER BY position ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(agent_id.to_owned())])
            .await?;
        rows.iter().map(decode_channel).collect()
    }

    /// Replaces the entire channel list for `agent_id` in slice order (`position = 0..len`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if deleting old rows or inserting replacements fails.
    pub async fn replace_channels(
        &self,
        agent_id: &str,
        channels: &[AgentChannelRow],
    ) -> Result<(), PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_agents_channels WHERE agent_id = ?",
                vec![SqlParam::Text(agent_id.to_owned())],
            )
            .await?;

        for (idx, item) in channels.iter().enumerate() {
            self.handle
                .execute(
                    "INSERT INTO plugin_agents_channels \
                     (agent_id, position, kind, workspace, address, token_secret) \
                     VALUES (?, ?, ?, ?, ?, ?)",
                    vec![
                        SqlParam::Text(agent_id.to_owned()),
                        SqlParam::Integer(i64::from(position_i32(idx))),
                        SqlParam::Text(item.kind.clone()),
                        opt_text_param(item.workspace.as_deref()),
                        SqlParam::Text(item.address.clone()),
                        opt_text_param(item.token_secret.as_deref()),
                    ],
                )
                .await?;
        }
        Ok(())
    }

    /// Lists all configured tools for `agent_id`, ordered by ascending `position` then `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_tools(&self, agent_id: &str) -> Result<Vec<AgentToolRow>, PluginError> {
        let sql = format!(
            "SELECT {TOOL_COLS} FROM plugin_agents_tools \
             WHERE agent_id = ? ORDER BY position ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(agent_id.to_owned())])
            .await?;
        rows.iter().map(decode_tool).collect()
    }

    /// Replaces the entire tool list for `agent_id` in slice order (`position = 0..len`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if deleting old rows or inserting replacements fails.
    pub async fn replace_tools(
        &self,
        agent_id: &str,
        tools: &[AgentToolRow],
    ) -> Result<(), PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_agents_tools WHERE agent_id = ?",
                vec![SqlParam::Text(agent_id.to_owned())],
            )
            .await?;

        for (idx, item) in tools.iter().enumerate() {
            self.handle
                .execute(
                    "INSERT INTO plugin_agents_tools (agent_id, position, kind, name, config) \
                     VALUES (?, ?, ?, ?, ?)",
                    vec![
                        SqlParam::Text(agent_id.to_owned()),
                        SqlParam::Integer(i64::from(position_i32(idx))),
                        SqlParam::Text(item.kind.clone()),
                        SqlParam::Text(item.name.clone()),
                        opt_text_param(item.config.as_deref()),
                    ],
                )
                .await?;
        }
        Ok(())
    }

    /// Lists all configured credential accounts for `agent_id`, ordered by ascending `position`
    /// then `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_accounts(&self, agent_id: &str) -> Result<Vec<AgentAccountRow>, PluginError> {
        let sql = format!(
            "SELECT {ACCOUNT_COLS} FROM plugin_agents_accounts \
             WHERE agent_id = ? ORDER BY position ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(agent_id.to_owned())])
            .await?;
        rows.iter().map(decode_account).collect()
    }

    /// Replaces the entire credential account list for `agent_id` in slice order
    /// (`position = 0..len`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if deleting old rows or inserting replacements fails (for
    /// example on duplicate `(agent_id, label)`).
    pub async fn replace_accounts(
        &self,
        agent_id: &str,
        accounts: &[AgentAccountRow],
    ) -> Result<(), PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_agents_accounts WHERE agent_id = ?",
                vec![SqlParam::Text(agent_id.to_owned())],
            )
            .await?;

        for (idx, item) in accounts.iter().enumerate() {
            self.handle
                .execute(
                    "INSERT INTO plugin_agents_accounts (agent_id, position, label, secret) \
                     VALUES (?, ?, ?, ?)",
                    vec![
                        SqlParam::Text(agent_id.to_owned()),
                        SqlParam::Integer(i64::from(position_i32(idx))),
                        SqlParam::Text(item.label.clone()),
                        SqlParam::Text(item.secret.clone()),
                    ],
                )
                .await?;
        }
        Ok(())
    }

    /// Fetches a single tracked conversation thread for `(agent_id, channel, thread)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn get_thread(
        &self,
        agent_id: &str,
        channel: &str,
        thread: &str,
    ) -> Result<Option<AgentThreadRow>, PluginError> {
        let sql = format!(
            "SELECT {THREAD_COLS} FROM plugin_agents_threads \
             WHERE agent_id = ? AND channel = ? AND thread = ? LIMIT 1"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Text(agent_id.to_owned()),
                    SqlParam::Text(channel.to_owned()),
                    SqlParam::Text(thread.to_owned()),
                ],
            )
            .await?;
        rows.first().map(decode_thread).transpose()
    }

    /// Records or updates thread participation for `(agent_id, channel, thread)` without using
    /// `ON CONFLICT`.
    ///
    /// Preserves an existing `workspace` value when `row.workspace` is `None`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if updating or inserting fails.
    pub async fn touch_thread(&self, row: &AgentThreadRow) -> Result<(), PluginError> {
        let updated = if let Some(workspace) = &row.workspace {
            self.handle
                .execute(
                    "UPDATE plugin_agents_threads \
                     SET last_seen = ?, last_speaker = ?, workspace = ? \
                     WHERE agent_id = ? AND channel = ? AND thread = ?",
                    vec![
                        SqlParam::Integer(row.last_seen),
                        opt_text_param(row.last_speaker.as_deref()),
                        SqlParam::Text(workspace.clone()),
                        SqlParam::Text(row.agent_id.clone()),
                        SqlParam::Text(row.channel.clone()),
                        SqlParam::Text(row.thread.clone()),
                    ],
                )
                .await?
        } else {
            self.handle
                .execute(
                    "UPDATE plugin_agents_threads \
                     SET last_seen = ?, last_speaker = ? \
                     WHERE agent_id = ? AND channel = ? AND thread = ?",
                    vec![
                        SqlParam::Integer(row.last_seen),
                        opt_text_param(row.last_speaker.as_deref()),
                        SqlParam::Text(row.agent_id.clone()),
                        SqlParam::Text(row.channel.clone()),
                        SqlParam::Text(row.thread.clone()),
                    ],
                )
                .await?
        };

        if updated > 0 {
            return Ok(());
        }

        self.handle
            .execute(
                "INSERT INTO plugin_agents_threads \
                 (agent_id, channel, thread, last_seen, last_speaker, workspace) \
                 VALUES (?, ?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(row.agent_id.clone()),
                    SqlParam::Text(row.channel.clone()),
                    SqlParam::Text(row.thread.clone()),
                    SqlParam::Integer(row.last_seen),
                    opt_text_param(row.last_speaker.as_deref()),
                    opt_text_param(row.workspace.as_deref()),
                ],
            )
            .await?;
        Ok(())
    }

    /// Lists all tracked threads for `agent_id`, most recently active first.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_threads(&self, agent_id: &str) -> Result<Vec<AgentThreadRow>, PluginError> {
        let sql = format!(
            "SELECT {THREAD_COLS} FROM plugin_agents_threads \
             WHERE agent_id = ? ORDER BY last_seen DESC, channel ASC, thread ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(agent_id.to_owned())])
            .await?;
        rows.iter().map(decode_thread).collect()
    }

    /// Deletes tracked threads whose `last_seen` is strictly older than `older_than_ms`.
    ///
    /// Returns the number of pruned thread rows.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete statement fails.
    pub async fn prune_threads(&self, older_than_ms: i64) -> Result<u64, PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_agents_threads WHERE last_seen < ?",
                vec![SqlParam::Integer(older_than_ms)],
            )
            .await
    }
}
