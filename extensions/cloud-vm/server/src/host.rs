//! Kernel boundary traits for `opensecond-plugin-provisioning`.

use std::fmt;
use std::sync::Mutex;

use futures_util::future::BoxFuture;
use opensecond_api::provisioning::{ProvisionProgressEvent, ProvisionRunSnapshot};
use opensecond_api::workspace::{TransferCodeRequest, TransferCodeResponse};
use opensecond_plugin_sdk::PluginStoreHandle;

/// Plugin setting key persisting non-secret provisioning run summaries.
const PROVISIONING_RUNS_KEY: &str = "provisioningRuns";
/// Plugin setting key persisting tracked cloud VM records JSON.
const CLOUD_VMS_KEY: &str = "cloudVms";

/// Opaque storage error surfaced by provisioning or cloud VM storage adapters.
#[derive(Clone, Debug, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct ProvisioningStorageError(pub String);

/// Persists non-secret provisioning run summaries on behalf of the plugin.
pub trait ProvisioningStorage: fmt::Debug + Send + Sync {
    /// Loads persisted provisioning run snapshots (empty if none exist yet).
    fn load_runs(
        &self,
    ) -> BoxFuture<'_, Result<Vec<ProvisionRunSnapshot>, ProvisioningStorageError>>;

    /// Replaces the persisted provisioning run snapshots.
    fn save_runs<'a>(
        &'a self,
        runs: &'a [ProvisionRunSnapshot],
    ) -> BoxFuture<'a, Result<(), ProvisioningStorageError>>;
}

/// In-memory [`ProvisioningStorage`] for standalone plugin unit tests.
#[derive(Debug, Default)]
pub struct MemoryProvisioningStorage(Mutex<Vec<ProvisionRunSnapshot>>);

impl ProvisioningStorage for MemoryProvisioningStorage {
    fn load_runs(
        &self,
    ) -> BoxFuture<'_, Result<Vec<ProvisionRunSnapshot>, ProvisioningStorageError>> {
        let runs = self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone();
        Box::pin(async move { Ok(runs) })
    }

    fn save_runs<'a>(
        &'a self,
        runs: &'a [ProvisionRunSnapshot],
    ) -> BoxFuture<'a, Result<(), ProvisioningStorageError>> {
        *self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = runs.to_vec();
        Box::pin(async { Ok(()) })
    }
}

/// Plugin-scoped [`ProvisioningStorage`] persisting `"provisioningRuns"` JSON via
/// [`PluginStoreHandle::get_setting`] and [`PluginStoreHandle::set_setting`].
#[derive(Clone, Debug)]
pub struct PluginProvisioningStorage {
    store: PluginStoreHandle,
}

impl PluginProvisioningStorage {
    /// Wraps the plugin-scoped [`PluginStoreHandle`].
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

impl ProvisioningStorage for PluginProvisioningStorage {
    fn load_runs(
        &self,
    ) -> BoxFuture<'_, Result<Vec<ProvisionRunSnapshot>, ProvisioningStorageError>> {
        Box::pin(async move {
            let Some(value) = self
                .store
                .get_setting(PROVISIONING_RUNS_KEY)
                .await
                .map_err(|err| ProvisioningStorageError(err.to_string()))?
            else {
                return Ok(Vec::new());
            };
            serde_json::from_value(value).map_err(|err| ProvisioningStorageError(err.to_string()))
        })
    }

    fn save_runs<'a>(
        &'a self,
        runs: &'a [ProvisionRunSnapshot],
    ) -> BoxFuture<'a, Result<(), ProvisioningStorageError>> {
        let serialized = serde_json::to_value(runs);
        Box::pin(async move {
            let value = serialized.map_err(|err| ProvisioningStorageError(err.to_string()))?;
            self.store
                .set_setting(PROVISIONING_RUNS_KEY, value)
                .await
                .map_err(|err| ProvisioningStorageError(err.to_string()))
        })
    }
}

/// Mints single-use `--join-primary` workspace transfer codes without depending on a sibling
/// plugin crate directly.
pub trait TransferCodeMinter: fmt::Debug + Send + Sync {
    /// Mints a short-lived transfer code via the host's workspace transfer service.
    fn create_transfer_code(
        &self,
        req: TransferCodeRequest,
    ) -> BoxFuture<'_, Result<TransferCodeResponse, String>>;
}

