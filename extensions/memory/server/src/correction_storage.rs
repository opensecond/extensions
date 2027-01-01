//! Self-contained SQLite [`LearningStorage`] implementation backed by [`PluginStoreHandle`].
//!
//! Persists correction rows and lesson trials in `plugin_memory_corrections` (1:1 schema parity
//! with legacy Core `corrections`), persists standing rules in scoped plugin settings
//! (`plugin:memory:lessons`), and delegates cross-room chat reads to [`LearningChatReader`].

use std::fmt;
use std::sync::Arc;

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::memory::learning::{Correction, CorrectionSource, NewCorrection, TrialJudge};
use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

use crate::host::{LearningStorage, MemoryStorageError, SaidRecord};
use crate::learning::StoredLesson;

/// Plugin-scoped setting key storing standing rules (`Vec<StoredLesson>`).
pub const LESSONS_SETTING_KEY: &str = "lessons";

const NOISE: &str = "noise";
const CORRECTION: &str = "correction";
const KEPT: &str = "kept";
const DROPPED: &str = "dropped";

const CORRECTION_COLS: &str = "id, at, said, wrong, lesson, lesson_to_owner, source";

/// How a correction's trial stands.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TrialEnd {
    /// It runs, or ran out unreviewed.
    Open,
    /// Kept as this standing rule.
    Kept(Option<i64>),
    /// Dropped, by the owner or the review.
    Dropped(Option<String>),
}

/// Narrow Core bridge supplying chat messages for [`crate::LearningService::chat_log`].
pub trait LearningChatReader: fmt::Debug + Send + Sync {
    /// Reads chat messages across all rooms since `after`.
    fn said_since(
        &self,
        after: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<SaidRecord>, MemoryStorageError>>;
}

/// Default no-op [`LearningChatReader`] returning an empty chat log.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoLearningChatReader;

impl LearningChatReader for NoLearningChatReader {
    fn said_since(
        &self,
        _after: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<SaidRecord>, MemoryStorageError>> {
        Box::pin(async { Ok(Vec::new()) })
    }
}

/// Plugin-owned [`LearningStorage`] backed by `plugin_memory_corrections` and scoped plugin
/// settings via [`PluginStoreHandle`], plus a narrow [`LearningChatReader`] bridge for chat logs.
#[derive(Clone, Debug)]
pub struct PluginCorrectionStorage {
    store: PluginStoreHandle,
    chat: Arc<dyn LearningChatReader>,
}

impl PluginCorrectionStorage {
    /// Creates a [`PluginCorrectionStorage`] backed by `store` and `chat`.
    #[must_use]
    pub fn new(store: PluginStoreHandle, chat: Arc<dyn LearningChatReader>) -> Self {
        Self { store, chat }
    }

    /// Creates a [`PluginCorrectionStorage`] backed solely by `store` with
    /// [`NoLearningChatReader`].
    #[must_use]
    pub fn from_plugin_store(store: PluginStoreHandle) -> Self {
        Self::new(store, Arc::new(NoLearningChatReader))
    }

    /// Logs `new` and returns its assigned id.
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] when the insert fails.
    pub async fn log(&self, new: NewCorrection) -> Result<i64, MemoryStorageError> {
        let rows = self
            .store
            .query(
                "INSERT INTO plugin_memory_corrections \
                 (at, said, wrong, lesson, source, lesson_to_owner) \
                 VALUES (?, ?, ?, ?, ?, ?) \
                 RETURNING id",
                vec![
                    SqlParam::Integer(new.at.as_millisecond()),
                    SqlParam::Text(new.said),
                    SqlParam::Text(new.wrong),
                    opt_text(new.lesson),
                    SqlParam::Text(new.source.as_str().to_owned()),
                    opt_text(new.lesson_to_owner),
                ],
            )
            .await
            .map_err(map_store_err)?;
        let row = rows.first().ok_or_else(|| {
            MemoryStorageError("INSERT INTO plugin_memory_corrections returned no id".to_owned())
        })?;
        req_i64(row, "id")
    }

