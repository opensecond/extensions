//! Built-in Theme & Appearance microkernel plugin (`opensecond-plugin-theme`).
//!
//! Owns cross-device colour and typography preferences (`GET`/`POST /api/theme`), the `theme`
//! MCP tool, WCAG AA contrast validation, and bounded change telemetry in `plugin_theme_changes`.

pub mod service;
pub mod storage;

mod routes;
mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_api::paths;
use opensecond_plugin_sdk::{
    Capability, HookKind, KernelEventPublisher, MigrationMeta, OpenSecondPlugin, PluginContext,
    PluginError, PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind,
    PluginStoreHandle, PluginToolRegistrar, UiSlotDecl,
};

use crate::storage::ThemeTelemetryStore;

pub use crate::service::{THEME_KEY, ThemeError, ThemeService, page};
pub use crate::storage::{
    MemoryThemeStorage, NoThemeLogSink, PluginThemeStorage, ThemeLogSink, ThemeStorage,
    ThemeStorageError,
};

/// Canonical plugin identifier for Theme & Appearance.
pub const THEME_PLUGIN_ID: &str = "theme";

const THEME_CAPABILITIES: &[Capability] = &[
    Capability::RegisterTools,
    Capability::RegisterRoutes,
    Capability::EmitEvents,
    Capability::PluginStorage,
];

const THEME_HOOKS: &[HookKind] = &[];

const THEME_MIGRATIONS: &[MigrationMeta] = &[MigrationMeta {
    version: 1,
    name: Cow::Borrowed("theme_tables"),
}];

const THEME_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SettingsPanel,
    slot_id: Cow::Borrowed("theme-settings"),
    title: Cow::Borrowed("Appearance"),
    description: Some(Cow::Borrowed(
        "Cross-device colour theme, custom accent contrast, and typography preferences.",
    )),
    route: Some(Cow::Borrowed(paths::THEME)),
    priority: 15,
}];

/// Static microkernel manifest declared by [`ThemePlugin`].
pub const THEME_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(THEME_PLUGIN_ID),
    name: Cow::Borrowed("Theme & Appearance"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Cross-device colour theme presets, custom accent WCAG contrast validation, typography \
         preferences, and change telemetry.",
    ),
    capabilities: Cow::Borrowed(THEME_CAPABILITIES),
    hooks: Cow::Borrowed(THEME_HOOKS),
    migrations: Cow::Borrowed(THEME_MIGRATIONS),
    ui_slots: Cow::Borrowed(THEME_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_theme_tables.sql");

#[derive(Debug, Default)]
struct ThemePluginInner {
    initialized: AtomicBool,
    plugin_store: OnceLock<PluginStoreHandle>,
    service: OnceLock<ThemeService>,
    telemetry: OnceLock<(ThemeTelemetryStore, Option<KernelEventPublisher>)>,
}

/// Shared handle passed into routes and MCP tools; supports binding before or after `init`.
#[derive(Clone, Debug, Default)]
pub(crate) struct ThemePluginState {
    inner: Arc<ThemePluginInner>,
}

impl ThemePluginState {
    pub(crate) fn service(&self) -> Option<&ThemeService> {
        self.inner.service.get()
    }

    pub(crate) fn bind_service(&self, service: ThemeService) {
        if let Some((store, events)) = self.inner.telemetry.get() {
            service.attach_telemetry(store.clone(), events.clone());
        }
        drop(self.inner.service.set(service));
    }

    pub(crate) fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.inner.plugin_store.get().cloned()
    }

    fn init(&self, ctx: &PluginContext) {
        if let Ok(store) = ctx.plugin_store() {
            drop(self.inner.plugin_store.set(store.clone()));
            let telemetry_store = ThemeTelemetryStore::new(store.clone());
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
            PluginHealth::degraded("theme plugin not initialized")
        }
    }
}

/// Built-in Theme & Appearance microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct ThemePlugin {
    state: ThemePluginState,
}

impl ThemePlugin {
    /// Creates an uninitialized theme plugin instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the host-adapted [`ThemeService`] used by `/api/theme` and the `theme` tool.
    pub fn bind_service(&self, service: ThemeService) {
        self.state.bind_service(service);
    }

    /// Returns the bound [`ThemeService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&ThemeService> {
        self.state.service()
    }

    /// Returns the plugin-scoped [`PluginStoreHandle`] captured during [`OpenSecondPlugin::init`].
    #[must_use]
    pub fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.state.plugin_store()
    }
}

