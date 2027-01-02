//! Thin OpenSecond microkernel plugin (`opensecond-plugin-proactive`) embedding the
//! standalone, local-first, harness-agnostic [`opensecond_proactive`] engine with
//! `default-features = false` (zero `rusqlite` / `libsqlite3-sys` conflict).
//!
//! Disabled by default on fresh installs (`default_enabled = false`) and live-toggleable in
//! `Settings -> Extensions`, keeping OpenSecond Core strictly free of background proactive loops.

pub mod store;

mod routes;
mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    Capability, HookKind, MigrationMeta, OpenSecondPlugin, PluginContext, PluginError,
    PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind, PluginStoreHandle,
    PluginToolRegistrar, UiSlotDecl,
};
use opensecond_proactive::{ProactiveKernel, ProactiveMcpServer, ProactiveStore, default_kernel};

pub use crate::store::{LEGACY_PROACTIVE_TABLES, PluginProactiveStore};

/// Canonical plugin identifier for the unified Proactive extension.
pub const PROACTIVE_PLUGIN_ID: &str = "proactive";

const PROACTIVE_CAPABILITIES: &[Capability] = &[
    Capability::RegisterTools,
    Capability::RegisterRoutes,
    Capability::PluginStorage,
];

const PROACTIVE_HOOKS: &[HookKind] = &[];

const PROACTIVE_MIGRATIONS: &[MigrationMeta] = &[MigrationMeta {
    version: 1,
    name: Cow::Borrowed("proactive_tables"),
}];

const PROACTIVE_UI_SLOTS: &[UiSlotDecl] = &[
    UiSlotDecl {
        slot: PluginSlotKind::SettingsPanel,
        slot_id: Cow::Borrowed("proactive-settings"),
        title: Cow::Borrowed("Proactive Engine"),
        description: Some(Cow::Borrowed(
            "Standalone proactive wake, focus, perceive, routines, briefings, and quiet-mode engine.",
        )),
        route: Some(Cow::Borrowed("/api/plugins/proactive/status")),
        priority: 30,
    },
    UiSlotDecl {
        slot: PluginSlotKind::SidebarSection,
        slot_id: Cow::Borrowed("proactive-sidebar"),
        title: Cow::Borrowed("Proactive"),
        description: Some(Cow::Borrowed("Watches, routines, briefings, and timeline.")),
        route: Some(Cow::Borrowed("/api/plugins/proactive/status")),
        priority: 40,
    },
];

/// Static microkernel manifest declared by [`ProactivePlugin`].
pub const PROACTIVE_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(PROACTIVE_PLUGIN_ID),
    name: Cow::Borrowed("Proactive Engine"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Standalone, local-first proactive intelligence engine owning wake, focus, perceive, \
         routines, briefings, and dark/quiet policies with one-click global kill switch.",
    ),
    capabilities: Cow::Borrowed(PROACTIVE_CAPABILITIES),
    hooks: Cow::Borrowed(PROACTIVE_HOOKS),
    migrations: Cow::Borrowed(PROACTIVE_MIGRATIONS),
    ui_slots: Cow::Borrowed(PROACTIVE_UI_SLOTS),
    settings_schema: None,
    default_enabled: false,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_proactive_tables.sql");

#[derive(Debug)]
struct ProactivePluginInner {
    initialized: AtomicBool,
    plugin_store: OnceLock<PluginStoreHandle>,
    store: Arc<PluginProactiveStore>,
    kernel: Arc<ProactiveKernel>,
    mcp: Arc<ProactiveMcpServer>,
}

/// Shared handle passed into HTTP routes and MCP tools.
#[derive(Clone, Debug)]
pub(crate) struct ProactivePluginState {
    inner: Arc<ProactivePluginInner>,
}

impl Default for ProactivePluginState {
    fn default() -> Self {
        let store = Arc::new(PluginProactiveStore::new());
        let kernel = Arc::new(default_kernel());
        let mcp = Arc::new(ProactiveMcpServer::new(
            Arc::clone(&kernel),
            store.as_proactive_store(),
            "personal",
        ));
        Self {
            inner: Arc::new(ProactivePluginInner {
                initialized: AtomicBool::new(false),
                plugin_store: OnceLock::new(),
                store,
                kernel,
                mcp,
            }),
        }
    }
}

impl ProactivePluginState {
    pub(crate) fn kernel(&self) -> &ProactiveKernel {
        &self.inner.kernel
    }

