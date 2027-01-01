//! Built-in Routines & Quiet Hours microkernel plugin (`opensecond-plugin-routines`).
//!
//! Owns daily/weekly routines, quiet-hours policy, schedule-source item projection, the
//! `set_routines` MCP tool, and bounded run telemetry in `plugin_routines_runs`.

pub mod schedule;
pub mod service;
pub mod storage;

mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    Capability, HookKind, KernelEventPublisher, MigrationMeta, OpenSecondPlugin, PluginContext,
    PluginError, PluginHealth, PluginManifest, PluginMigration, PluginSlotKind, PluginStoreHandle,
    PluginToolRegistrar, UiSlotDecl,
};

use crate::storage::RoutinesTelemetryStore;

pub use crate::schedule::{AssistantSchedule, OpenTaskRef, ScheduleSourcesData, ScheduledCheckin};
pub use crate::service::{QUIET_KEY, Quiet, ROUTINES_KEY, Routine, RoutineService};
pub use crate::storage::{
    MemoryRoutineStorage, NoRoutineControl, NoRoutineRooms, PluginRoutineStorage,
    PluginStoreRoutineEvents, RoutineControlBridge, RoutineEventBridge, RoutineRoomsReader,
    RoutineSignalSink, RoutineStorage, RoutineStorageError,
};

/// Canonical plugin identifier for Routines & Quiet Hours.
pub const ROUTINES_PLUGIN_ID: &str = "routines";

const ROUTINES_CAPABILITIES: &[Capability] = &[
    Capability::RegisterTools,
    Capability::EmitEvents,
    Capability::PluginStorage,
];

const ROUTINES_HOOKS: &[HookKind] = &[];

const ROUTINES_MIGRATIONS: &[MigrationMeta] = &[
    MigrationMeta {
        version: 1,
        name: Cow::Borrowed("routines_tables"),
    },
    MigrationMeta {
        version: 2,
        name: Cow::Borrowed("routines_storage"),
    },
];

const ROUTINES_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SettingsPanel,
    slot_id: Cow::Borrowed("routines-settings"),
    title: Cow::Borrowed("Routines & Quiet Hours"),
    description: Some(Cow::Borrowed(
        "Daily and weekly routines, quiet-hours policy, and standing wake controls.",
    )),
    route: None,
    priority: 35,
}];

/// Static microkernel manifest declared by [`RoutinesPlugin`].
pub const ROUTINES_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(ROUTINES_PLUGIN_ID),
    name: Cow::Borrowed("Routines & Quiet Hours"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Daily and weekly routine schedules, quiet-hours policy, schedule projection, and \
         bounded run telemetry.",
    ),
    capabilities: Cow::Borrowed(ROUTINES_CAPABILITIES),
    hooks: Cow::Borrowed(ROUTINES_HOOKS),
    migrations: Cow::Borrowed(ROUTINES_MIGRATIONS),
    ui_slots: Cow::Borrowed(ROUTINES_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_routines_tables.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_routines_storage.sql");

#[derive(Debug, Default)]
struct RoutinesPluginInner {
    initialized: AtomicBool,
    plugin_store: OnceLock<PluginStoreHandle>,
    service: OnceLock<RoutineService>,
    control: OnceLock<Arc<dyn RoutineControlBridge>>,
    telemetry: OnceLock<(RoutinesTelemetryStore, Option<KernelEventPublisher>)>,
}

/// Shared handle passed into the `set_routines` tool; supports binding before or after `init`.
#[derive(Clone, Debug, Default)]
pub(crate) struct RoutinesPluginState {
    inner: Arc<RoutinesPluginInner>,
}

impl RoutinesPluginState {
    pub(crate) fn service(&self) -> Option<RoutineService> {
        self.inner.service.get().cloned()
    }

    pub(crate) fn service_ref(&self) -> Option<&RoutineService> {
        self.inner.service.get()
    }

    pub(crate) fn control(&self) -> Option<Arc<dyn RoutineControlBridge>> {
        self.inner.control.get().cloned()
    }

    pub(crate) fn bind_service(&self, service: RoutineService) {
        if let Some((store, events)) = self.inner.telemetry.get() {
            service.attach_telemetry(store.clone(), events.clone());
        }
        drop(self.inner.service.set(service));
    }

    pub(crate) fn bind_control(&self, control: Arc<dyn RoutineControlBridge>) {
        drop(self.inner.control.set(control));
    }

    fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.inner.plugin_store.get().cloned()
    }

    fn init(&self, ctx: &PluginContext) {
        if let Ok(store) = ctx.plugin_store() {
            drop(self.inner.plugin_store.set(store.clone()));
            let telemetry_store = RoutinesTelemetryStore::new(store.clone());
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
            PluginHealth::degraded("routines plugin not initialized")
        }
    }
}