    /// Corrections strictly after `after`, oldest first (`at ASC, id ASC`).
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on query failure or corrupt row timestamps.
    pub async fn since(&self, after: Timestamp) -> Result<Vec<Correction>, MemoryStorageError> {
        let sql = format!(
            "SELECT {CORRECTION_COLS} FROM plugin_memory_corrections \
             WHERE at > ? \
             ORDER BY at ASC, id ASC"
        );
        let rows = self
            .store
            .query(&sql, vec![SqlParam::Integer(after.as_millisecond())])
            .await
            .map_err(map_store_err)?;
        rows.iter().map(decode_correction).collect()
    }

    /// Corrections strictly after `after` whose lesson's trial was neither kept nor dropped,
    /// oldest first (`at ASC, id ASC`).
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on query failure or corrupt row timestamps.
    pub async fn open_trials(
        &self,
        after: Timestamp,
    ) -> Result<Vec<Correction>, MemoryStorageError> {
        let sql = format!(
            "SELECT {CORRECTION_COLS} FROM plugin_memory_corrections \
             WHERE at > ? AND lesson IS NOT NULL AND trial IS NULL \
             ORDER BY at ASC, id ASC"
        );
        let rows = self
            .store
            .query(&sql, vec![SqlParam::Integer(after.as_millisecond())])
            .await
            .map_err(map_store_err)?;
        rows.iter().map(decode_correction).collect()
    }

    /// Ends the trial of correction `id` as dropped by `by` at `now`, when it still runs (logged
    /// strictly after `after`, with a non-blank lesson, not ended); returns `false` otherwise.
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on query or update failure.
    pub async fn drop_trial(
        &self,
        id: i64,
        by: TrialJudge,
        now: Timestamp,
        after: Timestamp,
    ) -> Result<bool, MemoryStorageError> {
        let rows = self
            .store
            .query(
                "SELECT at, lesson, trial FROM plugin_memory_corrections WHERE id = ? LIMIT 1",
                vec![SqlParam::Integer(id)],
            )
            .await
            .map_err(map_store_err)?;
        let Some(row) = rows.first() else {
            return Ok(false);
        };
        let at_ms = req_i64(row, "at")?;
        let trial = opt_str(row, "trial");
        let lesson = opt_str(row, "lesson");
        let open = trial.is_none()
            && at_ms > after.as_millisecond()
            && lesson.as_deref().is_some_and(|l| !l.trim().is_empty());
        if !open {
            return Ok(false);
        }

        let affected = self
            .store
            .execute(
                "UPDATE plugin_memory_corrections \
                 SET trial = ?, trial_by = ?, trial_at = ? \
                 WHERE id = ? AND trial IS NULL AND at > ? AND lesson IS NOT NULL",
                vec![
                    SqlParam::Text(DROPPED.to_owned()),
                    SqlParam::Text(by.as_str().to_owned()),
                    SqlParam::Integer(now.as_millisecond()),
                    SqlParam::Integer(id),
                    SqlParam::Integer(after.as_millisecond()),
                ],
            )
            .await
            .map_err(map_store_err)?;
        Ok(affected > 0)
    }

    /// Ends the trial of correction `id` as kept by `by`, as standing rule `rule`; returns `false`
    /// when there is no such correction.
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on update failure.
    pub async fn keep_trial(
        &self,
        id: i64,
        rule: i64,
        by: TrialJudge,
        now: Timestamp,
    ) -> Result<bool, MemoryStorageError> {
        let affected = self
            .store
            .execute(
                "UPDATE plugin_memory_corrections \
                 SET trial = ?, trial_by = ?, trial_at = ?, rule = ? \
                 WHERE id = ?",
                vec![
                    SqlParam::Text(KEPT.to_owned()),
                    SqlParam::Text(by.as_str().to_owned()),
                    SqlParam::Integer(now.as_millisecond()),
                    SqlParam::Integer(rule),
                    SqlParam::Integer(id),
                ],
            )
            .await
            .map_err(map_store_err)?;
        Ok(affected > 0)
    }

    /// How the trial of correction `id` stands; `None` when there is no such correction.
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on query failure.
    pub async fn trial_end(&self, id: i64) -> Result<Option<TrialEnd>, MemoryStorageError> {
        let rows = self
            .store
            .query(
                "SELECT trial, trial_by, rule FROM plugin_memory_corrections WHERE id = ? LIMIT 1",
                vec![SqlParam::Integer(id)],
            )
            .await
            .map_err(map_store_err)?;
        let Some(row) = rows.first() else {
            return Ok(None);
        };
        let end = match opt_str(row, "trial").as_deref() {
            Some(KEPT) => TrialEnd::Kept(opt_i64(row, "rule")),
            Some(DROPPED) => TrialEnd::Dropped(opt_str(row, "trial_by")),
            _ => TrialEnd::Open,
        };
        Ok(Some(end))
    }

