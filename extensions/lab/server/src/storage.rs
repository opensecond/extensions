//! Self-contained SQLite [`LabStorage`] implementation backed by [`PluginStoreHandle`].
//!
//! Persists owner labels in Lab's own `plugin_lab_labels` table, queries sibling cognition
//! plugins' `plugin_<id>_*` tables through [`LabPluginStoreProvider`] (gracefully treating absent
//! plugin tables as empty on minimal installs), and delegates Core wake-turn counts to
//! [`LabWakeCounter`].

use std::collections::BTreeMap;
use std::fmt;
use std::sync::Arc;

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_plugin_sdk::{PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

use crate::host::{
    BeliefStateStats, BeliefsReceiptRow, CompactTurnRow, FocusEventRow, LabStorage,
    LabStorageError, MAX_LAB_LABELS, PerceiveDecisionRow, StoredLabLabel, WakeCounts,
    WakeReceiptRow,
};
use crate::math::beliefs_state_stats_of;

/// Narrow Core bridge providing scoped [`PluginStoreHandle`]s for sibling plugins queried by
/// Developer Mode Lab (`perceive`, `focus`, `beliefs`, `wake`, `compact`).
pub trait LabPluginStoreProvider: fmt::Debug + Send + Sync {
    /// Returns a namespace-isolated [`PluginStoreHandle`] bound to `plugin_id`.
    ///
    /// # Errors
    ///
    /// [`LabStorageError`] when `plugin_id` is invalid or the scoped store cannot be opened.
    fn plugin_store(&self, plugin_id: &str) -> Result<PluginStoreHandle, LabStorageError>;
}

/// Narrow Core bridge supplying Core chat/activity wake-turn counts since a timestamp.
pub trait LabWakeCounter: fmt::Debug + Send + Sync {
    /// Returns event-turn and quiet-turn counts recorded at or after `since`.
    fn wake_counts_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<WakeCounts, LabStorageError>>;
}

/// Default no-op [`LabWakeCounter`] returning [`WakeCounts::default()`].
#[derive(Clone, Copy, Debug, Default)]
pub struct NoLabWakeCounter;

impl LabWakeCounter for NoLabWakeCounter {
    fn wake_counts_since(
        &self,
        _since: Timestamp,
    ) -> BoxFuture<'_, Result<WakeCounts, LabStorageError>> {
        Box::pin(async { Ok(WakeCounts::default()) })
    }
}

/// Plugin-owned [`LabStorage`] backed by `plugin_lab_labels` in Lab's own [`PluginStoreHandle`],
/// read-only sibling plugin stores via [`LabPluginStoreProvider`], and Core wake-turn counts via
/// [`LabWakeCounter`].
#[derive(Clone, Debug)]
pub struct PluginLabStorage {
    lab_store: PluginStoreHandle,
    plugins: Arc<dyn LabPluginStoreProvider>,
    wake_counter: Arc<dyn LabWakeCounter>,
}

impl PluginLabStorage {
    /// Creates a new [`PluginLabStorage`] backed by Lab's scoped store, a sibling-plugin store
    /// provider, and a Core wake counter.
    #[must_use]
    pub fn new(
        lab_store: PluginStoreHandle,
        plugins: Arc<dyn LabPluginStoreProvider>,
        wake_counter: Arc<dyn LabWakeCounter>,
    ) -> Self {
        Self {
            lab_store,
            plugins,
            wake_counter,
        }
    }

    fn plugin(&self, id: &str) -> Result<PluginStoreHandle, LabStorageError> {
        self.plugins.plugin_store(id)
    }

    async fn beliefs_state(&self) -> Result<Option<String>, LabStorageError> {
        let store = self.plugin("beliefs")?;
        let rows = read(
            &store,
            "SELECT state_json FROM plugin_beliefs_state WHERE id = 1",
            Vec::new(),
        )
        .await?;
        Ok(rows.first().map(|row| text(row, "state_json")))
    }
}

/// Runs a read through a plugin's own store; a table the plugin never created reads as no rows.
async fn read(
    store: &PluginStoreHandle,
    sql: &str,
    params: Vec<SqlParam>,
) -> Result<Vec<SqlRow>, LabStorageError> {
    match store.query(sql, params).await {
        Ok(rows) => Ok(rows),
        Err(err) if missing_table(&err) => Ok(Vec::new()),
        Err(err) => Err(LabStorageError(err.to_string())),
    }
}

