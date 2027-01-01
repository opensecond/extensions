//! Domain-neutral persistence and plugin-isolated change telemetry for Theme & Appearance.

use std::collections::BTreeMap;
use std::fmt;
use std::sync::{Arc, Mutex, PoisonError};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_api::theme::ThemeChoice;
use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam};
use serde_json::Value;

/// Maximum telemetry entries retained in `plugin_theme_changes`.
const MAX_CHANGES_KEPT: usize = 200;

/// Error returned by a [`ThemeStorage`] backend.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct ThemeStorageError(pub String);

/// Domain-neutral persistence port injected by the microkernel host.
pub trait ThemeStorage: fmt::Debug + Send + Sync {
    /// Reads the saved [`ThemeChoice`] for `key`, if any.
    fn get_choice(
        &self,
        key: &str,
    ) -> BoxFuture<'_, Result<Option<ThemeChoice>, ThemeStorageError>>;

    /// Persists `choice` under `key`.
    fn set_choice(
        &self,
        key: &str,
        choice: &ThemeChoice,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>>;

    /// Appends a human-readable theme change entry to the server log.
    fn log_change(
        &self,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>>;
}

/// Narrow Core bridge receiving human-readable theme change entries for the server log.
pub trait ThemeLogSink: fmt::Debug + Send + Sync {
    /// Appends a human-readable theme change entry timestamped at `at`.
    fn log_change(
        &self,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>>;
}

/// No-op [`ThemeLogSink`] used when running [`PluginThemeStorage`] without a Core log sink.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoThemeLogSink;

impl ThemeLogSink for NoThemeLogSink {
    fn log_change(
        &self,
        _text: String,
        _at: Timestamp,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>> {
        Box::pin(async { Ok(()) })
    }
}

/// Plugin-owned [`ThemeStorage`] backed by [`PluginStoreHandle`] scoped settings and a
/// [`ThemeLogSink`].
#[derive(Clone, Debug)]
pub struct PluginThemeStorage {
    store: PluginStoreHandle,
    log: Arc<dyn ThemeLogSink>,
}

impl PluginThemeStorage {
    /// Creates a [`PluginThemeStorage`] persisting choices in `store` and forwarding change log
    /// entries to `log`.
    #[must_use]
    pub fn new(store: PluginStoreHandle, log: Arc<dyn ThemeLogSink>) -> Self {
        Self { store, log }
    }

    /// Creates a [`PluginThemeStorage`] backed solely by `store` with [`NoThemeLogSink`].
    #[must_use]
    pub fn from_plugin_store(store: PluginStoreHandle) -> Self {
        Self::new(store, Arc::new(NoThemeLogSink))
    }
}

impl ThemeStorage for PluginThemeStorage {
    fn get_choice(
        &self,
        key: &str,
    ) -> BoxFuture<'_, Result<Option<ThemeChoice>, ThemeStorageError>> {
        let key = key.to_owned();
        Box::pin(async move {
            let Some(raw) = self
                .store
                .get_setting(&key)
                .await
                .map_err(|err| ThemeStorageError(err.to_string()))?
            else {
                return Ok(None);
            };
            serde_json::from_value::<ThemeChoice>(raw)
                .map(Some)
                .map_err(|err| ThemeStorageError(err.to_string()))
        })
    }

    fn set_choice(
        &self,
        key: &str,
        choice: &ThemeChoice,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>> {
        let key = key.to_owned();
        let encoded = serde_json::to_value(choice);
        Box::pin(async move {
            let value = encoded.map_err(|err| ThemeStorageError(err.to_string()))?;
            self.store
                .set_setting(&key, value)
                .await
                .map_err(|err| ThemeStorageError(err.to_string()))
        })
    }

    fn log_change(
        &self,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>> {
        self.log.log_change(text, at)
    }
}

/// In-memory [`ThemeStorage`] implementation for standalone unit tests.
#[derive(Debug, Default)]
pub struct MemoryThemeStorage {
    state: Mutex<MemoryState>,
}

#[derive(Debug, Default)]
struct MemoryState {
    choices: BTreeMap<String, ThemeChoice>,
    logs: Vec<(String, Timestamp)>,
}

impl MemoryThemeStorage {
    /// Creates an empty in-memory theme store.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Returns all logged change lines.
    #[must_use]
    pub fn logs(&self) -> Vec<(String, Timestamp)> {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .logs
            .clone()
    }

    /// Inserts a raw [`ThemeChoice`] under `key` (used to test legacy saved values).
    pub fn seed_choice(&self, key: &str, choice: ThemeChoice) {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .choices
            .insert(key.to_owned(), choice);
    }
}

impl ThemeStorage for MemoryThemeStorage {
    fn get_choice(
        &self,
        key: &str,
    ) -> BoxFuture<'_, Result<Option<ThemeChoice>, ThemeStorageError>> {
        let key = key.to_owned();
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .choices
                .get(&key)
                .cloned())
        })
    }

    fn set_choice(
        &self,
        key: &str,
        choice: &ThemeChoice,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>> {
        let key = key.to_owned();
        let choice = choice.clone();
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .choices
                .insert(key, choice);
            Ok(())
        })
    }

    fn log_change(
        &self,
        text: String,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), ThemeStorageError>> {
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .logs
                .push((text, at));
            Ok(())
        })
    }
}

