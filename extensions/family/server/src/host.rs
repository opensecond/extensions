//! Domain-neutral persistence, theme port, host bridge, and audit telemetry for Family Rooms.

use std::collections::{BTreeMap, BTreeSet};
use std::convert::Infallible;
use std::fmt;
use std::pin::Pin;
use std::sync::{Arc, Mutex, PoisonError};

use axum::response::sse::Event;
use futures_util::Stream;
use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_api::ids::MessageId as ApiMessageId;
use opensecond_api::live::Live;
use opensecond_api::theme::{ThemeChoice, ThemePage};
use opensecond_core::message::{Author, Message};
use opensecond_core::push::{ApnsEnv, ApnsToken};
use opensecond_core::room::Room;
use opensecond_core::{MessageId, RoomId};
use opensecond_plugin_sdk::{
    NewPluginBoundedRoom, PluginError, PluginStoreHandle, RoomReader, RoomWriter, SqlParam,
    TurnReader,
};
use serde_json::Value;

/// The name of the room a family member gets first.
pub const HOME_ROOM: &str = "Home";

/// Maximum audit entries retained in `plugin_family_audit`.
const MAX_AUDIT_KEPT: usize = 200;

/// Error returned by a [`FamilyStorage`] or host bridge backend.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct FamilyStorageError(pub String);

/// Error returned by a [`FamilyThemePort`] backend.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FamilyThemeError {
    /// Theme change rejected as invalid.
    #[error("{0}")]
    Refused(String),
    /// Backing storage failed.
    #[error("{0}")]
    Storage(String),
}

/// Error returned when sending a family member's message into their room.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FamilyTalkError {
    /// Too many messages are already waiting in the room.
    #[error("{0}")]
    TooManyWaiting(String),
    /// The server is shutting down.
    #[error("{0}")]
    Draining(String),
    /// Unexpected failure posting the message.
    #[error("{0}")]
    Failed(String),
}

/// Domain-neutral persistence port for family rooms and push devices.
pub trait FamilyStorage: fmt::Debug + Send + Sync {
    /// Lists all rooms belonging to `person`.
    fn rooms_of<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<Vec<Room>, FamilyStorageError>>;

    /// Returns `person`'s Home room, creating it on first access.
    fn home_room<'a>(
        &'a self,
        person: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<Room, FamilyStorageError>>;

    /// Returns up to `limit` messages in `room` strictly older than `before`, oldest first.
    fn conversation(
        &self,
        room: RoomId,
        before: Option<MessageId>,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<Message>, FamilyStorageError>>;

    /// Returns the family member owning `room`, or `None` for owner rooms.
    fn person_of(&self, room: RoomId) -> BoxFuture<'_, Result<Option<String>, FamilyStorageError>>;

    /// Registers a family member's APNs device token separately from owner devices.
    fn register_device<'a>(
        &'a self,
        token: &'a ApnsToken,
        env: ApnsEnv,
        person: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<(), FamilyStorageError>>;

    /// Returns `(token, env)` pairs registered for `person`.
    fn devices_of<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<Vec<(String, String)>, FamilyStorageError>>;

    /// Returns every room id belonging to a family member.
    fn all_room_ids(&self) -> BoxFuture<'_, Result<BTreeSet<RoomId>, FamilyStorageError>> {
        Box::pin(async { Ok(BTreeSet::new()) })
    }
}

/// Narrow Core room/message bridge supplying the three Core-table operations that
/// [`PluginFamilyStorage`] composes with `plugin_family_rooms` and `plugin_family_devices`.
pub trait FamilyRoomBridge: fmt::Debug + Send + Sync {
    /// Loads Core [`Room`] metadata for the given `ids`, ordered oldest (`id ASC`) first.
    fn rooms_by_ids(
        &self,
        ids: Vec<RoomId>,
    ) -> BoxFuture<'_, Result<Vec<Room>, FamilyStorageError>>;

    /// Creates a new Core room named `name` under [`RoomId::MAIN`] at `now`.
    fn create_home_room<'a>(
        &'a self,
        name: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<Room, FamilyStorageError>>;

