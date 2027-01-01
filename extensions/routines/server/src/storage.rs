//! Domain-neutral persistence, rooms reader, signal sink, control bridge, and telemetry for
//! Routines & Quiet Hours.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt;
use std::sync::{Arc, Mutex, PoisonError};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::RoomId;
use opensecond_plugin_sdk::{OutageReader, PluginError, PluginStoreHandle, SignalEvent, SqlParam};
use serde_json::Value;

use crate::service::{QUIET_KEY, Quiet, ROUTINES_KEY, Routine};

/// Routine identifier queried on [`OutageReader`] when building morning briefs.
const MORNING_BRIEF_ROUTINE: &str = "morning_brief";

/// Maximum telemetry entries retained in `plugin_routines_runs`.
const MAX_RUNS_KEPT: usize = 200;

/// Error returned by a [`RoutineStorage`] or bridge backend.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct RoutineStorageError(pub String);

/// Domain-neutral persistence port injected by the microkernel host.
pub trait RoutineStorage: fmt::Debug + Send + Sync {
    /// Reads the saved routine list (`None` when the owner has not customized it yet).
    fn get_routines(&self) -> BoxFuture<'_, Result<Option<Vec<Routine>>, RoutineStorageError>>;

    /// Persists the routine list.
    fn set_routines(
        &self,
        routines: Vec<Routine>,
    ) -> BoxFuture<'_, Result<(), RoutineStorageError>>;

    /// Reads the saved quiet-hours policy.
    fn get_quiet(&self) -> BoxFuture<'_, Result<Option<Quiet>, RoutineStorageError>>;

    /// Persists the quiet-hours policy.
    fn set_quiet(&self, quiet: Quiet) -> BoxFuture<'_, Result<(), RoutineStorageError>>;

    /// Updates a named boolean standing-wake switch setting.
    fn set_switch(&self, key: String, on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>>;

    /// Reads a named boolean standing-wake switch setting, if previously saved.
    fn get_switch(&self, _key: &str) -> BoxFuture<'_, Result<Option<bool>, RoutineStorageError>> {
        Box::pin(async { Ok(None) })
    }

    /// Returns whether an event with deduplication `key` already exists.
    fn event_exists(&self, key: &str) -> BoxFuture<'_, Result<bool, RoutineStorageError>>;

    /// Inserts a once-keyed routine event into `room`; returns `true` if newly inserted.
    fn add_routine_event(
        &self,
        room: RoomId,
        text: String,
        key: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, RoutineStorageError>>;

    /// Returns human-readable lines for sources skipped during morning brief generation.
    fn skipped_morning_brief(&self) -> BoxFuture<'_, Result<Vec<String>, RoutineStorageError>>;
}

/// Narrow reader returning recent room conversation summaries for morning briefs.
pub trait RoutineRoomsReader: fmt::Debug + Send + Sync {
    /// Returns formatted text of what rooms said since `since`.
    fn said_since(&self, since: Timestamp) -> BoxFuture<'_, Result<String, RoutineStorageError>>;
}

/// Narrow sink receiving fired routine signal events.
pub trait RoutineSignalSink: fmt::Debug + Send + Sync {
    /// Emits a fired routine signal event to interested kernel hooks.
    fn emit_signal(&self, event: SignalEvent);
}

/// Narrow bridge letting the `set_routines` tool toggle standing wakes and log activity.
pub trait RoutineControlBridge: fmt::Debug + Send + Sync {
    /// Enables or disables wakes for new incoming messages.
    fn set_news_wakes(&self, on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>>;

    /// Enables or disables automated meeting-prep tasks.
    fn set_meeting_prep(&self, on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>>;

    /// Appends a short line to the server activity log.
    fn record_activity(&self, note: String) -> BoxFuture<'_, Result<(), RoutineStorageError>>;
}

/// Default rooms reader returning empty conversation text.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoRoutineRooms;

impl RoutineRoomsReader for NoRoutineRooms {
    fn said_since(&self, _since: Timestamp) -> BoxFuture<'_, Result<String, RoutineStorageError>> {
        Box::pin(async { Ok(String::new()) })
    }
}

/// Default control bridge rejecting side-effect toggles until bound by the kernel host.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoRoutineControl;

impl RoutineControlBridge for NoRoutineControl {
    fn set_news_wakes(&self, _on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async { Ok(()) })
    }

    fn set_meeting_prep(&self, _on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async { Ok(()) })
    }

    fn record_activity(&self, _note: String) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async { Ok(()) })
    }
}

