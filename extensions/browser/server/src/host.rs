//! Domain-neutral storage, notifier, remote Chrome discovery, and telemetry for the Hands plugin.

use std::collections::BTreeMap;
use std::fmt;
use std::sync::{Arc, Mutex, PoisonError};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::chrome_profiles::DiscoveredBrowserProfile;
use opensecond_core::push::Alert;
use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

/// Maximum telemetry rows retained in `plugin_hands_events`.
const MAX_TELEMETRY_ROWS: usize = 200;

/// Columns selected or returned from `plugin_hands_chrome_devices`.
const CHROME_DEVICE_COLS: &str =
    "id, name, label, email, machine, os, version, agent, ext, created_at, last_seen_at";

/// Error returned by a [`HandsSettingsStorage`] or [`ChromeProfileStore`] implementation.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct HandsStorageError(pub String);

/// Narrow key-value JSON settings store for browser hold and allowed Mac app lists.
pub trait HandsSettingsStorage: fmt::Debug + Send + Sync {
    /// Reads a JSON setting value for `key`.
    fn get_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, HandsStorageError>>;

    /// Stores a JSON setting value for `key`.
    fn set_json<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>>;

    /// Removes `key`.
    fn remove_json<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), HandsStorageError>>;
}

/// In-memory [`HandsSettingsStorage`] for standalone plugin tests.
#[derive(Debug, Default)]
pub struct MemoryHandsSettings {
    values: Mutex<BTreeMap<String, Value>>,
}

impl MemoryHandsSettings {
    /// Creates an empty in-memory settings map.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }
}

impl HandsSettingsStorage for MemoryHandsSettings {
    fn get_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, HandsStorageError>> {
        Box::pin(async move {
            Ok(self
                .values
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .get(key)
                .cloned())
        })
    }

    fn set_json<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.values
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .insert(key.to_owned(), value);
            Ok(())
        })
    }

    fn remove_json<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.values
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .remove(key);
            Ok(())
        })
    }
}

/// Plugin-scoped [`HandsSettingsStorage`] backed by [`PluginStoreHandle`] settings.
#[derive(Clone, Debug)]
pub struct PluginHandsSettings {
    store: PluginStoreHandle,
}

impl PluginHandsSettings {
    /// Wraps the plugin-scoped [`PluginStoreHandle`].
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

impl HandsSettingsStorage for PluginHandsSettings {
    fn get_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, HandsStorageError>> {
        Box::pin(async move {
            self.store
                .get_setting(key)
                .await
                .map_err(|err| HandsStorageError(err.to_string()))
        })
    }

    fn set_json<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .set_setting(key, value)
                .await
                .map_err(|err| HandsStorageError(err.to_string()))
        })
    }

    fn remove_json<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .delete_setting(key)
                .await
                .map_err(|err| HandsStorageError(err.to_string()))
        })
    }
}

/// Narrow activity log and push alert sink used by browser and Mac surfaces.
pub trait HandsNotifier: fmt::Debug + Send + Sync {
    /// Records an activity line.
    fn log_activity(&self, line: String) -> BoxFuture<'_, Result<(), HandsStorageError>>;

    /// Sends a push alert to the owner's phones (when push delivery is configured).
    fn push_alert(&self, alert: Alert) -> BoxFuture<'_, ()>;
}

/// No-op notifier for standalone plugin tests.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoHandsNotifier;

impl HandsNotifier for NoHandsNotifier {
    fn log_activity(&self, _line: String) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async { Ok(()) })
    }

    fn push_alert(&self, _alert: Alert) -> BoxFuture<'_, ()> {
        Box::pin(async {})
    }
}

/// A paired Chrome extension profile record.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ChromeProfileRecord {
    /// Numeric profile id.
    pub id: i64,
    /// Short name (`chrome:<name>`).
    pub name: String,
    /// Optional display label.
    pub label: Option<String>,
    /// Signed-in Google email (`Some("")` when explicitly none).
    pub email: Option<String>,
    /// Machine label where this profile runs.
    pub machine: Option<String>,
    /// Operating system reported by the extension.
    pub os: Option<String>,
    /// Extension version.
    pub version: Option<String>,
    /// Browser version string.
    pub agent: Option<String>,
    /// Extension id.
    pub ext: Option<String>,
    /// When the profile was paired.
    pub created: Timestamp,
    /// When the profile last connected.
    pub seen: Option<Timestamp>,
}

impl ChromeProfileRecord {
    /// Display label, falling back to `name`.
    #[must_use]
    pub fn label(&self) -> &str {
        self.label
            .as_deref()
            .filter(|l| !l.is_empty())
            .unwrap_or(&self.name)
    }
}

/// Metadata reported by the Chrome extension on hello.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ChromeProfileAbout {
    /// Extension version.
    pub version: Option<String>,
    /// Google account email.
    pub email: Option<String>,
    /// Operating system.
    pub os: Option<String>,
    /// Browser version string.
    pub agent: Option<String>,
    /// Extension id.
    pub ext: Option<String>,
}

