//! Built-in Tasks microkernel plugin (`opensecond-plugin-tasks`).
//!
//! Declares plugin-private `PluginStore` tables for tasks, work items, goals, views, proposals,
//! and room links, defines the zero-database [`TasksHostPort`] boundary, wraps it in
//! [`TasksPluginService`], and exposes `GET /api/plugins/tasks/summary`.

pub mod host;
mod routes;
pub mod service;

use std::any::Any;
use std::borrow::Cow;
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    Capability, HookKind, MigrationMeta, OpenSecondPlugin, PluginContext, PluginError,
    PluginHealth, PluginManifest, PluginMigration, PluginRouter, PluginSlotKind, UiSlotDecl,
};

pub use crate::host::{NoTasksHost, TasksHostPort, TasksSummary};
pub use crate::service::TasksPluginService;

/// Canonical plugin identifier for Tasks (`plugin_tasks_*` tables, `/api/plugins/tasks/*` routes).
pub const TASKS_PLUGIN_ID: &str = "tasks";

const TASKS_CAPABILITIES: &[Capability] = &[
    Capability::ReadTasks,
    Capability::RegisterRoutes,
    Capability::PluginStorage,
];

const TASKS_HOOKS: &[HookKind] = &[];

const TASKS_MIGRATIONS: &[MigrationMeta] = &[MigrationMeta {
    version: 1,
    name: Cow::Borrowed("plugin_tasks_tables"),
}];

const TASKS_UI_SLOTS: &[UiSlotDecl] = &[UiSlotDecl {
    slot: PluginSlotKind::SidebarSection,
    slot_id: Cow::Borrowed("tasks-sidebar"),
    title: Cow::Borrowed("Tasks"),
    description: Some(Cow::Borrowed(
        "Active tasks, waiting items, goals, issues, and open proposals.",
    )),
    route: Some(Cow::Borrowed("/api/plugins/tasks/summary")),
    priority: 20,
}];

/// Static microkernel manifest declared by [`TasksPlugin`].
pub const TASKS_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(TASKS_PLUGIN_ID),
    name: Cow::Borrowed("Tasks"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Tasks, work items, goals, saved views, proposals, room links, and summary metrics.",
    ),
    capabilities: Cow::Borrowed(TASKS_CAPABILITIES),
    hooks: Cow::Borrowed(TASKS_HOOKS),
    migrations: Cow::Borrowed(TASKS_MIGRATIONS),
    ui_slots: Cow::Borrowed(TASKS_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

const MIGRATION_0001: &str = include_str!("../migrations/0001_plugin_tasks_tables.sql");

#[derive(Clone, Debug, Default)]
pub(crate) struct TasksPluginState {
    service: Arc<OnceLock<TasksPluginService>>,
}

impl TasksPluginState {
    pub(crate) fn bind_service(&self, service: TasksPluginService) {
        drop(self.service.set(service));
    }

    pub(crate) fn service(&self) -> Option<TasksPluginService> {
        self.service.get().cloned()
    }

    pub(crate) fn service_ref(&self) -> Option<&TasksPluginService> {
        self.service.get()
    }

    fn health(&self) -> PluginHealth {
        if self.service.get().is_some() {
            PluginHealth::healthy()
        } else {
            PluginHealth::degraded("tasks plugin service not bound")
        }
    }
}

/// Built-in Tasks microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct TasksPlugin {
    state: TasksPluginState,
}

impl TasksPlugin {
    /// Creates an unbound [`TasksPlugin`] instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the host-adapted [`TasksPluginService`] used by `/api/plugins/tasks/*`.
    pub fn bind_service(&self, service: TasksPluginService) {
        self.state.bind_service(service);
    }

    /// Returns the bound [`TasksPluginService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&TasksPluginService> {
        self.state.service_ref()
    }
}

impl OpenSecondPlugin for TasksPlugin {
    fn manifest(&self) -> &PluginManifest {
        &TASKS_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![PluginMigration::named(
            1,
            "plugin_tasks_tables",
            MIGRATION_0001,
        )]
    }

