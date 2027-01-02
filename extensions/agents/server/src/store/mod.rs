//! `PluginStoreHandle`-backed persistence layer for `opensecond-plugin-agents`.
//!
//! Every SQL statement executed through [`AgentsStore`] targets only plugin-private
//! `plugin_agents_*` tables and avoids `ON CONFLICT`, `REFERENCES`, `FOREIGN KEY`, and `PRAGMA`
//! syntax so it satisfies strict kernel `PluginStore` namespace validation.

pub mod agents;
pub mod delegation;
pub mod lists;
pub mod scopes;

use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

pub use agents::{AgentSpendRow, AgentsSummarySnapshot, ConfiguredAgentRow, SupervisionPatch};
pub use delegation::DelegationGroupRow;
pub use lists::{AgentAccountRow, AgentChannelRow, AgentThreadRow, AgentToolRow};
pub use scopes::{AgentCursorRow, ScopeAgentRow};

/// Embedded `SQLite` DDL for `0001_agents_storage.sql`.
pub const MIGRATION_0001_SQL: &str = include_str!("../../migrations/0001_agents_storage.sql");

/// Cloneable handle providing typed CRUD operations over all `plugin_agents_*` tables.
#[derive(Clone, Debug)]
pub struct AgentsStore {
    handle: PluginStoreHandle,
}

impl AgentsStore {
    /// Creates a new [`AgentsStore`] backed by `handle`.
    #[must_use]
    pub const fn new(handle: PluginStoreHandle) -> Self {
        Self { handle }
    }

    /// Returns a reference to the underlying [`PluginStoreHandle`].
    #[must_use]
    pub const fn handle(&self) -> &PluginStoreHandle {
        &self.handle
    }
}

pub(crate) fn opt_text_param(value: Option<&str>) -> SqlParam {
    value.map_or(SqlParam::Null, |v| SqlParam::Text(v.to_owned()))
}

