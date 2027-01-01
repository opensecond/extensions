//! Built-in Calendar & Reminders microkernel plugin (`opensecond-plugin-calendar`).
//!
//! Owns the calendar day/week/month view (`GET /api/calendar`), the `calendar`, `reminders`,
//! `add_event`, and `add_reminder` MCP tools, cached Mac helper reads, focus-block tracking,
//! cloud-calendar bridge delegation, and bounded sync telemetry in `plugin_calendar_sync_log`.

pub mod provider;
pub mod service;
pub mod storage;

mod routes;
mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock, PoisonError, RwLock};

use futures_util::future::BoxFuture;
use opensecond_api::paths;
use opensecond_plugin_sdk::{
    Capability, HookKind, KernelEventPublisher, MigrationMeta, OpenSecondPlugin, PluginContext,
    PluginError, PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind,
    PluginToolRegistrar, UiSlotDecl,
};

use crate::storage::CalendarTelemetryStore;

pub use crate::provider::{CalendarError, CalendarProvider, HttpMacCalendar, NoCalendar};
pub use crate::service::{
    CalendarItems, CalendarParts, CalendarService, CalendarViewError, ItemsError, NoItems, number,
    text_of, truthy,
};
pub use crate::storage::{
    CalendarActivitySink, CalendarStorage, CalendarStorageError, CloudCalendarBridge,
    CloudNewEvent, DayEventRecord, MemoryCalendarStorage, NoCloudCalendar, PluginCalendarStorage,
};

/// Canonical plugin identifier for Calendar & Reminders.
pub const CALENDAR_PLUGIN_ID: &str = "calendar";

const CALENDAR_CAPABILITIES: &[Capability] = &[
    Capability::RegisterTools,
    Capability::RegisterRoutes,
    Capability::EmitEvents,
    Capability::PluginStorage,
];

const CALENDAR_HOOKS: &[HookKind] = &[];

const CALENDAR_MIGRATIONS: &[MigrationMeta] = &[
    MigrationMeta {
        version: 1,
        name: Cow::Borrowed("calendar_tables"),
    },
    MigrationMeta {
        version: 2,
        name: Cow::Borrowed("calendar_storage"),
    },
];

const CALENDAR_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SidebarSection,
    slot_id: Cow::Borrowed("calendar-view"),
    title: Cow::Borrowed("Calendar"),
    description: Some(Cow::Borrowed(
        "Day, week, and month calendar events merged with task deadlines and reminders.",
    )),
    route: Some(Cow::Borrowed(paths::CALENDAR)),
    priority: 25,
}];

