//! Domain-neutral host bridge traits and plugin-isolated session telemetry for Voice.

use std::fmt;
use std::sync::{Arc, Mutex, PoisonError};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_api::voice::LastCall;
use opensecond_core::{MessageId, RoomId};
use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam};
use serde_json::Value;

/// Maximum telemetry rows retained in `plugin_voice_sessions`.
const MAX_SESSIONS_KEPT: usize = 200;

/// Plugin setting key persisting the phone's report of the most recent voice call.
pub const LAST_CALL_SETTING_KEY: &str = "lastCall";

/// Error returned by a [`VoiceStorage`] backend.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct VoiceStorageError(pub String);

/// Error returned by a [`VoiceTalkBridge`] implementation.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct VoiceTalkError(pub String);

/// Result of routing a voice ask into a room's conversation loop.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum VoiceAskOutcome {
    /// The message was accepted into chat with identifier `id`.
    Message {
        /// Identifier of the newly persisted user message.
        id: MessageId,
        /// Whether the server is draining for restart and will reply after restart.
        draining: bool,
    },
    /// The message was queued behind active room work.
    Queued,
}

/// Domain-neutral persistence port injected by the microkernel host.
pub trait VoiceStorage: fmt::Debug + Send + Sync {
    /// Reads the saved report of the last voice call.
    fn get_last_call(&self) -> BoxFuture<'_, Result<Option<LastCall>, VoiceStorageError>>;

    /// Stores the report of the most recent voice call.
    fn set_last_call(&self, call: &LastCall) -> BoxFuture<'_, Result<(), VoiceStorageError>>;

    /// Returns the owner's configured custom assistant name, if any.
    fn assistant_name(&self) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>>;

    /// Appends a follow-up `voice` event into `room` at timestamp `at`.
    fn add_voice_event(
        &self,
        room: RoomId,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), VoiceStorageError>>;

    /// Returns the first non-empty assistant reply in `room` created strictly after `after`.
    fn assistant_reply_after(
        &self,
        room: RoomId,
        after: MessageId,
    ) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>>;
}

/// In-memory [`VoiceStorage`] implementation for standalone unit tests.
#[derive(Debug, Default)]
pub struct MemoryVoiceStorage {
    state: Mutex<MemoryState>,
}

#[derive(Debug, Default)]
struct MemoryState {
    last_call: Option<LastCall>,
    assistant_name: Option<String>,
    events: Vec<(RoomId, String, Timestamp)>,
    reply: Option<String>,
}

impl MemoryVoiceStorage {
    /// Creates an empty in-memory voice storage backend.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Configures a canned assistant reply returned by `assistant_reply_after`.
    pub fn set_reply(&self, reply: impl Into<String>) {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .reply = Some(reply.into());
    }

    /// Returns recorded voice follow-up events.
    #[must_use]
    pub fn events(&self) -> Vec<(RoomId, String, Timestamp)> {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .events
            .clone()
    }
}

impl VoiceStorage for MemoryVoiceStorage {
    fn get_last_call(&self) -> BoxFuture<'_, Result<Option<LastCall>, VoiceStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .last_call
                .clone())
        })
    }

    fn set_last_call(&self, call: &LastCall) -> BoxFuture<'_, Result<(), VoiceStorageError>> {
        let call = call.clone();
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .last_call = Some(call);
            Ok(())
        })
    }

    fn assistant_name(&self) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .assistant_name
                .clone())
        })
    }

    fn add_voice_event(
        &self,
        room: RoomId,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), VoiceStorageError>> {
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .events
                .push((room, text, at));
            Ok(())
        })
    }

    fn assistant_reply_after(
        &self,
        _room: RoomId,
        _after: MessageId,
    ) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .reply
                .clone())
        })
    }
}

/// Narrow kernel bridge forwarding `POST /api/voice/ask` into the room conversation loop.
pub trait VoiceTalkBridge: fmt::Debug + Send + Sync {
    /// Posts `text` into `room` as a user turn and returns its acceptance outcome.
    fn say_voice(
        &self,
        room: RoomId,
        text: String,
    ) -> BoxFuture<'_, Result<VoiceAskOutcome, VoiceTalkError>>;
}