    /// Auto-noticed candidates strictly after `after` that no review has looked at yet, oldest
    /// first (`at ASC, id ASC`).
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on query failure or corrupt row timestamps.
    pub async fn untriaged(&self, after: Timestamp) -> Result<Vec<Correction>, MemoryStorageError> {
        let sql = format!(
            "SELECT {CORRECTION_COLS} FROM plugin_memory_corrections \
             WHERE at > ? AND source = ? AND lesson IS NULL AND triaged IS NULL \
             ORDER BY at ASC, id ASC"
        );
        let rows = self
            .store
            .query(
                &sql,
                vec![
                    SqlParam::Integer(after.as_millisecond()),
                    SqlParam::Text(CorrectionSource::Auto.as_str().to_owned()),
                ],
            )
            .await
            .map_err(map_store_err)?;
        rows.iter().map(decode_correction).collect()
    }

    /// Records the review of candidate `id`: noise (no non-blank `lesson`), or a real correction
    /// whose lesson (and its line to the owner) puts it on trial. Returns `false` when no such
    /// untriaged candidate exists.
    ///
    /// # Errors
    ///
    /// [`MemoryStorageError`] on update failure.
    pub async fn triage(
        &self,
        id: i64,
        lesson: Option<&str>,
        lesson_to_owner: Option<&str>,
    ) -> Result<bool, MemoryStorageError> {
        let lesson = lesson.map(str::trim).filter(|l| !l.is_empty());
        let affected = if let Some(lesson) = lesson {
            let to_owner = lesson_to_owner
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .map(str::to_owned);
            self.store
                .execute(
                    "UPDATE plugin_memory_corrections \
                     SET triaged = ?, lesson = ?, lesson_to_owner = ? \
                     WHERE id = ? AND triaged IS NULL AND lesson IS NULL",
                    vec![
                        SqlParam::Text(CORRECTION.to_owned()),
                        SqlParam::Text(lesson.to_owned()),
                        opt_text(to_owner),
                        SqlParam::Integer(id),
                    ],
                )
                .await
                .map_err(map_store_err)?
        } else {
            self.store
                .execute(
                    "UPDATE plugin_memory_corrections \
                     SET triaged = ? \
                     WHERE id = ? AND triaged IS NULL AND lesson IS NULL",
                    vec![SqlParam::Text(NOISE.to_owned()), SqlParam::Integer(id)],
                )
                .await
                .map_err(map_store_err)?
        };
        Ok(affected > 0)
    }
}

impl LearningStorage for PluginCorrectionStorage {
    fn log_correction(
        &self,
        entry: NewCorrection,
    ) -> BoxFuture<'_, Result<i64, MemoryStorageError>> {
        Box::pin(async move { self.log(entry).await })
    }

    fn corrections_since(
        &self,
        after: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<Correction>, MemoryStorageError>> {
        Box::pin(async move { self.since(after).await })
    }

    fn untriaged_since(
        &self,
        after: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<Correction>, MemoryStorageError>> {
        Box::pin(async move { self.untriaged(after).await })
    }

    fn triage<'a>(
        &'a self,
        id: i64,
        lesson: Option<&'a str>,
        lesson_to_owner: Option<&'a str>,
    ) -> BoxFuture<'a, Result<bool, MemoryStorageError>> {
        Box::pin(async move { Self::triage(self, id, lesson, lesson_to_owner).await })
    }

    fn open_trials(
        &self,
        after: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<Correction>, MemoryStorageError>> {
        Box::pin(async move { Self::open_trials(self, after).await })
    }

    fn keep_trial(
        &self,
        id: i64,
        lesson_id: i64,
        by: TrialJudge,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<(), MemoryStorageError>> {
        Box::pin(async move {
            Self::keep_trial(self, id, lesson_id, by, now)
                .await
                .map(|_| ())
        })
    }

    fn drop_trial(
        &self,
        id: i64,
        by: TrialJudge,
        now: Timestamp,
        after: Timestamp,
    ) -> BoxFuture<'_, Result<bool, MemoryStorageError>> {
        Box::pin(async move { Self::drop_trial(self, id, by, now, after).await })
    }

    fn get_stored_lessons(&self) -> BoxFuture<'_, Result<Vec<StoredLesson>, MemoryStorageError>> {
        Box::pin(async move {
            self.store
                .get_setting_as::<Vec<StoredLesson>>(LESSONS_SETTING_KEY)
                .await
                .map(Option::unwrap_or_default)
                .map_err(map_store_err)
        })
    }