/// In-memory [`RoutineStorage`] implementation for standalone unit tests.
#[derive(Debug, Default)]
pub struct MemoryRoutineStorage {
    state: Mutex<MemoryState>,
}

#[derive(Debug, Default)]
struct MemoryState {
    routines: Option<Vec<Routine>>,
    quiet: Option<Quiet>,
    switches: BTreeMap<String, bool>,
    keys: BTreeSet<String>,
    events: Vec<(RoomId, String, String, Timestamp)>,
    skipped: Vec<String>,
}

impl MemoryRoutineStorage {
    /// Creates an empty in-memory routine store.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Configures skipped-source lines returned for morning briefs.
    pub fn set_skipped(&self, lines: Vec<String>) {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .skipped = lines;
    }

    /// Returns recorded routine events `(room, text, key, at)`.
    #[must_use]
    pub fn events(&self) -> Vec<(RoomId, String, String, Timestamp)> {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .events
            .clone()
    }

    /// Returns the saved value of a boolean switch setting.
    #[must_use]
    pub fn switch(&self, key: &str) -> Option<bool> {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .switches
            .get(key)
            .copied()
    }
}

impl RoutineStorage for MemoryRoutineStorage {
    fn get_routines(&self) -> BoxFuture<'_, Result<Option<Vec<Routine>>, RoutineStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .routines
                .clone())
        })
    }

    fn set_routines(
        &self,
        routines: Vec<Routine>,
    ) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .routines = Some(routines);
            Ok(())
        })
    }

    fn get_quiet(&self) -> BoxFuture<'_, Result<Option<Quiet>, RoutineStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .quiet
                .clone())
        })
    }

    fn set_quiet(&self, quiet: Quiet) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .quiet = Some(quiet);
            Ok(())
        })
    }

    fn set_switch(&self, key: String, on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .switches
                .insert(key, on);
            Ok(())
        })
    }

    fn get_switch(&self, key: &str) -> BoxFuture<'_, Result<Option<bool>, RoutineStorageError>> {
        let key = key.to_owned();
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .switches
                .get(&key)
                .copied())
        })
    }

    fn event_exists(&self, key: &str) -> BoxFuture<'_, Result<bool, RoutineStorageError>> {
        let key = key.to_owned();
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .keys
                .contains(&key))
        })
    }

    fn add_routine_event(
        &self,
        room: RoomId,
        text: String,
        key: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, RoutineStorageError>> {
        Box::pin(async move {
            let mut guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            if !guard.keys.insert(key.clone()) {
                return Ok(false);
            }
            guard.events.push((room, text, key, at));
            Ok(true)
        })
    }

    fn skipped_morning_brief(&self) -> BoxFuture<'_, Result<Vec<String>, RoutineStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .skipped
                .clone())
        })
    }
}

/// Narrow host bridge for routine event dispatch/deduplication (and optional morning-brief
/// skipped-source lines) composed by [`PluginRoutineStorage`] alongside `plugin_routines_kv`.
pub trait RoutineEventBridge: fmt::Debug + Send + Sync {
    /// Returns whether an event with deduplication `key` already exists.
    fn event_exists(&self, key: &str) -> BoxFuture<'_, Result<bool, RoutineStorageError>>;

    /// Inserts a once-keyed routine event into `room`; returns `true` if newly inserted.
    fn add_routine_event(
        &self,
        room: RoomId,
        text: String,
        key: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, RoutineStorageError>>;

    /// Returns human-readable lines for sources skipped during morning brief generation.
    fn skipped_morning_brief(&self) -> BoxFuture<'_, Result<Vec<String>, RoutineStorageError>> {
        Box::pin(async { Ok(Vec::new()) })
    }
}

/// Self-contained [`RoutineEventBridge`] backed by `plugin_routines_runs` via
/// [`PluginStoreHandle`], providing once-per-key deduplication without any Core event store.
#[derive(Clone, Debug)]
pub struct PluginStoreRoutineEvents {
    store: PluginStoreHandle,
}