    /// Reads up to `limit` non-empty user/assistant messages in `room` strictly older than
    /// `before`, ordered oldest first.
    fn conversation(
        &self,
        room: RoomId,
        before: Option<MessageId>,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<Message>, FamilyStorageError>>;
}

/// Default no-op [`FamilyRoomBridge`] used when only `plugin_family_rooms` /
/// `plugin_family_devices` membership queries are needed.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoFamilyRooms;

impl FamilyRoomBridge for NoFamilyRooms {
    fn rooms_by_ids(
        &self,
        _ids: Vec<RoomId>,
    ) -> BoxFuture<'_, Result<Vec<Room>, FamilyStorageError>> {
        Box::pin(async { Ok(Vec::new()) })
    }

    fn create_home_room<'a>(
        &'a self,
        _name: &'a str,
        _now: Timestamp,
    ) -> BoxFuture<'a, Result<Room, FamilyStorageError>> {
        Box::pin(async {
            Err(FamilyStorageError(
                "family room bridge not bound".to_owned(),
            ))
        })
    }

    fn conversation(
        &self,
        _room: RoomId,
        _before: Option<MessageId>,
        _limit: u64,
    ) -> BoxFuture<'_, Result<Vec<Message>, FamilyStorageError>> {
        Box::pin(async { Ok(Vec::new()) })
    }
}

/// [`FamilyRoomBridge`] backed strictly by the `opensecond-plugin-sdk` [`RoomReader`],
/// [`RoomWriter`], and [`TurnReader`] traits (zero Core `FamilyStore` dependency).
#[derive(Clone, Debug)]
pub struct SdkFamilyRoomBridge {
    room_reader: Arc<dyn RoomReader>,
    room_writer: Arc<dyn RoomWriter>,
    turn_reader: Arc<dyn TurnReader>,
}

impl SdkFamilyRoomBridge {
    /// Creates an SDK-backed room/message bridge from kernel reader/writer handles.
    #[must_use]
    pub fn new(
        room_reader: Arc<dyn RoomReader>,
        room_writer: Arc<dyn RoomWriter>,
        turn_reader: Arc<dyn TurnReader>,
    ) -> Self {
        Self {
            room_reader,
            room_writer,
            turn_reader,
        }
    }
}

impl FamilyRoomBridge for SdkFamilyRoomBridge {
    fn rooms_by_ids(
        &self,
        ids: Vec<RoomId>,
    ) -> BoxFuture<'_, Result<Vec<Room>, FamilyStorageError>> {
        Box::pin(async move {
            let mut rooms = Vec::with_capacity(ids.len());
            for id in ids {
                if let Some(summary) = self
                    .room_reader
                    .get_room(id)
                    .await
                    .map_err(|err| FamilyStorageError(err.to_string()))?
                {
                    let mut room = Room::new(summary.id, summary.name, Timestamp::UNIX_EPOCH);
                    room.parent = summary.parent;
                    room.project = summary.project;
                    room.task = summary.task;
                    if summary.archived {
                        room.archived_at = Some(Timestamp::UNIX_EPOCH);
                    }
                    rooms.push(room);
                }
            }
            rooms.sort_by_key(|room| room.id);
            Ok(rooms)
        })
    }

    fn create_home_room<'a>(
        &'a self,
        name: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<Room, FamilyStorageError>> {
        Box::pin(async move {
            let id = self
                .room_writer
                .create_bounded_room(NewPluginBoundedRoom {
                    parent_room_id: RoomId::MAIN,
                    anchor_message_id: None,
                    title: name.to_owned(),
                    assignee_agent_id: None,
                    assign_human: false,
                })
                .await
                .map_err(|err| FamilyStorageError(err.to_string()))?;
            let mut room = Room::new(id, name, now);
            room.parent = Some(RoomId::MAIN);
            Ok(room)
        })
    }

    fn conversation(
        &self,
        room: RoomId,
        before: Option<MessageId>,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<Message>, FamilyStorageError>> {
        Box::pin(async move {
            let target = usize::try_from(limit).unwrap_or(usize::MAX);
            if target == 0 {
                return Ok(Vec::new());
            }
            let fetch_limit = if before.is_some() {
                target.saturating_mul(8).max(512)
            } else {
                target.saturating_mul(2).max(120)
            };
            let raw = self
                .turn_reader
                .recent_messages(room, fetch_limit)
                .await
                .map_err(|err| FamilyStorageError(err.to_string()))?;
            let mut filtered: Vec<Message> = raw
                .into_iter()
                .filter_map(|msg| {
                    if msg.text.is_empty() {
                        return None;
                    }
                    if before.is_some_and(|cursor| msg.id >= cursor) {
                        return None;
                    }
                    let author = match msg.author.as_str() {
                        "user" | "owner" => Author::User,
                        "assistant" => Author::Assistant,
                        _ => return None,
                    };
                    Some(Message {
                        id: msg.id,
                        room: msg.room,
                        author,
                        text: msg.text,
                        created_at: msg.created_at,
                        reply_to: None,
                        author_agent_id: None,
                        author_is_guest: false,
                        client_id: None,
                        hop: 0,
                        run_id: None,
                    })
                })
                .collect();
            filtered.sort_by_key(|msg| msg.id);
            if filtered.len() > target {
                let start = filtered.len() - target;
                filtered.drain(..start);
            }
            Ok(filtered)
        })
    }
}

