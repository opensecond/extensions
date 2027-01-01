//! Built-in Personal Health microkernel plugin (`ADR 0042` Phase 2c) owning Apple Health and
//! Screen Time ingestion, walk-task policy/closure telemetry, bounded turn-context cues on health
//! prompts, `POST /api/health`, `POST /api/screentime`, `/api/plugins/health/*`, and MCP tools.

pub mod data_service;
pub mod dto;
mod hooks;
pub mod host;
pub mod ingest;
mod routes;
mod service;
mod store;
mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::{Arc, OnceLock, PoisonError, RwLock};

use futures_util::future::BoxFuture;
use opensecond_api::health_today::HealthToday;
use opensecond_plugin_sdk::{
    BeforeTurnContextHook, Capability, HealthReader, HealthSyncSnapshot, HookKind, HookRegistrar,
    MigrationMeta, OnTaskEventHook, OpenSecondPlugin, PluginContext, PluginError, PluginHealth,
    PluginManifest, PluginMigration, PluginRouter, PluginSlotKind, PluginToolRegistrar, UiSlotDecl,
};
use serde_json::Value;

pub use crate::data_service::{HealthDataService, HealthError, HealthParts};
use crate::dto::HealthConfigView;
use crate::hooks::HealthHooks;
pub use crate::host::{
    HealthActivitySink, HealthDataStorage, HealthStorageError, NoWalkTasks,
    PluginHealthDataStorage, WalkTaskError, WalkTasks,
};
pub use crate::ingest::HealthProject;
use crate::service::HealthPluginService;

/// Canonical plugin identifier for Personal Health (`plugin_health_*` tables, `/api/plugins/health/*` routes).
pub const HEALTH_PLUGIN_ID: &str = "health";

const HEALTH_CAPABILITIES: &[Capability] = &[
    Capability::ReadHealth,
    Capability::ReadTasks,
    Capability::InjectTurnContext,
    Capability::RegisterTools,
    Capability::RegisterRoutes,
    Capability::EmitEvents,
    Capability::PluginStorage,
];

const HEALTH_HOOKS: &[HookKind] = &[HookKind::BeforeTurnContext, HookKind::OnTaskEvent];

const HEALTH_MIGRATIONS: &[MigrationMeta] = &[
    MigrationMeta {
        version: 1,
        name: Cow::Borrowed("health_tables"),
    },
    MigrationMeta {
        version: 2,
        name: Cow::Borrowed("health_storage"),
    },
];

const HEALTH_UI_SLOTS: &[UiSlotDecl] = &[
    UiSlotDecl {
        slot: PluginSlotKind::SettingsPanel,
        slot_id: Cow::Borrowed("health-settings"),
        title: Cow::Borrowed("Personal Health"),
        description: Some(Cow::Borrowed(
            "Apple Health & Screen Time sync status, walk-task automation, and daily step goals.",
        )),
        route: Some(Cow::Borrowed("/api/plugins/health/summary")),
        priority: 55,
    },
    UiSlotDecl {
        slot: PluginSlotKind::SidebarSection,
        slot_id: Cow::Borrowed("health-sidebar"),
        title: Cow::Borrowed("Health Today"),
        description: Some(Cow::Borrowed(
            "Daily steps, exercise minutes, and walk targets.",
        )),
        route: Some(Cow::Borrowed("/api/plugins/health/summary")),
        priority: 40,
    },
];

const HEALTH_SETTINGS_SCHEMA: &str = r#"{"type":"object","properties":{"turnContextEnabled":{"type":"boolean","default":true},"autoCloseWalkTasks":{"type":"boolean","default":true},"stepsTarget":{"type":"number","minimum":500,"maximum":100000,"default":8000},"minWalkMinutes":{"type":"number","minimum":5,"maximum":240,"default":20}}}"#;

/// Static microkernel manifest declared by [`HealthPlugin`].
pub const HEALTH_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(HEALTH_PLUGIN_ID),
    name: Cow::Borrowed("Personal Health"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Daily Apple Health summaries, Mac Screen Time totals, automatic walk-task \
                  closure, and optional turn-context cues.",
    ),
    capabilities: Cow::Borrowed(HEALTH_CAPABILITIES),
    hooks: Cow::Borrowed(HEALTH_HOOKS),
    migrations: Cow::Borrowed(HEALTH_MIGRATIONS),
    ui_slots: Cow::Borrowed(HEALTH_UI_SLOTS),
    settings_schema: Some(Cow::Borrowed(HEALTH_SETTINGS_SCHEMA)),
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_health_tables.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_health_storage.sql");