    fn init<'a>(&'a self, _ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async { Ok(()) })
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::router(self.state.clone()))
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
    use std::pin::Pin;
    use std::sync::Mutex;

    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode};
    use http_body_util::BodyExt as _;
    use opensecond_plugin_sdk::{PluginHealthStatus, is_valid_plugin_id};
    use serde_json::Value;
    use tower::ServiceExt as _;

    use super::*;

    type RecordedLifecycle = (String, Option<i64>, String, Option<String>);

    #[derive(Debug, Default)]
    struct RecordingTasksHost {
        summary: TasksSummary,
        fail_summary: Option<String>,
        deleted_rooms: Mutex<Vec<i64>>,
        deleted_spaces: Mutex<Vec<i64>>,
        lifecycles: Mutex<Vec<RecordedLifecycle>>,
    }

    impl TasksHostPort for RecordingTasksHost {
        fn summary(
            &self,
        ) -> Pin<Box<dyn Future<Output = Result<TasksSummary, String>> + Send + '_>> {
            let result = match &self.fail_summary {
                Some(msg) => Err(msg.clone()),
                None => Ok(self.summary.clone()),
            };
            Box::pin(async move { result })
        }

        fn on_room_deleted(
            &self,
            room_id: i64,
        ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>> {
            self.deleted_rooms.lock().unwrap().push(room_id);
            Box::pin(async { Ok(()) })
        }

        fn on_space_deleted(
            &self,
            space_id: i64,
        ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>> {
            self.deleted_spaces.lock().unwrap().push(space_id);
            Box::pin(async { Ok(()) })
        }

        fn on_run_lifecycle(
            &self,
            run_id: &str,
            room_id: Option<i64>,
            state: &str,
            summary: Option<&str>,
        ) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + '_>> {
            self.lifecycles.lock().unwrap().push((
                run_id.to_owned(),
                room_id,
                state.to_owned(),
                summary.map(ToOwned::to_owned),
            ));
            Box::pin(async { Ok(()) })
        }

        fn active_thread_ids_from(
            &self,
            open_room_ids: &[i64],
        ) -> Pin<Box<dyn Future<Output = Result<Vec<i64>, String>> + Send + '_>> {
            let active = open_room_ids
                .iter()
                .copied()
                .filter(|id| *id % 2 == 0)
                .collect();
            Box::pin(async move { Ok(active) })
        }
    }

    #[test]
    fn manifest_and_openapi_route_follow_contract() {
        let plugin = TasksPlugin::new();
        let manifest = plugin.manifest();
        assert!(is_valid_plugin_id(&manifest.id));
        assert_eq!(manifest.id, TASKS_PLUGIN_ID);
        assert!(manifest.default_enabled);
        assert!(manifest.has_capability(Capability::ReadTasks));
        assert!(manifest.has_capability(Capability::RegisterRoutes));
        assert!(manifest.has_capability(Capability::PluginStorage));
        assert!(manifest.hooks.is_empty());
        assert_eq!(manifest.migrations.len(), 1);
        assert_eq!(manifest.ui_slots.len(), 1);
        assert_eq!(plugin.migrations().len(), 1);
        assert!(plugin.service().is_none());

        let doc = plugin
            .register_routes(PluginRouter::new())
            .into_inner()
            .into_openapi();
        assert_eq!(doc.paths.paths.len(), 1);
        assert!(doc.paths.paths.contains_key("/summary"));
    }

    #[test]
    fn migration_declares_only_plugin_private_tasks_tables() {
        let sql = MIGRATION_0001;
        for table in [
            "plugin_tasks_items",
            "plugin_tasks_work_items",
            "plugin_tasks_goals",
            "plugin_tasks_views",
            "plugin_tasks_proposals",
            "plugin_tasks_room_links",
        ] {
            let expected = format!("CREATE TABLE IF NOT EXISTS {table}");
            assert!(sql.contains(&expected), "missing table DDL for {table}");
        }
        assert!(!sql.contains("REFERENCES"));
        assert!(!sql.contains("ON CONFLICT"));
        assert!(sql.contains("CREATE INDEX IF NOT EXISTS"));
        assert!(sql.contains("CREATE UNIQUE INDEX IF NOT EXISTS"));
    }

    #[tokio::test]
    async fn health_transitions_when_service_is_bound() {
        let plugin = TasksPlugin::new();
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Degraded);

        plugin.bind_service(TasksPluginService::default());
        assert!(plugin.service().is_some());
        assert_eq!(plugin.health().await.status, PluginHealthStatus::Healthy);
    }

    #[tokio::test]
    async fn no_tasks_host_returns_defaults() {
        let svc = TasksPluginService::new(Arc::new(NoTasksHost));
        assert_eq!(svc.summary().await.unwrap(), TasksSummary::default());
        svc.on_room_deleted(10).await.unwrap();
        svc.on_space_deleted(20).await.unwrap();
        svc.on_run_lifecycle("run-1", Some(10), "completed", Some("ok"))
            .await
            .unwrap();
        assert_eq!(
            svc.active_thread_ids_from(&[1, 2, 3]).await.unwrap(),
            Vec::<i64>::new()
        );
    }

    #[tokio::test]
    async fn custom_host_port_delegates_all_methods() {
        let host = Arc::new(RecordingTasksHost {
            summary: TasksSummary {
                active_count: 4,
                waiting_count: 2,
                done_count: 11,
                goals_count: 3,
                issues_count: 7,
                open_proposals_count: 1,
            },
            ..Default::default()
        });
        let svc = TasksPluginService::new(Arc::clone(&host) as Arc<dyn TasksHostPort>);

        assert_eq!(svc.summary().await.unwrap(), host.summary);
        svc.on_room_deleted(42).await.unwrap();
        svc.on_space_deleted(7).await.unwrap();
        svc.on_run_lifecycle("run-9", Some(42), "running", Some("working"))
            .await
            .unwrap();
        assert_eq!(
            svc.active_thread_ids_from(&[1, 2, 3, 4]).await.unwrap(),
            vec![2, 4]
        );

        assert_eq!(*host.deleted_rooms.lock().unwrap(), vec![42]);
        assert_eq!(*host.deleted_spaces.lock().unwrap(), vec![7]);
        assert_eq!(
            *host.lifecycles.lock().unwrap(),
            vec![(
                "run-9".to_owned(),
                Some(42),
                "running".to_owned(),
                Some("working".to_owned()),
            )]
        );
    }

    #[tokio::test]
    async fn summary_route_handles_unbound_success_and_error() {
        let plugin = TasksPlugin::new();
        let (router, _) = plugin
            .register_routes(PluginRouter::new())
            .into_inner()
            .split_for_parts();

        // Unbound service returns 500.
        let req = Request::builder()
            .method(Method::GET)
            .uri("/summary")
            .body(Body::empty())
            .unwrap();
        let resp = router.clone().oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::INTERNAL_SERVER_ERROR);

        // Bound healthy host returns 200 with camelCase JSON summary.
        let expected = TasksSummary {
            active_count: 5,
            waiting_count: 1,
            done_count: 9,
            goals_count: 2,
            issues_count: 3,
            open_proposals_count: 4,
        };
        plugin.bind_service(TasksPluginService::new(Arc::new(RecordingTasksHost {
            summary: expected.clone(),
            ..Default::default()
        })));
        let req = Request::builder()
            .method(Method::GET)
            .uri("/summary")
            .body(Body::empty())
            .unwrap();
        let resp = router.oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let bytes = resp.into_body().collect().await.unwrap().to_bytes();
        let raw: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(raw["activeCount"], 5);
        assert_eq!(raw["waitingCount"], 1);
        assert_eq!(raw["doneCount"], 9);
        assert_eq!(raw["goalsCount"], 2);
        assert_eq!(raw["issuesCount"], 3);
        assert_eq!(raw["openProposalsCount"], 4);
        let decoded: TasksSummary = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(decoded, expected);

        // Host error returns 500.
        let failing_plugin = TasksPlugin::new();
        failing_plugin.bind_service(TasksPluginService::new(Arc::new(RecordingTasksHost {
            fail_summary: Some("boom".to_owned()),
            ..Default::default()
        })));
        let (failing_router, _) = failing_plugin
            .register_routes(PluginRouter::new())
            .into_inner()
            .split_for_parts();
        let req = Request::builder()
            .method(Method::GET)
            .uri("/summary")
            .body(Body::empty())
            .unwrap();
        let resp = failing_router.oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }
}