pub(crate) fn opt_i64_param(value: Option<i64>) -> SqlParam {
    value.map_or(SqlParam::Null, SqlParam::Integer)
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

/// Decodes a required non-negative `u64` column (such as `COUNT(*)` or `SUM(...)`) from a
/// [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing, is not an integer, or is negative.
pub fn row_u64(row: &SqlRow, col: &str) -> Result<u64, PluginError> {
    let raw = row_i64(row, col)?;
    u64::try_from(raw).map_err(|_| {
        PluginError::Storage(format!(
            "column '{col}' expected non-negative integer, got {raw}"
        ))
    })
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
    let Some(text) = val.as_str() else {
        return Err(PluginError::Storage(format!(
            "column '{col}' expected nullable text, got {val}"
        )));
    };
    Ok(Some(text.to_owned()))
}

/// Decodes a required boolean column (`0`/`1` integer or JSON boolean) from a [`SqlRow`].
///
/// # Errors
///
/// Returns [`PluginError::Storage`] if `col` is missing or is not a boolean/integer.
pub fn row_bool(row: &SqlRow, col: &str) -> Result<bool, PluginError> {
    let val = require_col(row, col)?;
    if let Some(flag) = val.as_bool() {
        return Ok(flag);
    }
    if let Some(num) = val.as_i64() {
        return Ok(num != 0);
    }
    Err(PluginError::Storage(format!(
        "column '{col}' expected boolean or integer, got {val}"
    )))
}

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, Mutex, PoisonError};

    use futures_util::future::BoxFuture;
    use opensecond_plugin_sdk::PluginStorageBackend;
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};

    use super::*;

    #[derive(Debug)]
    struct TestSqliteStorage {
        conn: DatabaseConnection,
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl TestSqliteStorage {
        async fn open() -> Result<Self, PluginError> {
            let mut opts = ConnectOptions::new("sqlite::memory:");
            opts.max_connections(1);
            let conn = Database::connect(opts)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            let storage = Self {
                conn,
                settings: Mutex::new(BTreeMap::new()),
            };
            storage.apply_script(MIGRATION_0001_SQL).await?;
            Ok(storage)
        }

        async fn apply_script(&self, script: &str) -> Result<(), PluginError> {
            for raw in script.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                validate_agents_sql(trimmed)?;
                let stmt =
                    Statement::from_string(self.conn.get_database_backend(), trimmed.to_owned());
                self.conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Migration(err.to_string()))?;
            }
            Ok(())
        }
    }

    fn validate_agents_sql(sql: &str) -> Result<(), PluginError> {
        let upper = sql.to_ascii_uppercase();
        for forbidden in [
            "ON CONFLICT",
            "PRAGMA",
            "ATTACH",
            "DETACH",
            "REFERENCES",
            "FOREIGN KEY",
            "SQLITE_MASTER",
            "SQLITE_SCHEMA",
        ] {
            if upper.contains(forbidden) {
                return Err(PluginError::Storage(format!(
                    "forbidden SQL construct '{forbidden}' in: {sql}"
                )));
            }
        }

        let tokens: Vec<&str> = sql
            .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
            .filter(|t| !t.is_empty())
            .collect();

        let mut i = 0;
        while i < tokens.len() {
            let word = tokens[i].to_ascii_uppercase();
            let target = match word.as_str() {
                "FROM" | "JOIN" | "INTO" => tokens.get(i + 1).copied(),
                "UPDATE" if i == 0 => tokens.get(i + 1).copied(),
                "TABLE" | "INDEX" => {
                    let mut pos = i + 1;
                    if tokens
                        .get(pos)
                        .is_some_and(|w| w.eq_ignore_ascii_case("IF"))
                        && tokens
                            .get(pos + 1)
                            .is_some_and(|w| w.eq_ignore_ascii_case("NOT"))
                        && tokens
                            .get(pos + 2)
                            .is_some_and(|w| w.eq_ignore_ascii_case("EXISTS"))
                    {
                        pos += 3;
                    }
                    tokens.get(pos).copied()
                }
                "ON" if tokens
                    .first()
                    .is_some_and(|w| w.eq_ignore_ascii_case("CREATE")) =>
                {
                    tokens.get(i + 1).copied()
                }
                _ => None,
            };
            if let Some(name) = target
                && !name.starts_with("plugin_agents_")
            {
                return Err(PluginError::Storage(format!(
                    "identifier '{name}' missing required 'plugin_agents_' prefix in: {sql}"
                )));
            }
            i += 1;
        }
        Ok(())
    }

    fn map_param(param: SqlParam) -> sea_orm::Value {
        match param {
            SqlParam::Null => sea_orm::Value::BigInt(None),
            SqlParam::Integer(v) => sea_orm::Value::BigInt(Some(v)),
            SqlParam::Real(v) => sea_orm::Value::Double(Some(v)),
            SqlParam::Text(v) => sea_orm::Value::String(Some(v)),
            SqlParam::Blob(v) => sea_orm::Value::Bytes(Some(v)),
        }
    }

    fn decode_row(row: &sea_orm::QueryResult) -> Result<SqlRow, PluginError> {
        let Some(sqlite_row) = row.try_as_sqlite_row() else {
            return Err(PluginError::Storage("expected SQLite row".to_owned()));
        };
        let mut map = BTreeMap::new();
        for (idx, col) in sqlite_row.columns().iter().enumerate() {
            let raw = sqlite_row
                .try_get_raw(idx)
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            let val = if raw.is_null() {
                Value::Null
            } else {
                match raw.type_info().name() {
                    "INTEGER" | "BOOLEAN" => {
                        let v: i64 = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        Value::from(v)
                    }
                    "REAL" => {
                        let v: f64 = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        serde_json::Number::from_f64(v).map_or(Value::Null, Value::Number)
                    }
                    "BLOB" => {
                        let bytes: Vec<u8> = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        Value::from(bytes)
                    }
                    _ => {
                        let s: String = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        Value::String(s)
                    }
                }
            };
            map.insert(col.name().to_owned(), val);
        }
        Ok(map)
    }

    impl PluginStorageBackend for TestSqliteStorage {
        fn plugin_id(&self) -> &'static str {
            "agents"
        }

        fn table_prefix(&self) -> &'static str {
            "plugin_agents_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                validate_agents_sql(sql)?;
                let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
                let stmt = Statement::from_sql_and_values(
                    self.conn.get_database_backend(),
                    sql.to_owned(),
                    values,
                );
                let result = self
                    .conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Storage(err.to_string()))?;
                Ok(result.rows_affected())
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                validate_agents_sql(sql)?;
                let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
                let stmt = Statement::from_sql_and_values(
                    self.conn.get_database_backend(),
                    sql.to_owned(),
                    values,
                );
                let rows = self
                    .conn
                    .query_all_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Storage(err.to_string()))?;
                rows.iter().map(decode_row).collect()
            })
        }

        fn get_setting<'a>(
            &'a self,
            key: &'a str,
        ) -> BoxFuture<'a, Result<Option<Value>, PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                Ok(self
                    .settings
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .get(&key)
                    .cloned())
            })
        }

        fn set_setting<'a>(
            &'a self,
            key: &'a str,
            value: Value,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                self.settings
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .insert(key, value);
                Ok(())
            })
        }

        fn delete_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                self.settings
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .remove(&key);
                Ok(())
            })
        }
    }

    pub(crate) async fn open_test_store() -> Result<AgentsStore, PluginError> {
        let storage = Arc::new(TestSqliteStorage::open().await?);
        Ok(AgentsStore::new(PluginStoreHandle::new(storage)))
    }

    fn sample_agent(id: &str, name: &str, dm_room_id: Option<i64>) -> ConfiguredAgentRow {
        ConfiguredAgentRow {
            id: id.to_owned(),
            name: name.to_owned(),
            principal: "owner@example.com".to_owned(),
            dm_room_id,
            created_at: 1_000,
            updated_at: 1_000,
            ..ConfiguredAgentRow::default()
        }
    }

    #[tokio::test]
    async fn migration_is_idempotent() -> Result<(), PluginError> {
        let storage = TestSqliteStorage::open().await?;
        storage.apply_script(MIGRATION_0001_SQL).await?;
        Ok(())
    }

    #[tokio::test]
    async fn agents_crud_supervision_spend_and_delete_guards() -> Result<(), PluginError> {
        let store = open_test_store().await?;

        let main = sample_agent("main", "Main", Some(1));
        let mut lead = sample_agent("lead", "Alpha Lead", Some(10));
        lead.role = Some("Tech Lead".to_owned());
        let mut worker = sample_agent("worker", "Beta Worker", None);
        worker.reports_to = Some("lead".to_owned());
        worker.enabled = false;

        store.upsert_agent(&lead).await?;
        store.upsert_agent(&worker).await?;
        store.upsert_agent(&main).await?;

        let listed = store.list_agents().await?;
        assert_eq!(listed.len(), 3);
        assert_eq!(listed[0].id, "main");
        assert_eq!(listed[1].id, "lead");
        assert_eq!(listed[2].id, "worker");

        assert_eq!(store.get_by_dm_room(10).await?, Some(lead.clone()));
        assert!(store.set_dm_room("worker", Some(20)).await?);
        assert_eq!(
            store.get_by_dm_room(20).await?.map(|a| a.id),
            Some("worker".to_owned())
        );

        let reports = store.list_direct_reports("lead").await?;
        assert_eq!(reports.len(), 1);
        assert_eq!(reports[0].id, "worker");

        // Refuses deleting main or an agent with direct reports.
        assert!(store.delete_agent("main").await.is_err());
        assert!(store.delete_agent("lead").await.is_err());

        // Update supervision clears reports_to and sets limits.
        let updated = store
            .update_supervision(
                "worker",
                &SupervisionPatch {
                    reports_to: Some(None),
                    budget_limit_cents: Some(Some(5_000)),
                    visibility_mode: Some("team_drawer".to_owned()),
                    escalation_policy: Some("direct_owner".to_owned()),
                    escalation_note: Some(Some("Needs review".to_owned())),
                    max_concurrent_threads: Some(8),
                },
                2_000,
            )
            .await?;
        assert!(updated);
        let reloaded = store.get_agent("worker").await?;
        assert_eq!(
            reloaded.as_ref().and_then(|a| a.reports_to.as_deref()),
            None
        );
        assert_eq!(
            reloaded.as_ref().and_then(|a| a.budget_limit_cents),
            Some(5_000)
        );
        assert_eq!(reloaded.as_ref().map(|a| a.max_concurrent_threads), Some(8));

        // Spend recording is idempotent per request_id and summed by month.
        assert!(
            store
                .record_spend("lead", 101, 450, "2027-01", 3_000)
                .await?
        );
        assert!(
            !store
                .record_spend("lead", 101, 450, "2027-01", 3_000)
                .await?
        );
        assert!(
            store
                .record_spend("lead", 102, 550, "2027-01", 3_100)
                .await?
        );
        assert!(
            store
                .record_spend("lead", 103, 900, "2027-02", 4_000)
                .await?
        );
        assert_eq!(store.monthly_spend_cents("lead", "2027-01").await?, 1_000);
        assert_eq!(store.monthly_spend_cents("lead", "2027-02").await?, 900);

        let summary = store.summary().await?;
        assert_eq!(summary.total_agents, 3);
        assert_eq!(summary.enabled_agents, 2);
        Ok(())
    }

    #[tokio::test]
    async fn delete_agent_cascades_and_enforces_guards() -> Result<(), PluginError> {
        let store = open_test_store().await?;
        store
            .upsert_agent(&sample_agent("main", "Main", Some(1)))
            .await?;
        store
            .upsert_agent(&sample_agent("lead", "Alpha Lead", Some(10)))
            .await?;
        let mut worker = sample_agent("worker", "Beta Worker", None);
        worker.reports_to = Some("lead".to_owned());
        store.upsert_agent(&worker).await?;

        assert!(store.delete_agent("main").await.is_err());
        assert!(store.delete_agent("lead").await.is_err());

        store
            .update_supervision(
                "worker",
                &SupervisionPatch {
                    reports_to: Some(None),
                    ..SupervisionPatch::default()
                },
                2_000,
            )
            .await?;
        store
            .record_spend("lead", 201, 300, "2027-01", 2_500)
            .await?;
        store
            .replace_channels(
                "lead",
                &[AgentChannelRow {
                    id: 0,
                    agent_id: "lead".to_owned(),
                    position: 0,
                    kind: "slack".to_owned(),
                    workspace: Some("T1".to_owned()),
                    address: "C1".to_owned(),
                    token_secret: None,
                }],
            )
            .await?;

        assert!(store.delete_agent("lead").await?);
        assert!(!store.delete_agent("lead").await?);
        assert!(store.get_agent("lead").await?.is_none());
        assert_eq!(store.list_channels("lead").await?, Vec::new());
        assert_eq!(store.monthly_spend_cents("lead", "2027-01").await?, 0);
        Ok(())
    }

    #[tokio::test]
    async fn lists_and_threads_round_trip() -> Result<(), PluginError> {
        let store = open_test_store().await?;
        store
            .upsert_agent(&sample_agent("a1", "Agent One", None))
            .await?;

        store
            .replace_channels(
                "a1",
                &[
                    AgentChannelRow {
                        id: 0,
                        agent_id: "a1".to_owned(),
                        position: 0,
                        kind: "slack".to_owned(),
                        workspace: Some("T100".to_owned()),
                        address: "C200".to_owned(),
                        token_secret: Some("slack_bot".to_owned()),
                    },
                    AgentChannelRow {
                        id: 0,
                        agent_id: "a1".to_owned(),
                        position: 1,
                        kind: "app".to_owned(),
                        workspace: None,
                        address: "bridge-main".to_owned(),
                        token_secret: None,
                    },
                ],
            )
            .await?;
        let channels = store.list_channels("a1").await?;
        assert_eq!(channels.len(), 2);
        assert_eq!(channels[0].position, 0);
        assert_eq!(channels[1].position, 1);

        store
            .replace_tools(
                "a1",
                &[AgentToolRow {
                    id: 0,
                    agent_id: "a1".to_owned(),
                    position: 0,
                    kind: "mcp".to_owned(),
                    name: "docs".to_owned(),
                    config: Some("docs.json".to_owned()),
                }],
            )
            .await?;
        assert_eq!(store.list_tools("a1").await?.len(), 1);

        store
            .replace_accounts(
                "a1",
                &[AgentAccountRow {
                    id: 0,
                    agent_id: "a1".to_owned(),
                    position: 0,
                    label: "github".to_owned(),
                    secret: "gh_token".to_owned(),
                }],
            )
            .await?;
        assert_eq!(store.list_accounts("a1").await?.len(), 1);

        store
            .touch_thread(&AgentThreadRow {
                agent_id: "a1".to_owned(),
                channel: "C200".to_owned(),
                thread: "1700.001".to_owned(),
                last_seen: 1_000,
                last_speaker: Some("user@example.com".to_owned()),
                workspace: Some("T100".to_owned()),
            })
            .await?;
        // Updating without workspace preserves known workspace.
        store
            .touch_thread(&AgentThreadRow {
                agent_id: "a1".to_owned(),
                channel: "C200".to_owned(),
                thread: "1700.001".to_owned(),
                last_seen: 2_000,
                last_speaker: Some("bot@example.com".to_owned()),
                workspace: None,
            })
            .await?;
        let thread = store.get_thread("a1", "C200", "1700.001").await?;
        assert_eq!(thread.as_ref().map(|t| t.last_seen), Some(2_000));
        assert_eq!(
            thread.as_ref().and_then(|t| t.workspace.as_deref()),
            Some("T100")
        );

        assert_eq!(store.list_threads("a1").await?.len(), 1);
        assert_eq!(store.prune_threads(1_500).await?, 0);
        assert_eq!(store.prune_threads(2_500).await?, 1);
        assert_eq!(store.list_threads("a1").await?, Vec::new());
        Ok(())
    }

    #[tokio::test]
    async fn scopes_cursors_and_cleanup_hooks() -> Result<(), PluginError> {
        let store = open_test_store().await?;
        let mut space_agent = sample_agent("eng", "Eng Bot", Some(77));
        space_agent.home_space = 3;
        store.upsert_agent(&space_agent).await?;

        store
            .upsert_scope_agent(&ScopeAgentRow {
                scope_id: 77,
                agent: "eng".to_owned(),
                mode: "active".to_owned(),
                lane_policy: "per_channel".to_owned(),
                role: "member".to_owned(),
                added_by: Some("owner".to_owned()),
                added_at: 1_000,
                share_past_messages: true,
                history_cutoff_message_id: None,
            })
            .await?;
        assert_eq!(store.list_scope_roster(77).await?.len(), 1);
        assert_eq!(store.list_agent_scopes("eng").await?.len(), 1);

        // Monotonic cursor advancement.
        assert!(store.advance_cursor(77, "eng", 10, 1_000).await?);
        assert!(!store.advance_cursor(77, "eng", 5, 1_100).await?);
        assert!(!store.advance_cursor(77, "eng", 10, 1_200).await?);
        assert!(store.advance_cursor(77, "eng", 25, 1_300).await?);
        assert_eq!(
            store
                .get_cursor(77, "eng")
                .await?
                .map(|c| c.last_seen_msg_id),
            Some(25)
        );
        assert_eq!(store.list_cursors(Some(77)).await?.len(), 1);

        store.clear_scope(77).await?;
        assert_eq!(store.list_scope_roster(77).await?, Vec::new());
        assert_eq!(store.list_cursors(Some(77)).await?, Vec::new());
        assert_eq!(
            store.get_agent("eng").await?.and_then(|a| a.dm_room_id),
            None
        );

        assert_eq!(store.reset_space_agents(3).await?, 1);
        assert_eq!(store.get_agent("eng").await?.map(|a| a.home_space), Some(1));
        Ok(())
    }

    #[tokio::test]
    async fn delegation_groups_two_phase_outbox() -> Result<(), PluginError> {
        let store = open_test_store().await?;
        let group = DelegationGroupRow {
            id: "grp-1".to_owned(),
            parent_thread_id: 42,
            delegated_by_agent_id: "main".to_owned(),
            rollup_policy: "on_all_siblings_terminal".to_owned(),
            dependency_failure_policy: "cancel_dependents".to_owned(),
            fail_fast: false,
            expected_count: 3,
            summary_title: Some("Parallel audit".to_owned()),
            total_reserved_cents: 1_500,
            rollup_claimed_at: None,
            rollup_message_id: None,
            rollup_wake_acked_at: None,
            created_at: 10_000,
            closed_at: None,
        };
        store.create_delegation_group(&group).await?;

        assert_eq!(store.get_delegation_group("grp-1").await?, Some(group));
        assert_eq!(store.list_delegation_groups_for_parent(42).await?.len(), 1);
        assert_eq!(store.list_unclosed_groups().await?.len(), 1);

        // Phase-1 CAS succeeds once only.
        assert!(store.claim_rollup_cas("grp-1", 11_000).await?);
        assert!(!store.claim_rollup_cas("grp-1", 11_500).await?);

        assert!(store.record_rollup_message("grp-1", 999).await?);
        assert!(store.ack_rollup_wake("grp-1", 12_000).await?);
        assert!(!store.ack_rollup_wake("grp-1", 12_500).await?);
        assert!(store.close_delegation_group("grp-1", 13_000).await?);
        assert!(!store.close_delegation_group("grp-1", 13_500).await?);

        assert_eq!(store.list_unclosed_groups().await?, Vec::new());
        let final_row = store.get_delegation_group("grp-1").await?;
        assert_eq!(
            final_row.as_ref().and_then(|g| g.rollup_claimed_at),
            Some(11_000)
        );
        assert_eq!(
            final_row.as_ref().and_then(|g| g.rollup_message_id),
            Some(999)
        );
        assert_eq!(
            final_row.as_ref().and_then(|g| g.rollup_wake_acked_at),
            Some(12_000)
        );
        assert_eq!(final_row.as_ref().and_then(|g| g.closed_at), Some(13_000));
        Ok(())
    }
}
