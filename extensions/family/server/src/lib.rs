//! Built-in Family Rooms microkernel plugin (`opensecond-plugin-family`).
//!
//! Owns the household directory client, shared-home member room gating, room reminders port,
//! `/family/*` routes (currently answering `501` while `FAMILY_ROOMS` is off), and bounded
//! audit telemetry in `plugin_family_audit`.

pub mod directory;
pub mod host;
pub mod service;

mod routes;

use std::any::Any;
use std::borrow::Cow;
use std::collections::BTreeSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_core::{Clock, RoomId};
use opensecond_plugin_sdk::{
    Capability, HookKind, KernelEventPublisher, MigrationMeta, OpenSecondPlugin, PluginContext,
    PluginError, PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind,
    PluginStoreHandle, UiSlotDecl,
};

use crate::host::FamilyAuditStore;

pub use crate::directory::{FamilyDirectory, HttpFamilyDirectory, NoFamily, family_member, is_key};
pub use crate::host::{
    FamilyHostBridge, FamilyRoomBridge, FamilyStorage, FamilyStorageError, FamilyTalkError,
    FamilyThemeError, FamilyThemePort, HOME_ROOM, MemoryFamilyStorage, NoFamilyHost, NoFamilyRooms,
    NoFamilyTheme, PluginFamilyStorage, SdkFamilyRoomBridge,
};
pub use crate::service::{
    FAMILY_ROOMS, FamilyError, FamilyService, NOT_AVAILABLE, NoReminders, Reminder, RoomReminders,
};

/// Canonical plugin identifier for Family Rooms.
pub const FAMILY_PLUGIN_ID: &str = "family";

const FAMILY_CAPABILITIES: &[Capability] = &[
    Capability::RegisterRoutes,
    Capability::EmitEvents,
    Capability::PluginStorage,
];

const FAMILY_HOOKS: &[HookKind] = &[];

const FAMILY_MIGRATIONS: &[MigrationMeta] = &[
    MigrationMeta {
        version: 1,
        name: Cow::Borrowed("family_tables"),
    },
    MigrationMeta {
        version: 2,
        name: Cow::Borrowed("family_storage"),
    },
];

const FAMILY_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SettingsPanel,
    slot_id: Cow::Borrowed("family-rooms"),
    title: Cow::Borrowed("Family Rooms"),
    description: Some(Cow::Borrowed(
        "Shared-home member directory, room reminders, and family endpoints.",
    )),
    route: Some(Cow::Borrowed("/family")),
    priority: 50,
}];

/// Static microkernel manifest declared by [`FamilyPlugin`].
pub const FAMILY_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(FAMILY_PLUGIN_ID),
    name: Cow::Borrowed("Family Rooms"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Household member directory verification, shared-home room gating, reminders, and \
         family endpoints.",
    ),
    capabilities: Cow::Borrowed(FAMILY_CAPABILITIES),
    hooks: Cow::Borrowed(FAMILY_HOOKS),
    migrations: Cow::Borrowed(FAMILY_MIGRATIONS),
    ui_slots: Cow::Borrowed(FAMILY_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_family_tables.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_family_storage.sql");

#[derive(Debug, Default)]
struct FamilyPluginInner {
    initialized: AtomicBool,
    plugin_store: OnceLock<PluginStoreHandle>,
    service: OnceLock<FamilyService>,
    host: OnceLock<Arc<dyn FamilyHostBridge>>,
    telemetry: OnceLock<(FamilyAuditStore, Option<KernelEventPublisher>)>,
}

/// Shared handle passed into `/family/*` routes; supports binding before or after `init`.
#[derive(Clone, Debug, Default)]
pub(crate) struct FamilyPluginState {
    inner: Arc<FamilyPluginInner>,
}

impl FamilyPluginState {
    pub(crate) fn service(&self) -> Option<FamilyService> {
        self.inner.service.get().cloned()
    }

    pub(crate) fn service_ref(&self) -> Option<&FamilyService> {
        self.inner.service.get()
    }

    pub(crate) fn host(&self) -> Option<Arc<dyn FamilyHostBridge>> {
        self.inner.host.get().cloned()
    }

    fn bind_service(&self, service: FamilyService) {
        if let Some((store, events)) = self.inner.telemetry.get() {
            service.attach_telemetry(store.clone(), events.clone());
        }
        drop(self.inner.service.set(service));
    }

    fn bind_host(&self, host: Arc<dyn FamilyHostBridge>) {
        drop(self.inner.host.set(host));
    }

    fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.inner.plugin_store.get().cloned()
    }

    fn init(&self, ctx: &PluginContext) {
        if let Ok(store) = ctx.plugin_store() {
            drop(self.inner.plugin_store.set(store.clone()));
            let telemetry_store = FamilyAuditStore::new(store.clone());
            let events = ctx.event_publisher().ok().cloned();
            if let Some(service) = self.inner.service.get() {
                service.attach_telemetry(telemetry_store.clone(), events.clone());
            }
            drop(self.inner.telemetry.set((telemetry_store, events)));
        }
        self.inner.initialized.store(true, Ordering::Release);
    }

    fn health(&self) -> PluginHealth {
        if self.inner.initialized.load(Ordering::Acquire) {
            PluginHealth::healthy()
        } else {
            PluginHealth::degraded("family plugin not initialized")
        }
    }
}