    fn set_stored_lessons(
        &self,
        lessons: Vec<StoredLesson>,
    ) -> BoxFuture<'_, Result<(), MemoryStorageError>> {
        Box::pin(async move {
            self.store
                .set_setting_as(LESSONS_SETTING_KEY, &lessons)
                .await
                .map_err(map_store_err)
        })
    }

    fn said_since(
        &self,
        after: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<SaidRecord>, MemoryStorageError>> {
        self.chat.said_since(after)
    }
}

#[expect(
    clippy::needless_pass_by_value,
    reason = "used directly as a Result::map_err callback"
)]
fn map_store_err(err: PluginError) -> MemoryStorageError {
    MemoryStorageError(err.to_string())
}

fn opt_text(value: Option<String>) -> SqlParam {
    value.map_or(SqlParam::Null, SqlParam::Text)
}

fn req_i64(row: &SqlRow, key: &str) -> Result<i64, MemoryStorageError> {
    row.get(key)
        .and_then(Value::as_i64)
        .ok_or_else(|| MemoryStorageError(format!("missing integer column '{key}'")))
}

fn opt_i64(row: &SqlRow, key: &str) -> Option<i64> {
    row.get(key).and_then(Value::as_i64)
}

fn req_str(row: &SqlRow, key: &str) -> Result<String, MemoryStorageError> {
    row.get(key)
        .and_then(Value::as_str)
        .map(str::to_owned)
        .ok_or_else(|| MemoryStorageError(format!("missing text column '{key}'")))
}

fn opt_str(row: &SqlRow, key: &str) -> Option<String> {
    row.get(key).and_then(Value::as_str).map(str::to_owned)
}