/// Plugin-isolated SQLite telemetry store backed by `plugin_theme_changes`.
#[derive(Clone, Debug)]
pub(crate) struct ThemeTelemetryStore {
    store: PluginStoreHandle,
}

impl ThemeTelemetryStore {
    pub(crate) fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    pub(crate) async fn record(
        &self,
        change_id: String,
        preset: String,
        appearance: String,
        accent: Option<String>,
        source: String,
        created_at_secs: i64,
    ) -> Result<(), PluginError> {
        let accent_param = accent.map_or(SqlParam::Null, SqlParam::Text);
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_theme_changes \
                 (change_id, preset, appearance, accent, source, created_at_secs) \
                 VALUES (?, ?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(change_id),
                    SqlParam::Text(preset),
                    SqlParam::Text(appearance),
                    accent_param,
                    SqlParam::Text(source),
                    SqlParam::Integer(created_at_secs),
                ],
            )
            .await?;
        self.prune().await
    }

    async fn prune(&self) -> Result<(), PluginError> {
        let offset = i64::try_from(MAX_CHANGES_KEPT).unwrap_or(200);
        let stale = self
            .store
            .query(
                "SELECT change_id FROM plugin_theme_changes \
                 ORDER BY created_at_secs DESC, change_id DESC \
                 LIMIT 50 OFFSET ?",
                vec![SqlParam::Integer(offset)],
            )
            .await?;
        for row in stale {
            if let Some(id) = row.get("change_id").and_then(Value::as_str) {
                let _ = self
                    .store
                    .execute(
                        "DELETE FROM plugin_theme_changes WHERE change_id = ?",
                        vec![SqlParam::Text(id.to_owned())],
                    )
                    .await?;
            }
        }
        Ok(())
    }

    #[cfg(test)]
    pub(crate) async fn count(&self) -> Result<usize, PluginError> {
        let rows = self
            .store
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_theme_changes",
                Vec::new(),
            )
            .await?;
        let cnt = rows
            .first()
            .and_then(|r| r.get("cnt"))
            .and_then(Value::as_i64)
            .unwrap_or(0)
            .max(0);
        Ok(usize::try_from(cnt).unwrap_or(0))
    }
}

#[cfg(test)]
mod tests {
    use opensecond_api::theme::Appearance;
    use opensecond_core::ManualClock;
    use opensecond_plugin_sdk::{PluginStorageBackend, SqlRow};
    use serde_json::json;

    use super::*;
    use crate::service::{THEME_KEY, ThemeService};

    #[derive(Debug, Default)]
    struct InMemoryPluginBackend {
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl PluginStorageBackend for InMemoryPluginBackend {
        fn plugin_id(&self) -> &'static str {
            "theme"
        }

        fn table_prefix(&self) -> &'static str {
            "plugin_theme_"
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

    #[derive(Debug, Default)]
    struct RecordingLogSink {
        entries: Mutex<Vec<(String, Timestamp)>>,
    }

    impl ThemeLogSink for RecordingLogSink {
        fn log_change(
            &self,
            text: String,
            at: Timestamp,
        ) -> BoxFuture<'_, Result<(), ThemeStorageError>> {
            Box::pin(async move {
                self.entries
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .push((text, at));
                Ok(())
            })
        }
    }

    #[tokio::test]
    async fn plugin_theme_storage_round_trips_choices_and_forwards_logs() {
        let handle = PluginStoreHandle::new(Arc::new(InMemoryPluginBackend::default()));
        let log = Arc::new(RecordingLogSink::default());
        let storage = Arc::new(PluginThemeStorage::new(handle.clone(), log.clone()));

        assert_eq!(storage.get_choice(THEME_KEY).await.unwrap(), None);

        let now: Timestamp = "2026-10-21T10:00:00Z".parse().unwrap();
        let svc = ThemeService::new(storage.clone(), Arc::new(ManualClock::new(now)));
        let saved = svc
            .change(
                &json!({ "preset": "teal", "appearance": "dark", "accent": "#3366FF" }),
                false,
            )
            .await
            .unwrap();
        assert_eq!(saved.preset, "teal");
        assert_eq!(saved.appearance, Appearance::Dark);
        assert_eq!(saved.accent.as_deref(), Some("#3366FF"));

        let reloaded = svc.choice().await.unwrap();
        assert_eq!(reloaded, saved);
        let logs = log.entries.lock().unwrap().clone();
        assert_eq!(logs.len(), 1);
        assert_eq!(logs[0].0, "The theme is now teal with #3366FF, dark");
        assert_eq!(logs[0].1, now);

        // Family scoping persists under `theme:<person>` without colliding with owner `theme`.
        let alex = svc.for_person("alex");
        alex.change(&json!({ "preset": "green" }), false)
            .await
            .unwrap();
        assert_eq!(alex.choice().await.unwrap().preset, "green");
        assert_eq!(svc.choice().await.unwrap().preset, "teal");

        // `from_plugin_store` works standalone with `NoThemeLogSink`.
        let standalone = PluginThemeStorage::from_plugin_store(handle);
        assert_eq!(standalone.get_choice(THEME_KEY).await.unwrap(), Some(saved));
        standalone
            .log_change("ignored".to_owned(), now)
            .await
            .unwrap();
    }
}