/// Whether `err` (or any source in its chain) indicates SQLite reported a missing table.
fn missing_table(err: &(dyn std::error::Error + 'static)) -> bool {
    let mut cause = Some(err);
    while let Some(err) = cause {
        if err
            .to_string()
            .to_ascii_lowercase()
            .contains("no such table")
        {
            return true;
        }
        cause = err.source();
    }
    false
}

fn limit_param(limit: u64) -> SqlParam {
    SqlParam::Integer(i64::try_from(limit).unwrap_or(i64::MAX))
}

fn instant_from_millis(ms: i64) -> Result<Timestamp, LabStorageError> {
    Timestamp::from_millisecond(ms)
        .map_err(|err| LabStorageError(format!("invalid labeled_at millisecond {ms}: {err}")))
}

fn text(row: &SqlRow, key: &str) -> String {
    row.get(key)
        .and_then(Value::as_str)
        .map_or_else(String::new, str::to_owned)
}

fn opt_text(row: &SqlRow, key: &str) -> Option<String> {
    row.get(key)
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

fn int(row: &SqlRow, key: &str) -> Option<i64> {
    row.get(key).and_then(Value::as_i64)
}

fn real(row: &SqlRow, key: &str) -> f64 {
    row.get(key).and_then(Value::as_f64).unwrap_or_default()
}

fn opt_real(row: &SqlRow, key: &str) -> Option<f64> {
    row.get(key).and_then(Value::as_f64)
}

fn decode_label(row: &SqlRow) -> Result<StoredLabLabel, LabStorageError> {
    let receipt_id = row
        .get("receipt_id")
        .and_then(Value::as_str)
        .ok_or_else(|| LabStorageError("plugin_lab_labels row missing receipt_id".to_owned()))?
        .to_owned();
    let verdict = row
        .get("verdict")
        .and_then(Value::as_str)
        .ok_or_else(|| LabStorageError("plugin_lab_labels row missing verdict".to_owned()))?
        .to_owned();
    let note = match row.get("note") {
        None | Some(Value::Null) => None,
        Some(Value::String(s)) => Some(s.clone()),
        Some(other) => {
            return Err(LabStorageError(format!(
                "plugin_lab_labels row has non-text note: {other}"
            )));
        }
    };
    let labeled_at = row
        .get("labeled_at")
        .and_then(Value::as_i64)
        .ok_or_else(|| LabStorageError("plugin_lab_labels row missing labeled_at".to_owned()))?;
    Ok(StoredLabLabel {
        receipt_id,
        verdict,
        note,
        at: instant_from_millis(labeled_at)?,
    })
}

impl LabStorage for PluginLabStorage {
    fn perceive_decisions(
        &self,
        since_secs: i64,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<PerceiveDecisionRow>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("perceive")?;
            let rows = read(
                &store,
                "SELECT decision_id, room_id, message_id, social_tone, dialogue_act, modality, \
                 cascade_action, calibrated_confidence, mutated_claims, quarantined_claims, \
                 requires_escalation, saturated, decision_json, created_at_secs \
                 FROM plugin_perceive_decisions WHERE created_at_secs >= ? \
                 ORDER BY created_at_secs DESC, decision_id ASC LIMIT ?",
                vec![SqlParam::Integer(since_secs), limit_param(limit)],
            )
            .await?;
            Ok(rows
                .iter()
                .map(|row| PerceiveDecisionRow {
                    decision_id: text(row, "decision_id"),
                    room_id: int(row, "room_id"),
                    message_id: int(row, "message_id"),
                    social_tone: text(row, "social_tone"),
                    dialogue_act: opt_text(row, "dialogue_act"),
                    modality: opt_text(row, "modality"),
                    cascade_action: text(row, "cascade_action"),
                    calibrated_confidence: real(row, "calibrated_confidence"),
                    mutated_claims: int(row, "mutated_claims").unwrap_or_default(),
                    quarantined_claims: int(row, "quarantined_claims").unwrap_or_default(),
                    requires_escalation: int(row, "requires_escalation").unwrap_or_default() != 0,
                    saturated: int(row, "saturated").unwrap_or_default() != 0,
                    decision_json: text(row, "decision_json"),
                    created_at_secs: int(row, "created_at_secs").unwrap_or_default(),
                })
                .collect())
        })
    }

    fn perceive_snapshot(&self) -> BoxFuture<'_, Result<Option<String>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("perceive")?;
            let rows = read(
                &store,
                "SELECT snapshot_json FROM plugin_perceive_snapshots \
                 ORDER BY updated_at_secs DESC LIMIT 1",
                Vec::new(),
            )
            .await?;
            Ok(rows.first().map(|row| text(row, "snapshot_json")))
        })
    }

    fn focus_events(
        &self,
        since_secs: i64,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<FocusEventRow>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("focus")?;
            let rows = read(
                &store,
                "SELECT id, scope_id, kind, summary, payload_json, created_at_secs \
                 FROM plugin_focus_events WHERE created_at_secs >= ? \
                 ORDER BY created_at_secs DESC, id DESC LIMIT ?",
                vec![SqlParam::Integer(since_secs), limit_param(limit)],
            )
            .await?;
            Ok(rows
                .iter()
                .map(|row| FocusEventRow {
                    id: int(row, "id").unwrap_or_default(),
                    scope_id: text(row, "scope_id"),
                    kind: text(row, "kind"),
                    summary: text(row, "summary"),
                    payload_json: text(row, "payload_json"),
                    created_at_secs: int(row, "created_at_secs").unwrap_or_default(),
                })
                .collect())
        })
    }

    fn focus_snapshot(&self) -> BoxFuture<'_, Result<Option<String>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("focus")?;
            let rows = read(
                &store,
                "SELECT snapshot_json FROM plugin_focus_snapshots \
                 ORDER BY updated_at_secs DESC LIMIT 1",
                Vec::new(),
            )
            .await?;
            Ok(rows.first().map(|row| text(row, "snapshot_json")))
        })
    }

    fn beliefs_receipts(
        &self,
        since_secs: i64,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<BeliefsReceiptRow>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("beliefs")?;
            let rows = read(
                &store,
                "SELECT event_id, task_id, outcome, label, note, at_secs \
                 FROM plugin_beliefs_receipts WHERE at_secs >= ? \
                 ORDER BY at_secs DESC, event_id ASC LIMIT ?",
                vec![SqlParam::Integer(since_secs), limit_param(limit)],
            )
            .await?;
            Ok(rows
                .iter()
                .map(|row| BeliefsReceiptRow {
                    event_id: text(row, "event_id"),
                    task_id: int(row, "task_id").unwrap_or_default(),
                    outcome: text(row, "outcome"),
                    label: text(row, "label"),
                    note: text(row, "note"),
                    at_secs: int(row, "at_secs").unwrap_or_default(),
                })
                .collect())
        })
    }

    fn beliefs_state_stats(
        &self,
    ) -> BoxFuture<'_, Result<Option<BeliefStateStats>, LabStorageError>> {
        Box::pin(async move {
            let raw = self.beliefs_state().await?;
            Ok(raw.as_deref().and_then(beliefs_state_stats_of))
        })
    }

    fn wake_counts<'a>(
        &'a self,
        since: Timestamp,
        _quiet_line: &'a str,
    ) -> BoxFuture<'a, Result<WakeCounts, LabStorageError>> {
        self.wake_counter.wake_counts_since(since)
    }

    fn wake_receipts(
        &self,
        since_secs: i64,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<WakeReceiptRow>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("wake")?;
            let rows = read(
                &store,
                "SELECT receipt_id, room_id, created_at_secs, mode, verdict, applied, event_count, \
                 kinds, benefit, measured_cost, base_cost, quiet, message_id, outcome, tool_count, \
                 detail_json FROM plugin_wake_receipts WHERE created_at_secs >= ? \
                 ORDER BY created_at_secs DESC, receipt_id ASC LIMIT ?",
                vec![SqlParam::Integer(since_secs), limit_param(limit)],
            )
            .await?;
            Ok(rows
                .iter()
                .map(|row| WakeReceiptRow {
                    receipt_id: text(row, "receipt_id"),
                    room_id: int(row, "room_id").unwrap_or_default(),
                    created_at_secs: int(row, "created_at_secs").unwrap_or_default(),
                    mode: text(row, "mode"),
                    verdict: text(row, "verdict"),
                    applied: text(row, "applied"),
                    event_count: int(row, "event_count").unwrap_or_default(),
                    kinds: text(row, "kinds"),
                    benefit: real(row, "benefit"),
                    measured_cost: real(row, "measured_cost"),
                    base_cost: real(row, "base_cost"),
                    quiet: int(row, "quiet").unwrap_or_default() != 0,
                    message_id: int(row, "message_id"),
                    outcome: opt_text(row, "outcome"),
                    tool_count: int(row, "tool_count"),
                    detail_json: text(row, "detail_json"),
                })
                .collect())
        })
    }

    fn compact_turns(
        &self,
        since_secs: i64,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<CompactTurnRow>, LabStorageError>> {
        Box::pin(async move {
            let store = self.plugin("compact")?;
            let rows = read(
                &store,
                "SELECT id, room_id, session_id, turn_index, message_id, at_secs, mode, model, \
                 input_tokens, cache_read_tokens, cache_write_tokens, cache_write_1h_tokens, \
                 output_tokens, api_calls, context_tokens, compacted, fresh_session, decision, \
                 action, net_saving_usd, tokens_saved_per_turn, receipt_json \
                 FROM plugin_compact_turns WHERE at_secs >= ? \
                 ORDER BY at_secs DESC, id DESC LIMIT ?",
                vec![SqlParam::Integer(since_secs), limit_param(limit)],
            )
            .await?;
            Ok(rows
                .iter()
                .map(|row| CompactTurnRow {
                    id: int(row, "id").unwrap_or_default(),
                    room_id: int(row, "room_id").unwrap_or_default(),
                    session_id: opt_text(row, "session_id"),
                    turn_index: int(row, "turn_index").unwrap_or_default(),
                    message_id: int(row, "message_id"),
                    at_secs: int(row, "at_secs").unwrap_or_default(),
                    mode: text(row, "mode"),
                    model: opt_text(row, "model"),
                    input_tokens: int(row, "input_tokens").unwrap_or_default(),
                    cache_read_tokens: int(row, "cache_read_tokens").unwrap_or_default(),
                    cache_write_tokens: int(row, "cache_write_tokens").unwrap_or_default(),
                    cache_write_1h_tokens: int(row, "cache_write_1h_tokens").unwrap_or_default(),
                    output_tokens: int(row, "output_tokens").unwrap_or_default(),
                    api_calls: int(row, "api_calls").unwrap_or_default(),
                    context_tokens: int(row, "context_tokens").unwrap_or_default(),
                    compacted: int(row, "compacted").unwrap_or_default() != 0,
                    fresh_session: int(row, "fresh_session").unwrap_or_default() != 0,
                    decision: opt_text(row, "decision"),
                    action: opt_text(row, "action"),
                    net_saving_usd: opt_real(row, "net_saving_usd"),
                    tokens_saved_per_turn: int(row, "tokens_saved_per_turn"),
                    receipt_json: opt_text(row, "receipt_json"),
                })
                .collect())
        })
    }

    fn label_map(
        &self,
    ) -> BoxFuture<'_, Result<BTreeMap<String, StoredLabLabel>, LabStorageError>> {
        Box::pin(async move {
            Ok(self
                .labels(MAX_LAB_LABELS)
                .await?
                .into_iter()
                .map(|label| (label.receipt_id.clone(), label))
                .collect())
        })
    }

    fn labels(&self, limit: u64) -> BoxFuture<'_, Result<Vec<StoredLabLabel>, LabStorageError>> {
        Box::pin(async move {
            let rows = self
                .lab_store
                .query(
                    "SELECT receipt_id, verdict, note, labeled_at FROM plugin_lab_labels \
                     ORDER BY labeled_at DESC, receipt_id ASC LIMIT ?",
                    vec![limit_param(limit.min(MAX_LAB_LABELS))],
                )
                .await
                .map_err(|err| LabStorageError(err.to_string()))?;
            rows.iter().map(decode_label).collect()
        })
    }

    fn save_label<'a>(
        &'a self,
        receipt_id: &'a str,
        verdict: &'a str,
        note: Option<&'a str>,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<StoredLabLabel, LabStorageError>> {
        Box::pin(async move {
            let at_ms = at.as_millisecond();
            self.lab_store
                .execute(
                    "INSERT OR REPLACE INTO plugin_lab_labels \
                     (receipt_id, verdict, note, labeled_at) VALUES (?, ?, ?, ?)",
                    vec![
                        SqlParam::Text(receipt_id.to_owned()),
                        SqlParam::Text(verdict.to_owned()),
                        note.map_or(SqlParam::Null, |n| SqlParam::Text(n.to_owned())),
                        SqlParam::Integer(at_ms),
                    ],
                )
                .await
                .map_err(|err| LabStorageError(err.to_string()))?;
            Ok(StoredLabLabel {
                receipt_id: receipt_id.to_owned(),
                verdict: verdict.to_owned(),
                note: note.map(str::to_owned),
                at: instant_from_millis(at_ms)?,
            })
        })
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, Mutex, PoisonError};

    use futures_util::future::BoxFuture;
    use jiff::{SignedDuration, Timestamp};
    use opensecond_api::lab::{LabLabelRequest, LabTraceQuery, LabVerdict};
    use opensecond_core::ManualClock;
    use opensecond_plugin_sdk::{
        PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
    };
    use opensecond_revision::{
        Authority, Claim, ClaimStatus, InMemoryRevisionStore, RevisionStore as _, ScopeId, SlotKey,
        Timestamp as RevTimestamp,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::{Value, json};

    use super::*;
    use crate::LabService;

    const MIGRATION_0001: &str = include_str!("../migrations/0001_lab_storage.sql");

    fn validate_plugin_sql(prefix: &str, sql: &str) -> Result<(), PluginError> {
        let upper = sql.to_ascii_uppercase();
        for forbidden in ["ON CONFLICT", "PRAGMA", "ATTACH", "DETACH", "REFERENCES"] {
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
            if let Some(table) = target
                && !table.starts_with(prefix)
            {
                return Err(PluginError::Storage(format!(
                    "identifier '{table}' missing required '{prefix}' prefix in: {sql}"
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

    #[derive(Debug)]
    struct ScopedSqliteBackend {
        conn: DatabaseConnection,
        plugin_id: String,
        table_prefix: String,
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl ScopedSqliteBackend {
        fn new(conn: DatabaseConnection, plugin_id: &str) -> Self {
            let normalized = plugin_id.replace('-', "_");
            Self {
                conn,
                plugin_id: plugin_id.to_owned(),
                table_prefix: format!("plugin_{normalized}_"),
                settings: Mutex::new(BTreeMap::new()),
            }
        }
    }

    impl PluginStorageBackend for ScopedSqliteBackend {
        fn plugin_id(&self) -> &str {
            &self.plugin_id
        }

        fn table_prefix(&self) -> &str {
            &self.table_prefix
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                validate_plugin_sql(&self.table_prefix, sql)?;
                let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
                let stmt = Statement::from_sql_and_values(
                    self.conn.get_database_backend(),
                    sql.to_owned(),
                    values,
                );
                let res = self
                    .conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Storage(err.to_string()))?;
                Ok(res.rows_affected())
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                validate_plugin_sql(&self.table_prefix, sql)?;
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

    #[derive(Clone, Debug)]
    struct TestDb {
        conn: DatabaseConnection,
    }

    impl TestDb {
        async fn open() -> Self {
            let mut opts = ConnectOptions::new("sqlite::memory:");
            opts.max_connections(1);
            let conn = Database::connect(opts).await.unwrap();
            let db = Self { conn };
            db.apply_plugin_script("plugin_lab_", MIGRATION_0001)
                .await
                .unwrap();
            db
        }

        async fn apply_plugin_script(&self, prefix: &str, script: &str) -> Result<(), PluginError> {
            for raw in script.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                validate_plugin_sql(prefix, trimmed)?;
                self.exec_raw(trimmed).await?;
            }
            Ok(())
        }

        async fn exec_raw(&self, sql: &str) -> Result<(), PluginError> {
            let stmt = Statement::from_string(self.conn.get_database_backend(), sql.to_owned());
            self.conn
                .execute_raw(stmt)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            Ok(())
        }

        fn scoped(&self, plugin_id: &str) -> PluginStoreHandle {
            PluginStoreHandle::new(Arc::new(ScopedSqliteBackend::new(
                self.conn.clone(),
                plugin_id,
            )))
        }
    }

    impl LabPluginStoreProvider for TestDb {
        fn plugin_store(&self, plugin_id: &str) -> Result<PluginStoreHandle, LabStorageError> {
            Ok(self.scoped(plugin_id))
        }
    }

    #[derive(Debug)]
    struct FixedWakeCounter {
        counts: WakeCounts,
        seen_since: Mutex<Vec<Timestamp>>,
    }

    impl FixedWakeCounter {
        fn new(counts: WakeCounts) -> Self {
            Self {
                counts,
                seen_since: Mutex::new(Vec::new()),
            }
        }
    }

    impl LabWakeCounter for FixedWakeCounter {
        fn wake_counts_since(
            &self,
            since: Timestamp,
        ) -> BoxFuture<'_, Result<WakeCounts, LabStorageError>> {
            Box::pin(async move {
                self.seen_since
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .push(since);
                Ok(self.counts)
            })
        }
    }

    #[tokio::test]
    async fn migration_0001_passes_sql_rules_and_copies_legacy_lab_labels_losslessly() {
        let db = TestDb::open().await;
        // Re-applying 0001 is idempotent.
        db.apply_plugin_script("plugin_lab_", MIGRATION_0001)
            .await
            .unwrap();

        // Create legacy core `lab_labels` table with exact legacy schema and seed rows.
        db.exec_raw(
            "CREATE TABLE lab_labels ( \
                receipt_id TEXT PRIMARY KEY NOT NULL, \
                verdict TEXT NOT NULL, \
                note TEXT, \
                labeled_at INTEGER NOT NULL \
            )",
        )
        .await
        .unwrap();
        db.exec_raw(
            "INSERT INTO lab_labels (receipt_id, verdict, note, labeled_at) VALUES \
             ('perceive:d-1', 'right', 'solid read', 1730000001234), \
             ('focus:7', 'wrong', NULL, 1730000005678), \
             ('wake:w-1', 'unsure', '', 1730000005678)",
        )
        .await
        .unwrap();

        // Lossless backfill into plugin_lab_labels.
        db.exec_raw(
            "INSERT OR REPLACE INTO plugin_lab_labels (receipt_id, verdict, note, labeled_at) \
             SELECT receipt_id, verdict, note, labeled_at FROM lab_labels",
        )
        .await
        .unwrap();

        let storage = PluginLabStorage::new(
            db.scoped("lab"),
            Arc::new(db.clone()),
            Arc::new(NoLabWakeCounter),
        );

        let rows = storage.labels(10).await.unwrap();
        assert_eq!(rows.len(), 3);
        // Ordered by labeled_at DESC, receipt_id ASC.
        assert_eq!(rows[0].receipt_id, "focus:7");
        assert_eq!(rows[0].verdict, "wrong");
        assert_eq!(rows[0].note, None);
        assert_eq!(
            rows[0].at,
            Timestamp::from_millisecond(1_730_000_005_678).unwrap()
        );

        assert_eq!(rows[1].receipt_id, "wake:w-1");
        assert_eq!(rows[1].verdict, "unsure");
        assert_eq!(rows[1].note.as_deref(), Some(""));
        assert_eq!(
            rows[1].at,
            Timestamp::from_millisecond(1_730_000_005_678).unwrap()
        );

        assert_eq!(rows[2].receipt_id, "perceive:d-1");
        assert_eq!(rows[2].verdict, "right");
        assert_eq!(rows[2].note.as_deref(), Some("solid read"));
        assert_eq!(
            rows[2].at,
            Timestamp::from_millisecond(1_730_000_001_234).unwrap()
        );

        let by_id = storage.label_map().await.unwrap();
        assert_eq!(by_id.len(), 3);
        assert_eq!(by_id["perceive:d-1"], rows[2]);
    }

    #[tokio::test]
    async fn plugin_lab_storage_label_crud_replace_ordering_and_limits() {
        let db = TestDb::open().await;
        let storage = PluginLabStorage::new(
            db.scoped("lab"),
            Arc::new(db.clone()),
            Arc::new(NoLabWakeCounter),
        );

        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(10);
        let t2 = t0 + SignedDuration::from_secs(20);

        let saved = storage
            .save_label("perceive:d-1", "right", Some("first note"), t0)
            .await
            .unwrap();
        assert_eq!(saved.receipt_id, "perceive:d-1");
        assert_eq!(saved.verdict, "right");
        assert_eq!(saved.note.as_deref(), Some("first note"));
        assert_eq!(saved.at, t0);

        storage
            .save_label("focus:1", "wrong", None, t1)
            .await
            .unwrap();
        storage
            .save_label("beliefs:e-1", "unsure", Some("edge case"), t1)
            .await
            .unwrap();

        // Replace existing label using INSERT OR REPLACE (no ON CONFLICT).
        let replaced = storage
            .save_label("perceive:d-1", "wrong", None, t2)
            .await
            .unwrap();
        assert_eq!(replaced.verdict, "wrong");
        assert_eq!(replaced.note, None);
        assert_eq!(replaced.at, t2);

        let all = storage.labels(10).await.unwrap();
        assert_eq!(
            all.iter()
                .map(|l| l.receipt_id.as_str())
                .collect::<Vec<_>>(),
            vec!["perceive:d-1", "beliefs:e-1", "focus:1"]
        );

        // Respects limit.
        let top_two = storage.labels(2).await.unwrap();
        assert_eq!(top_two.len(), 2);
        assert_eq!(top_two[0].receipt_id, "perceive:d-1");
        assert_eq!(top_two[1].receipt_id, "beliefs:e-1");

        // label_map reflects replaced value.
        let map = storage.label_map().await.unwrap();
        assert_eq!(map.len(), 3);
        assert_eq!(map["perceive:d-1"].verdict, "wrong");
        assert_eq!(map["perceive:d-1"].note, None);
    }

    #[tokio::test]
    #[expect(
        clippy::too_many_lines,
        reason = "verifies missing-table fallback and populated reads across all five plugins"
    )]
    async fn cross_plugin_reads_handle_missing_tables_and_populated_rows() {
        let db = TestDb::open().await;
        let wake_counter = Arc::new(FixedWakeCounter::new(WakeCounts {
            event_turns: 14,
            quiet_turns: 5,
        }));
        let storage =
            PluginLabStorage::new(db.scoped("lab"), Arc::new(db.clone()), wake_counter.clone());

        // Minimal install: sibling plugin tables absent -> graceful empty / None.
        assert_eq!(storage.perceive_decisions(0, 10).await.unwrap(), Vec::new());
        assert_eq!(storage.perceive_snapshot().await.unwrap(), None);
        assert_eq!(storage.focus_events(0, 10).await.unwrap(), Vec::new());
        assert_eq!(storage.focus_snapshot().await.unwrap(), None);
        assert_eq!(storage.beliefs_receipts(0, 10).await.unwrap(), Vec::new());
        assert_eq!(storage.beliefs_state_stats().await.unwrap(), None);
        assert_eq!(storage.wake_receipts(0, 10).await.unwrap(), Vec::new());
        assert_eq!(storage.compact_turns(0, 10).await.unwrap(), Vec::new());

        // Wake counter delegates to LabWakeCounter.
        let since = Timestamp::from_second(1_730_000_000).unwrap();
        assert_eq!(
            storage.wake_counts(since, "ignored").await.unwrap(),
            WakeCounts {
                event_turns: 14,
                quiet_turns: 5,
            }
        );
        assert_eq!(*wake_counter.seen_since.lock().unwrap(), vec![since]);
        assert_eq!(
            NoLabWakeCounter.wake_counts_since(since).await.unwrap(),
            WakeCounts::default()
        );

        // Perceive.
        let perceive = db.scoped("perceive");
        perceive
            .execute(
                "CREATE TABLE plugin_perceive_decisions (decision_id TEXT PRIMARY KEY NOT NULL, \
                 room_id INTEGER, message_id INTEGER, social_tone TEXT NOT NULL, \
                 dialogue_act TEXT, modality TEXT, cascade_action TEXT NOT NULL, \
                 calibrated_confidence REAL NOT NULL, mutated_claims INTEGER NOT NULL, \
                 quarantined_claims INTEGER NOT NULL, requires_escalation INTEGER NOT NULL, \
                 saturated INTEGER NOT NULL, decision_json TEXT NOT NULL, \
                 created_at_secs INTEGER NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        perceive
            .execute(
                "INSERT INTO plugin_perceive_decisions VALUES \
                 ('d-1', 1, 2, 'neutral', '', 'fact', 'accept_local', 0.9, 1, 0, 1, 0, '{}', 20)",
                Vec::new(),
            )
            .await
            .unwrap();
        perceive
            .execute(
                "CREATE TABLE plugin_perceive_snapshots \
                 (snapshot_json TEXT NOT NULL, updated_at_secs INTEGER NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        perceive
            .execute(
                "INSERT INTO plugin_perceive_snapshots VALUES ('{\"p\":1}', 10), ('{\"p\":2}', 20)",
                Vec::new(),
            )
            .await
            .unwrap();
        let decisions = storage.perceive_decisions(15, 10).await.unwrap();
        assert_eq!(decisions.len(), 1);
        assert_eq!(decisions[0].decision_id, "d-1");
        assert_eq!(decisions[0].dialogue_act, None);
        assert_eq!(decisions[0].modality.as_deref(), Some("fact"));
        assert!(decisions[0].requires_escalation);
        assert!(!decisions[0].saturated);
        assert_eq!(
            storage.perceive_snapshot().await.unwrap().as_deref(),
            Some("{\"p\":2}")
        );

        // Focus.
        let focus = db.scoped("focus");
        focus
            .execute(
                "CREATE TABLE plugin_focus_events (id INTEGER PRIMARY KEY NOT NULL, \
                 scope_id TEXT NOT NULL, kind TEXT NOT NULL, summary TEXT NOT NULL, \
                 payload_json TEXT NOT NULL, created_at_secs INTEGER NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        focus
            .execute(
                "INSERT INTO plugin_focus_events VALUES \
                 (7, 'room:1', 'task_synced', 'Synced', '{}', 25)",
                Vec::new(),
            )
            .await
            .unwrap();
        focus
            .execute(
                "CREATE TABLE plugin_focus_snapshots \
                 (snapshot_json TEXT NOT NULL, updated_at_secs INTEGER NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        focus
            .execute(
                "INSERT INTO plugin_focus_snapshots VALUES ('{\"f\":1}', 25)",
                Vec::new(),
            )
            .await
            .unwrap();
        let events = storage.focus_events(20, 10).await.unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].id, 7);
        assert_eq!(
            storage.focus_snapshot().await.unwrap().as_deref(),
            Some("{\"f\":1}")
        );

        // Beliefs.
        let beliefs = db.scoped("beliefs");
        beliefs
            .execute(
                "CREATE TABLE plugin_beliefs_receipts (event_id TEXT PRIMARY KEY NOT NULL, \
                 task_id INTEGER NOT NULL, outcome TEXT NOT NULL, label TEXT NOT NULL, \
                 note TEXT NOT NULL, at_secs INTEGER NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        for (id, at_secs) in [("old", 10), ("new", 30), ("mid", 20)] {
            beliefs
                .execute(
                    "INSERT INTO plugin_beliefs_receipts VALUES (?, 4, 'withdrawn', 'Ship?', '', ?)",
                    vec![SqlParam::Text(id.to_owned()), SqlParam::Integer(at_secs)],
                )
                .await
                .unwrap();
        }
        beliefs
            .execute(
                "CREATE TABLE plugin_beliefs_state \
                 (id INTEGER PRIMARY KEY NOT NULL, state_json TEXT NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        let mut rev_store = InMemoryRevisionStore::new();
        let rev_ts = RevTimestamp::from_unix_secs(30);
        let mut claim = Claim::new(
            "c1",
            SlotKey::functional(ScopeId::new("hut"), "task/4", "state"),
            "done",
            rev_ts,
            rev_ts,
            Authority::Observed,
        );
        claim.status = ClaimStatus::Active;
        rev_store.upsert_claim(claim).unwrap();
        let state_json = json!({
            "ground": {},
            "revision": rev_store,
            "asks": {
                "4": { "dependent": "ask:4:10", "asked_at": 10, "label": "Ship?", "refs": [], "open": false }
            },
            "entities": { "task:4": "task/e4" },
            "seq": 2
        })
        .to_string();
        beliefs
            .execute(
                "INSERT INTO plugin_beliefs_state VALUES (1, ?)",
                vec![SqlParam::Text(state_json)],
            )
            .await
            .unwrap();

        let receipts = storage.beliefs_receipts(15, 10).await.unwrap();
        assert_eq!(
            receipts
                .iter()
                .map(|r| r.event_id.as_str())
                .collect::<Vec<_>>(),
            vec!["new", "mid"]
        );
        assert_eq!(storage.beliefs_receipts(0, 1).await.unwrap().len(), 1);
        assert_eq!(
            storage.beliefs_state_stats().await.unwrap(),
            Some(BeliefStateStats {
                linked_entities: 1,
                open_asks: 0,
                settled_asks: 1,
                active_claims: 1,
                held_claims: 0,
                superseded_claims: 0,
                retracted_claims: 0,
                contested_claims: 0,
            })
        );

        // Wake.
        let wake = db.scoped("wake");
        wake.execute(
            "CREATE TABLE plugin_wake_receipts (receipt_id TEXT PRIMARY KEY NOT NULL, \
             room_id INTEGER NOT NULL, created_at_secs INTEGER NOT NULL, mode TEXT NOT NULL, \
             verdict TEXT NOT NULL, applied TEXT NOT NULL, event_count INTEGER NOT NULL, \
             kinds TEXT NOT NULL, benefit REAL NOT NULL, measured_cost REAL NOT NULL, \
             base_cost REAL NOT NULL, quiet INTEGER NOT NULL, message_id INTEGER, \
             outcome TEXT, tool_count INTEGER, detail_json TEXT NOT NULL)",
            Vec::new(),
        )
        .await
        .unwrap();
        wake.execute(
            "INSERT INTO plugin_wake_receipts VALUES \
             ('w-1', 3, 40, 'shadow', 'wake', 'hold', 2, 'mail', 1.5, 0.4, 0.8, 1, 9, '', 3, '{}')",
            Vec::new(),
        )
        .await
        .unwrap();
        let wake_rows = storage.wake_receipts(35, 10).await.unwrap();
        assert_eq!(wake_rows.len(), 1);
        assert_eq!(wake_rows[0].receipt_id, "w-1");
        assert!(wake_rows[0].quiet);
        assert_eq!(wake_rows[0].outcome, None);
        assert_eq!(wake_rows[0].tool_count, Some(3));

        // Compact.
        let compact = db.scoped("compact");
        compact
            .execute(
                "CREATE TABLE plugin_compact_turns (id INTEGER PRIMARY KEY NOT NULL, \
                 room_id INTEGER NOT NULL, session_id TEXT, turn_index INTEGER NOT NULL, \
                 message_id INTEGER, at_secs INTEGER NOT NULL, mode TEXT NOT NULL, model TEXT, \
                 input_tokens INTEGER NOT NULL, cache_read_tokens INTEGER NOT NULL, \
                 cache_write_tokens INTEGER NOT NULL, cache_write_1h_tokens INTEGER NOT NULL, \
                 output_tokens INTEGER NOT NULL, api_calls INTEGER NOT NULL, \
                 context_tokens INTEGER NOT NULL, compacted INTEGER NOT NULL, \
                 fresh_session INTEGER NOT NULL, decision TEXT, action TEXT, \
                 net_saving_usd REAL, tokens_saved_per_turn INTEGER, receipt_json TEXT)",
                Vec::new(),
            )
            .await
            .unwrap();
        compact
            .execute(
                "INSERT INTO plugin_compact_turns VALUES \
                 (11, 2, 's-1', 4, 99, 50, 'shadow', 'claude', 100, 200, 300, 0, 50, 1, 650, \
                  0, 1, 'fire', 'cold_reset_checkpoint', 0.25, 4000, '{}')",
                Vec::new(),
            )
            .await
            .unwrap();
        let turns = storage.compact_turns(45, 10).await.unwrap();
        assert_eq!(turns.len(), 1);
        assert_eq!(turns[0].id, 11);
        assert!(!turns[0].compacted);
        assert!(turns[0].fresh_session);
        assert_eq!(turns[0].decision.as_deref(), Some("fire"));
        assert_eq!(turns[0].tokens_saved_per_turn, Some(4000));
    }

    #[tokio::test]
    async fn lab_service_end_to_end_over_plugin_lab_storage() {
        let db = TestDb::open().await;
        let now: Timestamp = "2026-12-10T12:00:00Z".parse().unwrap();

        let beliefs = db.scoped("beliefs");
        beliefs
            .execute(
                "CREATE TABLE plugin_beliefs_receipts (event_id TEXT PRIMARY KEY NOT NULL, \
                 task_id INTEGER NOT NULL, outcome TEXT NOT NULL, label TEXT NOT NULL, \
                 note TEXT NOT NULL, at_secs INTEGER NOT NULL)",
                Vec::new(),
            )
            .await
            .unwrap();
        beliefs
            .execute(
                "INSERT INTO plugin_beliefs_receipts VALUES \
                 ('ev-1', 42, 'withdrawn', 'Confirm deploy', 'done', ?)",
                vec![SqlParam::Integer(now.as_second() - 60)],
            )
            .await
            .unwrap();

        let storage = Arc::new(PluginLabStorage::new(
            db.scoped("lab"),
            Arc::new(db.clone()),
            Arc::new(FixedWakeCounter::new(WakeCounts {
                event_turns: 9,
                quiet_turns: 3,
            })),
        ));
        let service = LabService::new(storage, Arc::new(ManualClock::new(now)), "quiet");

        service
            .label(
                &LabLabelRequest {
                    receipt_id: "beliefs:ev-1".to_owned(),
                    verdict: LabVerdict::Right,
                    note: Some("accurate withdrawal".to_owned()),
                },
                now,
            )
            .await
            .unwrap();

        let trace = service.trace(&LabTraceQuery::default(), now).await.unwrap();
        assert_eq!(trace.total, 1);
        assert_eq!(trace.receipts[0].id, "beliefs:ev-1");
        assert_eq!(
            trace.receipts[0].label.as_ref().map(|l| l.verdict),
            Some(LabVerdict::Right)
        );

        let labels = service.labels().await.unwrap();
        assert_eq!(labels.labels.len(), 1);
        assert_eq!(labels.labels[0].receipt_id, "beliefs:ev-1");

        let board = service.scoreboard(Some(7), now).await.unwrap();
        assert_eq!(board.wake.event_turns, 9);
        assert_eq!(board.wake.quiet_turns, 3);
    }
}
