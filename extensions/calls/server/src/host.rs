//! Domain-neutral storage, Mac recorder port, and telemetry for the Calls plugin.

use std::collections::BTreeMap;
use std::fmt;
use std::sync::{Arc, Mutex, PoisonError};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::RoomId;
use opensecond_core::calls::{
    Call, CallHint, CallId, CallStatus, HeardLine, LiveLine, NewCall, Track, TrackKind,
};
use opensecond_core::event::NewEvent;
use opensecond_core::message::NewMessage;
use opensecond_core::room::Room;
use opensecond_plugin_sdk::{
    MacError, PluginError, PluginStoreHandle, RecorderCommand, SqlParam, SqlRow,
};
use serde_json::{Map, Value, json};

/// Maximum telemetry rows retained in `plugin_calls_events`.
const MAX_TELEMETRY_ROWS: usize = 200;

/// Columns selected from `plugin_calls_records`.
const CALL_COLS: &str = "id, title, task, room_id, status, tracks, source, transcript, error, \
                         seconds, at, done_at, audio_gone";

/// Error returned by a [`CallsStorage`] implementation.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct CallStorageError(pub String);

/// A call being recorded that received a live line recently.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LiveCall {
    /// The call.
    pub id: CallId,
    /// Its room.
    pub room: RoomId,
    /// Its title.
    pub title: String,
}

/// Narrow port reaching the Mac helper's call recorder endpoints.
pub trait CallRecorderPort: fmt::Debug + Send + Sync {
    /// Sends `action` with `body` to the Mac's call recorder.
    fn record(
        &self,
        action: RecorderCommand,
        body: Value,
    ) -> BoxFuture<'_, Result<Map<String, Value>, MacError>>;
}

/// No Mac call recorder configured.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoCallRecorder;

impl CallRecorderPort for NoCallRecorder {
    fn record(
        &self,
        _action: RecorderCommand,
        _body: Value,
    ) -> BoxFuture<'_, Result<Map<String, Value>, MacError>> {
        Box::pin(async { Err(MacError::NotSetUp) })
    }
}