/// Persistence port for paired Chrome profiles and per-task browser bindings.
pub trait ChromeProfileStore: fmt::Debug + Send + Sync {
    /// Lists every active (non-revoked) paired profile, oldest first.
    fn profiles(&self) -> BoxFuture<'_, Result<Vec<ChromeProfileRecord>, HandsStorageError>>;

    /// Returns active profile `id`.
    fn profile(
        &self,
        id: i64,
    ) -> BoxFuture<'_, Result<Option<ChromeProfileRecord>, HandsStorageError>>;

    /// Returns active profile whose token hashes to `hash`.
    fn by_token<'a>(
        &'a self,
        hash: &'a str,
    ) -> BoxFuture<'a, Result<Option<ChromeProfileRecord>, HandsStorageError>>;

    /// Inserts a newly paired profile.
    fn insert<'a>(
        &'a self,
        name: &'a str,
        label: &'a str,
        hash: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<ChromeProfileRecord, HandsStorageError>>;

    /// Updates a profile's token hash on re-pair.
    fn set_token<'a>(
        &'a self,
        id: i64,
        hash: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>>;

    /// Marks profile `id` revoked at `at` and clears task assignments pointing to it.
    fn revoke(&self, id: i64, at: Timestamp) -> BoxFuture<'_, Result<(), HandsStorageError>>;

    /// Renames profile `id`.
    fn rename<'a>(
        &'a self,
        id: i64,
        name: &'a str,
        label: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>>;

    /// Stores metadata reported by profile `id`.
    fn about(
        &self,
        id: i64,
        about: ChromeProfileAbout,
    ) -> BoxFuture<'_, Result<(), HandsStorageError>>;

    /// Sets the machine label for profile `id`.
    fn set_machine<'a>(
        &'a self,
        id: i64,
        machine: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>>;

    /// Updates the last-seen timestamp for profile `id`.
    fn seen(&self, id: i64, at: Timestamp) -> BoxFuture<'_, Result<(), HandsStorageError>>;

    /// Returns the browser id assigned to `task` (`Some(0)` = own browser).
    fn task_browser(&self, task: i64) -> BoxFuture<'_, Result<Option<i64>, HandsStorageError>>;

    /// Assigns `task` to `device` (`0` = own browser) at `at`.
    fn set_task_browser(
        &self,
        task: i64,
        device: i64,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HandsStorageError>>;

    /// Clears `task`'s browser assignment.
    fn clear_task_browser(&self, task: i64) -> BoxFuture<'_, Result<(), HandsStorageError>>;

    /// Lists task ids assigned to `device`.
    fn tasks_of(&self, device: i64) -> BoxFuture<'_, Result<Vec<i64>, HandsStorageError>>;

    /// Moves all tasks assigned to `from` over to `to`.
    fn move_tasks(&self, from: i64, to: i64) -> BoxFuture<'_, Result<(), HandsStorageError>>;
}

/// In-memory [`ChromeProfileStore`] for standalone plugin tests.
#[derive(Debug, Default)]
pub struct MemoryChromeStore {
    inner: Mutex<MemoryChromeState>,
}

#[derive(Debug, Default)]
struct MemoryChromeState {
    next_id: i64,
    profiles: Vec<(ChromeProfileRecord, String, bool)>,
    task_browsers: BTreeMap<i64, i64>,
}