/// Built-in OpenSecond microkernel plugin owning personal health and screen-time vertical logic.
#[derive(Clone, Debug)]
pub struct HealthPlugin {
    service: HealthPluginService,
    data: Arc<OnceLock<HealthDataService>>,
    storage: Arc<OnceLock<PluginHealthDataStorage>>,
    walks: Arc<RwLock<Option<Arc<dyn WalkTasks>>>>,
    activity: Arc<RwLock<Option<Arc<dyn HealthActivitySink>>>>,
}

impl Default for HealthPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl HealthPlugin {
    /// Creates a new uninitialized [`HealthPlugin`] ready for [`OpenSecondPlugin`] boot.
    #[must_use]
    pub fn new() -> Self {
        let data = Arc::new(OnceLock::new());
        Self {
            service: HealthPluginService::with_data(Arc::clone(&data)),
            data,
            storage: Arc::new(OnceLock::new()),
            walks: Arc::new(RwLock::new(None)),
            activity: Arc::new(RwLock::new(None)),
        }
    }

    /// Constructs and binds a [`HealthDataService`] wired directly to this plugin's policy.
    #[must_use]
    pub fn build_service(&self, parts: HealthParts) -> HealthDataService {
        let data = HealthDataService::with_policy(parts, self.service.policy_handle());
        drop(self.data.set(data.clone()));
        data
    }

    /// Binds an externally constructed [`HealthDataService`].
    pub fn bind_service(&self, data: HealthDataService) {
        drop(self.data.set(data));
    }

    /// Binds the [`WalkTasks`] port before or after [`OpenSecondPlugin::init`].
    pub fn bind_walks(&self, walks: Arc<dyn WalkTasks>) {
        *self.walks.write().unwrap_or_else(PoisonError::into_inner) = Some(Arc::clone(&walks));
        if let Some(data) = self.data.get() {
            data.set_walks(walks);
        }
    }

    /// Binds an optional host [`HealthActivitySink`] before or after [`OpenSecondPlugin::init`].
    pub fn bind_activity(&self, sink: Arc<dyn HealthActivitySink>) {
        *self
            .activity
            .write()
            .unwrap_or_else(PoisonError::into_inner) = Some(Arc::clone(&sink));
        if let Some(storage) = self.storage.get() {
            storage.set_activity(sink);
        }
    }

    /// Returns a read-only [`HealthReader`] backed by this plugin's [`HealthDataService`].
    #[must_use]
    pub fn health_reader(&self) -> Arc<dyn HealthReader> {
        Arc::new(self.clone())
    }

    /// Returns the bound [`HealthDataService`], if available.
    #[must_use]
    pub fn data_service(&self) -> Option<&HealthDataService> {
        self.data.get()
    }

    /// Returns `true` after [`OpenSecondPlugin::init`] has succeeded.
    #[must_use]
    pub fn is_initialized(&self) -> bool {
        self.service.is_initialized()
    }

    /// Returns the live configuration snapshot (`turnContextEnabled`, `autoCloseWalkTasks`,
    /// `stepsTarget`, `minWalkMinutes`).
    #[must_use]
    pub fn config_snapshot(&self) -> HealthConfigView {
        self.service.config_snapshot()
    }

    /// Returns an explicitly persisted plugin-scoped `stepsTarget` override, if set.
    ///
    /// # Errors
    ///
    /// [`PluginError`] when reading plugin storage fails.
    pub async fn steps_target_override(&self) -> Result<Option<f64>, PluginError> {
        self.service.steps_target_override().await
    }

    /// Updates the in-memory `before_turn_context` today snapshot.
    pub fn update_today_cache(&self, today: Option<HealthToday>) {
        self.service.update_today_cache(today);
    }

    /// Records an Apple Health or Screen Time sync ingestion event and updates hot state.
    pub async fn record_sync(
        &self,
        source: &str,
        days_saved: u32,
        note: Option<String>,
        today: Option<HealthToday>,
    ) {
        self.service
            .record_sync(source, days_saved, note, today)
            .await;
    }

    /// Records a walk task closed or logged after an upload.
    pub async fn record_walk_closure(&self, day: &str, task_id: i64, action: &str, evidence: &str) {
        self.service
            .record_walk_closure(day, task_id, action, evidence)
            .await;
    }
}

