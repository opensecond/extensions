//! Built-in Provisioning & Cloud VM microkernel plugin (`opensecond-plugin-provisioning`).
//!
//! Owns the self-hosted provider catalog (`DigitalOcean`, Hetzner, generic Linux), cloud-init and
//! command rendering, rollback-first provisioning runs with SSE progress streaming, zero-open-ports
//! managed cloud VM lifecycle, `/api/provisioning/*`, and `/api/cloud/vms/*` routes.

pub mod catalog;
pub mod cloud_vm;
pub mod host;
mod http;
pub mod probe;
mod routes;
pub mod service;
pub mod transport;

use std::any::Any;
use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    Capability, HookKind, OpenSecondPlugin, PluginContext, PluginError, PluginHealth,
    PluginManifest, PluginRouter, PluginSlotKind, PluginStoreHandle, UiSlotDecl,
};

pub use crate::cloud_vm::{CloudVmError, CloudVmService};
pub use crate::host::{
    CloudVmStorage, MemoryCloudVmStorage, MemoryProvisioningStorage, NoProvisioningLivePublisher,
    NoStateChangeNotifier, NoTransferCodeMinter, PluginCloudVmStorage, PluginProvisioningStorage,
    ProvisioningLivePublisher, ProvisioningStorage, ProvisioningStorageError, StateChangeNotifier,
    TransferCodeMinter,
};
pub use crate::service::{
    ProvisioningConfig, ProvisioningDeps, ProvisioningError, ProvisioningService,
};
pub use opensecond_provisioner::OrchestratorConfig;

/// Canonical plugin identifier for Provisioning & Cloud VM.
pub const PROVISIONING_PLUGIN_ID: &str = "provisioning";

const CAPABILITIES: &[Capability] = &[Capability::RegisterRoutes, Capability::PluginStorage];

const HOOKS: &[HookKind] = &[];

const UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SettingsPanel,
    slot_id: Cow::Borrowed("provisioning"),
    title: Cow::Borrowed("Provisioning & Cloud VMs"),
    description: Some(Cow::Borrowed(
        "Self-hosted server provisioning and zero-open-ports managed cloud VM lifecycle.",
    )),
    route: Some(Cow::Borrowed("/api/provisioning/providers")),
    priority: 86,
}];

/// Static microkernel manifest declared by [`ProvisioningPlugin`].
pub const PROVISIONING_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(PROVISIONING_PLUGIN_ID),
    name: Cow::Borrowed("Provisioning & Cloud VMs"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Self-hosted server provisioning and zero-open-ports managed cloud VM lifecycle.",
    ),
    capabilities: Cow::Borrowed(CAPABILITIES),
    hooks: Cow::Borrowed(HOOKS),
    migrations: Cow::Borrowed(&[]),
    ui_slots: Cow::Borrowed(UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

#[derive(Debug, Default)]
struct PluginInner {
    initialized: AtomicBool,
    plugin_store: OnceLock<PluginStoreHandle>,
    provisioning: OnceLock<ProvisioningService>,
    cloud_vm: OnceLock<CloudVmService>,
}

/// Shared handle passed into `/api/provisioning/*` and `/api/cloud/vms/*` routes.
#[derive(Clone, Debug, Default)]
pub(crate) struct ProvisioningPluginState {
    inner: Arc<PluginInner>,
}

impl ProvisioningPluginState {
    fn bind_services(&self, provisioning: ProvisioningService, cloud_vm: CloudVmService) {
        drop(self.inner.provisioning.set(provisioning));
        drop(self.inner.cloud_vm.set(cloud_vm));
    }

    pub(crate) fn provisioning(&self) -> Option<&ProvisioningService> {
        self.inner.provisioning.get()
    }

    pub(crate) fn cloud_vm(&self) -> Option<&CloudVmService> {
        self.inner.cloud_vm.get()
    }

    fn init(&self, ctx: &PluginContext) {
        if let Ok(store) = ctx.plugin_store() {
            drop(self.inner.plugin_store.set(store.clone()));
        }
        self.inner.initialized.store(true, Ordering::Release);
    }

    fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.inner.plugin_store.get().cloned()
    }

    fn is_initialized(&self) -> bool {
        self.inner.initialized.load(Ordering::Acquire)
    }

    fn is_bound(&self) -> bool {
        self.inner.provisioning.get().is_some() && self.inner.cloud_vm.get().is_some()
    }
}