impl OpenSecondPlugin for ThemePlugin {
    fn manifest(&self) -> &PluginManifest {
        &THEME_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![PluginMigration::named(1, "theme_tables", MIGRATION_0001)]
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

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
    }

    fn route_prefix(&self) -> Option<&'static str> {
        Some(paths::THEME)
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
    use std::sync::Mutex;

    use jiff::tz::TimeZone;
    use opensecond_core::ManualClock;
    use opensecond_plugin_sdk::{
        PluginHealthStatus, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
        is_valid_plugin_id,
    };
    use serde_json::{Value, json};

    use super::*;

    #[derive(Debug, Default)]
    struct MockStore {
        rows: Mutex<Vec<SqlRow>>,
        settings: Mutex<std::collections::BTreeMap<String, Value>>,
    }

    impl PluginStorageBackend for MockStore {
        fn plugin_id(&self) -> &str {
            THEME_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend::table_prefix returns &str"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_theme_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                let mut rows = self.rows.lock().unwrap();
                if sql.starts_with("INSERT") {
                    let id = match params.first() {
                        Some(SqlParam::Text(s)) => s.clone(),
                        _ => String::new(),
                    };
                    rows.push(
                        [("change_id".to_owned(), Value::String(id))]
                            .into_iter()
                            .collect(),
                    );
                }
                Ok(1)
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            _params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                let rows = self.rows.lock().unwrap();
                if sql.contains("COUNT(*)") {
                    return Ok(vec![
                        [(
                            "cnt".to_owned(),
                            Value::from(i64::try_from(rows.len()).unwrap_or(0)),
                        )]
                        .into_iter()
                        .collect(),
                    ]);
                }
                Ok(Vec::new())
            })
        }

        fn get_setting<'a>(
            &'a self,
            key: &'a str,
        ) -> BoxFuture<'a, Result<Option<Value>, PluginError>> {
            let key = key.to_owned();
            Box::pin(async move { Ok(self.settings.lock().unwrap().get(&key).cloned()) })
        }

        fn set_setting<'a>(
            &'a self,
            key: &'a str,
            value: Value,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                self.settings.lock().unwrap().insert(key, value);
                Ok(())
            })
        }

        fn delete_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
            let key = key.to_owned();
            Box::pin(async move {
                self.settings.lock().unwrap().remove(&key);
                Ok(())
            })
        }
    }

    #[test]
    fn manifest_and_migrations_follow_microkernel_rules() {
        let plugin = ThemePlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, THEME_PLUGIN_ID);
        assert_eq!(plugin.route_prefix(), Some(paths::THEME));
        assert!(manifest.default_enabled);
        assert_eq!(plugin.migrations().len(), 1);
        assert!(MIGRATION_0001.contains("plugin_theme_changes"));
        assert!(!MIGRATION_0001.contains("ON CONFLICT"));
        assert!(!plugin.register_routes(PluginRouter::new()).is_empty());

        let mut registrar = PluginToolRegistrar::new(manifest);
        plugin.register_tools(&mut registrar).unwrap();
        assert_eq!(registrar.into_tools().len(), 1);
    }

    #[tokio::test]
    async fn init_and_change_record_telemetry_and_transition_health() {
        let plugin = ThemePlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);
        assert!(plugin.plugin_store().is_none());

        let store = Arc::new(MockStore::default());
        let ctx = PluginContext::builder(THEME_MANIFEST.clone())
            .with_clock(Arc::new(ManualClock::new(
                "2026-10-21T10:00:00Z".parse().unwrap(),
            )))
            .with_time_zone(TimeZone::UTC)
            .with_plugin_store(PluginStoreHandle::new(store))
            .build();
        plugin.init(&ctx).await.unwrap();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);
        let captured = plugin
            .plugin_store()
            .expect("plugin_store captured in init");

        let storage = Arc::new(PluginThemeStorage::from_plugin_store(captured));
        let svc = ThemeService::new(
            storage,
            Arc::new(ManualClock::new("2026-10-21T10:00:00Z".parse().unwrap())),
        );
        plugin.bind_service(svc.clone());
        svc.change(&json!({ "preset": "blue" }), false)
            .await
            .unwrap();
        assert_eq!(svc.choice().await.unwrap().preset, "blue");
        let telemetry = ThemeTelemetryStore::new(ctx.plugin_store().unwrap().clone());
        assert_eq!(telemetry.count().await.unwrap(), 1);
    }
}