/// Domain-neutral persistence port for calls, live lines, copilot hints, rooms, events, and quiet
/// chat lines.
pub trait CallsStorage: fmt::Debug + Send + Sync {
    /// Stores `new`, started at `at`, with no tracks yet.
    fn create_call(
        &self,
        new: NewCall,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>>;

    /// Stores `new` unless a call with its id exists; returns whether it was inserted.
    fn create_call_if_missing(
        &self,
        new: NewCall,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>>;

    /// Looks up call `id`.
    fn get_call<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Option<Call>, CallStorageError>>;

    /// Deletes call `id`, returning whether a row was removed.
    fn delete_call<'a>(&'a self, id: &'a CallId) -> BoxFuture<'a, Result<bool, CallStorageError>>;

    /// Sets the call's tracks and optional length in seconds.
    fn set_tracks<'a>(
        &'a self,
        id: &'a CallId,
        tracks: &'a [Track],
        seconds: Option<f64>,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Sets the call's single track and source upload path.
    fn set_source<'a>(
        &'a self,
        id: &'a CallId,
        tracks: &'a [Track],
        source: &'a str,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Updates the call's status.
    fn set_status<'a>(
        &'a self,
        id: &'a CallId,
        status: CallStatus,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Re-queues calls left in `transcribing` across a restart; returns the count.
    fn requeue_transcribing(&self) -> BoxFuture<'_, Result<u64, CallStorageError>>;

    /// Returns the oldest queued call waiting for transcription.
    fn next_queued(&self) -> BoxFuture<'_, Result<Option<Call>, CallStorageError>>;

    /// Marks call `id` done with `transcript` path at `at`.
    fn mark_done<'a>(
        &'a self,
        id: &'a CallId,
        transcript: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Marks call `id` failed with `error` at `at`.
    fn mark_failed<'a>(
        &'a self,
        id: &'a CallId,
        error: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Returns the newest call still recording that started after `since`.
    fn recording_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Option<Call>, CallStorageError>>;

    /// Returns the newest `limit` calls, newest first.
    fn latest_calls(&self, limit: u64) -> BoxFuture<'_, Result<Vec<Call>, CallStorageError>>;

    /// Returns done/failed calls with audio still on disk that finished before `before`.
    fn audio_older_than(
        &self,
        before: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<Call>, CallStorageError>>;

    /// Marks a call's audio as deleted.
    fn mark_audio_gone<'a>(&'a self, id: &'a CallId)
    -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Stores a live transcript line heard at `at`.
    fn add_line<'a>(
        &'a self,
        id: &'a CallId,
        heard: HeardLine,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Returns the latest `limit` lines of call `id`, oldest first.
    fn last_lines<'a>(
        &'a self,
        id: &'a CallId,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<LiveLine>, CallStorageError>>;

    /// Returns call `id`'s lines strictly after `t` seconds, in order.
    fn lines_after<'a>(
        &'a self,
        id: &'a CallId,
        t: f64,
    ) -> BoxFuture<'a, Result<Vec<LiveLine>, CallStorageError>>;

    /// Returns the dominant confident language of call `id`.
    fn call_lang<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Option<String>, CallStorageError>>;

    /// Returns calls still recording that had a live line heard after `since`.
    fn live_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<LiveCall>, CallStorageError>>;

    /// Stores a copilot hint at `t` seconds into call `id`.
    fn add_hint<'a>(
        &'a self,
        id: &'a CallId,
        t: Option<f64>,
        text: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>>;

    /// Returns call `id`'s hints in order.
    fn hints<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Vec<CallHint>, CallStorageError>>;

    /// Looks up a room by id.
    fn get_room(&self, id: RoomId) -> BoxFuture<'_, Result<Option<Room>, CallStorageError>>;

    /// Lists all rooms.
    fn list_rooms(&self) -> BoxFuture<'_, Result<Vec<Room>, CallStorageError>>;

    /// Appends an event at `at`; returns whether it was inserted (deduped by `key`).
    fn add_event(
        &self,
        new: NewEvent,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>>;

    /// Appends a quiet message line to a room.
    fn append_message(
        &self,
        new: NewMessage,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>>;
}

/// In-memory [`CallsStorage`] for standalone plugin tests.
#[derive(Debug, Default)]
pub struct MemoryCallsStorage {
    state: Mutex<MemoryState>,
}

#[derive(Debug, Default)]
struct MemoryState {
    calls: BTreeMap<String, Call>,
    lines: BTreeMap<String, Vec<(HeardLine, Timestamp)>>,
    hints: BTreeMap<String, Vec<CallHint>>,
    rooms: Vec<Room>,
    events: Vec<NewEvent>,
    messages: Vec<NewMessage>,
}

impl MemoryCallsStorage {
    /// Creates an empty in-memory store with the Main room seeded.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Seeds a room for lookup tests.
    pub fn seed_room(&self, room: Room) {
        self.lock().rooms.push(room);
    }

    /// Returns recorded events.
    #[must_use]
    pub fn events(&self) -> Vec<NewEvent> {
        self.lock().events.clone()
    }

    /// Returns recorded quiet messages.
    #[must_use]
    pub fn messages(&self) -> Vec<NewMessage> {
        self.lock().messages.clone()
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, MemoryState> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl CallsStorage for MemoryCallsStorage {
    fn create_call(
        &self,
        new: NewCall,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>> {
        Box::pin(async move {
            let mut state = self.lock();
            let key = new.id.as_str().to_owned();
            if state.calls.contains_key(&key) {
                return Err(CallStorageError(format!("duplicate call id {key}")));
            }
            state.calls.insert(
                key,
                Call {
                    id: new.id,
                    title: new.title,
                    task: new.task,
                    room: new.room,
                    status: new.status,
                    tracks: Vec::new(),
                    source: None,
                    transcript: None,
                    error: None,
                    seconds: None,
                    at,
                    done_at: None,
                    audio_gone: false,
                },
            );
            Ok(())
        })
    }

    fn create_call_if_missing(
        &self,
        new: NewCall,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>> {
        Box::pin(async move {
            let mut state = self.lock();
            let key = new.id.as_str().to_owned();
            if state.calls.contains_key(&key) {
                return Ok(false);
            }
            state.calls.insert(
                key,
                Call {
                    id: new.id,
                    title: new.title,
                    task: new.task,
                    room: new.room,
                    status: new.status,
                    tracks: Vec::new(),
                    source: None,
                    transcript: None,
                    error: None,
                    seconds: None,
                    at,
                    done_at: None,
                    audio_gone: false,
                },
            );
            Ok(true)
        })
    }

    fn get_call<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Option<Call>, CallStorageError>> {
        Box::pin(async move { Ok(self.lock().calls.get(id.as_str()).cloned()) })
    }

    fn delete_call<'a>(&'a self, id: &'a CallId) -> BoxFuture<'a, Result<bool, CallStorageError>> {
        Box::pin(async move { Ok(self.lock().calls.remove(id.as_str()).is_some()) })
    }

    fn set_tracks<'a>(
        &'a self,
        id: &'a CallId,
        tracks: &'a [Track],
        seconds: Option<f64>,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if let Some(call) = self.lock().calls.get_mut(id.as_str()) {
                call.tracks = tracks.to_vec();
                if let Some(seconds) = seconds {
                    call.seconds = Some(seconds);
                }
            }
            Ok(())
        })
    }

    fn set_source<'a>(
        &'a self,
        id: &'a CallId,
        tracks: &'a [Track],
        source: &'a str,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if let Some(call) = self.lock().calls.get_mut(id.as_str()) {
                call.tracks = tracks.to_vec();
                call.source = Some(source.to_owned());
            }
            Ok(())
        })
    }

    fn set_status<'a>(
        &'a self,
        id: &'a CallId,
        status: CallStatus,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if let Some(call) = self.lock().calls.get_mut(id.as_str()) {
                call.status = status;
            }
            Ok(())
        })
    }

    fn requeue_transcribing(&self) -> BoxFuture<'_, Result<u64, CallStorageError>> {
        Box::pin(async move {
            let mut count = 0_u64;
            for call in self.lock().calls.values_mut() {
                if call.status == CallStatus::Transcribing {
                    call.status = CallStatus::Queued;
                    count += 1;
                }
            }
            Ok(count)
        })
    }

    fn next_queued(&self) -> BoxFuture<'_, Result<Option<Call>, CallStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .calls
                .values()
                .filter(|call| call.status == CallStatus::Queued)
                .min_by_key(|call| call.at)
                .cloned())
        })
    }

    fn mark_done<'a>(
        &'a self,
        id: &'a CallId,
        transcript: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if let Some(call) = self.lock().calls.get_mut(id.as_str()) {
                call.status = CallStatus::Done;
                call.transcript = Some(transcript.to_owned());
                call.done_at = Some(at);
            }
            Ok(())
        })
    }

    fn mark_failed<'a>(
        &'a self,
        id: &'a CallId,
        error: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if let Some(call) = self.lock().calls.get_mut(id.as_str()) {
                call.status = CallStatus::Failed;
                call.error = Some(error.to_owned());
                call.done_at = Some(at);
            }
            Ok(())
        })
    }

    fn recording_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Option<Call>, CallStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .calls
                .values()
                .filter(|call| call.status == CallStatus::Recording && call.at > since)
                .max_by_key(|call| call.at)
                .cloned())
        })
    }

    fn latest_calls(&self, limit: u64) -> BoxFuture<'_, Result<Vec<Call>, CallStorageError>> {
        Box::pin(async move {
            let mut calls: Vec<Call> = self.lock().calls.values().cloned().collect();
            calls.sort_by_key(|call| std::cmp::Reverse(call.at));
            let take = usize::try_from(limit).unwrap_or(usize::MAX);
            calls.truncate(take);
            Ok(calls)
        })
    }

    fn audio_older_than(
        &self,
        before: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<Call>, CallStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .calls
                .values()
                .filter(|call| {
                    !call.audio_gone
                        && matches!(call.status, CallStatus::Done | CallStatus::Failed)
                        && call.done_at.is_some_and(|done| done < before)
                })
                .cloned()
                .collect())
        })
    }

    fn mark_audio_gone<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if let Some(call) = self.lock().calls.get_mut(id.as_str()) {
                call.audio_gone = true;
            }
            Ok(())
        })
    }

    fn add_line<'a>(
        &'a self,
        id: &'a CallId,
        heard: HeardLine,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.lock()
                .lines
                .entry(id.as_str().to_owned())
                .or_default()
                .push((heard, at));
            Ok(())
        })
    }

    fn last_lines<'a>(
        &'a self,
        id: &'a CallId,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<LiveLine>, CallStorageError>> {
        Box::pin(async move {
            let state = self.lock();
            let mut lines: Vec<(usize, LiveLine)> =
                state.lines.get(id.as_str()).map_or_default(|rows| {
                    rows.iter()
                        .enumerate()
                        .map(|(idx, (heard, _))| (idx, heard.line.clone()))
                        .collect()
                });
            lines.sort_by(|(ia, a), (ib, b)| a.t.total_cmp(&b.t).then(ia.cmp(ib)));
            let take = usize::try_from(limit).unwrap_or(usize::MAX);
            let skip = lines.len().saturating_sub(take);
            Ok(lines.into_iter().skip(skip).map(|(_, line)| line).collect())
        })
    }

    fn lines_after<'a>(
        &'a self,
        id: &'a CallId,
        t: f64,
    ) -> BoxFuture<'a, Result<Vec<LiveLine>, CallStorageError>> {
        Box::pin(async move {
            let state = self.lock();
            let mut lines: Vec<(usize, LiveLine)> =
                state.lines.get(id.as_str()).map_or_default(|rows| {
                    rows.iter()
                        .enumerate()
                        .filter(|(_, (heard, _))| heard.line.t > t)
                        .map(|(idx, (heard, _))| (idx, heard.line.clone()))
                        .collect()
                });
            lines.sort_by(|(ia, a), (ib, b)| a.t.total_cmp(&b.t).then(ia.cmp(ib)));
            Ok(lines.into_iter().map(|(_, line)| line).collect())
        })
    }

    fn call_lang<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Option<String>, CallStorageError>> {
        Box::pin(async move {
            let mut counts: BTreeMap<String, usize> = BTreeMap::new();
            if let Some(rows) = self.lock().lines.get(id.as_str()) {
                for (heard, _) in rows {
                    if heard.sure
                        && let Some(lang) = &heard.lang
                    {
                        *counts.entry(lang.clone()).or_default() += 1;
                    }
                }
            }
            Ok(counts
                .into_iter()
                .max_by_key(|(_, count)| *count)
                .map(|(lang, _)| lang))
        })
    }

    fn live_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<LiveCall>, CallStorageError>> {
        Box::pin(async move {
            let state = self.lock();
            let mut out = Vec::new();
            for (call_id, rows) in &state.lines {
                if rows.iter().any(|(_, at)| *at > since)
                    && let Some(call) = state.calls.get(call_id)
                    && call.status == CallStatus::Recording
                {
                    out.push(LiveCall {
                        id: call.id.clone(),
                        room: call.room,
                        title: call.title.clone(),
                    });
                }
            }
            Ok(out)
        })
    }

    fn add_hint<'a>(
        &'a self,
        id: &'a CallId,
        t: Option<f64>,
        text: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.lock()
                .hints
                .entry(id.as_str().to_owned())
                .or_default()
                .push(CallHint {
                    t,
                    text: text.to_owned(),
                    at,
                });
            Ok(())
        })
    }

    fn hints<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Vec<CallHint>, CallStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .hints
                .get(id.as_str())
                .cloned()
                .unwrap_or_default())
        })
    }

    fn get_room(&self, id: RoomId) -> BoxFuture<'_, Result<Option<Room>, CallStorageError>> {
        Box::pin(async move { Ok(self.lock().rooms.iter().find(|room| room.id == id).cloned()) })
    }

    fn list_rooms(&self) -> BoxFuture<'_, Result<Vec<Room>, CallStorageError>> {
        Box::pin(async move { Ok(self.lock().rooms.clone()) })
    }

    fn add_event(
        &self,
        new: NewEvent,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>> {
        Box::pin(async move {
            let mut state = self.lock();
            if let Some(key) = &new.key
                && state
                    .events
                    .iter()
                    .any(|ev| ev.key.as_deref() == Some(key.as_str()))
            {
                return Ok(false);
            }
            state.events.push(new);
            Ok(true)
        })
    }

    fn append_message(
        &self,
        new: NewMessage,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.lock().messages.push(new);
            Ok(())
        })
    }
}

