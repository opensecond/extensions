//! Zero-database host port traits and summary DTO for `opensecond-plugin-tasks`.

use std::pin::Pin;

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Aggregate workspace counts exposed by `GET /api/plugins/tasks/summary`.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TasksSummary {
    /// Count of currently active tasks.
    pub active_count: u64,
    /// Count of tasks waiting on user or external input.
    pub waiting_count: u64,
    /// Count of completed tasks.
    pub done_count: u64,
    /// Count of tracked goals.
    pub goals_count: u64,
    /// Count of tracked issues / work items.
    pub issues_count: u64,
    /// Count of unresolved proposals awaiting review.
    pub open_proposals_count: u64,
}

/// Host port implemented by the kernel to supply task summary metrics and receive lifecycle
/// notifications without exposing database handles to the plugin crate.
pub trait TasksHostPort: Send + Sync + 'static {
    /// Returns aggregate counts for tasks, goals, issues, and open proposals.
    fn summary(&self) -> Pin<Box<dyn Future<Output = Result<TasksSummary, String>> + Send + '_>>;

    /// Notifies the Tasks domain that a room with `room_id` was deleted.
    fn on_room_deleted(
        &self,
        room_id: i64,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>>;

    /// Notifies the Tasks domain that a space with `space_id` was deleted.
    fn on_space_deleted(
        &self,
        space_id: i64,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>>;

    /// Reports a runner lifecycle transition associated with `run_id`.
    fn on_run_lifecycle(
        &self,
        run_id: &str,
        room_id: Option<i64>,
        state: &str,
        summary: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>>;

    /// Filters `open_room_ids` down to those currently linked to active task threads.
    fn active_thread_ids_from(
        &self,
        open_room_ids: &[i64],
    ) -> Pin<Box<dyn Future<Output = Result<Vec<i64>, String>> + Send + '_>>;
}

/// No-op [`TasksHostPort`] used for standalone plugin tests and default bindings.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoTasksHost;

impl TasksHostPort for NoTasksHost {
    fn summary(&self) -> Pin<Box<dyn Future<Output = Result<TasksSummary, String>> + Send + '_>> {
        Box::pin(async { Ok(TasksSummary::default()) })
    }

    fn on_room_deleted(
        &self,
        _room_id: i64,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>> {
        Box::pin(async { Ok(()) })
    }

    fn on_space_deleted(
        &self,
        _space_id: i64,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>> {
        Box::pin(async { Ok(()) })
    }

    fn on_run_lifecycle(
        &self,
        _run_id: &str,
        _room_id: Option<i64>,
        _state: &str,
        _summary: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>> {
        Box::pin(async { Ok(()) })
    }

    fn active_thread_ids_from(
        &self,
        _open_room_ids: &[i64],
    ) -> Pin<Box<dyn Future<Output = Result<Vec<i64>, String>> + Send + '_>> {
        Box::pin(async { Ok(Vec::new()) })
    }
}