impl MemoryChromeStore {
    /// Creates an empty in-memory Chrome profile store.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, MemoryChromeState> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl ChromeProfileStore for MemoryChromeStore {
    fn profiles(&self) -> BoxFuture<'_, Result<Vec<ChromeProfileRecord>, HandsStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .profiles
                .iter()
                .filter(|(_, _, revoked)| !revoked)
                .map(|(rec, _, _)| rec.clone())
                .collect())
        })
    }

    fn profile(
        &self,
        id: i64,
    ) -> BoxFuture<'_, Result<Option<ChromeProfileRecord>, HandsStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .profiles
                .iter()
                .find(|(rec, _, revoked)| !revoked && rec.id == id)
                .map(|(rec, _, _)| rec.clone()))
        })
    }

    fn by_token<'a>(
        &'a self,
        hash: &'a str,
    ) -> BoxFuture<'a, Result<Option<ChromeProfileRecord>, HandsStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .profiles
                .iter()
                .find(|(_, tok, revoked)| !revoked && tok == hash)
                .map(|(rec, _, _)| rec.clone()))
        })
    }

    fn insert<'a>(
        &'a self,
        name: &'a str,
        label: &'a str,
        hash: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<ChromeProfileRecord, HandsStorageError>> {
        Box::pin(async move {
            let mut state = self.lock();
            state.next_id += 1;
            let rec = ChromeProfileRecord {
                id: state.next_id,
                name: name.to_owned(),
                label: Some(label.to_owned()),
                email: None,
                machine: None,
                os: None,
                version: None,
                agent: None,
                ext: None,
                created: at,
                seen: None,
            };
            state.profiles.push((rec.clone(), hash.to_owned(), false));
            Ok(rec)
        })
    }

    fn set_token<'a>(
        &'a self,
        id: i64,
        hash: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            if let Some((_, tok, _)) = self
                .lock()
                .profiles
                .iter_mut()
                .find(|(rec, _, revoked)| !revoked && rec.id == id)
            {
                hash.clone_into(tok);
            }
            Ok(())
        })
    }

    fn revoke(&self, id: i64, _at: Timestamp) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            let mut state = self.lock();
            if let Some((_, _, revoked)) =
                state.profiles.iter_mut().find(|(rec, _, _)| rec.id == id)
            {
                *revoked = true;
            }
            state.task_browsers.retain(|_, dev| *dev != id);
            Ok(())
        })
    }

    fn rename<'a>(
        &'a self,
        id: i64,
        name: &'a str,
        label: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            if let Some((rec, _, _)) = self
                .lock()
                .profiles
                .iter_mut()
                .find(|(rec, _, _)| rec.id == id)
            {
                name.clone_into(&mut rec.name);
                rec.label = Some(label.to_owned());
            }
            Ok(())
        })
    }

    fn about(
        &self,
        id: i64,
        about: ChromeProfileAbout,
    ) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            if let Some((rec, _, _)) = self
                .lock()
                .profiles
                .iter_mut()
                .find(|(rec, _, _)| rec.id == id)
            {
                if let Some(v) = about.version {
                    rec.version = Some(v);
                }
                if let Some(v) = about.email {
                    rec.email = Some(v);
                }
                if let Some(v) = about.os {
                    rec.os = Some(v);
                }
                if let Some(v) = about.agent {
                    rec.agent = Some(v);
                }
                if let Some(v) = about.ext {
                    rec.ext = Some(v);
                }
            }
            Ok(())
        })
    }

    fn set_machine<'a>(
        &'a self,
        id: i64,
        machine: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            if let Some((rec, _, _)) = self
                .lock()
                .profiles
                .iter_mut()
                .find(|(rec, _, _)| rec.id == id)
            {
                rec.machine = Some(machine.to_owned());
            }
            Ok(())
        })
    }

    fn seen(&self, id: i64, at: Timestamp) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            if let Some((rec, _, _)) = self
                .lock()
                .profiles
                .iter_mut()
                .find(|(rec, _, _)| rec.id == id)
            {
                rec.seen = Some(at);
            }
            Ok(())
        })
    }

    fn task_browser(&self, task: i64) -> BoxFuture<'_, Result<Option<i64>, HandsStorageError>> {
        Box::pin(async move { Ok(self.lock().task_browsers.get(&task).copied()) })
    }

    fn set_task_browser(
        &self,
        task: i64,
        device: i64,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.lock().task_browsers.insert(task, device);
            Ok(())
        })
    }

    fn clear_task_browser(&self, task: i64) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.lock().task_browsers.remove(&task);
            Ok(())
        })
    }

    fn tasks_of(&self, device: i64) -> BoxFuture<'_, Result<Vec<i64>, HandsStorageError>> {
        Box::pin(async move {
            Ok(self
                .lock()
                .task_browsers
                .iter()
                .filter(|(_, dev)| **dev == device)
                .map(|(task, _)| *task)
                .collect())
        })
    }

    fn move_tasks(&self, from: i64, to: i64) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            for dev in self.lock().task_browsers.values_mut() {
                if *dev == from {
                    *dev = to;
                }
            }
            Ok(())
        })
    }
}

/// Plugin-owned [`ChromeProfileStore`] backed by `plugin_hands_chrome_devices` via
/// [`PluginStoreHandle`] and an in-memory per-task browser assignment map.
#[derive(Clone, Debug)]
pub struct PluginChromeProfileStore {
    store: PluginStoreHandle,
    task_browsers: Arc<Mutex<BTreeMap<i64, i64>>>,
}

impl PluginChromeProfileStore {
    /// Creates a plugin-owned Chrome profile store backed by `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self {
            store,
            task_browsers: Arc::default(),
        }
    }
}

fn decode_chrome_profile_row(row: &SqlRow) -> Result<ChromeProfileRecord, HandsStorageError> {
    let id = req_i64(row, "id")?;
    let name = req_string(row, "name")?;
    let label = opt_string(row, "label")?;
    let email = opt_string(row, "email")?;
    let machine = opt_string(row, "machine")?;
    let os = opt_string(row, "os")?;
    let version = opt_string(row, "version")?;
    let agent = opt_string(row, "agent")?;
    let ext = opt_string(row, "ext")?;
    let created_ms = req_i64(row, "created_at")?;
    let created = decode_timestamp(created_ms, "created_at")?;
    let seen = opt_i64(row, "last_seen_at")?
        .map(|ms| decode_timestamp(ms, "last_seen_at"))
        .transpose()?;

    Ok(ChromeProfileRecord {
        id,
        name,
        label,
        email,
        machine,
        os,
        version,
        agent,
        ext,
        created,
        seen,
    })
}