/// Plugin-owned [`FamilyStorage`] backed by `plugin_family_rooms` and `plugin_family_devices`
/// via [`PluginStoreHandle`], paired with a [`FamilyRoomBridge`] for Core `rooms`/`messages`.
#[derive(Clone, Debug)]
pub struct PluginFamilyStorage {
    store: PluginStoreHandle,
    rooms: Arc<dyn FamilyRoomBridge>,
}

impl PluginFamilyStorage {
    /// Creates a plugin-owned family store backed by `store` and Core room bridge `rooms`.
    #[must_use]
    pub fn new(store: PluginStoreHandle, rooms: Arc<dyn FamilyRoomBridge>) -> Self {
        Self { store, rooms }
    }

    /// Creates a plugin-owned family store for membership and device operations over `store`
    /// without a Core room/message bridge.
    #[must_use]
    pub fn from_plugin_store(store: PluginStoreHandle) -> Self {
        Self::new(store, Arc::new(NoFamilyRooms))
    }

    /// Creates a plugin-owned family store backed by `store` and SDK [`RoomReader`],
    /// [`RoomWriter`], and [`TurnReader`] handles.
    #[must_use]
    pub fn with_sdk(
        store: PluginStoreHandle,
        room_reader: Arc<dyn RoomReader>,
        room_writer: Arc<dyn RoomWriter>,
        turn_reader: Arc<dyn TurnReader>,
    ) -> Self {
        Self::new(
            store,
            Arc::new(SdkFamilyRoomBridge::new(
                room_reader,
                room_writer,
                turn_reader,
            )),
        )
    }

    /// Lists all room ids recorded for `person`, oldest (`room_id ASC`) first.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when querying `plugin_family_rooms` fails.
    pub async fn room_ids_of(&self, person: &str) -> Result<Vec<RoomId>, FamilyStorageError> {
        let rows = self
            .store
            .query(
                "SELECT room_id FROM plugin_family_rooms WHERE person = ? ORDER BY room_id ASC",
                vec![SqlParam::Text(person.to_owned())],
            )
            .await
            .map_err(|err| FamilyStorageError(err.to_string()))?;
        rows.into_iter()
            .map(|row| {
                row.get("room_id")
                    .and_then(Value::as_i64)
                    .map(RoomId::new)
                    .ok_or_else(|| {
                        FamilyStorageError(
                            "missing integer 'room_id' in plugin_family_rooms row".to_owned(),
                        )
                    })
            })
            .collect()
    }

    /// Records (or reassigns) `room` as belonging to `person` in `plugin_family_rooms`.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when writing `plugin_family_rooms` fails.
    pub async fn link_room(&self, room: RoomId, person: &str) -> Result<(), FamilyStorageError> {
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_family_rooms (room_id, person) VALUES (?, ?)",
                vec![
                    SqlParam::Integer(room.get()),
                    SqlParam::Text(person.to_owned()),
                ],
            )
            .await
            .map_err(|err| FamilyStorageError(err.to_string()))?;
        Ok(())
    }

    /// Removes `room` from `plugin_family_rooms`.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when deleting from `plugin_family_rooms` fails.
    pub async fn unlink_room(&self, room: RoomId) -> Result<(), FamilyStorageError> {
        self.store
            .execute(
                "DELETE FROM plugin_family_rooms WHERE room_id = ?",
                vec![SqlParam::Integer(room.get())],
            )
            .await
            .map_err(|err| FamilyStorageError(err.to_string()))?;
        Ok(())
    }

    /// Removes a device `token` from `plugin_family_devices`.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when deleting from `plugin_family_devices` fails.
    pub async fn unregister_device(&self, token: &str) -> Result<(), FamilyStorageError> {
        self.store
            .execute(
                "DELETE FROM plugin_family_devices WHERE token = ?",
                vec![SqlParam::Text(token.to_owned())],
            )
            .await
            .map_err(|err| FamilyStorageError(err.to_string()))?;
        Ok(())
    }
}