/// Static microkernel manifest declared by [`CalendarPlugin`].
pub const CALENDAR_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(CALENDAR_PLUGIN_ID),
    name: Cow::Borrowed("Calendar & Reminders"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Calendar day/week/month view, Mac and cloud calendar tool reads, reminders, focus \
         blocks, and bounded sync telemetry.",
    ),
    capabilities: Cow::Borrowed(CALENDAR_CAPABILITIES),
    hooks: Cow::Borrowed(CALENDAR_HOOKS),
    migrations: Cow::Borrowed(CALENDAR_MIGRATIONS),
    ui_slots: Cow::Borrowed(CALENDAR_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_calendar_tables.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_calendar_storage.sql");

#[derive(Debug, Default)]
struct CalendarPluginInner {
    initialized: AtomicBool,
    service: OnceLock<CalendarService>,
    storage: OnceLock<PluginCalendarStorage>,
    provider: RwLock<Option<Arc<dyn CalendarProvider>>>,
    items: RwLock<Option<Arc<dyn CalendarItems>>>,
    activity: RwLock<Option<Arc<dyn CalendarActivitySink>>>,
    cloud: OnceLock<Arc<dyn CloudCalendarBridge>>,
    telemetry: OnceLock<(CalendarTelemetryStore, Option<KernelEventPublisher>)>,
}

/// Shared handle passed into routes and MCP tools; supports binding before or after `init`.
#[derive(Clone, Debug, Default)]
pub(crate) struct CalendarPluginState {
    inner: Arc<CalendarPluginInner>,
}

impl CalendarPluginState {
    pub(crate) fn service(&self) -> Option<CalendarService> {
        self.inner.service.get().cloned()
    }

    pub(crate) fn service_ref(&self) -> Option<&CalendarService> {
        self.inner.service.get()
    }

    pub(crate) fn cloud(&self) -> Option<Arc<dyn CloudCalendarBridge>> {
        self.inner.cloud.get().cloned()
    }

    fn bind_service(&self, service: CalendarService) {
        if let Some((store, events)) = self.inner.telemetry.get() {
            service.attach_telemetry(store.clone(), events.clone());
        }
        drop(self.inner.service.set(service));
    }

    fn bind_cloud(&self, cloud: Arc<dyn CloudCalendarBridge>) {
        drop(self.inner.cloud.set(cloud));
    }

    fn bind_provider(&self, provider: Arc<dyn CalendarProvider>) {
        *self
            .inner
            .provider
            .write()
            .unwrap_or_else(PoisonError::into_inner) = Some(Arc::clone(&provider));
        if let Some(service) = self.inner.service.get() {
            service.set_provider(provider);
        }
    }

    fn bind_items(&self, items: Arc<dyn CalendarItems>) {
        *self
            .inner
            .items
            .write()
            .unwrap_or_else(PoisonError::into_inner) = Some(Arc::clone(&items));
        if let Some(service) = self.inner.service.get() {
            service.set_items(items);
        }
    }

    fn bind_activity(&self, sink: Arc<dyn CalendarActivitySink>) {
        *self
            .inner
            .activity
            .write()
            .unwrap_or_else(PoisonError::into_inner) = Some(Arc::clone(&sink));
        if let Some(storage) = self.inner.storage.get() {
            storage.set_activity(sink);
        }
    }

    fn init(&self, ctx: &PluginContext) {
        if let Ok(store) = ctx.plugin_store() {
            let telemetry_store = CalendarTelemetryStore::new(store.clone());
            let events = ctx.event_publisher().ok().cloned();
            if self.inner.service.get().is_none() {
                let storage = PluginCalendarStorage::new(store.clone());
                if let Some(sink) = self
                    .inner
                    .activity
                    .read()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone()
                {
                    storage.set_activity(sink);
                }
                drop(self.inner.storage.set(storage.clone()));
                let provider = self
                    .inner
                    .provider
                    .read()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone()
                    .unwrap_or_else(|| Arc::new(NoCalendar));
                let items = self
                    .inner
                    .items
                    .read()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone()
                    .unwrap_or_else(|| Arc::new(NoItems));
                let service = CalendarService::new(CalendarParts {
                    provider,
                    items,
                    storage: Arc::new(storage),
                    clock: ctx.clock_arc(),
                    zone: ctx.time_zone().clone(),
                });
                drop(self.inner.service.set(service));
            }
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
            PluginHealth::degraded("calendar plugin not initialized")
        }
    }
}

/// Built-in OpenSecond microkernel plugin owning Calendar & Reminders.
#[derive(Clone, Debug, Default)]
pub struct CalendarPlugin {
    state: CalendarPluginState,
}

impl CalendarPlugin {
    /// Creates a new uninitialized [`CalendarPlugin`] ready for [`OpenSecondPlugin`] boot.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the live [`CalendarService`] instance backing HTTP routes and MCP tools.
    pub fn bind_service(&self, service: CalendarService) {
        self.state.bind_service(service);
    }

    /// Binds an optional Space-scoped [`CloudCalendarBridge`] for cloud calendar connectors.
    pub fn bind_cloud(&self, cloud: Arc<dyn CloudCalendarBridge>) {
        self.state.bind_cloud(cloud);
    }

    /// Binds the live [`CalendarProvider`] (e.g., Mac helper) before or after [`OpenSecondPlugin::init`].
    pub fn bind_provider(&self, provider: Arc<dyn CalendarProvider>) {
        self.state.bind_provider(provider);
    }

    /// Binds the live [`CalendarItems`] overlay (tasks/deadlines) before or after [`OpenSecondPlugin::init`].
    pub fn bind_items(&self, items: Arc<dyn CalendarItems>) {
        self.state.bind_items(items);
    }

    /// Binds an optional host [`CalendarActivitySink`] before or after [`OpenSecondPlugin::init`].
    pub fn bind_activity(&self, sink: Arc<dyn CalendarActivitySink>) {
        self.state.bind_activity(sink);
    }

    /// Returns the bound [`CalendarService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&CalendarService> {
        self.state.service_ref()
    }

    /// Returns `true` after [`OpenSecondPlugin::init`] has succeeded.
    #[must_use]
    pub fn is_initialized(&self) -> bool {
        self.state.inner.initialized.load(Ordering::Acquire)
    }
}