/// Default bridge rejecting voice asks until the kernel binds a talk handler.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoVoiceTalkBridge;

impl VoiceTalkBridge for NoVoiceTalkBridge {
    fn say_voice(
        &self,
        _room: RoomId,
        _text: String,
    ) -> BoxFuture<'_, Result<VoiceAskOutcome, VoiceTalkError>> {
        Box::pin(async { Err(VoiceTalkError("voice talk bridge not bound".to_owned())) })
    }
}

/// Plugin-isolated SQLite telemetry store backed by `plugin_voice_sessions`.
#[derive(Clone, Debug)]
pub(crate) struct VoiceTelemetryStore {
    store: PluginStoreHandle,
}

impl VoiceTelemetryStore {
    pub(crate) fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    pub(crate) async fn record(
        &self,
        session_id: String,
        kind: &str,
        room_id: Option<i64>,
        seconds: Option<f64>,
        summary: Option<String>,
        created_at_secs: i64,
    ) -> Result<(), PluginError> {
        let room_param = room_id.map_or(SqlParam::Null, SqlParam::Integer);
        let seconds_param = seconds.map_or(SqlParam::Null, SqlParam::Real);
        let summary_param = summary.map_or(SqlParam::Null, SqlParam::Text);
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_voice_sessions \
                 (session_id, kind, room_id, seconds, summary, created_at_secs) \
                 VALUES (?, ?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(session_id),
                    SqlParam::Text(kind.to_owned()),
                    room_param,
                    seconds_param,
                    summary_param,
                    SqlParam::Integer(created_at_secs),
                ],
            )
            .await?;
        self.prune().await
    }

    async fn prune(&self) -> Result<(), PluginError> {
        let offset = i64::try_from(MAX_SESSIONS_KEPT).unwrap_or(200);
        let stale = self
            .store
            .query(
                "SELECT session_id FROM plugin_voice_sessions \
                 ORDER BY created_at_secs DESC, session_id DESC \
                 LIMIT 50 OFFSET ?",
                vec![SqlParam::Integer(offset)],
            )
            .await?;
        for row in stale {
            if let Some(id) = row.get("session_id").and_then(Value::as_str) {
                let _ = self
                    .store
                    .execute(
                        "DELETE FROM plugin_voice_sessions WHERE session_id = ?",
                        vec![SqlParam::Text(id.to_owned())],
                    )
                    .await?;
            }
        }
        Ok(())
    }

    #[cfg(test)]
    pub(crate) async fn count(&self) -> Result<usize, PluginError> {
        let rows = self
            .store
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_voice_sessions",
                Vec::new(),
            )
            .await?;
        let cnt = rows
            .first()
            .and_then(|r| r.get("cnt"))
            .and_then(Value::as_i64)
            .unwrap_or(0)
            .max(0);
        Ok(usize::try_from(cnt).unwrap_or(0))
    }
}

/// Narrow Core bridge supplying the kernel-owned assistant name, event, and reply lookup
/// operations that [`PluginVoiceStorage`] composes with plugin-scoped `lastCall` settings storage.
pub trait VoiceHostBridge: fmt::Debug + Send + Sync {
    /// Returns the owner's configured custom assistant name, if any.
    fn assistant_name(&self) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>>;

    /// Appends a follow-up `voice` event into `room` at timestamp `at`.
    fn add_voice_event(
        &self,
        room: RoomId,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), VoiceStorageError>>;

    /// Returns the first non-empty assistant reply in `room` created strictly after `after`.
    fn assistant_reply_after(
        &self,
        room: RoomId,
        after: MessageId,
    ) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>>;
}

/// Default no-op [`VoiceHostBridge`] for standalone plugin storage usage without a Core host
/// bound.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoVoiceHostBridge;