impl FamilyStorage for PluginFamilyStorage {
    fn rooms_of<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<Vec<Room>, FamilyStorageError>> {
        Box::pin(async move {
            let ids = self.room_ids_of(person).await?;
            if ids.is_empty() {
                return Ok(Vec::new());
            }
            self.rooms.rooms_by_ids(ids).await
        })
    }

    fn home_room<'a>(
        &'a self,
        person: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<Room, FamilyStorageError>> {
        Box::pin(async move {
            if let Some(home) = self.rooms_of(person).await?.into_iter().next() {
                return Ok(home);
            }
            let room = self.rooms.create_home_room(HOME_ROOM, now).await?;
            self.link_room(room.id, person).await?;
            Ok(room)
        })
    }

    fn conversation(
        &self,
        room: RoomId,
        before: Option<MessageId>,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<Message>, FamilyStorageError>> {
        self.rooms.conversation(room, before, limit)
    }

    fn person_of(&self, room: RoomId) -> BoxFuture<'_, Result<Option<String>, FamilyStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT person FROM plugin_family_rooms WHERE room_id = ? LIMIT 1",
                    vec![SqlParam::Integer(room.get())],
                )
                .await
                .map_err(|err| FamilyStorageError(err.to_string()))?;
            let Some(row) = rows.first() else {
                return Ok(None);
            };
            let person = row.get("person").and_then(Value::as_str).ok_or_else(|| {
                FamilyStorageError("missing text 'person' in plugin_family_rooms row".to_owned())
            })?;
            Ok(Some(person.to_owned()))
        })
    }

    fn register_device<'a>(
        &'a self,
        token: &'a ApnsToken,
        env: ApnsEnv,
        person: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<(), FamilyStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "INSERT OR REPLACE INTO plugin_family_devices \
                     (token, env, person, registered_at) VALUES (?, ?, ?, ?)",
                    vec![
                        SqlParam::Text(token.as_str().to_owned()),
                        SqlParam::Text(env.as_str().to_owned()),
                        SqlParam::Text(person.to_owned()),
                        SqlParam::Integer(now.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| FamilyStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn devices_of<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<Vec<(String, String)>, FamilyStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT token, env FROM plugin_family_devices \
                     WHERE person = ? ORDER BY registered_at ASC, token ASC",
                    vec![SqlParam::Text(person.to_owned())],
                )
                .await
                .map_err(|err| FamilyStorageError(err.to_string()))?;
            rows.into_iter()
                .map(|row| {
                    let token = row
                        .get("token")
                        .and_then(Value::as_str)
                        .ok_or_else(|| {
                            FamilyStorageError(
                                "missing text 'token' in plugin_family_devices row".to_owned(),
                            )
                        })?
                        .to_owned();
                    let env = row
                        .get("env")
                        .and_then(Value::as_str)
                        .ok_or_else(|| {
                            FamilyStorageError(
                                "missing text 'env' in plugin_family_devices row".to_owned(),
                            )
                        })?
                        .to_owned();
                    Ok((token, env))
                })
                .collect()
        })
    }

    fn all_room_ids(&self) -> BoxFuture<'_, Result<BTreeSet<RoomId>, FamilyStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT room_id FROM plugin_family_rooms ORDER BY room_id ASC",
                    Vec::new(),
                )
                .await
                .map_err(|err| FamilyStorageError(err.to_string()))?;
            rows.into_iter()
                .map(|row| {
                    row.get("room_id")
                        .and_then(Value::as_i64)
                        .map(RoomId::new)
                        .ok_or_else(|| {
                            FamilyStorageError(
                                "missing integer 'room_id' in plugin_family_rooms row".to_owned(),
                            )
                        })
                })
                .collect()
        })
    }
}