/// Built-in Routines & Quiet Hours microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct RoutinesPlugin {
    state: RoutinesPluginState,
}

impl RoutinesPlugin {
    /// Creates an uninitialized routines plugin instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the host-adapted [`RoutineService`] used by `set_routines`.
    pub fn bind_service(&self, service: RoutineService) {
        self.state.bind_service(service);
    }

    /// Binds the control bridge used by `set_routines` to toggle standing wakes and log activity.
    pub fn bind_control(&self, control: Arc<dyn RoutineControlBridge>) {
        self.state.bind_control(control);
    }

    /// Returns the bound [`RoutineService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&RoutineService> {
        self.state.service_ref()
    }

    /// Returns the plugin-scoped [`PluginStoreHandle`] captured during [`OpenSecondPlugin::init`].
    #[must_use]
    pub fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.state.plugin_store()
    }
}

impl OpenSecondPlugin for RoutinesPlugin {
    fn manifest(&self) -> &PluginManifest {
        &ROUTINES_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![
            PluginMigration::named(1, "routines_tables", MIGRATION_0001),
            PluginMigration::named(2, "routines_storage", MIGRATION_0002),
        ]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            self.state.init(ctx);
            Ok(())
        })
    }

    fn register_tools(&self, registry: &mut PluginToolRegistrar<'_>) -> Result<(), PluginError> {
        tools::register(registry, &self.state)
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

    use jiff::tz::TimeZone;
    use opensecond_core::ManualClock;
    use opensecond_plugin_sdk::{
        OutageReader, PluginHealthStatus, PluginStorageBackend, PluginStoreHandle, SkippedSource,
        SqlParam, SqlRow, is_valid_plugin_id,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::Value;

    use super::*;

    #[derive(Debug)]
    struct SqliteRoutinesTestStore {
        conn: DatabaseConnection,
    }

    impl SqliteRoutinesTestStore {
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
                assert_valid_routines_sql(trimmed);
                let stmt =
                    Statement::from_string(self.conn.get_database_backend(), trimmed.to_owned());
                self.conn.execute_raw(stmt).await.unwrap();
            }
        }
    }

    fn assert_valid_routines_sql(sql: &str) {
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
                    table.starts_with("plugin_routines_"),
                    "table '{table}' missing 'plugin_routines_' prefix in: {sql}"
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

    impl PluginStorageBackend for SqliteRoutinesTestStore {
        fn plugin_id(&self) -> &str {
            ROUTINES_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_routines_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                assert_valid_routines_sql(sql);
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
                assert_valid_routines_sql(sql);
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
    struct StubOutages(Vec<String>);

    impl OutageReader for StubOutages {
        fn skipped(&self, routine: &str) -> BoxFuture<'_, Result<Vec<SkippedSource>, PluginError>> {
            let lines = if routine == "morning_brief" {
                self.0.clone()
            } else {
                Vec::new()
            };
            Box::pin(async move {
                Ok(lines
                    .into_iter()
                    .map(|line| SkippedSource {
                        capability: "read_calendar".to_owned(),
                        connection: "google-calendar:primary".to_owned(),
                        label: "Google Calendar".to_owned(),
                        reason: "auth_expired".to_owned(),
                        line,
                    })
                    .collect())
            })
        }
    }

    #[test]
    fn manifest_and_migrations_follow_microkernel_rules() {
        let plugin = RoutinesPlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, ROUTINES_PLUGIN_ID);
        assert!(plugin.route_prefix().is_none());
        assert!(manifest.default_enabled);
        assert_eq!(plugin.migrations().len(), 2);
        assert!(MIGRATION_0001.contains("plugin_routines_runs"));
        assert!(!MIGRATION_0001.contains("ON CONFLICT"));
        assert!(MIGRATION_0002.contains("plugin_routines_kv"));
        assert!(!MIGRATION_0002.contains("ON CONFLICT"));

        let mut registrar = PluginToolRegistrar::new(manifest);
        plugin.register_tools(&mut registrar).unwrap();
        assert_eq!(registrar.into_tools().len(), 1);
    }

    #[tokio::test]
    async fn init_and_routine_tick_record_telemetry_and_transition_health() {
        let plugin = RoutinesPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);

        let store = Arc::new(SqliteRoutinesTestStore::open().await);
        let ctx = PluginContext::builder(ROUTINES_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(
                "2026-10-21T08:15:00Z".parse().unwrap(),
            )))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();
        plugin.init(&ctx).await.unwrap();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);
        assert!(plugin.plugin_store().is_some());

        let mem = Arc::new(MemoryRoutineStorage::new());
        let svc = RoutineService::new(
            mem,
            Arc::new(ManualClock::new("2026-10-21T08:15:00Z".parse().unwrap())),
            TimeZone::UTC,
        );
        plugin.bind_service(svc.clone());
        svc.set(
            Some(&[Routine {
                at: "08:00".to_owned(),
                what: "Morning check".to_owned(),
                day: None,
            }]),
            None,
        )
        .await
        .unwrap();
        assert_eq!(svc.tick(&NoRoutineRooms).await.unwrap(), 1);
        let telemetry = RoutinesTelemetryStore::new(ctx.plugin_store().unwrap().clone());
        assert_eq!(telemetry.count().await.unwrap(), 1);
    }

    #[tokio::test]
    async fn plugin_routine_storage_persists_kv_switches_dedupes_and_reads_outages() {
        let backend = Arc::new(SqliteRoutinesTestStore::open().await);
        let handle = PluginStoreHandle::new(backend);
        let storage = Arc::new(
            PluginRoutineStorage::new(handle.clone()).with_outage_reader(Arc::new(StubOutages(
                vec!["Skipped calendar check because Google Calendar needs sign-in".to_owned()],
            ))),
        );

        // Initially empty.
        assert_eq!(storage.get_routines().await.unwrap(), None);
        assert_eq!(storage.get_quiet().await.unwrap(), None);
        assert_eq!(storage.get_switch("news_wakes").await.unwrap(), None);

        // Direct KV helpers.
        storage.set_kv("custom", "v1").await.unwrap();
        assert_eq!(
            storage.get_kv("custom").await.unwrap().as_deref(),
            Some("v1")
        );
        storage.set_kv("custom", "v2").await.unwrap();
        assert_eq!(
            storage.get_kv("custom").await.unwrap().as_deref(),
            Some("v2")
        );
        storage.delete_kv("custom").await.unwrap();
        assert_eq!(storage.get_kv("custom").await.unwrap(), None);

        // OutageReader integration.
        assert_eq!(
            storage.skipped_morning_brief().await.unwrap(),
            vec!["Skipped calendar check because Google Calendar needs sign-in".to_owned()]
        );

        // RoutineService over PluginRoutineStorage persists routines, quiet hours, switches,
        // and deduplicates ticks via plugin_routines_runs.
        let clock = Arc::new(ManualClock::new("2026-10-21T08:15:00Z".parse().unwrap()));
        let svc = RoutineService::new(storage.clone(), clock, TimeZone::UTC);
        let routines = vec![Routine {
            at: "08:00".to_owned(),
            what: "Morning brief: quick status.".to_owned(),
            day: None,
        }];
        let quiet = Quiet {
            from: "22:30".to_owned(),
            to: "07:00".to_owned(),
        };
        svc.set(Some(&routines), Some(&quiet)).await.unwrap();
        svc.set_switch_key("news_wakes", false).await.unwrap();

        assert_eq!(svc.routines().await.unwrap(), routines);
        assert_eq!(svc.quiet().await.unwrap(), Some(quiet));
        assert_eq!(svc.switch_key("news_wakes").await.unwrap(), Some(false));

        // First tick fires once and records the dedupe key; second tick same day fires 0.
        assert_eq!(svc.tick(&NoRoutineRooms).await.unwrap(), 1);
        assert_eq!(svc.tick(&NoRoutineRooms).await.unwrap(), 0);
        assert!(
            storage
                .event_exists("routine:2026-10-21:08:00")
                .await
                .unwrap()
        );
    }
}