/// Built-in Family Rooms microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct FamilyPlugin {
    state: FamilyPluginState,
}

impl FamilyPlugin {
    /// Creates an uninitialized family plugin instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the host-adapted [`FamilyService`] used by `/family/*`.
    pub fn bind_service(&self, service: FamilyService) {
        self.state.bind_service(service);
    }

    /// Binds the host bridge providing presence, live SSE, talk, and read receipts.
    pub fn bind_host(&self, host: Arc<dyn FamilyHostBridge>) {
        self.state.bind_host(host);
    }

    /// Returns the bound [`FamilyService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&FamilyService> {
        self.state.service_ref()
    }

    /// Returns the plugin-scoped [`PluginStoreHandle`] captured during [`OpenSecondPlugin::init`].
    #[must_use]
    pub fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.state.plugin_store()
    }

    /// Constructs and binds a [`FamilyService`] backed by [`PluginFamilyStorage`] once
    /// [`OpenSecondPlugin::init`] has supplied a [`PluginStoreHandle`].
    #[must_use]
    pub fn build_service(
        &self,
        rooms: Arc<dyn FamilyRoomBridge>,
        clock: Arc<dyn Clock>,
        directory: Arc<dyn FamilyDirectory>,
        reminders: Arc<dyn RoomReminders>,
        theme: Arc<dyn FamilyThemePort>,
    ) -> Option<FamilyService> {
        let store = self.state.plugin_store()?;
        let service = FamilyService::new(
            Arc::new(PluginFamilyStorage::new(store, rooms)),
            clock,
            directory,
            reminders,
            theme,
        );
        self.state.bind_service(service.clone());
        Some(service)
    }

    /// Returns the family member owning `room`, backed by `plugin_family_rooms` (or the bound
    /// [`FamilyService`] store). Returns `Ok(None)` when the plugin is uninitialized.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when querying `plugin_family_rooms` fails.
    pub async fn person_of(&self, room: RoomId) -> Result<Option<String>, FamilyStorageError> {
        if let Some(store) = self.state.plugin_store() {
            return PluginFamilyStorage::from_plugin_store(store)
                .person_of(room)
                .await;
        }
        if let Some(service) = self.state.service() {
            return service.store().person_of(room).await;
        }
        Ok(None)
    }

    /// Returns every room id belonging to a family member from `plugin_family_rooms` (or the
    /// bound [`FamilyService`] store). Returns an empty set when the plugin is uninitialized.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when querying `plugin_family_rooms` fails.
    pub async fn all_room_ids(&self) -> Result<BTreeSet<RoomId>, FamilyStorageError> {
        if let Some(store) = self.state.plugin_store() {
            return PluginFamilyStorage::from_plugin_store(store)
                .all_room_ids()
                .await;
        }
        if let Some(service) = self.state.service() {
            return service.store().all_room_ids().await;
        }
        Ok(BTreeSet::new())
    }

    /// Returns `(token, env)` push device pairs registered for `person` from
    /// `plugin_family_devices` (or the bound [`FamilyService`] store). Returns an empty list
    /// when the plugin is uninitialized.
    ///
    /// # Errors
    ///
    /// [`FamilyStorageError`] when querying `plugin_family_devices` fails.
    pub async fn devices_for(
        &self,
        person: &str,
    ) -> Result<Vec<(String, String)>, FamilyStorageError> {
        if let Some(store) = self.state.plugin_store() {
            return PluginFamilyStorage::from_plugin_store(store)
                .devices_of(person)
                .await;
        }
        if let Some(service) = self.state.service() {
            return service.store().devices_of(person).await;
        }
        Ok(Vec::new())
    }
}