/// Bounded telemetry store backed by `plugin_calls_events`.
#[derive(Clone, Debug)]
pub struct CallsTelemetryStore {
    store: PluginStoreHandle,
}

impl CallsTelemetryStore {
    /// Wraps the plugin-scoped SQLite handle.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    /// Inserts a call event telemetry entry and prunes rows beyond `MAX_TELEMETRY_ROWS`.
    ///
    /// # Errors
    ///
    /// [`PluginError`] when the underlying plugin store query fails.
    pub async fn record(
        &self,
        id: String,
        call_id: &str,
        kind: &str,
        detail: Option<&str>,
        recorded_at: Timestamp,
    ) -> Result<(), PluginError> {
        self.store
            .execute(
                "INSERT INTO plugin_calls_events (id, call_id, kind, detail, recorded_at) \
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                vec![
                    SqlParam::Text(id),
                    SqlParam::Text(call_id.to_owned()),
                    SqlParam::Text(kind.to_owned()),
                    detail.map_or(SqlParam::Null, |v| SqlParam::Text(v.to_owned())),
                    SqlParam::Text(recorded_at.to_string()),
                ],
            )
            .await?;
        self.store
            .execute(
                "DELETE FROM plugin_calls_events WHERE id NOT IN (\
                 SELECT id FROM plugin_calls_events ORDER BY recorded_at DESC LIMIT ?1)",
                vec![SqlParam::Integer(
                    i64::try_from(MAX_TELEMETRY_ROWS).unwrap_or(200),
                )],
            )
            .await?;
        Ok(())
    }

    /// Counts retained telemetry rows.
    ///
    /// # Errors
    ///
    /// [`PluginError`] when the underlying plugin store query fails.
    pub async fn count(&self) -> Result<i64, PluginError> {
        let rows = self
            .store
            .query("SELECT COUNT(*) AS cnt FROM plugin_calls_events", vec![])
            .await?;
        Ok(rows
            .first()
            .and_then(|row| row.get("cnt"))
            .and_then(Value::as_i64)
            .unwrap_or(0))
    }
}

/// Narrow Core bridge supplying the kernel-owned room, event, and quiet-message operations that
/// [`PluginCallStorage`] composes with `plugin_calls_records`, `plugin_calls_lines`, and
/// `plugin_calls_hints`.
pub trait CallsHostBridge: fmt::Debug + Send + Sync {
    /// Looks up a room by id.
    fn get_room(&self, id: RoomId) -> BoxFuture<'_, Result<Option<Room>, CallStorageError>>;

    /// Lists all rooms.
    fn list_rooms(&self) -> BoxFuture<'_, Result<Vec<Room>, CallStorageError>>;

    /// Appends an event at `at`; returns whether it was inserted (deduped by `key`).
    fn add_event(
        &self,
        new: NewEvent,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>>;

    /// Appends a quiet message line to a room.
    fn append_message(
        &self,
        new: NewMessage,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>>;
}

/// Default no-op [`CallsHostBridge`] for standalone plugin storage usage without a Core room,
/// event, or message host bound.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoCallsHostBridge;

impl CallsHostBridge for NoCallsHostBridge {
    fn get_room(&self, _id: RoomId) -> BoxFuture<'_, Result<Option<Room>, CallStorageError>> {
        Box::pin(async { Ok(None) })
    }

    fn list_rooms(&self) -> BoxFuture<'_, Result<Vec<Room>, CallStorageError>> {
        Box::pin(async { Ok(Vec::new()) })
    }

    fn add_event(
        &self,
        _new: NewEvent,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>> {
        Box::pin(async { Ok(false) })
    }

    fn append_message(
        &self,
        _new: NewMessage,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>> {
        Box::pin(async { Err(CallStorageError("message store unavailable".to_owned())) })
    }
}

/// Plugin-owned [`CallsStorage`] backed by `plugin_calls_records`, `plugin_calls_lines`, and
/// `plugin_calls_hints` via [`PluginStoreHandle`], paired with a [`CallsHostBridge`] for Core
/// rooms, events, and quiet chat lines.
#[derive(Clone, Debug)]
pub struct PluginCallStorage {
    store: PluginStoreHandle,
    host: Arc<dyn CallsHostBridge>,
}

impl PluginCallStorage {
    /// Creates a plugin-owned calls store backed by `store` and Core bridge `host`.
    #[must_use]
    pub fn new(store: PluginStoreHandle, host: Arc<dyn CallsHostBridge>) -> Self {
        Self { store, host }
    }

    /// Creates a plugin-owned calls store for call/line/hint persistence over `store` without a
    /// Core room/event/message bridge.
    #[must_use]
    pub fn from_plugin_store(store: PluginStoreHandle) -> Self {
        Self::new(store, Arc::new(NoCallsHostBridge))
    }

    async fn call_exists(&self, id: &CallId) -> Result<bool, CallStorageError> {
        let rows = self
            .store
            .query(
                "SELECT 1 AS present FROM plugin_calls_records WHERE id = ?1 LIMIT 1",
                vec![SqlParam::Text(id.as_str().to_owned())],
            )
            .await
            .map_err(|err| CallStorageError(err.to_string()))?;
        Ok(!rows.is_empty())
    }
}

/// Tracks serialized as `[{ "file": ..., "who": ... }]`.
fn tracks_json(tracks: &[Track]) -> String {
    Value::Array(
        tracks
            .iter()
            .map(|track| json!({ "file": track.file, "who": track.who }))
            .collect(),
    )
    .to_string()
}

/// Parses stored tracks JSON; malformed JSON yields an empty track list.
fn tracks_from(text: &str) -> Vec<Track> {
    let Ok(Value::Array(items)) = serde_json::from_str::<Value>(text) else {
        return Vec::new();
    };
    items
        .iter()
        .filter_map(|item| {
            Some(Track {
                file: item.get("file")?.as_str()?.to_owned(),
                who: item
                    .get("who")
                    .and_then(Value::as_str)
                    .filter(|who| !who.is_empty())
                    .map(str::to_owned),
            })
        })
        .collect()
}

fn instant_from_millis(ms: i64) -> Result<Timestamp, CallStorageError> {
    Timestamp::from_millisecond(ms)
        .map_err(|_| CallStorageError(format!("timestamp out of range: {ms}")))
}

fn req_str<'a>(row: &'a SqlRow, col: &str) -> Result<&'a str, CallStorageError> {
    row.get(col)
        .and_then(Value::as_str)
        .ok_or_else(|| CallStorageError(format!("missing text column '{col}'")))
}