/// Built-in OpenSecond microkernel plugin owning `/api/provisioning/*` and `/api/cloud/vms/*`.
#[derive(Clone, Debug, Default)]
pub struct ProvisioningPlugin {
    state: ProvisioningPluginState,
}

impl ProvisioningPlugin {
    /// Creates an unbound [`ProvisioningPlugin`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the kernel-backed [`ProvisioningService`] and [`CloudVmService`].
    pub fn bind_services(&self, provisioning: ProvisioningService, cloud_vm: CloudVmService) {
        self.state.bind_services(provisioning, cloud_vm);
    }

    /// Returns the bound [`ProvisioningService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&ProvisioningService> {
        self.state.provisioning()
    }

    /// Returns the bound [`CloudVmService`], if available.
    #[must_use]
    pub fn cloud_vm(&self) -> Option<&CloudVmService> {
        self.state.cloud_vm()
    }

    /// Returns the plugin-scoped [`PluginStoreHandle`] captured during [`OpenSecondPlugin::init`].
    #[must_use]
    pub fn plugin_store(&self) -> Option<PluginStoreHandle> {
        self.state.plugin_store()
    }
}

impl OpenSecondPlugin for ProvisioningPlugin {
    fn manifest(&self) -> &PluginManifest {
        &PROVISIONING_MANIFEST
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        self.state.init(ctx);
        Box::pin(async { Ok(()) })
    }