    pub(crate) fn store(&self) -> Arc<dyn ProactiveStore> {
        self.inner.store.as_proactive_store()
    }

    pub(crate) fn mcp(&self) -> &ProactiveMcpServer {
        &self.inner.mcp
    }

    pub(crate) async fn persist_best_effort(&self) {
        if let Some(handle) = self.inner.plugin_store.get()
            && let Err(err) = self.inner.store.persist(handle).await
        {
            tracing::warn!(%err, "failed to persist proactive plugin snapshot");
        }
    }

    pub(crate) async fn legacy_archive_count(&self) -> i64 {
        let Some(handle) = self.inner.plugin_store.get() else {
            return 0;
        };
        self.inner
            .store
            .legacy_archive_count(handle)
            .await
            .unwrap_or(0)
    }

    async fn init(&self, ctx: &PluginContext) -> Result<(), PluginError> {
        if let Ok(handle) = ctx.plugin_store() {
            drop(self.inner.plugin_store.set(handle.clone()));
            self.inner.store.hydrate(handle).await?;
        }
        self.inner.initialized.store(true, Ordering::Release);
        Ok(())
    }

    fn health(&self) -> PluginHealth {
        if self.inner.initialized.load(Ordering::Acquire) {
            PluginHealth::healthy()
        } else {
            PluginHealth::degraded("proactive plugin not initialized")
        }
    }
}

/// Unified OpenSecond Proactive microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct ProactivePlugin {
    state: ProactivePluginState,
}

impl ProactivePlugin {
    /// Creates an uninitialized proactive plugin instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Returns a reference to the embedded [`ProactiveKernel`].
    #[must_use]
    pub fn kernel(&self) -> &ProactiveKernel {
        self.state.kernel()
    }

    /// Returns a reference to the embedded [`ProactiveMcpServer`].
    #[must_use]
    pub fn mcp(&self) -> &ProactiveMcpServer {
        self.state.mcp()
    }
}

impl OpenSecondPlugin for ProactivePlugin {
    fn manifest(&self) -> &PluginManifest {
        &PROACTIVE_MANIFEST
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![PluginMigration::named(
            1,
            "proactive_tables",
            MIGRATION_0001,
        )]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move { self.state.init(ctx).await })
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
    }

    fn register_tools(&self, registry: &mut PluginToolRegistrar<'_>) -> Result<(), PluginError> {
        tools::register(registry, &self.state)
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        Box::pin(async move { self.state.health() })
    }

    fn shutdown(&self) -> BoxFuture<'_, Result<(), PluginError>> {
        Box::pin(async move {
            self.state.persist_best_effort().await;
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use opensecond_proactive::{DecisionAction, FeedbackOutcome, Signal, TrustLevel};

    use super::*;

    #[test]
    fn embedded_proactive_plugin_runs_loop_and_kill_switch_with_zero_rusqlite() {
        let plugin = ProactivePlugin::new();
        assert!(!plugin.manifest().default_enabled);
        assert_eq!(plugin.manifest().id, "proactive");
        assert_eq!(LEGACY_PROACTIVE_TABLES.len(), 13);

        let store = plugin.state.store();
        let midday = 1_798_891_200_i64;
        let sig = Signal::new(
            "s-1",
            "github:ci",
            "personal",
            "Urgent build failed",
            "Tests failed",
            midday,
        )
        .with_trust_level(TrustLevel::Owner)
        .with_vip(true);

        let dec = plugin
            .kernel()
            .process_signal(store.as_ref(), &sig, midday)
            .ok();
        assert!(dec.is_some());
        if let Some(d) = dec {
            assert_eq!(d.action, DecisionAction::InterruptUser);
            let fb = plugin.kernel().record_feedback(
                store.as_ref(),
                &d.decision_id,
                FeedbackOutcome::Noisy,
                None,
                midday + 5,
            );
            assert!(fb.is_ok());
        }

        assert!(store.set_proactive_enabled(false, midday + 10).is_ok());
        let sig2 = Signal::new(
            "s-2",
            "github:ci",
            "personal",
            "Urgent outage",
            "Down",
            midday + 11,
        )
        .with_trust_level(TrustLevel::Owner)
        .with_vip(true);
        let dec2 = plugin
            .kernel()
            .process_signal(store.as_ref(), &sig2, midday + 11)
            .ok();
        assert_eq!(dec2.map(|d| d.action), Some(DecisionAction::Ignore));
    }
}