fn decode_timestamp(ms: i64, column: &str) -> Result<Timestamp, HandsStorageError> {
    Timestamp::from_millisecond(ms).map_err(|_| {
        HandsStorageError(format!(
            "out-of-range Unix epoch ms {ms} in plugin_hands_chrome_devices.{column}"
        ))
    })
}

fn req_i64(row: &SqlRow, col: &str) -> Result<i64, HandsStorageError> {
    row.get(col).and_then(Value::as_i64).ok_or_else(|| {
        HandsStorageError(format!(
            "missing integer '{col}' in plugin_hands_chrome_devices row"
        ))
    })
}

fn opt_i64(row: &SqlRow, col: &str) -> Result<Option<i64>, HandsStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v.as_i64().map(Some).ok_or_else(|| {
            HandsStorageError(format!(
                "expected integer or null '{col}' in plugin_hands_chrome_devices row"
            ))
        }),
    }
}

fn req_string(row: &SqlRow, col: &str) -> Result<String, HandsStorageError> {
    row.get(col)
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .ok_or_else(|| {
            HandsStorageError(format!(
                "missing text '{col}' in plugin_hands_chrome_devices row"
            ))
        })
}

fn opt_string(row: &SqlRow, col: &str) -> Result<Option<String>, HandsStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v.as_str().map(|s| Some(s.to_owned())).ok_or_else(|| {
            HandsStorageError(format!(
                "expected text or null '{col}' in plugin_hands_chrome_devices row"
            ))
        }),
    }
}

impl ChromeProfileStore for PluginChromeProfileStore {
    fn profiles(&self) -> BoxFuture<'_, Result<Vec<ChromeProfileRecord>, HandsStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {CHROME_DEVICE_COLS} FROM plugin_hands_chrome_devices \
                 WHERE revoked_at IS NULL ORDER BY created_at ASC, id ASC"
            );
            let rows = self
                .store
                .query(&sql, vec![])
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            rows.iter().map(decode_chrome_profile_row).collect()
        })
    }

    fn profile(
        &self,
        id: i64,
    ) -> BoxFuture<'_, Result<Option<ChromeProfileRecord>, HandsStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {CHROME_DEVICE_COLS} FROM plugin_hands_chrome_devices \
                 WHERE id = ?1 AND revoked_at IS NULL LIMIT 1"
            );
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Integer(id)])
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            rows.first().map(decode_chrome_profile_row).transpose()
        })
    }

    fn by_token<'a>(
        &'a self,
        hash: &'a str,
    ) -> BoxFuture<'a, Result<Option<ChromeProfileRecord>, HandsStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {CHROME_DEVICE_COLS} FROM plugin_hands_chrome_devices \
                 WHERE token = ?1 AND revoked_at IS NULL LIMIT 1"
            );
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Text(hash.to_owned())])
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            rows.first().map(decode_chrome_profile_row).transpose()
        })
    }

    fn insert<'a>(
        &'a self,
        name: &'a str,
        label: &'a str,
        hash: &'a str,
        at: Timestamp,
    ) -> BoxFuture<'a, Result<ChromeProfileRecord, HandsStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "INSERT INTO plugin_hands_chrome_devices (name, label, token, created_at) \
                 VALUES (?1, ?2, ?3, ?4) RETURNING {CHROME_DEVICE_COLS}"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(name.to_owned()),
                        SqlParam::Text(label.to_owned()),
                        SqlParam::Text(hash.to_owned()),
                        SqlParam::Integer(at.as_millisecond()),
                    ],
                )
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            let row = rows.first().ok_or_else(|| {
                HandsStorageError(
                    "INSERT INTO plugin_hands_chrome_devices returned no row".to_owned(),
                )
            })?;
            decode_chrome_profile_row(row)
        })
    }

    fn set_token<'a>(
        &'a self,
        id: i64,
        hash: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_hands_chrome_devices SET token = ?1 \
                     WHERE id = ?2 AND revoked_at IS NULL",
                    vec![SqlParam::Text(hash.to_owned()), SqlParam::Integer(id)],
                )
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn revoke(&self, id: i64, at: Timestamp) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_hands_chrome_devices SET revoked_at = ?1 WHERE id = ?2",
                    vec![
                        SqlParam::Integer(at.as_millisecond()),
                        SqlParam::Integer(id),
                    ],
                )
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn rename<'a>(
        &'a self,
        id: i64,
        name: &'a str,
        label: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_hands_chrome_devices SET name = ?1, label = ?2 WHERE id = ?3",
                    vec![
                        SqlParam::Text(name.to_owned()),
                        SqlParam::Text(label.to_owned()),
                        SqlParam::Integer(id),
                    ],
                )
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn about(
        &self,
        id: i64,
        about: ChromeProfileAbout,
    ) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            let mut set_clauses = Vec::new();
            let mut params = Vec::new();
            for (column, value) in [
                ("version", about.version),
                ("email", about.email),
                ("os", about.os),
                ("agent", about.agent),
                ("ext", about.ext),
            ] {
                if let Some(val) = value {
                    params.push(SqlParam::Text(val));
                    set_clauses.push(format!("{column} = ?{}", params.len()));
                }
            }
            if !set_clauses.is_empty() {
                params.push(SqlParam::Integer(id));
                let sql = format!(
                    "UPDATE plugin_hands_chrome_devices SET {} WHERE id = ?{}",
                    set_clauses.join(", "),
                    params.len()
                );
                self.store
                    .execute(&sql, params)
                    .await
                    .map_err(|err| HandsStorageError(err.to_string()))?;
            }
            Ok(())
        })
    }

    fn set_machine<'a>(
        &'a self,
        id: i64,
        machine: &'a str,
    ) -> BoxFuture<'a, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_hands_chrome_devices SET machine = ?1 WHERE id = ?2",
                    vec![SqlParam::Text(machine.to_owned()), SqlParam::Integer(id)],
                )
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn seen(&self, id: i64, at: Timestamp) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_hands_chrome_devices SET last_seen_at = ?1 WHERE id = ?2",
                    vec![
                        SqlParam::Integer(at.as_millisecond()),
                        SqlParam::Integer(id),
                    ],
                )
                .await
                .map_err(|err| HandsStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn task_browser(&self, task: i64) -> BoxFuture<'_, Result<Option<i64>, HandsStorageError>> {
        let found = self
            .task_browsers
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(&task)
            .copied();
        Box::pin(async move { Ok(found) })
    }

    fn set_task_browser(
        &self,
        task: i64,
        device: i64,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        self.task_browsers
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(task, device);
        Box::pin(async { Ok(()) })
    }

    fn clear_task_browser(&self, task: i64) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        self.task_browsers
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .remove(&task);
        Box::pin(async { Ok(()) })
    }

    fn tasks_of(&self, device: i64) -> BoxFuture<'_, Result<Vec<i64>, HandsStorageError>> {
        let tasks: Vec<i64> = self
            .task_browsers
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .iter()
            .filter_map(|(&task, &dev)| (dev == device).then_some(task))
            .collect();
        Box::pin(async move { Ok(tasks) })
    }

    fn move_tasks(&self, from: i64, to: i64) -> BoxFuture<'_, Result<(), HandsStorageError>> {
        let mut map = self
            .task_browsers
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        for dev in map.values_mut() {
            if *dev == from {
                *dev = to;
            }
        }
        Box::pin(async { Ok(()) })
    }
}

