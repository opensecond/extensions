//! Kernel-supplied storage and task-closure ports for Personal Health & Screen Time.

use std::fmt;
use std::sync::{Arc, PoisonError, RwLock};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_plugin_sdk::{PluginStoreHandle, SqlParam};
use serde_json::Value;

use crate::ingest::HealthProject;

/// Failure reading or writing health/screen-time storage.
#[derive(Clone, Debug, thiserror::Error)]
#[error("{0}")]
pub struct HealthStorageError(pub String);

/// Storage backend for daily health summaries, screen time, settings, and activity notes.
pub trait HealthDataStorage: fmt::Debug + Send + Sync {
    /// Stores each `(date, json_data)` health summary at `at` (replacing existing day rows).
    fn put_health_days(
        &self,
        days: Vec<(String, String)>,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HealthStorageError>>;

    /// Reads the stored JSON string for a single health summary `date`.
    fn health_day<'a>(
        &'a self,
        date: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, HealthStorageError>>;

    /// Reads the newest `limit` health summary JSON strings, newest first.
    fn recent_health_days(
        &self,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<String>, HealthStorageError>>;

    /// Stores each `(date, device, json_data)` screen-time entry at `at`.
    fn put_screentime_days(
        &self,
        days: Vec<(String, String, String)>,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HealthStorageError>>;

    /// Reads screen-time JSON strings from `from` (`YYYY-MM-DD`) onward, newest first.
    fn screentime_since<'a>(
        &'a self,
        from: &'a str,
    ) -> BoxFuture<'a, Result<Vec<String>, HealthStorageError>>;

    /// Reads a JSON-encoded kernel setting by key.
    fn get_setting_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, HealthStorageError>>;

    /// Writes a JSON-encoded kernel setting by key.
    fn set_setting_json<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), HealthStorageError>>;

    /// Removes a kernel setting by key.
    fn remove_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), HealthStorageError>>;

    /// Records a human-readable activity log entry.
    fn record_activity(&self, note: String) -> BoxFuture<'_, Result<(), HealthStorageError>>;
}

/// Optional host sink receiving short human-readable activity log lines from health ingestion and
/// automatic walk-task closures.
pub trait HealthActivitySink: fmt::Debug + Send + Sync {
    /// Records one activity log line.
    fn note(&self, text: String) -> BoxFuture<'_, Result<(), HealthStorageError>>;
}

/// Plugin-isolated SQLite [`HealthDataStorage`] backed by `plugin_health_days`,
/// `plugin_health_screentime`, and plugin-scoped settings over [`PluginStoreHandle`].
#[derive(Clone, Debug)]
pub struct PluginHealthDataStorage {
    store: PluginStoreHandle,
    activity: Arc<RwLock<Option<Arc<dyn HealthActivitySink>>>>,
}

impl PluginHealthDataStorage {
    /// Creates a plugin-scoped health and screen-time store over `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self {
            store,
            activity: Arc::new(RwLock::new(None)),
        }
    }

    /// Attaches an optional host activity log sink.
    #[must_use]
    pub fn with_activity(self, sink: Arc<dyn HealthActivitySink>) -> Self {
        self.set_activity(sink);
        self
    }

    /// Binds or replaces the optional host activity log sink.
    pub fn set_activity(&self, sink: Arc<dyn HealthActivitySink>) {
        *self
            .activity
            .write()
            .unwrap_or_else(PoisonError::into_inner) = Some(sink);
    }
}