impl VoiceHostBridge for NoVoiceHostBridge {
    fn assistant_name(&self) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
        Box::pin(async { Ok(None) })
    }

    fn add_voice_event(
        &self,
        _room: RoomId,
        _text: String,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<(), VoiceStorageError>> {
        Box::pin(async { Ok(()) })
    }

    fn assistant_reply_after(
        &self,
        _room: RoomId,
        _after: MessageId,
    ) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
        Box::pin(async { Ok(None) })
    }
}

/// Plugin-owned [`VoiceStorage`] persisting [`LastCall`] under [`LAST_CALL_SETTING_KEY`] via
/// [`PluginStoreHandle`] settings, paired with a [`VoiceHostBridge`] for Core assistant name,
/// events, and chat reply lookups.
#[derive(Clone, Debug)]
pub struct PluginVoiceStorage {
    store: PluginStoreHandle,
    host: Arc<dyn VoiceHostBridge>,
}

impl PluginVoiceStorage {
    /// Creates a plugin-owned voice store backed by `store` and Core bridge `host`.
    #[must_use]
    pub fn new(store: PluginStoreHandle, host: Arc<dyn VoiceHostBridge>) -> Self {
        Self { store, host }
    }

    /// Creates a plugin-owned voice store persisting `lastCall` in `store` without a Core host
    /// bridge bound.
    #[must_use]
    pub fn from_plugin_store(store: PluginStoreHandle) -> Self {
        Self::new(store, Arc::new(NoVoiceHostBridge))
    }
}