/// Port fetching locally discovered Chrome profiles from connected runners.
pub trait RemoteChromeDiscoveryPort: fmt::Debug + Send + Sync {
    /// Returns `(profile, machine_label)` pairs discovered across connected runners.
    fn discover_remote(&self) -> BoxFuture<'_, Vec<(DiscoveredBrowserProfile, String)>>;
}

/// No remote runner discovery port configured.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoRemoteChromeDiscovery;

impl RemoteChromeDiscoveryPort for NoRemoteChromeDiscovery {
    fn discover_remote(&self) -> BoxFuture<'_, Vec<(DiscoveredBrowserProfile, String)>> {
        Box::pin(async { Vec::new() })
    }
}

/// Narrow guard port used by `browser_gate` to re-raise or clear a pending Go ahead card.
pub trait BrowserGateControl: fmt::Debug + Send + Sync {
    /// Re-raises task `task`'s pending Go ahead card.
    fn reraise(&self, task: i64) -> BoxFuture<'_, Result<String, String>>;

    /// Clears task `task`'s pending Go ahead card.
    fn clear_gate(&self, task: i64) -> BoxFuture<'_, Result<String, String>>;
}

/// Default no-op [`BrowserGateControl`] when the host guard is not bound.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoBrowserGateControl;

impl BrowserGateControl for NoBrowserGateControl {
    fn reraise(&self, _task: i64) -> BoxFuture<'_, Result<String, String>> {
        Box::pin(async { Err("browser gate control is not bound".to_owned()) })
    }

    fn clear_gate(&self, _task: i64) -> BoxFuture<'_, Result<String, String>> {
        Box::pin(async { Err("browser gate control is not bound".to_owned()) })
    }
}

/// Bounded telemetry store backed by `plugin_hands_events`.
#[derive(Clone, Debug)]
pub struct HandsTelemetryStore {
    store: PluginStoreHandle,
}

