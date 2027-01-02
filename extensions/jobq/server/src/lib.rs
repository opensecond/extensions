//! Built-in Distributed Job Queue microkernel plugin (`opensecond-plugin-jobq`).
//!
//! Opt-in (`default_enabled: false`) full-stack batch build/test scheduler owning isolated
//! `plugin_jobq_*` SQLite tables, a deterministic lookahead finish-first planner, historical p90 &
//! machine-pace estimator, offline 6-shift replay harness, `/api/plugins/jobq/*` HTTP/SSE routes,
//! and `jobq_*` MCP tools.

pub mod estimator;
pub mod model;
pub mod planner;
pub mod replay;
pub mod routes;
pub mod service;
pub mod steps;
pub mod storage;
pub mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    Capability, HookKind, MigrationMeta, OpenSecondPlugin, PluginContext, PluginError,
    PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind,
    PluginToolRegistrar, UiSlotDecl,
};

use crate::service::JobqService;
use crate::storage::JobqStore;

/// Canonical plugin identifier for the Distributed Job Queue extension.
pub const JOBQ_PLUGIN_ID: &str = "jobq";

const JOBQ_CAPABILITIES: &[Capability] = &[
    Capability::PluginStorage,
    Capability::RegisterRoutes,
    Capability::RegisterTools,
    Capability::EmitEvents,
    Capability::FleetDispatch,
];

const JOBQ_HOOKS: &[HookKind] = &[];

const JOBQ_MIGRATIONS: &[MigrationMeta] = &[MigrationMeta {
    version: 1,
    name: Cow::Borrowed("jobq_storage"),
}];

const MIGRATION_0001: &str = include_str!("../migrations/0001_jobq_storage.sql");

const JOBQ_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SidebarSection,
    slot_id: Cow::Borrowed("jobq-board"),
    title: Cow::Borrowed("Job Queue"),
    description: Some(Cow::Borrowed(
        "Distributed build & test queue across paired machines with lookahead ETAs and blocker explanations.",
    )),
    route: Some(Cow::Borrowed("jobq.board")),
    priority: 65,
}];

/// Static microkernel manifest declared by [`JobqPlugin`] (`default_enabled: false`).
pub const JOBQ_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(JOBQ_PLUGIN_ID),
    name: Cow::Borrowed("Job Queue"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Distributed multi-machine build and test queue with finish-first lookahead planning, fair lanes, and explainable blockers.",
    ),
    capabilities: Cow::Borrowed(JOBQ_CAPABILITIES),
    hooks: Cow::Borrowed(JOBQ_HOOKS),
    migrations: Cow::Borrowed(JOBQ_MIGRATIONS),
    ui_slots: Cow::Borrowed(JOBQ_UI_SLOTS),
    settings_schema: None,
    default_enabled: false,
};

/// Background dispatcher poll interval when the plugin is active.
const DISPATCH_TICK_INTERVAL: Duration = Duration::from_secs(2);

#[derive(Debug, Default)]
struct JobqPluginInner {
    initialized: AtomicBool,
    service: OnceLock<JobqService>,
    tick_task: Mutex<Option<tokio::task::JoinHandle<()>>>,
}

/// Shared handle cloned into HTTP routes and MCP tools.
#[derive(Clone, Debug, Default)]
pub struct JobqPluginState {
    inner: Arc<JobqPluginInner>,
}

impl JobqPluginState {
    /// Returns the initialized [`JobqService`], if bound.
    #[must_use]
    pub fn service(&self) -> Option<&JobqService> {
        self.inner.service.get()
    }

    fn bind_service(&self, svc: JobqService) {
        drop(self.inner.service.set(svc));
        self.inner.initialized.store(true, Ordering::Release);
    }

    fn start_dispatcher(&self, svc: JobqService) {
        if let Ok(mut guard) = self.inner.tick_task.lock() {
            if let Some(prev) = guard.take() {
                prev.abort();
            }
            let handle = tokio::spawn(async move {
                let mut interval = tokio::time::interval(DISPATCH_TICK_INTERVAL);
                loop {
                    interval.tick().await;
                    if let Err(err) = svc.tick().await {
                        tracing::debug!(error = %err, "jobq tick warning");
                    }
                }
            });
            *guard = Some(handle);
        }
    }

    fn stop_dispatcher(&self) {
        if let Ok(mut guard) = self.inner.tick_task.lock()
            && let Some(task) = guard.take()
        {
            task.abort();
        }
    }

    fn is_initialized(&self) -> bool {
        self.inner.initialized.load(Ordering::Acquire)
    }
}

/// Built-in OpenSecond microkernel plugin owning `/api/plugins/jobq/*` and `jobq_*` MCP tools.
#[derive(Clone, Debug, Default)]
pub struct JobqPlugin {
    state: JobqPluginState,
}

impl JobqPlugin {
    /// Creates an unbound [`JobqPlugin`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Returns the initialized [`JobqService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&JobqService> {
        self.state.service()
    }
}

impl OpenSecondPlugin for JobqPlugin {
    fn manifest(&self) -> &PluginManifest {
        &JOBQ_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![PluginMigration::named(1, "jobq_storage", MIGRATION_0001)]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            let store_handle = ctx.plugin_store()?.clone();
            let fleet = ctx.fleet_batch_port_arc()?;
            let events = ctx.event_publisher().ok().cloned();
            let svc =
                JobqService::new(JobqStore::new(store_handle), fleet, ctx.clock_arc(), events);
            self.state.bind_service(svc.clone());
            self.state.start_dispatcher(svc);
            Ok(())
        })
    }

    fn shutdown(&self) -> BoxFuture<'_, Result<(), PluginError>> {
        Box::pin(async move {
            self.state.stop_dispatcher();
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
        Some("/api/plugins/jobq")
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        Box::pin(async move {
            if self.state.is_initialized() {
                PluginHealth::healthy()
            } else {
                PluginHealth::degraded("jobq not initialized")
            }
        })
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }
}