impl OpenSecondPlugin for HealthPlugin {
    fn manifest(&self) -> &PluginManifest {
        &HEALTH_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![
            PluginMigration::named(1, "health_tables", MIGRATION_0001),
            PluginMigration::named(2, "health_storage", MIGRATION_0002),
        ]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            if let Ok(store) = ctx.plugin_store()
                && self.data.get().is_none()
            {
                let storage = PluginHealthDataStorage::new(store.clone());
                if let Some(sink) = self
                    .activity
                    .read()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone()
                {
                    storage.set_activity(sink);
                }
                drop(self.storage.set(storage.clone()));
                let walks = self
                    .walks
                    .read()
                    .unwrap_or_else(PoisonError::into_inner)
                    .clone()
                    .unwrap_or_else(|| Arc::new(NoWalkTasks));
                let data = HealthDataService::with_policy(
                    HealthParts {
                        storage: Arc::new(storage),
                        walks,
                        clock: ctx.clock_arc(),
                    },
                    self.service.policy_handle(),
                );
                drop(self.data.set(data));
            }
            self.service.init(ctx).await
        })
    }

    fn register_tools(&self, registry: &mut PluginToolRegistrar<'_>) -> Result<(), PluginError> {
        tools::register(registry, &self.service, &self.data)
    }

    fn route_prefix(&self) -> Option<&'static str> {
        Some("/api/plugins/health")
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router
            .nest(
                "/api/plugins/health",
                routes::plugin_router(self.service.clone()),
            )
            .merge(routes::ingest_router(Arc::clone(&self.data)))
    }

    fn register_hooks(&self, hooks: &mut HookRegistrar<'_>) -> Result<(), PluginError> {
        let handler = Arc::new(HealthHooks::new(self.service.clone()));
        hooks.on_before_turn_context(Arc::clone(&handler) as Arc<dyn BeforeTurnContextHook>)?;
        hooks.on_task_event(handler as Arc<dyn OnTaskEventHook>)?;
        Ok(())
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        Box::pin(async move { self.service.health() })
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }
}