/// Narrow port isolating `plugins/family` from sibling theme plugin crates.
pub trait FamilyThemePort: fmt::Debug + Send + Sync {
    /// Returns `person`'s current [`ThemeChoice`].
    fn choice<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<ThemeChoice, FamilyThemeError>>;

    /// Returns `person`'s full [`ThemePage`].
    fn page<'a>(&'a self, person: &'a str) -> BoxFuture<'a, Result<ThemePage, FamilyThemeError>>;

    /// Applies `change` to `person`'s theme (or previews it without saving) and returns the page.
    fn change<'a>(
        &'a self,
        person: &'a str,
        change: &'a Value,
        preview: bool,
    ) -> BoxFuture<'a, Result<ThemePage, FamilyThemeError>>;
}

/// Narrow host bridge providing presence, live SSE streams, room messaging, and read receipts.
pub trait FamilyHostBridge: fmt::Debug + Send + Sync {
    /// Marks `room` as actively viewed (suppressing push alerts for replies).
    fn presence_looking(&self, room: RoomId);

    /// Returns the current live snapshot for `room`, if working.
    fn live_now(&self, room: RoomId) -> Option<Live>;

    /// Subscribes to live SSE events for `room`.
    fn live_stream(
        &self,
        room: RoomId,
    ) -> Pin<Box<dyn Stream<Item = Result<Event, Infallible>> + Send>>;

    /// Posts `text` into `room` and returns the message (or queued) identifier.
    fn talk(
        &self,
        room: RoomId,
        text: String,
    ) -> BoxFuture<'_, Result<ApiMessageId, FamilyTalkError>>;

    /// Marks `room` as read.
    fn seen(&self, room: RoomId) -> BoxFuture<'_, Result<(), FamilyStorageError>>;
}

/// Default no-op theme port returning default theme values until bound by the kernel host.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoFamilyTheme;

impl FamilyThemePort for NoFamilyTheme {
    fn choice<'a>(
        &'a self,
        _person: &'a str,
    ) -> BoxFuture<'a, Result<ThemeChoice, FamilyThemeError>> {
        Box::pin(async { Ok(ThemeChoice::default()) })
    }

    fn page<'a>(&'a self, _person: &'a str) -> BoxFuture<'a, Result<ThemePage, FamilyThemeError>> {
        Box::pin(async {
            Err(FamilyThemeError::Storage(
                "family theme port not bound".to_owned(),
            ))
        })
    }

    fn change<'a>(
        &'a self,
        _person: &'a str,
        _change: &'a Value,
        _preview: bool,
    ) -> BoxFuture<'a, Result<ThemePage, FamilyThemeError>> {
        Box::pin(async {
            Err(FamilyThemeError::Storage(
                "family theme port not bound".to_owned(),
            ))
        })
    }
}

/// Default host bridge returning empty state and rejecting writes until bound.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoFamilyHost;

impl FamilyHostBridge for NoFamilyHost {
    fn presence_looking(&self, _room: RoomId) {}

    fn live_now(&self, _room: RoomId) -> Option<Live> {
        None
    }

    fn live_stream(
        &self,
        _room: RoomId,
    ) -> Pin<Box<dyn Stream<Item = Result<Event, Infallible>> + Send>> {
        Box::pin(futures_util::stream::empty())
    }

    fn talk(
        &self,
        _room: RoomId,
        _text: String,
    ) -> BoxFuture<'_, Result<ApiMessageId, FamilyTalkError>> {
        Box::pin(async { Err(FamilyTalkError::Failed("family host not bound".to_owned())) })
    }

    fn seen(&self, _room: RoomId) -> BoxFuture<'_, Result<(), FamilyStorageError>> {
        Box::pin(async { Ok(()) })
    }
}

/// In-memory [`FamilyStorage`] implementation for standalone unit tests.
#[derive(Debug, Default)]
pub struct MemoryFamilyStorage {
    state: Mutex<MemoryState>,
}