    fn route_prefix(&self) -> Option<&'static str> {
        Some("/api/provisioning")
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        let ready = self.state.is_initialized() && self.state.is_bound();
        Box::pin(async move {
            if ready {
                PluginHealth::healthy()
            } else {
                PluginHealth::degraded(
                    "Provisioning plugin waiting for initialization and service binding.",
                )
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Mutex, PoisonError};

    use opensecond_api::provisioning::{
        ProvisionProvider, ProvisionRunSnapshot, ProvisionSpecSummary, ProvisionStage,
    };
    use opensecond_plugin_sdk::{
        PluginHealthStatus, PluginStorageBackend, SqlParam, SqlRow, is_valid_plugin_id,
    };
    use serde_json::{Value, json};

    use super::*;

    #[derive(Debug, Default)]
    struct MockSettingsStore {
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl PluginStorageBackend for MockSettingsStore {
        fn plugin_id(&self) -> &str {
            PROVISIONING_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend trait signature ties return lifetime to &self"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_provisioning_"
        }

        fn execute<'a>(
            &'a self,
            _sql: &'a str,
            _params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async { Ok(0) })
        }

        fn query<'a>(
            &'a self,
            _sql: &'a str,
            _params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async { Ok(Vec::new()) })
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

    fn sample_run(id: &str) -> ProvisionRunSnapshot {
        ProvisionRunSnapshot {
            id: id.to_owned(),
            spec: ProvisionSpecSummary {
                provider: ProvisionProvider::Hetzner,
                region: "fsn1".to_owned(),
                size: "cx22".to_owned(),
                hostname: "os-node-1".to_owned(),
                ssh_key_count: 1,
                join_primary: false,
                enable_encrypted_data_volume: true,
                enable_backups: false,
                opensecond_version: Some("0.9.0".to_owned()),
                auto_delete_on_failure: true,
            },
            stage: ProvisionStage::Ready,
            server_id: Some("srv-42".to_owned()),
            ipv4: Some("203.0.113.10".to_owned()),
            destroyed: false,
            started_at: "2026-11-01T12:00:00Z".to_owned(),
            updated_at: "2026-11-01T12:02:00Z".to_owned(),
            finished_at: Some("2026-11-01T12:02:00Z".to_owned()),
            destroyed_at: None,
            error: None,
            rollback: None,
            join_transfer: None,
            events: Vec::new(),
        }
    }

    #[test]
    fn manifest_and_routes_follow_contract() {
        let plugin = ProvisioningPlugin::new();
        assert!(is_valid_plugin_id(&plugin.manifest().id));
        assert_eq!(plugin.manifest().id, PROVISIONING_PLUGIN_ID);
        assert_eq!(plugin.route_prefix(), Some("/api/provisioning"));
        assert!(plugin.manifest().default_enabled);
        assert!(plugin.manifest().has_capability(Capability::PluginStorage));
        assert!(plugin.manifest().migrations.is_empty());
        assert_eq!(plugin.migrations(), Vec::new());

        let doc = plugin
            .register_routes(PluginRouter::new())
            .into_inner()
            .into_openapi();
        assert_eq!(doc.paths.paths.len(), 11);
        for path in [
            "/api/provisioning/providers",
            "/api/provisioning/render",
            "/api/provisioning/runs",
            "/api/provisioning/runs/{id}",
            "/api/provisioning/runs/{id}/events",
            "/api/provisioning/runs/{id}/destroy",
            "/api/cloud/vms",
            "/api/cloud/vms/{id}",
            "/api/cloud/vms/{id}/wake",
            "/api/cloud/vms/{id}/sleep",
            "/api/cloud/vms/{id}/activity",
        ] {
            assert!(doc.paths.paths.contains_key(path), "missing route {path}");
        }
    }

    #[tokio::test]
    async fn health_is_degraded_until_initialized_and_bound() {
        let plugin = ProvisioningPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);
        assert!(plugin.plugin_store().is_none());

        let backend = Arc::new(MockSettingsStore::default());
        let ctx = PluginContext::builder(PROVISIONING_MANIFEST.clone())
            .with_plugin_store(PluginStoreHandle::new(backend))
            .build();
        plugin.init(&ctx).await.unwrap();
        assert!(plugin.plugin_store().is_some());
        // Still degraded until services are bound.
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);
    }

    #[tokio::test]
    async fn plugin_provisioning_storage_round_trips_runs() {
        let backend = Arc::new(MockSettingsStore::default());
        let handle = PluginStoreHandle::new(Arc::clone(&backend) as Arc<dyn PluginStorageBackend>);
        let storage = PluginProvisioningStorage::new(handle);

        assert_eq!(storage.load_runs().await.unwrap(), Vec::new());

        let runs = vec![sample_run("run-1"), sample_run("run-2")];
        storage.save_runs(&runs).await.unwrap();

        // Stored under the expected `"provisioningRuns"` setting key.
        assert!(
            backend
                .settings
                .lock()
                .unwrap()
                .contains_key("provisioningRuns")
        );

        let loaded = storage.load_runs().await.unwrap();
        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded[0].id, "run-1");
        assert_eq!(loaded[1].id, "run-2");
        assert_eq!(loaded[0].server_id.as_deref(), Some("srv-42"));

        // Overwrite with smaller slice.
        storage.save_runs(&runs[..1]).await.unwrap();
        let reloaded = storage.load_runs().await.unwrap();
        assert_eq!(reloaded.len(), 1);
        assert_eq!(reloaded[0].id, "run-1");

        // Corrupt JSON surfaces as ProvisioningStorageError.
        backend
            .settings
            .lock()
            .unwrap()
            .insert("provisioningRuns".to_owned(), json!({ "not": "a list" }));
        assert!(storage.load_runs().await.is_err());
    }

    #[tokio::test]
    async fn plugin_cloud_vm_storage_round_trips_json() {
        let backend = Arc::new(MockSettingsStore::default());
        let handle = PluginStoreHandle::new(Arc::clone(&backend) as Arc<dyn PluginStorageBackend>);
        let storage = PluginCloudVmStorage::new(handle);

        assert_eq!(storage.load_vms_json().await.unwrap(), None);

        let payload = json!([
            { "id": "vm-1", "state": "running" },
            { "id": "vm-2", "state": "hibernated" }
        ]);
        storage.save_vms_json(&payload).await.unwrap();

        // Stored under the expected `"cloudVms"` setting key.
        assert!(backend.settings.lock().unwrap().contains_key("cloudVms"));
        assert_eq!(storage.load_vms_json().await.unwrap(), Some(payload));

        let updated = json!([{ "id": "vm-1", "state": "sleeping" }]);
        storage.save_vms_json(&updated).await.unwrap();
        assert_eq!(storage.load_vms_json().await.unwrap(), Some(updated));
    }
}