fn opt_str(row: &SqlRow, col: &str) -> Result<Option<String>, CallStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(s)) => Ok(Some(s.clone())),
        Some(_) => Err(CallStorageError(format!("invalid text column '{col}'"))),
    }
}

fn req_i64(row: &SqlRow, col: &str) -> Result<i64, CallStorageError> {
    row.get(col)
        .and_then(Value::as_i64)
        .ok_or_else(|| CallStorageError(format!("missing integer column '{col}'")))
}

fn opt_i64(row: &SqlRow, col: &str) -> Result<Option<i64>, CallStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(val) => val
            .as_i64()
            .map(Some)
            .ok_or_else(|| CallStorageError(format!("invalid integer column '{col}'"))),
    }
}

fn opt_f64(row: &SqlRow, col: &str) -> Result<Option<f64>, CallStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(val) => val
            .as_f64()
            .map(Some)
            .ok_or_else(|| CallStorageError(format!("invalid real column '{col}'"))),
    }
}

fn req_bool(row: &SqlRow, col: &str) -> Result<bool, CallStorageError> {
    match row.get(col) {
        Some(Value::Bool(b)) => Ok(*b),
        Some(val) => val
            .as_i64()
            .map(|n| n != 0)
            .ok_or_else(|| CallStorageError(format!("invalid boolean column '{col}'"))),
        None => Err(CallStorageError(format!("missing boolean column '{col}'"))),
    }
}

fn decode_call_row(row: &SqlRow) -> Result<Call, CallStorageError> {
    let raw_id = req_str(row, "id")?;
    let id = CallId::parse(raw_id).unwrap_or_else(|| CallId::stored(raw_id.to_owned()));
    let title = req_str(row, "title")?.to_owned();
    let task = opt_i64(row, "task")?;
    let room = RoomId::new(req_i64(row, "room_id")?);
    let status = CallStatus::from_name(req_str(row, "status")?).unwrap_or(CallStatus::Failed);
    let tracks = tracks_from(opt_str(row, "tracks")?.as_deref().unwrap_or("[]"));
    let source = opt_str(row, "source")?;
    let transcript = opt_str(row, "transcript")?;
    let error = opt_str(row, "error")?;
    let seconds = opt_f64(row, "seconds")?;
    let at = instant_from_millis(req_i64(row, "at")?)?;
    let done_at = opt_i64(row, "done_at")?
        .map(instant_from_millis)
        .transpose()?;
    let audio_gone = req_bool(row, "audio_gone")?;
    Ok(Call {
        id,
        title,
        task,
        room,
        status,
        tracks,
        source,
        transcript,
        error,
        seconds,
        at,
        done_at,
        audio_gone,
    })
}

fn decode_live_line(row: &SqlRow) -> Option<LiveLine> {
    let track = TrackKind::from_name(row.get("track")?.as_str()?)?;
    let t = row.get("t")?.as_f64()?;
    let text = row.get("text")?.as_str()?.to_owned();
    Some(LiveLine { track, t, text })
}

fn decode_call_hint(row: &SqlRow) -> Result<CallHint, CallStorageError> {
    Ok(CallHint {
        t: opt_f64(row, "t")?,
        text: req_str(row, "text")?.to_owned(),
        at: instant_from_millis(req_i64(row, "at")?)?,
    })
}

