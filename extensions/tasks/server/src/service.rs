//! Service facade delegating Tasks plugin operations through [`TasksHostPort`].

use std::fmt;
use std::sync::Arc;

use crate::host::{NoTasksHost, TasksHostPort, TasksSummary};

/// Cloneable service wrapping a host-provided [`TasksHostPort`].
#[derive(Clone)]
pub struct TasksPluginService {
    host: Arc<dyn TasksHostPort>,
}

impl fmt::Debug for TasksPluginService {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("TasksPluginService").finish_non_exhaustive()
    }
}

impl Default for TasksPluginService {
    fn default() -> Self {
        Self::new(Arc::new(NoTasksHost))
    }
}

impl TasksPluginService {
    /// Creates a new [`TasksPluginService`] backed by `host`.
    #[must_use]
    pub fn new(host: Arc<dyn TasksHostPort>) -> Self {
        Self { host }
    }

    /// Returns aggregate counts for tasks, goals, issues, and open proposals.
    ///
    /// # Errors
    ///
    /// Returns an error string if the bound [`TasksHostPort`] fails to load summary counts.
    pub async fn summary(&self) -> Result<TasksSummary, String> {
        self.host.summary().await
    }

    /// Forwards a room deletion event to the bound [`TasksHostPort`].
    ///
    /// # Errors
    ///
    /// Returns an error string if the bound [`TasksHostPort`] fails to process the deletion.
    pub async fn on_room_deleted(&self, room_id: i64) -> Result<(), String> {
        self.host.on_room_deleted(room_id).await
    }

    /// Forwards a space deletion event to the bound [`TasksHostPort`].
    ///
    /// # Errors
    ///
    /// Returns an error string if the bound [`TasksHostPort`] fails to process the deletion.
    pub async fn on_space_deleted(&self, space_id: i64) -> Result<(), String> {
        self.host.on_space_deleted(space_id).await
    }

    /// Forwards a runner lifecycle transition to the bound [`TasksHostPort`].
    ///
    /// # Errors
    ///
    /// Returns an error string if the bound [`TasksHostPort`] fails to handle the transition.
    pub async fn on_run_lifecycle(
        &self,
        run_id: &str,
        room_id: Option<i64>,
        state: &str,
        summary: Option<&str>,
    ) -> Result<(), String> {
        self.host
            .on_run_lifecycle(run_id, room_id, state, summary)
            .await
    }

    /// Returns the subset of `open_room_ids` currently linked to active task threads.
    ///
    /// # Errors
    ///
    /// Returns an error string if the bound [`TasksHostPort`] fails to query active threads.
    pub async fn active_thread_ids_from(&self, open_room_ids: &[i64]) -> Result<Vec<i64>, String> {
        self.host.active_thread_ids_from(open_room_ids).await
    }
}