impl OpenSecondPlugin for FamilyPlugin {
    fn manifest(&self) -> &PluginManifest {
        &FAMILY_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![
            PluginMigration::named(1, "family_tables", MIGRATION_0001),
            PluginMigration::named(2, "family_storage", MIGRATION_0002),
        ]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            self.state.init(ctx);
            Ok(())
        })
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
    }

    fn route_prefix(&self) -> Option<&'static str> {
        Some("/family")
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        Box::pin(async move { self.state.health() })
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Mutex, PoisonError};

    use jiff::tz::TimeZone;
    use jiff::{SignedDuration, Timestamp};
    use opensecond_core::ManualClock;
    use opensecond_core::message::Message;
    use opensecond_core::push::{ApnsEnv, ApnsToken};
    use opensecond_core::room::Room;
    use opensecond_core::{MessageId, RoomId};
    use opensecond_plugin_sdk::{
        PluginHealthStatus, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
        is_valid_plugin_id,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::Value;

    use super::*;

    #[derive(Debug)]
    struct SqliteFamilyTestStore {
        conn: DatabaseConnection,
    }

    impl SqliteFamilyTestStore {
        async fn open() -> Self {
            let mut opts = ConnectOptions::new("sqlite::memory:");
            opts.max_connections(1);
            let conn = Database::connect(opts).await.unwrap();
            let store = Self { conn };
            store.apply_script(MIGRATION_0001).await;
            store.apply_script(MIGRATION_0002).await;
            store
        }

        async fn apply_script(&self, script: &str) {
            for raw in script.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                assert_valid_family_sql(trimmed);
                let stmt =
                    Statement::from_string(self.conn.get_database_backend(), trimmed.to_owned());
                self.conn.execute_raw(stmt).await.unwrap();
            }
        }
    }

    fn assert_valid_family_sql(sql: &str) {
        let upper = sql.to_ascii_uppercase();
        for forbidden in ["ON CONFLICT", "PRAGMA", "ATTACH", "DETACH", "REFERENCES"] {
            assert!(
                !upper.contains(forbidden),
                "forbidden SQL construct '{forbidden}' in: {sql}"
            );
        }
        let tokens: Vec<&str> = sql
            .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
            .filter(|t| !t.is_empty())
            .collect();
        for (i, token) in tokens.iter().enumerate() {
            let word = token.to_ascii_uppercase();
            let target = match word.as_str() {
                "FROM" | "JOIN" | "INTO" => tokens.get(i + 1).copied(),
                "UPDATE" if i == 0 => tokens.get(i + 1).copied(),
                _ => None,
            };
            if let Some(table) = target {
                assert!(
                    table.starts_with("plugin_family_"),
                    "table '{table}' missing 'plugin_family_' prefix in: {sql}"
                );
            }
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

    fn decode_row(row: &sea_orm::QueryResult) -> SqlRow {
        let sqlite_row = row.try_as_sqlite_row().unwrap();
        let mut map = BTreeMap::new();
        for (idx, col) in sqlite_row.columns().iter().enumerate() {
            let raw = sqlite_row.try_get_raw(idx).unwrap();
            let val = if raw.is_null() {
                Value::Null
            } else {
                match raw.type_info().name() {
                    "INTEGER" | "BOOLEAN" => {
                        let v: i64 = sqlite_row.try_get(idx).unwrap();
                        Value::from(v)
                    }
                    "REAL" => {
                        let v: f64 = sqlite_row.try_get(idx).unwrap();
                        serde_json::Number::from_f64(v).map_or(Value::Null, Value::Number)
                    }
                    "BLOB" => {
                        let bytes: Vec<u8> = sqlite_row.try_get(idx).unwrap();
                        Value::from(bytes)
                    }
                    _ => {
                        let s: String = sqlite_row.try_get(idx).unwrap();
                        Value::String(s)
                    }
                }
            };
            map.insert(col.name().to_owned(), val);
        }
        map
    }

    impl PluginStorageBackend for SqliteFamilyTestStore {
        fn plugin_id(&self) -> &str {
            FAMILY_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_family_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                assert_valid_family_sql(sql);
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
                assert_valid_family_sql(sql);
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
                Ok(rows.iter().map(decode_row).collect())
            })
        }

        fn get_setting<'a>(
            &'a self,
            _key: &'a str,
        ) -> BoxFuture<'a, Result<Option<Value>, PluginError>> {
            Box::pin(async { Ok(None) })
        }

        fn set_setting<'a>(
            &'a self,
            _key: &'a str,
            _value: Value,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            Box::pin(async { Ok(()) })
        }

        fn delete_setting<'a>(&'a self, _key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
            Box::pin(async { Ok(()) })
        }
    }

    #[derive(Debug)]
    struct StubRoomBridge {
        next_id: Mutex<i64>,
        rooms: Mutex<BTreeMap<RoomId, Room>>,
    }

    impl StubRoomBridge {
        fn new() -> Self {
            Self {
                next_id: Mutex::new(100),
                rooms: Mutex::new(BTreeMap::new()),
            }
        }
    }

    impl FamilyRoomBridge for StubRoomBridge {
        fn rooms_by_ids(
            &self,
            ids: Vec<RoomId>,
        ) -> BoxFuture<'_, Result<Vec<Room>, FamilyStorageError>> {
            Box::pin(async move {
                let guard = self.rooms.lock().unwrap_or_else(PoisonError::into_inner);
                let mut out: Vec<Room> = ids
                    .into_iter()
                    .filter_map(|id| guard.get(&id).cloned())
                    .collect();
                out.sort_by_key(|room| room.id);
                Ok(out)
            })
        }

        fn create_home_room<'a>(
            &'a self,
            name: &'a str,
            now: Timestamp,
        ) -> BoxFuture<'a, Result<Room, FamilyStorageError>> {
            Box::pin(async move {
                let id = {
                    let mut next = self.next_id.lock().unwrap_or_else(PoisonError::into_inner);
                    let id = RoomId::new(*next);
                    *next += 1;
                    id
                };
                let mut room = Room::new(id, name, now);
                room.parent = Some(RoomId::MAIN);
                self.rooms
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .insert(id, room.clone());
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
    }

    #[test]
    fn manifest_and_migrations_follow_microkernel_rules() {
        let plugin = FamilyPlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, FAMILY_PLUGIN_ID);
        assert_eq!(plugin.route_prefix(), Some("/family"));
        assert!(manifest.default_enabled);
        assert_eq!(plugin.migrations().len(), 2);
        assert!(MIGRATION_0001.contains("plugin_family_audit"));
        assert!(!MIGRATION_0001.contains("ON CONFLICT"));
        assert!(MIGRATION_0002.contains("plugin_family_rooms"));
        assert!(MIGRATION_0002.contains("plugin_family_devices"));
        assert!(!MIGRATION_0002.contains("ON CONFLICT"));
        assert!(!plugin.register_routes(PluginRouter::new()).is_empty());
    }

    #[tokio::test]
    async fn init_and_audit_store_transition_health_to_healthy() {
        let plugin = FamilyPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);
        // Uninitialized read helpers safely return None / empty.
        assert_eq!(plugin.person_of(RoomId::new(10)).await.unwrap(), None);
        assert!(plugin.all_room_ids().await.unwrap().is_empty());
        assert_eq!(
            plugin.devices_for("sam").await.unwrap(),
            Vec::<(String, String)>::new()
        );

        let store = Arc::new(SqliteFamilyTestStore::open().await);
        let ctx = PluginContext::builder(FAMILY_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(
                "2026-10-21T10:00:00Z".parse().unwrap(),
            )))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();
        plugin.init(&ctx).await.unwrap();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);

        let audit = FamilyAuditStore::new(ctx.plugin_store().unwrap().clone());
        audit
            .record("evt-1".to_owned(), "sam".to_owned(), "room_denied", None, 1)
            .await
            .unwrap();
        assert_eq!(audit.count().await.unwrap(), 1);
    }

    #[tokio::test]
    async fn plugin_family_storage_and_plugin_helpers_crud_rooms_and_devices() {
        let backend = Arc::new(SqliteFamilyTestStore::open().await);
        let handle = PluginStoreHandle::new(backend);
        let rooms_bridge = Arc::new(StubRoomBridge::new());
        let storage = PluginFamilyStorage::new(handle.clone(), rooms_bridge);

        let t0: Timestamp = "2026-10-21T10:00:00Z".parse().unwrap();
        let t1 = t0 + SignedDuration::from_secs(60);

        // home_room creates once and is idempotent on repeat calls.
        let sam_home = storage.home_room("sam", t0).await.unwrap();
        assert_eq!(sam_home.name, HOME_ROOM);
        assert_eq!(storage.home_room("sam", t1).await.unwrap(), sam_home);
        assert_eq!(
            storage.rooms_of("sam").await.unwrap(),
            vec![sam_home.clone()]
        );
        assert_eq!(
            storage.person_of(sam_home.id).await.unwrap().as_deref(),
            Some("sam")
        );

        // Additional room linking, listing, all_room_ids, and unlinking.
        let alex_room = RoomId::new(250);
        storage.link_room(alex_room, "alex").await.unwrap();
        let all = storage.all_room_ids().await.unwrap();
        assert_eq!(all, BTreeSet::from([sam_home.id, alex_room]));
        assert_eq!(storage.room_ids_of("alex").await.unwrap(), vec![alex_room]);

        // Device registration, ordering by registered_at ASC, upsert on token conflict, delete.
        let tok_a = ApnsToken::parse(&"aa".repeat(32)).unwrap();
        let tok_b = ApnsToken::parse(&"bb".repeat(32)).unwrap();
        storage
            .register_device(&tok_b, ApnsEnv::Sandbox, "sam", t1)
            .await
            .unwrap();
        storage
            .register_device(&tok_a, ApnsEnv::Production, "sam", t0)
            .await
            .unwrap();
        assert_eq!(
            storage.devices_of("sam").await.unwrap(),
            vec![
                (tok_a.as_str().to_owned(), "production".to_owned()),
                (tok_b.as_str().to_owned(), "sandbox".to_owned()),
            ]
        );

        // Re-registering tok_a reassigns it to alex with updated env & timestamp.
        let t2 = t1 + SignedDuration::from_secs(60);
        storage
            .register_device(&tok_a, ApnsEnv::Sandbox, "alex", t2)
            .await
            .unwrap();
        assert_eq!(
            storage.devices_of("sam").await.unwrap(),
            vec![(tok_b.as_str().to_owned(), "sandbox".to_owned())]
        );
        assert_eq!(
            storage.devices_of("alex").await.unwrap(),
            vec![(tok_a.as_str().to_owned(), "sandbox".to_owned())]
        );

        // FamilyPlugin read helpers query the same plugin_family_rooms / plugin_family_devices tables.
        let plugin = FamilyPlugin::new();
        let ctx = PluginContext::builder(FAMILY_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(t0)))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(handle)
            .build();
        plugin.init(&ctx).await.unwrap();

        assert_eq!(
            plugin.person_of(sam_home.id).await.unwrap().as_deref(),
            Some("sam")
        );
        assert_eq!(
            plugin.person_of(alex_room).await.unwrap().as_deref(),
            Some("alex")
        );
        assert_eq!(plugin.person_of(RoomId::MAIN).await.unwrap(), None);
        assert_eq!(
            plugin.all_room_ids().await.unwrap(),
            BTreeSet::from([sam_home.id, alex_room])
        );
        assert_eq!(
            plugin.devices_for("alex").await.unwrap(),
            vec![(tok_a.as_str().to_owned(), "sandbox".to_owned())]
        );

        // Unlink and unregister cleanly remove rows.
        storage.unlink_room(alex_room).await.unwrap();
        storage.unregister_device(tok_a.as_str()).await.unwrap();
        assert_eq!(plugin.person_of(alex_room).await.unwrap(), None);
        assert_eq!(
            plugin.all_room_ids().await.unwrap(),
            BTreeSet::from([sam_home.id])
        );
        assert_eq!(
            plugin.devices_for("alex").await.unwrap(),
            Vec::<(String, String)>::new()
        );
    }
}