impl PluginStoreRoutineEvents {
    /// Creates a plugin-store-backed routine event deduplicator over `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

impl RoutineEventBridge for PluginStoreRoutineEvents {
    fn event_exists(&self, key: &str) -> BoxFuture<'_, Result<bool, RoutineStorageError>> {
        let key = key.to_owned();
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT run_id FROM plugin_routines_runs WHERE run_id = ? LIMIT 1",
                    vec![SqlParam::Text(key)],
                )
                .await
                .map_err(|err| RoutineStorageError(err.to_string()))?;
            Ok(!rows.is_empty())
        })
    }

    fn add_routine_event(
        &self,
        _room: RoomId,
        text: String,
        key: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, RoutineStorageError>> {
        Box::pin(async move {
            let summary = opensecond_core::message::preview(&text, 240);
            let affected = self
                .store
                .execute(
                    "INSERT OR IGNORE INTO plugin_routines_runs \
                     (run_id, kind, scheduled_at, summary, created_at_secs) \
                     VALUES (?, ?, ?, ?, ?)",
                    vec![
                        SqlParam::Text(key),
                        SqlParam::Text("routine".to_owned()),
                        SqlParam::Null,
                        SqlParam::Text(summary),
                        SqlParam::Integer(at.as_second()),
                    ],
                )
                .await
                .map_err(|err| RoutineStorageError(err.to_string()))?;
            Ok(affected > 0)
        })
    }
}

/// Plugin-owned [`RoutineStorage`] backed by `plugin_routines_kv` via [`PluginStoreHandle`],
/// replacing Core's `SettingStore` usage for routines, quiet hours, and standing-wake switches.
#[derive(Clone, Debug)]
pub struct PluginRoutineStorage {
    store: PluginStoreHandle,
    events: Arc<dyn RoutineEventBridge>,
    outages: Option<Arc<dyn OutageReader>>,
}

impl PluginRoutineStorage {
    /// Creates a self-contained [`PluginRoutineStorage`] over `store` using
    /// [`PluginStoreRoutineEvents`] for deduplication and no external outage reader.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        let events = Arc::new(PluginStoreRoutineEvents::new(store.clone()));
        Self {
            store,
            events,
            outages: None,
        }
    }

    /// Creates a [`PluginRoutineStorage`] over `store` with a host [`RoutineEventBridge`] for
    /// Core event insertion and optional skipped-source reporting.
    #[must_use]
    pub fn with_bridge(store: PluginStoreHandle, events: Arc<dyn RoutineEventBridge>) -> Self {
        Self {
            store,
            events,
            outages: None,
        }
    }

    /// Attaches an SDK [`OutageReader`] used to report skipped sources during morning briefs.
    #[must_use]
    pub fn with_outage_reader(mut self, outages: Arc<dyn OutageReader>) -> Self {
        self.outages = Some(outages);
        self
    }

    /// Reads a raw string value from `plugin_routines_kv`.
    ///
    /// # Errors
    ///
    /// [`RoutineStorageError`] if querying `plugin_routines_kv` fails.
    pub async fn get_kv(&self, key: &str) -> Result<Option<String>, RoutineStorageError> {
        let rows = self
            .store
            .query(
                "SELECT value FROM plugin_routines_kv WHERE key = ? LIMIT 1",
                vec![SqlParam::Text(key.to_owned())],
            )
            .await
            .map_err(|err| RoutineStorageError(err.to_string()))?;
        let Some(row) = rows.first() else {
            return Ok(None);
        };
        let value = row.get("value").and_then(Value::as_str).ok_or_else(|| {
            RoutineStorageError("missing text 'value' in plugin_routines_kv row".to_owned())
        })?;
        Ok(Some(value.to_owned()))
    }

    /// Writes a raw string value into `plugin_routines_kv`.
    ///
    /// # Errors
    ///
    /// [`RoutineStorageError`] if writing `plugin_routines_kv` fails.
    pub async fn set_kv(&self, key: &str, value: &str) -> Result<(), RoutineStorageError> {
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_routines_kv (key, value) VALUES (?, ?)",
                vec![
                    SqlParam::Text(key.to_owned()),
                    SqlParam::Text(value.to_owned()),
                ],
            )
            .await
            .map_err(|err| RoutineStorageError(err.to_string()))?;
        Ok(())
    }

    /// Deletes a key from `plugin_routines_kv`.
    ///
    /// # Errors
    ///
    /// [`RoutineStorageError`] if deleting from `plugin_routines_kv` fails.
    pub async fn delete_kv(&self, key: &str) -> Result<(), RoutineStorageError> {
        self.store
            .execute(
                "DELETE FROM plugin_routines_kv WHERE key = ?",
                vec![SqlParam::Text(key.to_owned())],
            )
            .await
            .map_err(|err| RoutineStorageError(err.to_string()))?;
        Ok(())
    }

    async fn get_json<T: serde::de::DeserializeOwned>(
        &self,
        key: &str,
    ) -> Result<Option<T>, RoutineStorageError> {
        let Some(raw) = self.get_kv(key).await? else {
            return Ok(None);
        };
        serde_json::from_str(&raw)
            .map(Some)
            .map_err(|err| RoutineStorageError(format!("decode routine key '{key}': {err}")))
    }

    async fn set_json<T: serde::Serialize + Sync>(
        &self,
        key: &str,
        value: &T,
    ) -> Result<(), RoutineStorageError> {
        let encoded = serde_json::to_string(value)
            .map_err(|err| RoutineStorageError(format!("encode routine key '{key}': {err}")))?;
        self.set_kv(key, &encoded).await
    }
}