impl HealthReader for HealthPlugin {
    fn today(&self) -> BoxFuture<'_, Result<Option<HealthToday>, PluginError>> {
        Box::pin(async move {
            match self.data.get() {
                Some(data) => data.today().await,
                None => Ok(None),
            }
        })
    }

    fn recent_health_days(&self, limit: u64) -> BoxFuture<'_, Result<Vec<Value>, PluginError>> {
        Box::pin(async move {
            match self.data.get() {
                Some(data) => data.recent_health_days(limit).await,
                None => Ok(Vec::new()),
            }
        })
    }

    fn recent_screentime_days(&self, days: i64) -> BoxFuture<'_, Result<Vec<Value>, PluginError>> {
        Box::pin(async move {
            match self.data.get() {
                Some(data) => data.recent_screentime_days(days).await,
                None => Ok(Vec::new()),
            }
        })
    }

    fn sync_snapshot(&self) -> BoxFuture<'_, Result<HealthSyncSnapshot, PluginError>> {
        Box::pin(async move {
            match self.data.get() {
                Some(data) => HealthReader::sync_snapshot(data).await,
                None => Ok(HealthSyncSnapshot::default()),
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::Mutex;

    use jiff::{Timestamp, tz::TimeZone};
    use opensecond_core::ManualClock;
    use opensecond_plugin_sdk::{
        PluginHealthStatus, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
        TurnContextInput, is_valid_plugin_id,
    };
    use serde_json::json;

    use super::*;
    use crate::dto::HealthDaysQuery;

    #[derive(Debug, Default)]
    struct MockHealthState {
        days: BTreeMap<String, (String, i64)>,
        screentime: BTreeMap<(String, String), (String, i64)>,
        sync_events: Vec<SqlRow>,
        walk_closures: Vec<SqlRow>,
        settings: BTreeMap<String, Value>,
    }

    #[derive(Debug, Default)]
    struct MockHealthStore {
        state: Mutex<MockHealthState>,
    }

    fn text_param(params: &[SqlParam], idx: usize) -> String {
        match params.get(idx) {
            Some(SqlParam::Text(s)) => s.clone(),
            other => panic!("expected Text param at {idx}, got {other:?}"),
        }
    }

    fn int_param(params: &[SqlParam], idx: usize) -> i64 {
        match params.get(idx) {
            Some(SqlParam::Integer(v)) => *v,
            other => panic!("expected Integer param at {idx}, got {other:?}"),
        }
    }

    fn assert_health_sql(sql: &str) {
        let upper = sql.to_ascii_uppercase();
        assert!(
            !upper.contains("ON CONFLICT"),
            "forbidden ON CONFLICT in health SQL: {sql}"
        );
        assert!(
            sql.contains("plugin_health_"),
            "health SQL missing plugin_health_ prefix: {sql}"
        );
    }

    impl PluginStorageBackend for MockHealthStore {
        fn plugin_id(&self) -> &str {
            HEALTH_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_health_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                assert_health_sql(sql);
                let mut state = self.state.lock().unwrap();
                if sql.contains("plugin_health_days") && sql.starts_with("INSERT") {
                    let date = text_param(&params, 0);
                    let payload = text_param(&params, 1);
                    let at = int_param(&params, 2);
                    state.days.insert(date, (payload, at));
                    return Ok(1);
                }
                if sql.contains("plugin_health_screentime") && sql.starts_with("INSERT") {
                    let date = text_param(&params, 0);
                    let device = text_param(&params, 1);
                    let payload = text_param(&params, 2);
                    let at = int_param(&params, 3);
                    state.screentime.insert((date, device), (payload, at));
                    return Ok(1);
                }
                if sql.contains("plugin_health_sync_events") && sql.starts_with("INSERT") {
                    let note = match params.get(3) {
                        Some(SqlParam::Text(s)) => Value::String(s.clone()),
                        _ => Value::Null,
                    };
                    state.sync_events.push(
                        [
                            ("event_id".to_owned(), Value::String(text_param(&params, 0))),
                            ("source".to_owned(), Value::String(text_param(&params, 1))),
                            ("days_saved".to_owned(), Value::from(int_param(&params, 2))),
                            ("note".to_owned(), note),
                            (
                                "created_at_secs".to_owned(),
                                Value::from(int_param(&params, 4)),
                            ),
                        ]
                        .into_iter()
                        .collect(),
                    );
                    return Ok(1);
                }
                if sql.contains("plugin_health_walk_closures") && sql.starts_with("INSERT") {
                    state.walk_closures.push(
                        [
                            (
                                "closure_id".to_owned(),
                                Value::String(text_param(&params, 0)),
                            ),
                            ("day".to_owned(), Value::String(text_param(&params, 1))),
                            ("task_id".to_owned(), Value::from(int_param(&params, 2))),
                            ("action".to_owned(), Value::String(text_param(&params, 3))),
                            ("evidence".to_owned(), Value::String(text_param(&params, 4))),
                            (
                                "created_at_secs".to_owned(),
                                Value::from(int_param(&params, 5)),
                            ),
                        ]
                        .into_iter()
                        .collect(),
                    );
                    return Ok(1);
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
                assert_health_sql(sql);
                let state = self.state.lock().unwrap();
                if sql.contains("plugin_health_days") {
                    if sql.contains("WHERE date = ?") {
                        let date = text_param(&params, 0);
                        return Ok(state.days.get(&date).map_or_default(|(payload, _)| {
                            vec![
                                [("data".to_owned(), Value::String(payload.clone()))]
                                    .into_iter()
                                    .collect(),
                            ]
                        }));
                    }
                    let limit = usize::try_from(int_param(&params, 0).max(0)).unwrap_or(0);
                    return Ok(state
                        .days
                        .iter()
                        .rev()
                        .take(limit)
                        .map(|(_, (data, _))| {
                            [("data".to_owned(), Value::String(data.clone()))]
                                .into_iter()
                                .collect()
                        })
                        .collect());
                }
                if sql.contains("plugin_health_screentime") {
                    let from = text_param(&params, 0);
                    let mut rows: Vec<(&String, &String, &String)> = state
                        .screentime
                        .iter()
                        .filter(|((date, _), _)| date.as_str() >= from.as_str())
                        .map(|((date, device), (data, _))| (date, device, data))
                        .collect();
                    rows.sort_by(|a, b| b.0.cmp(a.0).then_with(|| a.1.cmp(b.1)));
                    return Ok(rows
                        .into_iter()
                        .map(|(_, _, data)| {
                            [("data".to_owned(), Value::String(data.clone()))]
                                .into_iter()
                                .collect()
                        })
                        .collect());
                }
                if sql.contains("plugin_health_sync_events") {
                    if sql.contains("COUNT(*)") {
                        return Ok(vec![
                            [(
                                "cnt".to_owned(),
                                Value::from(i64::try_from(state.sync_events.len()).unwrap_or(0)),
                            )]
                            .into_iter()
                            .collect(),
                        ]);
                    }
                    if sql.contains("OFFSET") {
                        return Ok(Vec::new());
                    }
                    return Ok(state.sync_events.iter().rev().cloned().collect());
                }
                if sql.contains("plugin_health_walk_closures") {
                    if sql.contains("COUNT(*)") {
                        return Ok(vec![
                            [(
                                "cnt".to_owned(),
                                Value::from(i64::try_from(state.walk_closures.len()).unwrap_or(0)),
                            )]
                            .into_iter()
                            .collect(),
                        ]);
                    }
                    if sql.contains("OFFSET") {
                        return Ok(Vec::new());
                    }
                    return Ok(state.walk_closures.iter().rev().cloned().collect());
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

    impl HealthActivitySink for TestActivity {
        fn note(&self, text: String) -> BoxFuture<'_, Result<(), HealthStorageError>> {
            Box::pin(async move {
                self.0.lock().unwrap().push(text);
                Ok(())
            })
        }
    }

    #[test]
    fn manifest_declares_expected_id_capabilities_hooks_and_slots() {
        let plugin = HealthPlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, "health");
        assert!(manifest.default_enabled);
        assert!(manifest.has_capability(Capability::ReadHealth));
        assert!(manifest.has_capability(Capability::ReadTasks));
        assert!(manifest.has_capability(Capability::InjectTurnContext));
        assert!(manifest.has_capability(Capability::PluginStorage));
        assert!(manifest.has_hook(HookKind::BeforeTurnContext));
        assert!(manifest.has_hook(HookKind::OnTaskEvent));
        assert_eq!(manifest.ui_slots.len(), 2);
        assert_eq!(plugin.migrations().len(), 2);
        assert!(MIGRATION_0002.contains("plugin_health_days"));
        assert!(MIGRATION_0002.contains("plugin_health_screentime"));
        assert!(!MIGRATION_0002.contains("ON CONFLICT"));
        assert_eq!(plugin.route_prefix(), Some("/api/plugins/health"));
    }

    #[tokio::test]
    async fn before_turn_context_injects_only_on_health_prompts() {
        let plugin = HealthPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);

        plugin.update_today_cache(Some(HealthToday {
            date: "2026-12-06".to_owned(),
            steps: Some(6420.0),
            exercise_min: Some(32.0),
            move_min: Some(25.0),
            steps_target: 8000.0,
            at: None,
            project: None,
            tasks: Vec::new(),
        }));

        let unrelated = TurnContextInput {
            room: opensecond_core::RoomId::MAIN,
            message_id: opensecond_core::MessageId::new(1),
            prompt_preview: "Check CI workflow".to_owned(),
            active_task_id: None,
            project: None,
            remaining_token_budget: 256,
            actor_agent_id: None,
            readable_scope: opensecond_core::memory::recall::ReadableScope::Space {
                space: opensecond_core::SpaceId::PERSONAL,
                room_cutoff: None,
            },
            has_guests_in_room: false,
        };
        assert_eq!(
            plugin.service.before_turn_context_sync(&unrelated),
            Vec::<opensecond_plugin_sdk::ContextFrame>::new()
        );

        let health_prompt = TurnContextInput {
            prompt_preview: "How many steps do I have today?".to_owned(),
            ..unrelated
        };
        let frames = plugin.service.before_turn_context_sync(&health_prompt);
        assert_eq!(frames.len(), 1);
        assert!(frames[0].content.contains("6420/8000 steps"));
    }

    #[tokio::test]
    async fn plugin_health_storage_round_trip_for_days_screentime_settings_and_activity() {
        let backend = Arc::new(MockHealthStore::default());
        let activity = Arc::new(TestActivity::default());
        let storage = PluginHealthDataStorage::new(PluginStoreHandle::new(backend))
            .with_activity(activity.clone());
        let at: Timestamp = "2026-10-14T12:00:00Z".parse().unwrap();

        storage
            .put_health_days(
                vec![
                    (
                        "2026-10-12".to_owned(),
                        r#"{"date":"2026-10-12","steps":7000}"#.to_owned(),
                    ),
                    (
                        "2026-10-14".to_owned(),
                        r#"{"date":"2026-10-14","steps":9500}"#.to_owned(),
                    ),
                    (
                        "2026-10-13".to_owned(),
                        r#"{"date":"2026-10-13","steps":8200}"#.to_owned(),
                    ),
                ],
                at,
            )
            .await
            .unwrap();
        assert_eq!(
            storage.health_day("2026-10-13").await.unwrap().as_deref(),
            Some(r#"{"date":"2026-10-13","steps":8200}"#)
        );
        assert_eq!(
            storage.recent_health_days(2).await.unwrap(),
            vec![
                r#"{"date":"2026-10-14","steps":9500}"#,
                r#"{"date":"2026-10-13","steps":8200}"#,
            ]
        );

        storage
            .put_screentime_days(
                vec![
                    (
                        "2026-10-12".to_owned(),
                        "Mac".to_owned(),
                        r#"{"date":"2026-10-12","device":"Mac","totalMin":90}"#.to_owned(),
                    ),
                    (
                        "2026-10-14".to_owned(),
                        "iPhone".to_owned(),
                        r#"{"date":"2026-10-14","device":"iPhone","totalMin":60}"#.to_owned(),
                    ),
                    (
                        "2026-10-14".to_owned(),
                        "Mac".to_owned(),
                        r#"{"date":"2026-10-14","device":"Mac","totalMin":120}"#.to_owned(),
                    ),
                ],
                at,
            )
            .await
            .unwrap();
        assert_eq!(
            storage.screentime_since("2026-10-13").await.unwrap(),
            vec![
                r#"{"date":"2026-10-14","device":"Mac","totalMin":120}"#,
                r#"{"date":"2026-10-14","device":"iPhone","totalMin":60}"#,
            ]
        );

        storage
            .set_setting_json("healthTz", json!("Europe/Paris"))
            .await
            .unwrap();
        assert_eq!(
            storage.get_setting_json("healthTz").await.unwrap(),
            Some(json!("Europe/Paris"))
        );
        storage.remove_setting("healthTz").await.unwrap();
        assert_eq!(storage.get_setting_json("healthTz").await.unwrap(), None);

        storage
            .record_activity("Health: walked".to_owned())
            .await
            .unwrap();
        assert_eq!(activity.0.lock().unwrap().as_slice(), ["Health: walked"]);
    }

    #[tokio::test]
    async fn init_auto_wires_health_data_service_routes_and_health_reader() {
        let plugin = HealthPlugin::new();
        let reader = plugin.health_reader();
        assert_eq!(reader.today().await.unwrap(), None);

        let store = Arc::new(MockHealthStore::default());
        let clock = Arc::new(ManualClock::new("2026-10-14T15:00:00Z".parse().unwrap()));
        let ctx = PluginContext::builder(HEALTH_MANIFEST.clone())
            .with_clock(clock)
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();

        plugin.init(&ctx).await.unwrap();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);

        let data = plugin
            .data_service()
            .expect("init must auto-bind HealthDataService over PluginHealthDataStorage");
        let saved = data
            .take_health(&json!({
                "tz": "UTC",
                "days": [
                    { "date": "2026-10-14", "steps": 9120, "exerciseMin": 35 }
                ]
            }))
            .await
            .unwrap();
        assert_eq!(saved.saved, 1);

        let st_saved = data
            .take_screentime(&json!({
                "days": [
                    { "date": "2026-10-14", "device": "Mac", "totalMin": 140 }
                ]
            }))
            .await
            .unwrap();
        assert_eq!(st_saved.saved, 1);

        // Plugin's own summary/days/screentime methods work without an external HealthReader.
        let summary = plugin.service.summary().await.unwrap();
        assert_eq!(summary.today.date, "2026-10-14");
        assert_eq!(summary.today.steps, Some(9120.0));
        assert!(summary.sync.health_at.is_some());
        assert!(summary.sync.screentime_at.is_some());

        let days = plugin
            .service
            .list_days(HealthDaysQuery { days: Some(7) })
            .await
            .unwrap();
        assert_eq!(days.days.len(), 1);
        let st = plugin
            .service
            .list_screentime(HealthDaysQuery { days: Some(7) })
            .await
            .unwrap();
        assert_eq!(st.days.len(), 1);

        // HealthReader trait works on both HealthPlugin::health_reader() and HealthDataService.
        let reader_today = reader.today().await.unwrap().unwrap();
        assert_eq!(reader_today.steps, Some(9120.0));
        assert_eq!(reader.recent_health_days(5).await.unwrap().len(), 1);
        assert_eq!(reader.recent_screentime_days(5).await.unwrap().len(), 1);
        assert!(reader.sync_snapshot().await.unwrap().health_at.is_some());
        assert_eq!(
            HealthReader::recent_health_days(data, 5)
                .await
                .unwrap()
                .len(),
            1
        );
    }
}