#[derive(Debug, Default)]
struct MemoryState {
    next_room_id: i64,
    rooms: BTreeMap<String, Vec<Room>>,
    owners: BTreeMap<RoomId, String>,
    devices: BTreeMap<String, Vec<(String, String)>>,
}

impl MemoryFamilyStorage {
    /// Creates an empty in-memory family store.
    #[must_use]
    pub fn new() -> Self {
        Self {
            state: Mutex::new(MemoryState {
                next_room_id: 10,
                ..MemoryState::default()
            }),
        }
    }
}

impl FamilyStorage for MemoryFamilyStorage {
    fn rooms_of<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<Vec<Room>, FamilyStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .rooms
                .get(person)
                .cloned()
                .unwrap_or_default())
        })
    }

    fn home_room<'a>(
        &'a self,
        person: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<Room, FamilyStorageError>> {
        Box::pin(async move {
            let mut guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            if let Some(existing) = guard
                .rooms
                .get(person)
                .and_then(|list| list.first())
                .cloned()
            {
                return Ok(existing);
            }
            let id = RoomId::new(guard.next_room_id);
            guard.next_room_id += 1;
            let room = Room::new(id, "Home", now);
            guard
                .rooms
                .entry(person.to_owned())
                .or_default()
                .push(room.clone());
            guard.owners.insert(id, person.to_owned());
            Ok(room)
        })
    }

    fn conversation(
        &self,
        _room: RoomId,
        _before: Option<MessageId>,
        _limit: u64,
    ) -> BoxFuture<'_, Result<Vec<Message>, FamilyStorageError>> {
        Box::pin(async { Ok(Vec::new()) })
    }

    fn person_of(&self, room: RoomId) -> BoxFuture<'_, Result<Option<String>, FamilyStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .owners
                .get(&room)
                .cloned())
        })
    }

    fn register_device<'a>(
        &'a self,
        token: &'a ApnsToken,
        env: ApnsEnv,
        person: &'a str,
        _now: Timestamp,
    ) -> BoxFuture<'a, Result<(), FamilyStorageError>> {
        Box::pin(async move {
            let mut guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            guard
                .devices
                .entry(person.to_owned())
                .or_default()
                .push((token.as_str().to_owned(), env.as_str().to_owned()));
            Ok(())
        })
    }

    fn devices_of<'a>(
        &'a self,
        person: &'a str,
    ) -> BoxFuture<'a, Result<Vec<(String, String)>, FamilyStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .devices
                .get(person)
                .cloned()
                .unwrap_or_default())
        })
    }

    fn all_room_ids(&self) -> BoxFuture<'_, Result<BTreeSet<RoomId>, FamilyStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .owners
                .keys()
                .copied()
                .collect())
        })
    }
}

/// Plugin-isolated SQLite audit store backed by `plugin_family_audit`.
#[derive(Clone, Debug)]
pub(crate) struct FamilyAuditStore {
    store: PluginStoreHandle,
}

impl FamilyAuditStore {
    pub(crate) fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    pub(crate) async fn record(
        &self,
        event_id: String,
        person: String,
        action: &str,
        room_id: Option<i64>,
        created_at_secs: i64,
    ) -> Result<(), PluginError> {
        let room_param = room_id.map_or(SqlParam::Null, SqlParam::Integer);
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_family_audit \
                 (event_id, person, action, room_id, created_at_secs) \
                 VALUES (?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(event_id),
                    SqlParam::Text(person),
                    SqlParam::Text(action.to_owned()),
                    room_param,
                    SqlParam::Integer(created_at_secs),
                ],
            )
            .await?;
        self.prune().await
    }

    async fn prune(&self) -> Result<(), PluginError> {
        let offset = i64::try_from(MAX_AUDIT_KEPT).unwrap_or(200);
        let stale = self
            .store
            .query(
                "SELECT event_id FROM plugin_family_audit \
                 ORDER BY created_at_secs DESC, event_id DESC \
                 LIMIT 50 OFFSET ?",
                vec![SqlParam::Integer(offset)],
            )
            .await?;
        for row in stale {
            if let Some(id) = row.get("event_id").and_then(Value::as_str) {
                let _ = self
                    .store
                    .execute(
                        "DELETE FROM plugin_family_audit WHERE event_id = ?",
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
                "SELECT COUNT(*) AS cnt FROM plugin_family_audit",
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