impl RoutineStorage for PluginRoutineStorage {
    fn get_routines(&self) -> BoxFuture<'_, Result<Option<Vec<Routine>>, RoutineStorageError>> {
        Box::pin(async move { self.get_json(ROUTINES_KEY).await })
    }

    fn set_routines(
        &self,
        routines: Vec<Routine>,
    ) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async move { self.set_json(ROUTINES_KEY, &routines).await })
    }

    fn get_quiet(&self) -> BoxFuture<'_, Result<Option<Quiet>, RoutineStorageError>> {
        Box::pin(async move { self.get_json(QUIET_KEY).await })
    }

    fn set_quiet(&self, quiet: Quiet) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async move { self.set_json(QUIET_KEY, &quiet).await })
    }

    fn set_switch(&self, key: String, on: bool) -> BoxFuture<'_, Result<(), RoutineStorageError>> {
        Box::pin(async move { self.set_json(&key, &on).await })
    }

    fn get_switch(&self, key: &str) -> BoxFuture<'_, Result<Option<bool>, RoutineStorageError>> {
        let key = key.to_owned();
        Box::pin(async move { self.get_json(&key).await })
    }

    fn event_exists(&self, key: &str) -> BoxFuture<'_, Result<bool, RoutineStorageError>> {
        self.events.event_exists(key)
    }

    fn add_routine_event(
        &self,
        room: RoomId,
        text: String,
        key: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, RoutineStorageError>> {
        self.events.add_routine_event(room, text, key, at)
    }

    fn skipped_morning_brief(&self) -> BoxFuture<'_, Result<Vec<String>, RoutineStorageError>> {
        Box::pin(async move {
            if let Some(outages) = &self.outages {
                return outages
                    .skipped(MORNING_BRIEF_ROUTINE)
                    .await
                    .map(|items| items.into_iter().map(|s| s.line).collect())
                    .map_err(|err| RoutineStorageError(err.to_string()));
            }
            self.events.skipped_morning_brief().await
        })
    }
}

/// Plugin-isolated SQLite telemetry store backed by `plugin_routines_runs`.
#[derive(Clone, Debug)]
pub(crate) struct RoutinesTelemetryStore {
    store: PluginStoreHandle,
}

impl RoutinesTelemetryStore {
    pub(crate) fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    pub(crate) async fn record(
        &self,
        run_id: String,
        kind: &str,
        scheduled_at: Option<String>,
        summary: Option<String>,
        created_at_secs: i64,
    ) -> Result<(), PluginError> {
        let scheduled_param = scheduled_at.map_or(SqlParam::Null, SqlParam::Text);
        let summary_param = summary.map_or(SqlParam::Null, SqlParam::Text);
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_routines_runs \
                 (run_id, kind, scheduled_at, summary, created_at_secs) \
                 VALUES (?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(run_id),
                    SqlParam::Text(kind.to_owned()),
                    scheduled_param,
                    summary_param,
                    SqlParam::Integer(created_at_secs),
                ],
            )
            .await?;
        self.prune().await
    }

    async fn prune(&self) -> Result<(), PluginError> {
        let offset = i64::try_from(MAX_RUNS_KEPT).unwrap_or(200);
        let stale = self
            .store
            .query(
                "SELECT run_id FROM plugin_routines_runs \
                 ORDER BY created_at_secs DESC, run_id DESC \
                 LIMIT 50 OFFSET ?",
                vec![SqlParam::Integer(offset)],
            )
            .await?;
        for row in stale {
            if let Some(id) = row.get("run_id").and_then(Value::as_str) {
                let _ = self
                    .store
                    .execute(
                        "DELETE FROM plugin_routines_runs WHERE run_id = ?",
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
                "SELECT COUNT(*) AS cnt FROM plugin_routines_runs",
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