/// Fail-closed [`TransferCodeMinter`] for standalone tests without workspace transfer wired.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoTransferCodeMinter;

impl TransferCodeMinter for NoTransferCodeMinter {
    fn create_transfer_code(
        &self,
        _: TransferCodeRequest,
    ) -> BoxFuture<'_, Result<TransferCodeResponse, String>> {
        Box::pin(async { Err("workspace transfer service is unavailable".to_owned()) })
    }
}

/// Publishes provisioning progress events onto the global live stream (`/api/live`).
pub trait ProvisioningLivePublisher: fmt::Debug + Send + Sync {
    /// Publishes one provisioning progress event.
    fn publish_progress(&self, event: ProvisionProgressEvent);
}

/// No-op [`ProvisioningLivePublisher`] for standalone plugin tests.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoProvisioningLivePublisher;

impl ProvisioningLivePublisher for NoProvisioningLivePublisher {
    fn publish_progress(&self, _: ProvisionProgressEvent) {}
}

/// Persists tracked cloud VM records as JSON (preserving the `"cloudVms"` wire format verbatim).
pub trait CloudVmStorage: fmt::Debug + Send + Sync {
    /// Loads the persisted JSON array of cloud VM records, if present.
    fn load_vms_json(
        &self,
    ) -> BoxFuture<'_, Result<Option<serde_json::Value>, ProvisioningStorageError>>;

    /// Stores the serialized JSON array of cloud VM records.
    fn save_vms_json<'a>(
        &'a self,
        value: &'a serde_json::Value,
    ) -> BoxFuture<'a, Result<(), ProvisioningStorageError>>;
}

/// In-memory [`CloudVmStorage`] for standalone plugin unit tests.
#[derive(Debug, Default)]
pub struct MemoryCloudVmStorage(Mutex<Option<serde_json::Value>>);

impl CloudVmStorage for MemoryCloudVmStorage {
    fn load_vms_json(
        &self,
    ) -> BoxFuture<'_, Result<Option<serde_json::Value>, ProvisioningStorageError>> {
        let value = self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone();
        Box::pin(async move { Ok(value) })
    }

    fn save_vms_json<'a>(
        &'a self,
        value: &'a serde_json::Value,
    ) -> BoxFuture<'a, Result<(), ProvisioningStorageError>> {
        *self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = Some(value.clone());
        Box::pin(async { Ok(()) })
    }
}

/// Plugin-scoped [`CloudVmStorage`] persisting `"cloudVms"` JSON via
/// [`PluginStoreHandle::get_setting`] and [`PluginStoreHandle::set_setting`].
#[derive(Clone, Debug)]
pub struct PluginCloudVmStorage {
    store: PluginStoreHandle,
}

impl PluginCloudVmStorage {
    /// Wraps the plugin-scoped [`PluginStoreHandle`].
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

impl CloudVmStorage for PluginCloudVmStorage {
    fn load_vms_json(
        &self,
    ) -> BoxFuture<'_, Result<Option<serde_json::Value>, ProvisioningStorageError>> {
        Box::pin(async move {
            self.store
                .get_setting(CLOUD_VMS_KEY)
                .await
                .map_err(|err| ProvisioningStorageError(err.to_string()))
        })
    }

    fn save_vms_json<'a>(
        &'a self,
        value: &'a serde_json::Value,
    ) -> BoxFuture<'a, Result<(), ProvisioningStorageError>> {
        let cloned = value.clone();
        Box::pin(async move {
            self.store
                .set_setting(CLOUD_VMS_KEY, cloned)
                .await
                .map_err(|err| ProvisioningStorageError(err.to_string()))
        })
    }
}

/// Signals the kernel's `/api/state` versioner whenever cloud VM state mutates.
pub trait StateChangeNotifier: fmt::Debug + Send + Sync {
    /// Marks global state as modified.
    fn notify_changed(&self);
}

/// No-op [`StateChangeNotifier`] for standalone plugin tests.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoStateChangeNotifier;

impl StateChangeNotifier for NoStateChangeNotifier {
    fn notify_changed(&self) {}
}