impl OpenSecondPlugin for CalendarPlugin {
    fn manifest(&self) -> &PluginManifest {
        &CALENDAR_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![
            PluginMigration::named(1, "calendar_tables", MIGRATION_0001),
            PluginMigration::named(2, "calendar_storage", MIGRATION_0002),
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

    fn route_prefix(&self) -> Option<&'static str> {
        Some(paths::CALENDAR)
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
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
    use std::sync::Mutex;
    use std::time::Duration;

    use jiff::{Timestamp, tz::TimeZone};
    use opensecond_core::ManualClock;
    use opensecond_plugin_sdk::{
        PluginHealthStatus, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow, ToolScope,
        is_valid_plugin_id,
    };
    use serde_json::{Map, Value, json};

    use super::*;

    #[derive(Debug, Default)]
    struct MockState {
        sync_log: Vec<SqlRow>,
        days: BTreeMap<(String, String), (String, Option<i64>)>,
        settings: BTreeMap<String, Value>,
    }

    #[derive(Debug, Default)]
    struct MockStore {
        state: Mutex<MockState>,
    }

    fn text_param(params: &[SqlParam], idx: usize) -> String {
        match params.get(idx) {
            Some(SqlParam::Text(s)) => s.clone(),
            other => panic!("expected Text param at {idx}, got {other:?}"),
        }
    }

    fn assert_calendar_sql(sql: &str) {
        let upper = sql.to_ascii_uppercase();
        assert!(
            !upper.contains("ON CONFLICT"),
            "forbidden ON CONFLICT in calendar SQL: {sql}"
        );
        assert!(
            sql.contains("plugin_calendar_"),
            "calendar SQL missing plugin_calendar_ prefix: {sql}"
        );
    }

    impl PluginStorageBackend for MockStore {
        fn plugin_id(&self) -> &str {
            CALENDAR_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_calendar_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                assert_calendar_sql(sql);
                let mut state = self.state.lock().unwrap();
                if sql.contains("plugin_calendar_sync_log") {
                    if sql.starts_with("INSERT") {
                        let event_id = text_param(&params, 0);
                        state.sync_log.push(
                            [("event_id".to_owned(), Value::String(event_id))]
                                .into_iter()
                                .collect(),
                        );
                    }
                    return Ok(1);
                }
                if sql.contains("plugin_calendar_days") {
                    if sql.starts_with("DELETE") {
                        let day = text_param(&params, 0);
                        let before = state.days.len();
                        state.days.retain(|(d, _), _| d != &day);
                        return Ok(u64::try_from(before - state.days.len()).unwrap_or(0));
                    }
                    if sql.starts_with("INSERT") {
                        let day = text_param(&params, 0);
                        let id = text_param(&params, 1);
                        let event = text_param(&params, 2);
                        let seen = match params.get(3) {
                            Some(SqlParam::Integer(v)) => Some(*v),
                            _ => None,
                        };
                        state.days.insert((day, id), (event, seen));
                        return Ok(1);
                    }
                }
                Ok(0)
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                assert_calendar_sql(sql);
                let state = self.state.lock().unwrap();
                if sql.contains("plugin_calendar_sync_log") {
                    if sql.contains("COUNT(*)") {
                        return Ok(vec![
                            [(
                                "cnt".to_owned(),
                                Value::from(i64::try_from(state.sync_log.len()).unwrap_or(0)),
                            )]
                            .into_iter()
                            .collect(),
                        ]);
                    }
                    return Ok(Vec::new());
                }
                if sql.contains("plugin_calendar_days") {
                    let from = text_param(&params, 0);
                    let to = text_param(&params, 1);
                    let rows = state
                        .days
                        .iter()
                        .filter(|((day, _), _)| {
                            day.as_str() >= from.as_str() && day.as_str() <= to.as_str()
                        })
                        .map(|(_, (event, _))| {
                            [("event".to_owned(), Value::String(event.clone()))]
                                .into_iter()
                                .collect()
                        })
                        .collect();
                    return Ok(rows);
                }
                Ok(Vec::new())
            })
        }

        fn get_setting<'a>(
            &'a self,
            key: &'a str,
        ) -> BoxFuture<'a, Result<Option<Value>, PluginError>> {
            let key = key.to_owned();
            Box::pin(async move { Ok(self.state.lock().unwrap().settings.get(&key).cloned()) })
        }

        fn set_setting<'a>(
            &'a self,
            key: &'a str,
            value: Value,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                self.state.lock().unwrap().settings.insert(key, value);
                Ok(())
            })
        }

        fn delete_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                self.state.lock().unwrap().settings.remove(&key);
                Ok(())
            })
        }
    }

    #[derive(Debug, Default)]
    struct TestActivity(Mutex<Vec<String>>);

    impl CalendarActivitySink for TestActivity {
        fn note(&self, text: String) -> BoxFuture<'_, Result<(), CalendarStorageError>> {
            Box::pin(async move {
                self.0.lock().unwrap().push(text);
                Ok(())
            })
        }
    }

    #[derive(Debug)]
    struct StaticProvider(Value);

    impl CalendarProvider for StaticProvider {
        fn events(
            &self,
            _days: i64,
            _from: String,
            _to: String,
            _wait: Duration,
        ) -> BoxFuture<'_, Result<Value, CalendarError>> {
            let val = self.0.clone();
            Box::pin(async move { Ok(val) })
        }

        fn reminders(&self) -> BoxFuture<'_, Result<Value, CalendarError>> {
            Box::pin(async { Ok(json!([])) })
        }

        fn add_event(
            &self,
            _event: Map<String, Value>,
        ) -> BoxFuture<'_, Result<Value, CalendarError>> {
            Box::pin(async { Ok(json!({ "ok": "Added" })) })
        }

        fn add_reminder(
            &self,
            _reminder: Map<String, Value>,
        ) -> BoxFuture<'_, Result<Value, CalendarError>> {
            Box::pin(async { Ok(json!({ "ok": "Added reminder" })) })
        }
    }

    #[test]
    fn manifest_and_migrations_follow_microkernel_rules() {
        let plugin = CalendarPlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, CALENDAR_PLUGIN_ID);
        assert_eq!(plugin.route_prefix(), Some(paths::CALENDAR));
        assert!(manifest.default_enabled);
        assert_eq!(plugin.migrations().len(), 2);
        assert!(MIGRATION_0001.contains("plugin_calendar_sync_log"));
        assert!(!MIGRATION_0001.contains("ON CONFLICT"));
        assert!(MIGRATION_0002.contains("plugin_calendar_days"));
        assert!(!MIGRATION_0002.contains("ON CONFLICT"));
        assert!(!plugin.register_routes(PluginRouter::new()).is_empty());
    }

    #[test]
    fn tools_register_with_expected_scopes_and_schemas() {
        let plugin = CalendarPlugin::new();
        let mut registrar = PluginToolRegistrar::new(plugin.manifest());
        plugin.register_tools(&mut registrar).unwrap();
        let tools = registrar.into_tools();
        assert_eq!(tools.len(), 4);
        let find = |name: &str| tools.iter().find(|t| t.tool.name() == name).unwrap();
        assert_eq!(
            find("calendar").scopes,
            vec![ToolScope::Room, ToolScope::Worker, ToolScope::Family]
        );
        assert_eq!(
            find("reminders").scopes,
            vec![ToolScope::Room, ToolScope::Worker]
        );
        assert_eq!(find("add_event").scopes, vec![ToolScope::Room]);
        assert_eq!(find("add_reminder").scopes, vec![ToolScope::Room]);
        for entry in &tools {
            let schema = entry.tool.input_schema();
            assert_eq!(schema["type"], "object", "{}", entry.tool.name());
            assert!(schema["properties"].is_object(), "{}", entry.tool.name());
        }
    }

    #[tokio::test]
    async fn init_and_telemetry_transition_health_to_healthy() {
        let plugin = CalendarPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);

        let store = Arc::new(MockStore::default());
        let ctx = PluginContext::builder(CALENDAR_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(
                "2026-10-21T10:00:00Z".parse().unwrap(),
            )))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();
        plugin.init(&ctx).await.unwrap();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);

        let telemetry = CalendarTelemetryStore::new(ctx.plugin_store().unwrap().clone());
        telemetry
            .record("evt-1".to_owned(), "calendar_synced", None, 1)
            .await
            .unwrap();
        assert_eq!(telemetry.count().await.unwrap(), 1);

        let mem = Arc::new(MemoryCalendarStorage::new());
        let svc = CalendarService::new(CalendarParts {
            provider: Arc::new(NoCalendar),
            items: Arc::new(NoItems),
            storage: mem.clone(),
            clock: Arc::new(ManualClock::new("2026-10-21T10:00:00Z".parse().unwrap())),
            zone: TimeZone::UTC,
        });
        plugin.bind_service(svc.clone());
        let page = svc.view("2026-10-21", "2026-10-21").await.unwrap();
        assert_eq!(page.events, []);
        assert!(page.note.is_some());
        assert_eq!(
            svc.add_reminder(json!({ "title": "Call" }).as_object().unwrap().clone())
                .await
                .unwrap(),
            "Not added: no Mac helper is set up on this server"
        );
        assert_eq!(mem.activity(), Vec::<String>::new());
    }

    #[tokio::test]
    async fn plugin_calendar_storage_replace_and_between_parity() {
        let store = Arc::new(MockStore::default());
        let activity = Arc::new(TestActivity::default());
        let storage = PluginCalendarStorage::new(PluginStoreHandle::new(store))
            .with_activity(activity.clone());
        let t1: Timestamp = "2026-10-19T08:00:00Z".parse().unwrap();
        let t2: Timestamp = "2026-10-19T09:00:00Z".parse().unwrap();

        storage
            .replace(
                &["2026-10-19".to_owned(), "2026-10-20".to_owned()],
                vec![
                    DayEventRecord {
                        day: "2026-10-19".to_owned(),
                        id: "e1".to_owned(),
                        event: r#"{"id":"e1","title":"Standup"}"#.to_owned(),
                    },
                    DayEventRecord {
                        day: "2026-10-20".to_owned(),
                        id: "e2".to_owned(),
                        event: r#"{"id":"e2","title":"Design"}"#.to_owned(),
                    },
                    // Day not in `days` must be ignored.
                    DayEventRecord {
                        day: "2026-10-21".to_owned(),
                        id: "e3".to_owned(),
                        event: r#"{"id":"e3","title":"Ignored"}"#.to_owned(),
                    },
                ],
                t1,
            )
            .await
            .unwrap();

        let all = storage.between("2026-10-19", "2026-10-21").await.unwrap();
        assert_eq!(
            all,
            vec![
                r#"{"id":"e1","title":"Standup"}"#,
                r#"{"id":"e2","title":"Design"}"#,
            ]
        );

        // Replacing only 2026-10-19 drops e1 and leaves 2026-10-20 intact.
        storage
            .replace(
                &["2026-10-19".to_owned()],
                vec![
                    DayEventRecord {
                        day: "2026-10-19".to_owned(),
                        id: "e1-new".to_owned(),
                        event: r#"{"id":"e1-new","title":"Old"}"#.to_owned(),
                    },
                    // Duplicate (day, id) overwrites cleanly via INSERT OR REPLACE.
                    DayEventRecord {
                        day: "2026-10-19".to_owned(),
                        id: "e1-new".to_owned(),
                        event: r#"{"id":"e1-new","title":"Updated"}"#.to_owned(),
                    },
                ],
                t2,
            )
            .await
            .unwrap();

        assert_eq!(
            storage.between("2026-10-19", "2026-10-19").await.unwrap(),
            vec![r#"{"id":"e1-new","title":"Updated"}"#]
        );
        assert_eq!(
            storage.between("2026-10-20", "2026-10-20").await.unwrap(),
            vec![r#"{"id":"e2","title":"Design"}"#]
        );

        // Empty days list is a no-op.
        storage.replace(&[], Vec::new(), t2).await.unwrap();
        assert_eq!(
            storage
                .between("2026-10-19", "2026-10-20")
                .await
                .unwrap()
                .len(),
            2
        );

        // Settings and activity sink round-trip.
        storage
            .set_setting_json("calendarFrom", json!(true))
            .await
            .unwrap();
        assert_eq!(
            storage.get_setting_json("calendarFrom").await.unwrap(),
            Some(json!(true))
        );
        storage
            .record_activity("Event: Focus".to_owned())
            .await
            .unwrap();
        assert_eq!(activity.0.lock().unwrap().as_slice(), ["Event: Focus"]);
    }

    #[tokio::test]
    async fn init_auto_binds_calendar_service_and_supports_late_provider_binding() {
        let plugin = CalendarPlugin::new();
        let store = Arc::new(MockStore::default());
        let ctx = PluginContext::builder(CALENDAR_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(
                "2026-10-21T10:00:00Z".parse().unwrap(),
            )))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();

        plugin.init(&ctx).await.unwrap();
        let svc = plugin
            .service()
            .expect("init must auto-bind CalendarService over PluginCalendarStorage");

        // Before provider binding, defaults to NoCalendar.
        let page = svc.view("2026-10-21", "2026-10-21").await.unwrap();
        assert!(page.note.is_some());

        // Binding provider and activity after init updates the live service cleanly.
        let activity = Arc::new(TestActivity::default());
        plugin.bind_activity(activity.clone());
        plugin.bind_provider(Arc::new(StaticProvider(json!([
            {
                "title": "Deep work",
                "calendar": "Work",
                "start": "2026-10-21T11:00:00Z",
                "end": "2026-10-21T12:00:00Z",
                "allDay": false
            }
        ]))));

        let synced = svc.view("2026-10-21", "2026-10-21").await.unwrap();
        assert_eq!(synced.note, None);
        assert_eq!(synced.events.len(), 1);
        assert_eq!(synced.events[0].title, "Deep work");

        let added = svc
            .add_reminder(
                json!({ "title": "Ship Wave 1A" })
                    .as_object()
                    .unwrap()
                    .clone(),
            )
            .await
            .unwrap();
        assert_eq!(added, "Added reminder");
        assert_eq!(
            activity.0.lock().unwrap().as_slice(),
            ["Reminder: Ship Wave 1A"]
        );
    }
}