impl CallsStorage for PluginCallStorage {
    fn create_call(
        &self,
        new: NewCall,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "INSERT INTO plugin_calls_records \
                     (id, title, task, room_id, status, tracks, source, transcript, error, \
                      seconds, at, done_at, audio_gone) \
                     VALUES (?1, ?2, ?3, ?4, ?5, '[]', NULL, NULL, NULL, NULL, ?6, NULL, 0)",
                    vec![
                        SqlParam::Text(new.id.as_str().to_owned()),
                        SqlParam::Text(new.title),
                        new.task.map_or(SqlParam::Null, SqlParam::Integer),
                        SqlParam::Integer(new.room.get()),
                        SqlParam::Text(new.status.as_str().to_owned()),
                        SqlParam::Integer(at.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn create_call_if_missing(
        &self,
        new: NewCall,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>> {
        Box::pin(async move {
            let affected = self
                .store
                .execute(
                    "INSERT OR IGNORE INTO plugin_calls_records \
                     (id, title, task, room_id, status, tracks, source, transcript, error, \
                      seconds, at, done_at, audio_gone) \
                     VALUES (?1, ?2, ?3, ?4, ?5, '[]', NULL, NULL, NULL, NULL, ?6, NULL, 0)",
                    vec![
                        SqlParam::Text(new.id.as_str().to_owned()),
                        SqlParam::Text(new.title),
                        new.task.map_or(SqlParam::Null, SqlParam::Integer),
                        SqlParam::Integer(new.room.get()),
                        SqlParam::Text(new.status.as_str().to_owned()),
                        SqlParam::Integer(at.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(affected > 0)
        })
    }

    fn get_call<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Option<Call>, CallStorageError>> {
        Box::pin(async move {
            let sql = format!("SELECT {CALL_COLS} FROM plugin_calls_records WHERE id = ?1 LIMIT 1");
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Text(id.as_str().to_owned())])
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            rows.first().map(decode_call_row).transpose()
        })
    }

    fn delete_call<'a>(&'a self, id: &'a CallId) -> BoxFuture<'a, Result<bool, CallStorageError>> {
        Box::pin(async move {
            let param = SqlParam::Text(id.as_str().to_owned());
            self.store
                .execute(
                    "DELETE FROM plugin_calls_lines WHERE call_id = ?1",
                    vec![param.clone()],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            self.store
                .execute(
                    "DELETE FROM plugin_calls_hints WHERE call_id = ?1",
                    vec![param.clone()],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            let deleted = self
                .store
                .execute(
                    "DELETE FROM plugin_calls_records WHERE id = ?1",
                    vec![param],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(deleted > 0)
        })
    }

    fn set_tracks<'a>(
        &'a self,
        id: &'a CallId,
        tracks: &'a [Track],
        seconds: Option<f64>,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        let encoded = tracks_json(tracks);
        Box::pin(async move {
            if let Some(seconds) = seconds {
                self.store
                    .execute(
                        "UPDATE plugin_calls_records SET tracks = ?1, seconds = ?2 WHERE id = ?3",
                        vec![
                            SqlParam::Text(encoded),
                            SqlParam::Real(seconds),
                            SqlParam::Text(id.as_str().to_owned()),
                        ],
                    )
                    .await
                    .map_err(|err| CallStorageError(err.to_string()))?;
            } else {
                self.store
                    .execute(
                        "UPDATE plugin_calls_records SET tracks = ?1 WHERE id = ?2",
                        vec![
                            SqlParam::Text(encoded),
                            SqlParam::Text(id.as_str().to_owned()),
                        ],
                    )
                    .await
                    .map_err(|err| CallStorageError(err.to_string()))?;
            }
            Ok(())
        })
    }

    fn set_source<'a>(
        &'a self,
        id: &'a CallId,
        tracks: &'a [Track],
        source: &'a str,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        let encoded = tracks_json(tracks);
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_calls_records SET tracks = ?1, source = ?2 WHERE id = ?3",
                    vec![
                        SqlParam::Text(encoded),
                        SqlParam::Text(source.to_owned()),
                        SqlParam::Text(id.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn set_status<'a>(
        &'a self,
        id: &'a CallId,
        status: CallStatus,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_calls_records SET status = ?1 WHERE id = ?2",
                    vec![
                        SqlParam::Text(status.as_str().to_owned()),
                        SqlParam::Text(id.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn requeue_transcribing(&self) -> BoxFuture<'_, Result<u64, CallStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_calls_records SET status = ?1 WHERE status = ?2",
                    vec![
                        SqlParam::Text(CallStatus::Queued.as_str().to_owned()),
                        SqlParam::Text(CallStatus::Transcribing.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))
        })
    }

    fn next_queued(&self) -> BoxFuture<'_, Result<Option<Call>, CallStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {CALL_COLS} FROM plugin_calls_records \
                 WHERE status = ?1 ORDER BY at ASC LIMIT 1"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![SqlParam::Text(CallStatus::Queued.as_str().to_owned())],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            rows.first().map(decode_call_row).transpose()
        })
    }

    fn mark_done<'a>(
        &'a self,
        id: &'a CallId,
        transcript: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_calls_records \
                     SET status = ?1, transcript = ?2, done_at = ?3 WHERE id = ?4",
                    vec![
                        SqlParam::Text(CallStatus::Done.as_str().to_owned()),
                        SqlParam::Text(transcript.to_owned()),
                        SqlParam::Integer(at.as_millisecond()),
                        SqlParam::Text(id.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn mark_failed<'a>(
        &'a self,
        id: &'a CallId,
        error: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_calls_records \
                     SET status = ?1, error = ?2, done_at = ?3 WHERE id = ?4",
                    vec![
                        SqlParam::Text(CallStatus::Failed.as_str().to_owned()),
                        SqlParam::Text(error.to_owned()),
                        SqlParam::Integer(at.as_millisecond()),
                        SqlParam::Text(id.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn recording_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Option<Call>, CallStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {CALL_COLS} FROM plugin_calls_records \
                 WHERE status = ?1 AND at > ?2 ORDER BY at DESC LIMIT 1"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(CallStatus::Recording.as_str().to_owned()),
                        SqlParam::Integer(since.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            rows.first().map(decode_call_row).transpose()
        })
    }

    fn latest_calls(&self, limit: u64) -> BoxFuture<'_, Result<Vec<Call>, CallStorageError>> {
        Box::pin(async move {
            let sql =
                format!("SELECT {CALL_COLS} FROM plugin_calls_records ORDER BY at DESC LIMIT ?1");
            let rows = self
                .store
                .query(
                    &sql,
                    vec![SqlParam::Integer(i64::try_from(limit).unwrap_or(i64::MAX))],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            rows.iter().map(decode_call_row).collect()
        })
    }

    fn audio_older_than(
        &self,
        before: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<Call>, CallStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {CALL_COLS} FROM plugin_calls_records \
                 WHERE audio_gone = 0 AND status IN (?1, ?2) AND done_at < ?3"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(CallStatus::Done.as_str().to_owned()),
                        SqlParam::Text(CallStatus::Failed.as_str().to_owned()),
                        SqlParam::Integer(before.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            rows.iter().map(decode_call_row).collect()
        })
    }

    fn mark_audio_gone<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_calls_records SET audio_gone = 1 WHERE id = ?1",
                    vec![SqlParam::Text(id.as_str().to_owned())],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn add_line<'a>(
        &'a self,
        id: &'a CallId,
        heard: HeardLine,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if !self.call_exists(id).await? {
                return Err(CallStorageError(format!("call not found: {}", id.as_str())));
            }
            self.store
                .execute(
                    "INSERT INTO plugin_calls_lines (call_id, track, t, text, lang, sure, at) \
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                    vec![
                        SqlParam::Text(id.as_str().to_owned()),
                        SqlParam::Text(heard.line.track.as_str().to_owned()),
                        SqlParam::Real(heard.line.t),
                        SqlParam::Text(heard.line.text),
                        heard.lang.map_or(SqlParam::Null, SqlParam::Text),
                        SqlParam::Integer(i64::from(heard.sure)),
                        SqlParam::Integer(at.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn last_lines<'a>(
        &'a self,
        id: &'a CallId,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<LiveLine>, CallStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT track, t, text FROM plugin_calls_lines \
                     WHERE call_id = ?1 ORDER BY t DESC, id DESC LIMIT ?2",
                    vec![
                        SqlParam::Text(id.as_str().to_owned()),
                        SqlParam::Integer(i64::try_from(limit).unwrap_or(i64::MAX)),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            let mut lines: Vec<LiveLine> = rows.iter().filter_map(decode_live_line).collect();
            lines.reverse();
            Ok(lines)
        })
    }

    fn lines_after<'a>(
        &'a self,
        id: &'a CallId,
        t: f64,
    ) -> BoxFuture<'a, Result<Vec<LiveLine>, CallStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT track, t, text FROM plugin_calls_lines \
                     WHERE call_id = ?1 AND t > ?2 ORDER BY t ASC, id ASC",
                    vec![SqlParam::Text(id.as_str().to_owned()), SqlParam::Real(t)],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(rows.iter().filter_map(decode_live_line).collect())
        })
    }

    fn call_lang<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Option<String>, CallStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT lang FROM plugin_calls_lines \
                     WHERE call_id = ?1 AND sure != 0 AND lang IS NOT NULL",
                    vec![SqlParam::Text(id.as_str().to_owned())],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            let mut counts: BTreeMap<String, usize> = BTreeMap::new();
            for row in rows {
                if let Some(lang) = row.get("lang").and_then(Value::as_str) {
                    *counts.entry(lang.to_owned()).or_default() += 1;
                }
            }
            Ok(counts
                .into_iter()
                .max_by_key(|(_, count)| *count)
                .map(|(lang, _)| lang))
        })
    }

    fn live_since(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<LiveCall>, CallStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT DISTINCT c.id, c.room_id, c.title \
                     FROM plugin_calls_records c \
                     JOIN plugin_calls_lines l ON l.call_id = c.id \
                     WHERE l.at > ?1 AND c.status = ?2 \
                     ORDER BY c.id ASC",
                    vec![
                        SqlParam::Integer(since.as_millisecond()),
                        SqlParam::Text(CallStatus::Recording.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(rows
                .into_iter()
                .filter_map(|row| {
                    let id = row.get("id").and_then(Value::as_str)?;
                    let room_id = row.get("room_id").and_then(Value::as_i64)?;
                    let title = row.get("title").and_then(Value::as_str)?;
                    Some(LiveCall {
                        id: CallId::parse(id)?,
                        room: RoomId::new(room_id),
                        title: title.to_owned(),
                    })
                })
                .collect())
        })
    }

    fn add_hint<'a>(
        &'a self,
        id: &'a CallId,
        t: Option<f64>,
        text: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<(), CallStorageError>> {
        Box::pin(async move {
            if !self.call_exists(id).await? {
                return Err(CallStorageError(format!("call not found: {}", id.as_str())));
            }
            self.store
                .execute(
                    "INSERT INTO plugin_calls_hints (call_id, t, text, at) \
                     VALUES (?1, ?2, ?3, ?4)",
                    vec![
                        SqlParam::Text(id.as_str().to_owned()),
                        t.map_or(SqlParam::Null, SqlParam::Real),
                        SqlParam::Text(text.to_owned()),
                        SqlParam::Integer(at.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn hints<'a>(
        &'a self,
        id: &'a CallId,
    ) -> BoxFuture<'a, Result<Vec<CallHint>, CallStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT t, text, at FROM plugin_calls_hints \
                     WHERE call_id = ?1 ORDER BY id ASC",
                    vec![SqlParam::Text(id.as_str().to_owned())],
                )
                .await
                .map_err(|err| CallStorageError(err.to_string()))?;
            rows.iter().map(decode_call_hint).collect()
        })
    }

    fn get_room(&self, id: RoomId) -> BoxFuture<'_, Result<Option<Room>, CallStorageError>> {
        self.host.get_room(id)
    }

    fn list_rooms(&self) -> BoxFuture<'_, Result<Vec<Room>, CallStorageError>> {
        self.host.list_rooms()
    }

    fn add_event(
        &self,
        new: NewEvent,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<bool, CallStorageError>> {
        self.host.add_event(new, at)
    }

    fn append_message(
        &self,
        new: NewMessage,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), CallStorageError>> {
        self.host.append_message(new, at)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, Mutex, PoisonError};

    use futures_util::future::BoxFuture;
    use jiff::{SignedDuration, Timestamp};
    use opensecond_core::message::Author;
    use opensecond_core::{ManualClock, OsRandom};
    use opensecond_plugin_sdk::{
        PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::Value;

    use super::*;
    use crate::calls::{CallParts, CallService, CallsConfig, NoTranscriber};
    use crate::live_call::{LiveCallParts, LiveCallService, NoCopilot, NoLiveTranscriber};

    const MIGRATION_0001: &str = include_str!("../migrations/0001_calls_tables.sql");
    const MIGRATION_0002: &str = include_str!("../migrations/0002_calls_storage.sql");

    #[derive(Debug)]
    struct SqliteCallsBackend {
        conn: DatabaseConnection,
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl SqliteCallsBackend {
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
            backend.apply_script(MIGRATION_0001).await?;
            backend.apply_script(MIGRATION_0002).await?;
            Ok(backend)
        }

        async fn apply_script(&self, script: &str) -> Result<(), PluginError> {
            for raw in script.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                validate_calls_sql(trimmed)?;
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

    fn validate_calls_sql(sql: &str) -> Result<(), PluginError> {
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
                && !table.starts_with("plugin_calls_")
            {
                return Err(PluginError::Storage(format!(
                    "identifier '{table}' missing required 'plugin_calls_' prefix in: {sql}"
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

    impl PluginStorageBackend for SqliteCallsBackend {
        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend trait signature ties return lifetime to &self"
        )]
        fn plugin_id(&self) -> &str {
            "calls"
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend trait signature ties return lifetime to &self"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_calls_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                validate_calls_sql(sql)?;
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
                validate_calls_sql(sql)?;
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
    struct RecordingHostBridge {
        rooms: Mutex<Vec<Room>>,
        events: Mutex<Vec<(NewEvent, Timestamp)>>,
        messages: Mutex<Vec<(NewMessage, Timestamp)>>,
    }

    impl CallsHostBridge for RecordingHostBridge {
        fn get_room(&self, id: RoomId) -> BoxFuture<'_, Result<Option<Room>, CallStorageError>> {
            Box::pin(async move {
                Ok(self
                    .rooms
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .iter()
                    .find(|room| room.id == id)
                    .cloned())
            })
        }

        fn list_rooms(&self) -> BoxFuture<'_, Result<Vec<Room>, CallStorageError>> {
            Box::pin(async move {
                Ok(self
                    .rooms
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone())
            })
        }

        fn add_event(
            &self,
            new: NewEvent,
            at: Timestamp,
        ) -> BoxFuture<'_, Result<bool, CallStorageError>> {
            Box::pin(async move {
                let mut events = self.events.lock().unwrap_or_else(PoisonError::into_inner);
                if let Some(key) = &new.key
                    && events
                        .iter()
                        .any(|(existing, _)| existing.key.as_deref() == Some(key.as_str()))
                {
                    return Ok(false);
                }
                events.push((new, at));
                Ok(true)
            })
        }

        fn append_message(
            &self,
            new: NewMessage,
            at: Timestamp,
        ) -> BoxFuture<'_, Result<(), CallStorageError>> {
            Box::pin(async move {
                self.messages
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .push((new, at));
                Ok(())
            })
        }
    }

    async fn sqlite_handle() -> PluginStoreHandle {
        PluginStoreHandle::new(Arc::new(SqliteCallsBackend::open().await.unwrap()))
    }

    fn call_id(raw: &str) -> CallId {
        CallId::parse(raw).unwrap()
    }

    fn sample_call(
        id: &CallId,
        title: &str,
        task: Option<i64>,
        room: RoomId,
        status: CallStatus,
    ) -> NewCall {
        NewCall {
            id: id.clone(),
            title: title.to_owned(),
            task,
            room,
            status,
        }
    }

    fn heard_line(
        track: TrackKind,
        t: f64,
        text: &str,
        lang: Option<&str>,
        sure: bool,
    ) -> HeardLine {
        HeardLine {
            line: LiveLine {
                track,
                t,
                text: text.to_owned(),
            },
            lang: lang.map(str::to_owned),
            sure,
        }
    }

    #[tokio::test]
    async fn migrations_0001_and_0002_follow_sql_rules_and_support_telemetry() {
        let handle = sqlite_handle().await;
        let telemetry = CallsTelemetryStore::new(handle);
        let now = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        telemetry
            .record(
                "evt-1".to_owned(),
                "2026-10-31-abcdef",
                "recorded",
                Some("mic+sys"),
                now,
            )
            .await
            .unwrap();
        assert_eq!(telemetry.count().await.unwrap(), 1);
    }

    #[tokio::test]
    async fn plugin_call_storage_create_dedupe_tracks_and_source() {
        let storage = PluginCallStorage::from_plugin_store(sqlite_handle().await);
        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(60);
        let id1 = call_id("2026-10-31-aaaa11");
        let id2 = call_id("2026-10-31-bbbb22");

        // create_call succeeds once and rejects duplicate id.
        storage
            .create_call(
                sample_call(
                    &id1,
                    "Design sync",
                    Some(42),
                    RoomId::new(7),
                    CallStatus::Recording,
                ),
                t0,
            )
            .await
            .unwrap();
        assert!(
            storage
                .create_call(
                    sample_call(&id1, "Duplicate", None, RoomId::MAIN, CallStatus::Queued),
                    t1,
                )
                .await
                .is_err()
        );

        // create_call_if_missing returns false on existing id and preserves original row.
        assert!(
            !storage
                .create_call_if_missing(
                    sample_call(&id1, "Ignored", None, RoomId::MAIN, CallStatus::Queued),
                    t1,
                )
                .await
                .unwrap()
        );
        assert!(
            storage
                .create_call_if_missing(
                    sample_call(&id2, "Standup", None, RoomId::MAIN, CallStatus::Queued),
                    t1,
                )
                .await
                .unwrap()
        );

        let fetched = storage.get_call(&id1).await.unwrap().unwrap();
        assert_eq!(fetched.id, id1);
        assert_eq!(fetched.title, "Design sync");
        assert_eq!(fetched.task, Some(42));
        assert_eq!(fetched.room, RoomId::new(7));
        assert_eq!(fetched.status, CallStatus::Recording);
        assert_eq!(fetched.tracks, Vec::<Track>::new());
        assert_eq!(fetched.at, t0);
        assert!(!fetched.audio_gone);

        // set_tracks sets seconds when Some and preserves seconds when None; empty `who` -> None.
        let tracks = vec![
            Track {
                file: "mic.m4a".to_owned(),
                who: Some("Me".to_owned()),
            },
            Track {
                file: "sys.m4a".to_owned(),
                who: Some(String::new()),
            },
        ];
        storage.set_tracks(&id1, &tracks, Some(95.5)).await.unwrap();
        let after_tracks = storage.get_call(&id1).await.unwrap().unwrap();
        assert_eq!(after_tracks.seconds, Some(95.5));
        assert_eq!(after_tracks.tracks.len(), 2);
        assert_eq!(after_tracks.tracks[0].who.as_deref(), Some("Me"));
        assert_eq!(after_tracks.tracks[1].who, None);

        storage.set_tracks(&id1, &tracks[..1], None).await.unwrap();
        let preserved = storage.get_call(&id1).await.unwrap().unwrap();
        assert_eq!(preserved.tracks.len(), 1);
        assert_eq!(preserved.seconds, Some(95.5));

        storage
            .set_source(
                &id2,
                &[Track {
                    file: "upload.m4a".to_owned(),
                    who: None,
                }],
                "/uploads/upload.m4a",
            )
            .await
            .unwrap();
        let with_source = storage.get_call(&id2).await.unwrap().unwrap();
        assert_eq!(with_source.source.as_deref(), Some("/uploads/upload.m4a"));
        assert_eq!(with_source.tracks.len(), 1);
    }

    #[tokio::test]
    async fn plugin_call_storage_queue_lifecycle_ordering_and_audio_retention() {
        let storage = PluginCallStorage::from_plugin_store(sqlite_handle().await);
        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(60);
        let t2 = t0 + SignedDuration::from_secs(120);
        let t3 = t0 + SignedDuration::from_secs(180);

        let id1 = call_id("2026-10-31-aaaa11");
        let id2 = call_id("2026-10-31-bbbb22");
        let id3 = call_id("2026-10-31-cccc33");

        for (id, title, status, at) in [
            (&id1, "Recording call", CallStatus::Recording, t0),
            (&id2, "Queued call", CallStatus::Queued, t1),
            (&id3, "Interrupted call", CallStatus::Transcribing, t2),
        ] {
            storage
                .create_call(
                    NewCall {
                        id: id.clone(),
                        title: title.to_owned(),
                        task: None,
                        room: RoomId::MAIN,
                        status,
                    },
                    at,
                )
                .await
                .unwrap();
        }

        // recording_since finds newest Recording strictly after `since`.
        assert_eq!(
            storage
                .recording_since(t0 - SignedDuration::from_secs(1))
                .await
                .unwrap()
                .map(|c| c.id),
            Some(id1.clone())
        );
        assert_eq!(storage.recording_since(t0).await.unwrap(), None);

        // requeue_transcribing moves Transcribing -> Queued and returns exact count.
        assert_eq!(storage.requeue_transcribing().await.unwrap(), 1);
        assert_eq!(
            storage.get_call(&id3).await.unwrap().unwrap().status,
            CallStatus::Queued
        );
        assert_eq!(storage.requeue_transcribing().await.unwrap(), 0);

        // next_queued returns oldest queued call (id2 at t1 before id3 at t2).
        assert_eq!(
            storage.next_queued().await.unwrap().map(|c| c.id),
            Some(id2.clone())
        );

        // mark_done & mark_failed update status, transcript/error, done_at.
        storage
            .mark_done(&id2, "calls/2026-10-31-bbbb22/transcript.md", t2)
            .await
            .unwrap();
        let done_call = storage.get_call(&id2).await.unwrap().unwrap();
        assert_eq!(done_call.status, CallStatus::Done);
        assert_eq!(
            done_call.transcript.as_deref(),
            Some("calls/2026-10-31-bbbb22/transcript.md")
        );
        assert_eq!(done_call.done_at, Some(t2));

        storage
            .mark_failed(&id3, "whisper exited 1", t3)
            .await
            .unwrap();
        let failed_call = storage.get_call(&id3).await.unwrap().unwrap();
        assert_eq!(failed_call.status, CallStatus::Failed);
        assert_eq!(failed_call.error.as_deref(), Some("whisper exited 1"));
        assert_eq!(failed_call.done_at, Some(t3));

        // latest_calls returns newest first, honoring limit.
        let latest = storage.latest_calls(2).await.unwrap();
        assert_eq!(
            latest.iter().map(|c| &c.id).collect::<Vec<_>>(),
            vec![&id3, &id2]
        );

        // audio_older_than selects only Done/Failed with audio_gone=false and done_at < before.
        let older_t3 = storage.audio_older_than(t3).await.unwrap();
        assert_eq!(
            older_t3.iter().map(|c| &c.id).collect::<Vec<_>>(),
            vec![&id2]
        );
        assert_eq!(
            storage
                .audio_older_than(t3 + SignedDuration::from_secs(1))
                .await
                .unwrap()
                .len(),
            2
        );

        storage.mark_audio_gone(&id2).await.unwrap();
        assert!(storage.get_call(&id2).await.unwrap().unwrap().audio_gone);
        let remaining = storage
            .audio_older_than(t3 + SignedDuration::from_secs(1))
            .await
            .unwrap();
        assert_eq!(
            remaining.iter().map(|c| &c.id).collect::<Vec<_>>(),
            vec![&id3]
        );

        storage.set_status(&id1, CallStatus::Queued).await.unwrap();
        assert_eq!(
            storage.get_call(&id1).await.unwrap().unwrap().status,
            CallStatus::Queued
        );
    }

    #[tokio::test]
    async fn plugin_call_storage_lines_ordering_language_and_live_since() {
        let storage = PluginCallStorage::from_plugin_store(sqlite_handle().await);
        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(10);
        let t2 = t0 + SignedDuration::from_secs(20);
        let t3 = t0 + SignedDuration::from_secs(30);

        let live_id = call_id("2026-10-31-live01");
        let done_id = call_id("2026-10-31-done02");
        let missing_id = call_id("2026-10-31-miss03");

        storage
            .create_call(
                sample_call(
                    &live_id,
                    "Live call",
                    None,
                    RoomId::new(3),
                    CallStatus::Recording,
                ),
                t0,
            )
            .await
            .unwrap();
        storage
            .create_call(
                sample_call(&done_id, "Done call", None, RoomId::MAIN, CallStatus::Done),
                t0,
            )
            .await
            .unwrap();

        // add_line rejects missing calls (matching legacy FK behavior).
        assert!(
            storage
                .add_line(
                    &missing_id,
                    heard_line(TrackKind::Mic, 1.0, "ghost", Some("en"), true),
                    t1,
                )
                .await
                .is_err()
        );

        // Insert out-of-order timestamps + equal timestamp tie-breaking + unsure language lines.
        for (track, t, text, lang, sure, at) in [
            (TrackKind::Mic, 20.0, "third", Some("fr"), false, t1),
            (TrackKind::Sys, 10.0, "first-a", Some("en"), true, t1),
            (TrackKind::Mic, 10.0, "first-b", Some("es"), true, t2),
            (TrackKind::Sys, 30.0, "fourth", Some("en"), true, t3),
        ] {
            storage
                .add_line(&live_id, heard_line(track, t, text, lang, sure), at)
                .await
                .unwrap();
        }
        storage
            .add_line(
                &done_id,
                heard_line(TrackKind::Mic, 5.0, "already finished", Some("de"), true),
                t3,
            )
            .await
            .unwrap();

        let last_two = storage.last_lines(&live_id, 2).await.unwrap();
        assert_eq!(
            last_two.iter().map(|l| l.text.as_str()).collect::<Vec<_>>(),
            vec!["third", "fourth"]
        );
        let all_lines = storage.last_lines(&live_id, 10).await.unwrap();
        assert_eq!(
            all_lines
                .iter()
                .map(|l| l.text.as_str())
                .collect::<Vec<_>>(),
            vec!["first-a", "first-b", "third", "fourth"]
        );

        let after_ten = storage.lines_after(&live_id, 10.0).await.unwrap();
        assert_eq!(
            after_ten
                .iter()
                .map(|l| l.text.as_str())
                .collect::<Vec<_>>(),
            vec!["third", "fourth"]
        );
        let after_zero = storage.lines_after(&live_id, 0.0).await.unwrap();
        assert_eq!(after_zero.len(), 4);

        // call_lang counts only sure lines; "en" has 2, "es" has 1, unsure "fr" ignored.
        assert_eq!(
            storage.call_lang(&live_id).await.unwrap().as_deref(),
            Some("en")
        );

        // live_since returns deduplicated Recording calls with a line heard strictly after `since`.
        let live = storage.live_since(t1).await.unwrap();
        assert_eq!(
            live,
            vec![LiveCall {
                id: live_id,
                room: RoomId::new(3),
                title: "Live call".to_owned(),
            }]
        );
        assert_eq!(storage.live_since(t3).await.unwrap(), Vec::new());
    }

    #[tokio::test]
    async fn plugin_call_storage_hints_and_cascade_delete() {
        let storage = PluginCallStorage::from_plugin_store(sqlite_handle().await);
        let t0 = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let t1 = t0 + SignedDuration::from_secs(10);
        let t2 = t0 + SignedDuration::from_secs(20);

        let live_id = call_id("2026-10-31-live01");
        let kept_id = call_id("2026-10-31-kept02");
        let missing_id = call_id("2026-10-31-miss03");

        for (id, title) in [(&live_id, "Live call"), (&kept_id, "Kept call")] {
            storage
                .create_call(
                    NewCall {
                        id: id.clone(),
                        title: title.to_owned(),
                        task: None,
                        room: RoomId::MAIN,
                        status: CallStatus::Recording,
                    },
                    t0,
                )
                .await
                .unwrap();
        }

        // add_hint rejects missing calls (matching legacy FK behavior).
        assert!(
            storage
                .add_hint(&missing_id, Some(1.0), "ghost hint", t1)
                .await
                .is_err()
        );

        for id in [&live_id, &kept_id] {
            storage
                .add_line(
                    id,
                    HeardLine {
                        line: LiveLine {
                            track: TrackKind::Mic,
                            t: 5.0,
                            text: "line".to_owned(),
                        },
                        lang: Some("en".to_owned()),
                        sure: true,
                    },
                    t1,
                )
                .await
                .unwrap();
        }

        storage
            .add_hint(&live_id, Some(15.0), "Mention budget cap", t1)
            .await
            .unwrap();
        storage
            .add_hint(&live_id, None, "Ask about timeline", t2)
            .await
            .unwrap();
        storage
            .add_hint(&kept_id, Some(5.0), "Keep untouched", t2)
            .await
            .unwrap();

        let hints = storage.hints(&live_id).await.unwrap();
        assert_eq!(hints.len(), 2);
        assert_eq!(hints[0].t, Some(15.0));
        assert_eq!(hints[0].text, "Mention budget cap");
        assert_eq!(hints[0].at, t1);
        assert_eq!(hints[1].t, None);
        assert_eq!(hints[1].text, "Ask about timeline");
        assert_eq!(hints[1].at, t2);

        // delete_call cascades to lines and hints for deleted call only.
        assert!(storage.delete_call(&live_id).await.unwrap());
        assert!(!storage.delete_call(&live_id).await.unwrap());
        assert_eq!(storage.get_call(&live_id).await.unwrap(), None);
        assert_eq!(storage.last_lines(&live_id, 10).await.unwrap(), Vec::new());
        assert_eq!(storage.hints(&live_id).await.unwrap(), Vec::new());

        assert_eq!(storage.last_lines(&kept_id, 10).await.unwrap().len(), 1);
        assert_eq!(storage.hints(&kept_id).await.unwrap().len(), 1);
    }

    #[tokio::test]
    async fn plugin_call_storage_delegates_host_bridge() {
        let host = Arc::new(RecordingHostBridge::default());
        let now = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        host.rooms
            .lock()
            .unwrap()
            .push(Room::new(RoomId::MAIN, "Main", now));

        let storage = PluginCallStorage::new(sqlite_handle().await, host.clone());
        assert!(storage.get_room(RoomId::MAIN).await.unwrap().is_some());
        assert_eq!(storage.list_rooms().await.unwrap().len(), 1);
        assert!(
            storage
                .add_event(
                    NewEvent::new(RoomId::MAIN, "call", "done").once("call:1"),
                    now,
                )
                .await
                .unwrap()
        );
        assert!(
            !storage
                .add_event(
                    NewEvent::new(RoomId::MAIN, "call", "done").once("call:1"),
                    now,
                )
                .await
                .unwrap()
        );
        storage
            .append_message(
                NewMessage {
                    room: RoomId::MAIN,
                    author: Author::Event,
                    text: "hint".to_owned(),
                    reply_to: None,
                },
                now,
            )
            .await
            .unwrap();
        assert_eq!(host.messages.lock().unwrap().len(), 1);

        // NoCallsHostBridge returns safe defaults and fails closed on append_message.
        let standalone = PluginCallStorage::from_plugin_store(sqlite_handle().await);
        assert_eq!(standalone.get_room(RoomId::MAIN).await.unwrap(), None);
        assert_eq!(standalone.list_rooms().await.unwrap(), Vec::new());
        assert!(
            !standalone
                .add_event(NewEvent::new(RoomId::MAIN, "call", "x"), now)
                .await
                .unwrap()
        );
        assert!(
            standalone
                .append_message(
                    NewMessage {
                        room: RoomId::MAIN,
                        author: Author::Event,
                        text: "x".to_owned(),
                        reply_to: None,
                    },
                    now,
                )
                .await
                .is_err()
        );
    }

    #[tokio::test]
    async fn call_and_live_services_run_against_sqlite_plugin_call_storage() {
        let now = Timestamp::from_millisecond(1_730_000_000_000).unwrap();
        let storage = Arc::new(PluginCallStorage::from_plugin_store(sqlite_handle().await));
        let dir = tempfile::tempdir().unwrap();
        let calls = CallService::new(CallParts {
            storage: storage.clone(),
            recorder: Arc::new(NoCallRecorder),
            transcriber: Arc::new(NoTranscriber),
            clock: Arc::new(ManualClock::new(now)),
            random: Arc::new(OsRandom),
            data_dir: dir.path().to_path_buf(),
            uploads_dir: dir.path().join("uploads"),
            config: CallsConfig::default(),
        });
        let live = LiveCallService::new(LiveCallParts {
            storage: storage.clone(),
            transcriber: Arc::new(NoLiveTranscriber),
            copilot: Arc::new(NoCopilot),
            clock: Arc::new(ManualClock::new(now)),
            dir: dir.path().join("calls"),
        });

        let id = call_id("2026-10-31-svc001");
        storage
            .create_call(
                NewCall {
                    id: id.clone(),
                    title: "Service parity".to_owned(),
                    task: None,
                    room: RoomId::MAIN,
                    status: CallStatus::Recording,
                },
                now,
            )
            .await
            .unwrap();
        storage
            .add_line(
                &id,
                HeardLine {
                    line: LiveLine {
                        track: TrackKind::Sys,
                        t: 12.0,
                        text: "Let's ship it Friday.".to_owned(),
                    },
                    lang: Some("en".to_owned()),
                    sure: true,
                },
                now,
            )
            .await
            .unwrap();

        let listed = calls.latest().await.unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, id.as_str());

        let snapshot = live.live(id.as_str()).await.unwrap();
        assert_eq!(snapshot.lines.len(), 1);
        assert_eq!(snapshot.lines[0].text, "Let's ship it Friday.");
    }
}