impl VoiceStorage for PluginVoiceStorage {
    fn get_last_call(&self) -> BoxFuture<'_, Result<Option<LastCall>, VoiceStorageError>> {
        Box::pin(async move {
            let Some(value) = self
                .store
                .get_setting(LAST_CALL_SETTING_KEY)
                .await
                .map_err(|err| VoiceStorageError(err.to_string()))?
            else {
                return Ok(None);
            };
            if value.is_null() {
                return Ok(None);
            }
            serde_json::from_value(value)
                .map(Some)
                .map_err(|err| VoiceStorageError(err.to_string()))
        })
    }

    fn set_last_call(&self, call: &LastCall) -> BoxFuture<'_, Result<(), VoiceStorageError>> {
        let serialized = serde_json::to_value(call);
        Box::pin(async move {
            let value = serialized.map_err(|err| VoiceStorageError(err.to_string()))?;
            self.store
                .set_setting(LAST_CALL_SETTING_KEY, value)
                .await
                .map_err(|err| VoiceStorageError(err.to_string()))
        })
    }

    fn assistant_name(&self) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
        self.host.assistant_name()
    }

    fn add_voice_event(
        &self,
        room: RoomId,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), VoiceStorageError>> {
        self.host.add_voice_event(room, text, at)
    }

    fn assistant_reply_after(
        &self,
        room: RoomId,
        after: MessageId,
    ) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
        self.host.assistant_reply_after(room, after)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, Mutex, PoisonError};

    use futures_util::future::BoxFuture;
    use jiff::Timestamp;
    use opensecond_api::voice::LastCall;
    use opensecond_plugin_sdk::{
        PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::{Value, json};

    use super::*;

    const MIGRATION_0001: &str = include_str!("../migrations/0001_voice_tables.sql");

    #[derive(Debug)]
    struct SqliteVoiceBackend {
        conn: DatabaseConnection,
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl SqliteVoiceBackend {
        async fn open() -> Result<Self, PluginError> {
            let mut opts = ConnectOptions::new("sqlite::memory:");
            opts.max_connections(1);
            let conn = Database::connect(opts)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            let backend = Self {
                conn,
                settings: Mutex::new(BTreeMap::new()),
            };
            for raw in MIGRATION_0001.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let stmt =
                    Statement::from_string(backend.conn.get_database_backend(), trimmed.to_owned());
                backend
                    .conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Migration(err.to_string()))?;
            }
            Ok(backend)
        }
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

    impl PluginStorageBackend for SqliteVoiceBackend {
        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::plugin_id returns &str"
        )]
        fn plugin_id(&self) -> &str {
            "voice"
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_voice_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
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

    #[derive(Debug, Default)]
    struct RecordingVoiceHost {
        name: Mutex<Option<String>>,
        events: Mutex<Vec<(RoomId, String, Timestamp)>>,
        reply: Mutex<Option<String>>,
    }

    impl VoiceHostBridge for RecordingVoiceHost {
        fn assistant_name(&self) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
            Box::pin(async move {
                Ok(self
                    .name
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone())
            })
        }

        fn add_voice_event(
            &self,
            room: RoomId,
            text: String,
            at: Timestamp,
        ) -> BoxFuture<'_, Result<(), VoiceStorageError>> {
            Box::pin(async move {
                self.events
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .push((room, text, at));
                Ok(())
            })
        }

        fn assistant_reply_after(
            &self,
            _room: RoomId,
            _after: MessageId,
        ) -> BoxFuture<'_, Result<Option<String>, VoiceStorageError>> {
            Box::pin(async move {
                Ok(self
                    .reply
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone())
            })
        }
    }

    #[tokio::test]
    async fn plugin_voice_storage_round_trips_last_call_and_host_bridge() {
        let backend = Arc::new(SqliteVoiceBackend::open().await.unwrap());
        let handle = PluginStoreHandle::new(Arc::clone(&backend) as Arc<dyn PluginStorageBackend>);
        let host = Arc::new(RecordingVoiceHost::default());
        *host.name.lock().unwrap() = Some("Nova".to_owned());
        *host.reply.lock().unwrap() = Some("On it.".to_owned());

        let storage = PluginVoiceStorage::new(handle.clone(), host.clone());
        assert_eq!(storage.get_last_call().await.unwrap(), None);

        let report = LastCall {
            report: "2026-10-21T10:00:00Z call ended (65 s): clean".to_owned(),
            transcript: "Me: remind me at 5".to_owned(),
        };
        storage.set_last_call(&report).await.unwrap();
        assert!(
            backend
                .settings
                .lock()
                .unwrap()
                .contains_key(LAST_CALL_SETTING_KEY)
        );
        assert_eq!(storage.get_last_call().await.unwrap(), Some(report));

        // Delegates assistant name, follow-up events, and reply polling.
        assert_eq!(
            storage.assistant_name().await.unwrap().as_deref(),
            Some("Nova")
        );
        let at = "2026-10-21T10:00:00Z".parse().unwrap();
        storage
            .add_voice_event(RoomId::MAIN, "follow up".to_owned(), at)
            .await
            .unwrap();
        assert_eq!(host.events.lock().unwrap().len(), 1);
        assert_eq!(
            storage
                .assistant_reply_after(RoomId::MAIN, MessageId::new(1))
                .await
                .unwrap()
                .as_deref(),
            Some("On it.")
        );

        // Corrupt JSON surfaces as VoiceStorageError.
        backend
            .settings
            .lock()
            .unwrap()
            .insert(LAST_CALL_SETTING_KEY.to_owned(), json!("not-an-object"));
        assert!(storage.get_last_call().await.is_err());

        // Real SQLite telemetry migration works alongside settings.
        let telemetry = VoiceTelemetryStore::new(handle);
        telemetry
            .record(
                "sess-1".to_owned(),
                "voice_call_completed",
                Some(RoomId::MAIN.get()),
                Some(65.0),
                Some("clean".to_owned()),
                at.as_second(),
            )
            .await
            .unwrap();
        assert_eq!(telemetry.count().await.unwrap(), 1);
    }

    #[tokio::test]
    async fn plugin_voice_storage_standalone_uses_no_op_host_bridge() {
        let backend = Arc::new(SqliteVoiceBackend::open().await.unwrap());
        let handle = PluginStoreHandle::new(backend);
        let storage = PluginVoiceStorage::from_plugin_store(handle);

        assert_eq!(storage.assistant_name().await.unwrap(), None);
        assert_eq!(
            storage
                .assistant_reply_after(RoomId::MAIN, MessageId::new(1))
                .await
                .unwrap(),
            None
        );
        storage
            .add_voice_event(
                RoomId::MAIN,
                "note".to_owned(),
                "2026-10-21T10:00:00Z".parse().unwrap(),
            )
            .await
            .unwrap();
    }
}