fn decode_correction(row: &SqlRow) -> Result<Correction, MemoryStorageError> {
    let at_ms = req_i64(row, "at")?;
    let at = Timestamp::from_millisecond(at_ms)
        .map_err(|_| MemoryStorageError(format!("correction timestamp out of range: {at_ms}")))?;
    Ok(Correction {
        id: req_i64(row, "id")?,
        at,
        said: req_str(row, "said")?,
        wrong: req_str(row, "wrong")?,
        lesson: opt_str(row, "lesson"),
        lesson_to_owner: opt_str(row, "lesson_to_owner"),
        source: req_str(row, "source")?,
    })
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Mutex, PoisonError};

    use jiff::SignedDuration;
    use opensecond_core::{ManualClock, MessageId, RoomId};
    use opensecond_plugin_sdk::PluginStorageBackend;
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait as _, Database, DatabaseConnection, Statement};

    use super::*;
    use crate::learning::LogCorrection;
    use crate::learning_service::LearningService;

    const MIGRATION_0004: &str = include_str!("../migrations/0004_memory_corrections.sql");

    fn validate_plugin_sql(prefix: &str, sql: &str) -> Result<(), PluginError> {
        let upper = sql.to_ascii_uppercase();
        for forbidden in ["ON CONFLICT", "PRAGMA", "REFERENCES", "ATTACH ", "DETACH "] {
            if upper.contains(forbidden) {
                return Err(PluginError::Storage(format!(
                    "forbidden SQL construct '{forbidden}' in: {sql}"
                )));
            }
        }
        let tokens: Vec<&str> = sql
            .split(|c: char| c.is_whitespace() || matches!(c, '(' | ')' | ',' | ';'))
            .filter(|t| !t.is_empty())
            .collect();
        let mut i = 0;
        while i < tokens.len() {
            let word = tokens[i].to_ascii_uppercase();
            let target = match word.as_str() {
                "FROM" | "INTO" | "UPDATE" => tokens.get(i + 1).copied(),
                "TABLE" | "INDEX" => {
                    if tokens
                        .get(i + 1)
                        .is_some_and(|w| w.eq_ignore_ascii_case("IF"))
                    {
                        tokens.get(i + 4).copied()
                    } else {
                        tokens.get(i + 1).copied()
                    }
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
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl ScopedSqliteBackend {
        fn new(conn: DatabaseConnection) -> Self {
            Self {
                conn,
                settings: Mutex::new(BTreeMap::new()),
            }
        }
    }

    impl PluginStorageBackend for ScopedSqliteBackend {
        fn plugin_id(&self) -> &'static str {
            "memory"
        }

        fn table_prefix(&self) -> &'static str {
            "plugin_memory_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                validate_plugin_sql(self.table_prefix(), sql)?;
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
                validate_plugin_sql(self.table_prefix(), sql)?;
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
            db.apply_plugin_script("plugin_memory_", MIGRATION_0004)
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

        fn store_handle(&self) -> PluginStoreHandle {
            PluginStoreHandle::new(Arc::new(ScopedSqliteBackend::new(self.conn.clone())))
        }
    }

    #[derive(Debug)]
    struct StubChatReader {
        records: Vec<SaidRecord>,
    }

    impl LearningChatReader for StubChatReader {
        fn said_since(
            &self,
            after: Timestamp,
        ) -> BoxFuture<'_, Result<Vec<SaidRecord>, MemoryStorageError>> {
            let out: Vec<SaidRecord> = self
                .records
                .iter()
                .filter(|r| r.at > after)
                .cloned()
                .collect();
            Box::pin(async move { Ok(out) })
        }
    }

    #[tokio::test]
    async fn migration_0004_passes_sql_rules_and_copies_legacy_corrections_losslessly() {
        let db = TestDb::open().await;
        // Re-applying 0004 is idempotent.
        db.apply_plugin_script("plugin_memory_", MIGRATION_0004)
            .await
            .unwrap();

        // Create legacy `corrections` matching m20261126_000009 + m20261127_000003 + m20261128_000010.
        db.exec_raw(
            "CREATE TABLE corrections ( \
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, \
                at INTEGER NOT NULL, \
                said TEXT NOT NULL, \
                wrong TEXT NOT NULL, \
                lesson TEXT, \
                source TEXT NOT NULL, \
                trial TEXT, \
                trial_by TEXT, \
                trial_at INTEGER, \
                rule INTEGER \
            )",
        )
        .await
        .unwrap();
        db.exec_raw("ALTER TABLE corrections ADD COLUMN lesson_to_owner TEXT")
            .await
            .unwrap();
        db.exec_raw("ALTER TABLE corrections ADD COLUMN triaged TEXT")
            .await
            .unwrap();

        db.exec_raw(
            "INSERT INTO corrections \
             (id, at, said, wrong, lesson, source, trial, trial_by, trial_at, rule, lesson_to_owner, triaged) \
             VALUES \
             (1, 1730000001000, 'Keep it short', 'Too verbose', 'Be concise', 'assistant', NULL, NULL, NULL, NULL, 'Keep replies short', NULL), \
             (2, 1730000002000, 'No emojis', 'Added emojis', 'Avoid emojis', 'assistant', 'kept', 'owner', 1730000099000, 7, 'Skip emojis', NULL), \
             (3, 1730000003000, 'Never mind', 'Misread', 'Use tables', 'assistant', 'dropped', 'review', 1730000099500, NULL, NULL, NULL), \
             (4, 1730000004000, 'Not that file', 'Wrong path', NULL, 'auto', NULL, NULL, NULL, NULL, NULL, NULL), \
             (5, 1730000005000, 'Actually ok', 'False alarm', NULL, 'auto', NULL, NULL, NULL, NULL, NULL, 'noise')",
        )
        .await
        .unwrap();

        // Exact Wave 5B lossless copy statement.
        db.exec_raw("INSERT OR IGNORE INTO plugin_memory_corrections SELECT * FROM corrections")
            .await
            .unwrap();
        // Second run is a no-op via INSERT OR IGNORE.
        db.exec_raw("INSERT OR IGNORE INTO plugin_memory_corrections SELECT * FROM corrections")
            .await
            .unwrap();

        let storage = PluginCorrectionStorage::from_plugin_store(db.store_handle());
        let epoch = Timestamp::from_millisecond(1_730_000_000_000).unwrap();

        let all = storage.since(epoch).await.unwrap();
        assert_eq!(all.len(), 5);
        assert_eq!(all[0].id, 1);
        assert_eq!(all[0].lesson.as_deref(), Some("Be concise"));
        assert_eq!(
            all[0].lesson_to_owner.as_deref(),
            Some("Keep replies short")
        );
        assert_eq!(all[0].source, "assistant");

        let open = storage.open_trials(epoch).await.unwrap();
        assert_eq!(open.len(), 1);
        assert_eq!(open[0].id, 1);

        let untriaged = storage.untriaged(epoch).await.unwrap();
        assert_eq!(untriaged.len(), 1);
        assert_eq!(untriaged[0].id, 4);

        assert_eq!(storage.trial_end(1).await.unwrap(), Some(TrialEnd::Open));
        assert_eq!(
            storage.trial_end(2).await.unwrap(),
            Some(TrialEnd::Kept(Some(7)))
        );
        assert_eq!(
            storage.trial_end(3).await.unwrap(),
            Some(TrialEnd::Dropped(Some("review".to_owned())))
        );
        assert_eq!(storage.trial_end(999).await.unwrap(), None);
    }

    #[tokio::test]
    async fn plugin_correction_storage_crud_since_and_drop_trial_parity() {
        let db = TestDb::open().await;
        let storage = PluginCorrectionStorage::from_plugin_store(db.store_handle());

        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(10);
        let t2 = t0 + SignedDuration::from_secs(20);
        let t3 = t0 + SignedDuration::from_secs(30);

        let id1 = storage
            .log(NewCorrection {
                at: t1,
                said: "Use bullets".to_owned(),
                wrong: "Wrote paragraphs".to_owned(),
                lesson: Some("Prefer bullet lists".to_owned()),
                lesson_to_owner: Some("I'll use bullet lists".to_owned()),
                source: CorrectionSource::Assistant,
            })
            .await
            .unwrap();
        let id_blank = storage
            .log(NewCorrection {
                at: t2,
                said: "Blank lesson".to_owned(),
                wrong: "Whitespace only".to_owned(),
                lesson: Some("  \t\n ".to_owned()),
                lesson_to_owner: None,
                source: CorrectionSource::Assistant,
            })
            .await
            .unwrap();

        // `since` is strictly `at > after` and ordered `at ASC, id ASC`.
        assert_eq!(storage.since(t0).await.unwrap().len(), 2);
        assert_eq!(
            storage
                .since(t1)
                .await
                .unwrap()
                .iter()
                .map(|c| c.id)
                .collect::<Vec<_>>(),
            vec![id_blank]
        );

        // `drop_trial` rejects blank-lesson rows, expired rows, and missing rows.
        assert!(
            !storage
                .drop_trial(id_blank, TrialJudge::Owner, t3, t0)
                .await
                .unwrap()
        );
        assert!(
            !storage
                .drop_trial(id1, TrialJudge::Owner, t3, t1)
                .await
                .unwrap()
        );
        assert!(
            !storage
                .drop_trial(999, TrialJudge::Owner, t3, t0)
                .await
                .unwrap()
        );

        // `drop_trial` succeeds once while open, then returns false on repeat.
        assert!(
            storage
                .drop_trial(id1, TrialJudge::Owner, t3, t0)
                .await
                .unwrap()
        );
        assert!(
            !storage
                .drop_trial(id1, TrialJudge::Review, t3, t0)
                .await
                .unwrap()
        );
        assert_eq!(
            storage.trial_end(id1).await.unwrap(),
            Some(TrialEnd::Dropped(Some("owner".to_owned())))
        );
    }

    #[tokio::test]
    async fn plugin_correction_storage_untriaged_triage_and_keep_trial_parity() {
        let db = TestDb::open().await;
        let storage = PluginCorrectionStorage::from_plugin_store(db.store_handle());

        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(10);
        let t2 = t0 + SignedDuration::from_secs(20);
        let t3 = t0 + SignedDuration::from_secs(30);

        let id_auto_keep = storage
            .log(NewCorrection {
                at: t1,
                said: "No, send it to alex@example.com".to_owned(),
                wrong: "Wrong recipient".to_owned(),
                lesson: None,
                lesson_to_owner: None,
                source: CorrectionSource::Auto,
            })
            .await
            .unwrap();
        let id_auto_noise = storage
            .log(NewCorrection {
                at: t2,
                said: "No worries".to_owned(),
                wrong: "Not a correction".to_owned(),
                lesson: None,
                lesson_to_owner: None,
                source: CorrectionSource::Auto,
            })
            .await
            .unwrap();

        // Untriaged returns only auto candidates with NULL lesson and NULL triaged.
        let pending = storage.untriaged(t0).await.unwrap();
        assert_eq!(
            pending.iter().map(|c| c.id).collect::<Vec<_>>(),
            vec![id_auto_keep, id_auto_noise]
        );

        // Triage as correction puts it on trial with trimmed strings; repeating returns false.
        assert!(
            storage
                .triage(
                    id_auto_keep,
                    Some("  Double-check recipient  "),
                    Some("  Check email first  "),
                )
                .await
                .unwrap()
        );
        assert!(
            !storage
                .triage(id_auto_keep, Some("Second attempt"), None)
                .await
                .unwrap()
        );

        // Triage as noise leaves lesson NULL; repeating returns false.
        assert!(
            storage
                .triage(id_auto_noise, Some("   "), None)
                .await
                .unwrap()
        );
        assert!(!storage.triage(id_auto_noise, None, None).await.unwrap());
        assert!(!storage.triage(999, None, None).await.unwrap());
        assert_eq!(storage.untriaged(t0).await.unwrap(), Vec::new());

        // Open trials now includes the newly triaged correction.
        let open = storage.open_trials(t0).await.unwrap();
        assert_eq!(open.len(), 1);
        assert_eq!(open[0].id, id_auto_keep);
        assert_eq!(open[0].lesson.as_deref(), Some("Double-check recipient"));
        assert_eq!(
            open[0].lesson_to_owner.as_deref(),
            Some("Check email first")
        );

        // `keep_trial` marks row kept with rule id; nonexistent id returns false.
        assert!(
            storage
                .keep_trial(id_auto_keep, 12, TrialJudge::Review, t3)
                .await
                .unwrap()
        );
        assert!(
            !storage
                .keep_trial(999, 12, TrialJudge::Review, t3)
                .await
                .unwrap()
        );
        assert_eq!(
            storage.trial_end(id_auto_keep).await.unwrap(),
            Some(TrialEnd::Kept(Some(12)))
        );
    }

    #[tokio::test]
    async fn learning_service_end_to_end_over_plugin_correction_storage() {
        let db = TestDb::open().await;
        let now = Timestamp::from_millisecond(1_730_500_000_000).unwrap();
        let chat = Arc::new(StubChatReader {
            records: vec![SaidRecord {
                id: MessageId::new(1),
                room: RoomId::MAIN,
                room_name: "Main".to_owned(),
                mine: true,
                is_guest: false,
                text: "Please keep deploy summaries short".to_owned(),
                at: now - SignedDuration::from_hours(1),
            }],
        });
        let storage = Arc::new(PluginCorrectionStorage::new(db.store_handle(), chat));
        let svc = LearningService::new(storage.clone(), Arc::new(ManualClock::new(now)));

        let cid = svc
            .log(LogCorrection {
                said: "Keep deploy summaries short".to_owned(),
                wrong: "Wrote a long essay".to_owned(),
                lesson: Some("Keep deploy summaries under 3 lines".to_owned()),
                lesson_to_owner: Some("I'll keep deploy summaries under 3 lines".to_owned()),
                at: None,
            })
            .await
            .unwrap();

        let trials = svc.trials().await.unwrap();
        assert_eq!(trials.len(), 1);
        assert_eq!(trials[0].id, cid);

        let rule_id = svc
            .keep_trial(cid, TrialJudge::Owner)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(rule_id, 1);
        assert_eq!(svc.trials().await.unwrap(), Vec::new());
        assert_eq!(
            storage.trial_end(cid).await.unwrap(),
            Some(TrialEnd::Kept(Some(1)))
        );

        let lessons = svc.lessons().await.unwrap();
        assert_eq!(lessons.len(), 1);
        assert_eq!(lessons[0].text, "Keep deploy summaries under 3 lines");

        let page = svc.chat_log(7, None).await.unwrap();
        assert_eq!(page.total, 1);
        assert!(page.text.contains("deploy summaries"));

        svc.drop_lesson(rule_id).await.unwrap();
        assert_eq!(svc.lessons().await.unwrap(), Vec::new());
    }
}