impl HandsTelemetryStore {
    /// Wraps the plugin-scoped SQLite handle.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    /// Inserts a surface event row and prunes rows beyond `MAX_TELEMETRY_ROWS`.
    ///
    /// # Errors
    ///
    /// [`PluginError`] when the underlying plugin store query fails.
    pub async fn record(
        &self,
        id: String,
        surface: &str,
        action: &str,
        detail: Option<&str>,
        recorded_at: Timestamp,
    ) -> Result<(), PluginError> {
        self.store
            .execute(
                "INSERT INTO plugin_hands_events (id, surface, action, detail, recorded_at) \
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                vec![
                    SqlParam::Text(id),
                    SqlParam::Text(surface.to_owned()),
                    SqlParam::Text(action.to_owned()),
                    detail.map_or(SqlParam::Null, |v| SqlParam::Text(v.to_owned())),
                    SqlParam::Text(recorded_at.to_string()),
                ],
            )
            .await?;
        self.store
            .execute(
                "DELETE FROM plugin_hands_events WHERE id NOT IN (\
                 SELECT id FROM plugin_hands_events ORDER BY recorded_at DESC LIMIT ?1)",
                vec![SqlParam::Integer(
                    i64::try_from(MAX_TELEMETRY_ROWS).unwrap_or(200),
                )],
            )
            .await?;
        Ok(())
    }

    /// Counts retained telemetry rows.
    ///
    /// # Errors
    ///
    /// [`PluginError`] when the underlying plugin store query fails.
    pub async fn count(&self) -> Result<i64, PluginError> {
        let rows = self
            .store
            .query("SELECT COUNT(*) AS cnt FROM plugin_hands_events", vec![])
            .await?;
        Ok(rows
            .first()
            .and_then(|row| row.get("cnt"))
            .and_then(Value::as_i64)
            .unwrap_or(0))
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, Mutex, PoisonError};

    use futures_util::future::BoxFuture;
    use jiff::{SignedDuration, Timestamp};
    use opensecond_plugin_sdk::{
        PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::{Value, json};

    use super::*;

    const MIGRATION_0001: &str = include_str!("../migrations/0001_hands_tables.sql");
    const MIGRATION_0002: &str = include_str!("../migrations/0002_hands_chrome_storage.sql");

    #[derive(Debug)]
    struct SqliteHandsStorage {
        conn: DatabaseConnection,
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl SqliteHandsStorage {
        async fn open() -> Result<Self, PluginError> {
            let mut opts = ConnectOptions::new("sqlite::memory:");
            opts.max_connections(1);
            let conn = Database::connect(opts)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            let storage = Self {
                conn,
                settings: Mutex::new(BTreeMap::new()),
            };
            storage.apply_script(MIGRATION_0001).await?;
            storage.apply_script(MIGRATION_0002).await?;
            Ok(storage)
        }

        async fn apply_script(&self, script: &str) -> Result<(), PluginError> {
            for raw in script.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                validate_hands_sql(trimmed)?;
                let stmt =
                    Statement::from_string(self.conn.get_database_backend(), trimmed.to_owned());
                self.conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Migration(err.to_string()))?;
            }
            Ok(())
        }
    }

    fn validate_hands_sql(sql: &str) -> Result<(), PluginError> {
        let upper = sql.to_ascii_uppercase();
        for forbidden in ["ON CONFLICT", "PRAGMA", "ATTACH", "DETACH", "REFERENCES"] {
            if upper.contains(forbidden) {
                return Err(PluginError::Storage(format!(
                    "forbidden SQL construct '{forbidden}' in: {sql}"
                )));
            }
        }

        let tokens: Vec<&str> = sql
            .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
            .filter(|t| !t.is_empty())
            .collect();

        let mut i = 0;
        while i < tokens.len() {
            let word = tokens[i].to_ascii_uppercase();
            let target = match word.as_str() {
                "FROM" | "JOIN" | "INTO" => tokens.get(i + 1).copied(),
                "UPDATE" if i == 0 => tokens.get(i + 1).copied(),
                "TABLE" | "INDEX" => {
                    let mut pos = i + 1;
                    if tokens
                        .get(pos)
                        .is_some_and(|w| w.eq_ignore_ascii_case("IF"))
                    {
                        pos += 3;
                    }
                    tokens.get(pos).copied()
                }
                "ON" if tokens
                    .first()
                    .is_some_and(|w| w.eq_ignore_ascii_case("CREATE")) =>
                {
                    tokens.get(i + 1).copied()
                }
                _ => None,
            };
            if let Some(table) = target
                && !table.starts_with("plugin_hands_")
            {
                return Err(PluginError::Storage(format!(
                    "identifier '{table}' missing required 'plugin_hands_' prefix in: {sql}"
                )));
            }
            i += 1;
        }

        Ok(())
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

    fn decode_row(row: &sea_orm::QueryResult) -> Result<SqlRow, PluginError> {
        let Some(sqlite_row) = row.try_as_sqlite_row() else {
            return Err(PluginError::Storage("expected SQLite row".to_owned()));
        };
        let mut map = BTreeMap::new();
        for (idx, col) in sqlite_row.columns().iter().enumerate() {
            let raw = sqlite_row
                .try_get_raw(idx)
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            let val = if raw.is_null() {
                Value::Null
            } else {
                match raw.type_info().name() {
                    "INTEGER" | "BOOLEAN" => {
                        let v: i64 = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        Value::from(v)
                    }
                    "REAL" => {
                        let v: f64 = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        serde_json::Number::from_f64(v).map_or(Value::Null, Value::Number)
                    }
                    "BLOB" => {
                        let bytes: Vec<u8> = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        Value::from(bytes)
                    }
                    _ => {
                        let s: String = sqlite_row
                            .try_get(idx)
                            .map_err(|err| PluginError::Storage(err.to_string()))?;
                        Value::String(s)
                    }
                }
            };
            map.insert(col.name().to_owned(), val);
        }
        Ok(map)
    }

    impl PluginStorageBackend for SqliteHandsStorage {
        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend trait signature ties return lifetime to &self"
        )]
        fn plugin_id(&self) -> &str {
            "hands"
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend trait signature ties return lifetime to &self"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_hands_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                validate_hands_sql(sql)?;
                let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
                let stmt = Statement::from_sql_and_values(
                    self.conn.get_database_backend(),
                    sql.to_owned(),
                    values,
                );
                let result = self
                    .conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Storage(err.to_string()))?;
                Ok(result.rows_affected())
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                validate_hands_sql(sql)?;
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
                rows.iter().map(decode_row).collect()
            })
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

    async fn sqlite_handle() -> PluginStoreHandle {
        PluginStoreHandle::new(Arc::new(SqliteHandsStorage::open().await.unwrap()))
    }

    #[tokio::test]
    async fn plugin_chrome_store_crud_token_and_ordering() {
        let handle = sqlite_handle().await;
        let store = PluginChromeProfileStore::new(handle);

        let t1 = Timestamp::from_millisecond(1_700_000_000_123).unwrap();
        let t2 = t1 + SignedDuration::from_secs(60);

        let work = store.insert("work", "Work", "hash-1", t2).await.unwrap();
        let personal = store
            .insert("personal", "Personal", "hash-2", t1)
            .await
            .unwrap();
        assert_ne!(work.id, personal.id);
        assert_eq!(work.name, "work");
        assert_eq!(work.label(), "Work");
        assert_eq!(work.created, t2);
        assert_eq!(work.seen, None);

        // Oldest first (`created_at ASC, id ASC`).
        let list = store.profiles().await.unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].id, personal.id);
        assert_eq!(list[1].id, work.id);

        // Profile and token lookups.
        assert_eq!(store.profile(work.id).await.unwrap(), Some(work.clone()));
        assert_eq!(store.profile(9999).await.unwrap(), None);
        assert_eq!(
            store.by_token("hash-1").await.unwrap().map(|r| r.id),
            Some(work.id)
        );
        assert_eq!(store.by_token("missing").await.unwrap(), None);

        // Re-pair updates token hash.
        store.set_token(work.id, "hash-1-new").await.unwrap();
        assert_eq!(store.by_token("hash-1").await.unwrap(), None);
        assert_eq!(
            store.by_token("hash-1-new").await.unwrap().map(|r| r.id),
            Some(work.id)
        );

        // Rename, machine, and seen timestamp.
        store.rename(work.id, "office", "Office").await.unwrap();
        store.set_machine(work.id, "laptop-1").await.unwrap();
        let seen_at = t2 + SignedDuration::from_secs(120);
        store.seen(work.id, seen_at).await.unwrap();

        let updated = store.profile(work.id).await.unwrap().unwrap();
        assert_eq!(updated.name, "office");
        assert_eq!(updated.label(), "Office");
        assert_eq!(updated.machine.as_deref(), Some("laptop-1"));
        assert_eq!(updated.seen, Some(seen_at));

        // Revoke hides the profile from profiles(), profile(), and by_token().
        let revoked_at = seen_at + SignedDuration::from_secs(30);
        store.revoke(work.id, revoked_at).await.unwrap();
        assert_eq!(store.profile(work.id).await.unwrap(), None);
        assert_eq!(store.by_token("hash-1-new").await.unwrap(), None);
        assert_eq!(store.profiles().await.unwrap().len(), 1);

        // set_token on a revoked profile does not un-revoke or re-enable lookup.
        store.set_token(work.id, "hash-after-revoke").await.unwrap();
        assert_eq!(store.by_token("hash-after-revoke").await.unwrap(), None);
    }

    #[tokio::test]
    async fn plugin_chrome_store_about_preserves_none_vs_empty_email() {
        let handle = sqlite_handle().await;
        let store = PluginChromeProfileStore::new(handle);
        let at = Timestamp::from_second(1_700_000_000).unwrap();

        let row = store.insert("work", "Work", "tok-1", at).await.unwrap();
        assert_eq!(row.email, None);

        // No-op when all fields are None.
        store
            .about(row.id, ChromeProfileAbout::default())
            .await
            .unwrap();
        let fetched = store.profile(row.id).await.unwrap().unwrap();
        assert_eq!(fetched.email, None);
        assert_eq!(fetched.version, None);

        // Populate all fields.
        store
            .about(
                row.id,
                ChromeProfileAbout {
                    version: Some("0.6.5".to_owned()),
                    email: Some("owner@example.com".to_owned()),
                    os: Some("linux".to_owned()),
                    agent: Some("Chrome/132".to_owned()),
                    ext: Some("ext-id-1".to_owned()),
                },
            )
            .await
            .unwrap();
        let fetched = store.profile(row.id).await.unwrap().unwrap();
        assert_eq!(fetched.version.as_deref(), Some("0.6.5"));
        assert_eq!(fetched.email.as_deref(), Some("owner@example.com"));
        assert_eq!(fetched.os.as_deref(), Some("linux"));
        assert_eq!(fetched.agent.as_deref(), Some("Chrome/132"));
        assert_eq!(fetched.ext.as_deref(), Some("ext-id-1"));

        // `email: None` keeps existing email while updating version.
        store
            .about(
                row.id,
                ChromeProfileAbout {
                    version: Some("0.6.6".to_owned()),
                    ..ChromeProfileAbout::default()
                },
            )
            .await
            .unwrap();
        let fetched = store.profile(row.id).await.unwrap().unwrap();
        assert_eq!(fetched.version.as_deref(), Some("0.6.6"));
        assert_eq!(fetched.email.as_deref(), Some("owner@example.com"));
        assert_eq!(fetched.os.as_deref(), Some("linux"));

        // `email: Some("")` explicitly clears email to empty string (distinct from NULL/None).
        store
            .about(
                row.id,
                ChromeProfileAbout {
                    email: Some(String::new()),
                    ..ChromeProfileAbout::default()
                },
            )
            .await
            .unwrap();
        let fetched = store.profile(row.id).await.unwrap().unwrap();
        assert_eq!(fetched.email.as_deref(), Some(""));
        assert_eq!(fetched.version.as_deref(), Some("0.6.6"));
    }

    #[tokio::test]
    async fn plugin_chrome_store_task_browser_bindings_and_move_after_revoke() {
        let handle = sqlite_handle().await;
        let store = PluginChromeProfileStore::new(handle);
        let at = Timestamp::from_second(1_700_000_000).unwrap();

        let old_dev = store.insert("old", "Old", "tok-old", at).await.unwrap();
        let new_dev = store.insert("new", "New", "tok-new", at).await.unwrap();

        assert_eq!(store.task_browser(10).await.unwrap(), None);
        store.set_task_browser(10, old_dev.id, at).await.unwrap();
        store.set_task_browser(20, old_dev.id, at).await.unwrap();
        store.set_task_browser(30, 0, at).await.unwrap();

        assert_eq!(store.task_browser(10).await.unwrap(), Some(old_dev.id));
        assert_eq!(store.tasks_of(old_dev.id).await.unwrap(), vec![10, 20]);
        assert_eq!(store.tasks_of(0).await.unwrap(), vec![30]);

        // Re-pair revokes old device and then moves tasks to the new device.
        store.revoke(old_dev.id, at).await.unwrap();
        store.move_tasks(old_dev.id, new_dev.id).await.unwrap();
        assert_eq!(store.tasks_of(old_dev.id).await.unwrap(), Vec::<i64>::new());
        assert_eq!(store.tasks_of(new_dev.id).await.unwrap(), vec![10, 20]);

        store.clear_task_browser(10).await.unwrap();
        assert_eq!(store.task_browser(10).await.unwrap(), None);
        assert_eq!(store.tasks_of(new_dev.id).await.unwrap(), vec![20]);
    }

    #[tokio::test]
    async fn plugin_hands_settings_round_trip() {
        let handle = sqlite_handle().await;
        let settings = PluginHandsSettings::new(handle);

        assert_eq!(settings.get_json("browserHold").await.unwrap(), None);

        let payload = json!({ "by": "owner", "until": 1_700_000_000_000_i64 });
        settings
            .set_json("browserHold", payload.clone())
            .await
            .unwrap();
        assert_eq!(
            settings.get_json("browserHold").await.unwrap(),
            Some(payload)
        );

        let updated = json!(["Safari", "Terminal"]);
        settings
            .set_json("browserHold", updated.clone())
            .await
            .unwrap();
        assert_eq!(
            settings.get_json("browserHold").await.unwrap(),
            Some(updated)
        );

        settings.remove_json("browserHold").await.unwrap();
        assert_eq!(settings.get_json("browserHold").await.unwrap(), None);
    }

    #[tokio::test]
    async fn hands_telemetry_store_works_with_sqlite_migrations() {
        let handle = sqlite_handle().await;
        let telemetry = HandsTelemetryStore::new(handle);
        let at = Timestamp::from_second(1_700_000_000).unwrap();

        telemetry
            .record("evt-1".to_owned(), "browser", "open", Some("tab-1"), at)
            .await
            .unwrap();
        assert_eq!(telemetry.count().await.unwrap(), 1);
    }
}