impl HealthDataStorage for PluginHealthDataStorage {
    fn put_health_days(
        &self,
        days: Vec<(String, String)>,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HealthStorageError>> {
        Box::pin(async move {
            let at_ms = at.as_millisecond();
            for (date, data) in days {
                let _ = self
                    .store
                    .execute(
                        "INSERT OR REPLACE INTO plugin_health_days (date, data, at) \
                         VALUES (?, ?, ?)",
                        vec![
                            SqlParam::Text(date),
                            SqlParam::Text(data),
                            SqlParam::Integer(at_ms),
                        ],
                    )
                    .await
                    .map_err(|err| HealthStorageError(err.to_string()))?;
            }
            Ok(())
        })
    }

    fn health_day<'a>(
        &'a self,
        date: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, HealthStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT data FROM plugin_health_days WHERE date = ? LIMIT 1",
                    vec![SqlParam::Text(date.to_owned())],
                )
                .await
                .map_err(|err| HealthStorageError(err.to_string()))?;
            Ok(rows
                .first()
                .and_then(|row| row.get("data"))
                .and_then(Value::as_str)
                .map(str::to_owned))
        })
    }

    fn recent_health_days(
        &self,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<String>, HealthStorageError>> {
        Box::pin(async move {
            let capped = i64::try_from(limit).unwrap_or(i64::MAX);
            let rows = self
                .store
                .query(
                    "SELECT data FROM plugin_health_days ORDER BY date DESC LIMIT ?",
                    vec![SqlParam::Integer(capped)],
                )
                .await
                .map_err(|err| HealthStorageError(err.to_string()))?;
            Ok(rows
                .into_iter()
                .filter_map(|row| row.get("data").and_then(Value::as_str).map(str::to_owned))
                .collect())
        })
    }

    fn put_screentime_days(
        &self,
        days: Vec<(String, String, String)>,
        at: Timestamp,
    ) -> BoxFuture<'_, Result<(), HealthStorageError>> {
        Box::pin(async move {
            let at_ms = at.as_millisecond();
            for (date, device, data) in days {
                let _ = self
                    .store
                    .execute(
                        "INSERT OR REPLACE INTO plugin_health_screentime \
                         (date, device, data, at) VALUES (?, ?, ?, ?)",
                        vec![
                            SqlParam::Text(date),
                            SqlParam::Text(device),
                            SqlParam::Text(data),
                            SqlParam::Integer(at_ms),
                        ],
                    )
                    .await
                    .map_err(|err| HealthStorageError(err.to_string()))?;
            }
            Ok(())
        })
    }

    fn screentime_since<'a>(
        &'a self,
        from: &'a str,
    ) -> BoxFuture<'a, Result<Vec<String>, HealthStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT data FROM plugin_health_screentime \
                     WHERE date >= ? \
                     ORDER BY date DESC, device ASC",
                    vec![SqlParam::Text(from.to_owned())],
                )
                .await
                .map_err(|err| HealthStorageError(err.to_string()))?;
            Ok(rows
                .into_iter()
                .filter_map(|row| row.get("data").and_then(Value::as_str).map(str::to_owned))
                .collect())
        })
    }

    fn get_setting_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, HealthStorageError>> {
        Box::pin(async move {
            self.store
                .get_setting(key)
                .await
                .map_err(|err| HealthStorageError(err.to_string()))
        })
    }

    fn set_setting_json<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), HealthStorageError>> {
        Box::pin(async move {
            self.store
                .set_setting(key, value)
                .await
                .map_err(|err| HealthStorageError(err.to_string()))
        })
    }

    fn remove_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), HealthStorageError>> {
        Box::pin(async move {
            self.store
                .delete_setting(key)
                .await
                .map_err(|err| HealthStorageError(err.to_string()))
        })
    }

    fn record_activity(&self, note: String) -> BoxFuture<'_, Result<(), HealthStorageError>> {
        Box::pin(async move {
            let sink = self
                .activity
                .read()
                .unwrap_or_else(PoisonError::into_inner)
                .clone();
            if let Some(sink) = sink {
                sink.note(note).await?;
            }
            Ok(())
        })
    }
}

/// Why the tasks could not be read or changed.
#[derive(Debug, thiserror::Error)]
#[error("the tasks could not be read or changed")]
pub struct WalkTaskError(#[source] pub Box<dyn std::error::Error + Send + Sync>);

/// The health project's tasks, as the walk rules use them.
pub trait WalkTasks: fmt::Debug + Send + Sync {
    /// The active project named "Health" (any case), if there is one.
    fn project(&self) -> BoxFuture<'_, Result<Option<HealthProject>, WalkTaskError>>;

    /// The project's open tasks (not subtasks), by id: their ids and titles.
    fn open_tasks(
        &self,
        project: HealthProject,
    ) -> BoxFuture<'_, Result<Vec<(i64, String)>, WalkTaskError>>;

    /// Closes `task` with `evidence` as its note, done at `done_at`.
    fn close(
        &self,
        task: i64,
        evidence: String,
        done_at: Timestamp,
    ) -> BoxFuture<'_, Result<(), WalkTaskError>>;

    /// Logs a done task `title` under `project`, with `evidence` as its note, done at
    /// `done_at`: its id.
    fn log(
        &self,
        project: HealthProject,
        title: String,
        evidence: String,
        done_at: Timestamp,
    ) -> BoxFuture<'_, Result<i64, WalkTaskError>>;
}

/// No tasks: there is no health project, so no walk closes anything.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoWalkTasks;

impl WalkTasks for NoWalkTasks {
    fn project(&self) -> BoxFuture<'_, Result<Option<HealthProject>, WalkTaskError>> {
        Box::pin(async { Ok(None) })
    }

    fn open_tasks(
        &self,
        _project: HealthProject,
    ) -> BoxFuture<'_, Result<Vec<(i64, String)>, WalkTaskError>> {
        Box::pin(async { Ok(Vec::new()) })
    }

    fn close(
        &self,
        _task: i64,
        _evidence: String,
        _done_at: Timestamp,
    ) -> BoxFuture<'_, Result<(), WalkTaskError>> {
        Box::pin(async { Ok(()) })
    }

    fn log(
        &self,
        _project: HealthProject,
        _title: String,
        _evidence: String,
        _done_at: Timestamp,
    ) -> BoxFuture<'_, Result<i64, WalkTaskError>> {
        Box::pin(async { Ok(0) })
    }
}
