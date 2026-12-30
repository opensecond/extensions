//! Typed `OpenApiRouter` HTTP endpoints mounted at `/api/plugins/tasks/*`.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use opensecond_api::error::ErrorBody;
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::TasksPluginState;
use crate::host::TasksSummary;
use crate::service::TasksPluginService;

type RouteResult<T> = Result<Json<T>, (StatusCode, Json<ErrorBody>)>;

pub(crate) fn router(state: TasksPluginState) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(get_summary))
        .with_state(state)
}

fn require_service(
    state: &TasksPluginState,
) -> Result<TasksPluginService, (StatusCode, Json<ErrorBody>)> {
    state.service().ok_or_else(|| {
        tracing::error!("tasks plugin route called before service binding");
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorBody::new("Tasks plugin is not initialized.")),
        )
    })
}

/// Returns aggregate workspace counts for tasks, goals, issues, and open proposals.
#[utoipa::path(
    get,
    path = "/summary",
    tag = "tasks",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "Aggregate tasks summary counts", body = TasksSummary),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 500, description = "Tasks plugin is unbound or failed to compute summary", body = ErrorBody),
    )
)]
async fn get_summary(State(state): State<TasksPluginState>) -> RouteResult<TasksSummary> {
    let service = require_service(&state)?;
    service.summary().await.map(Json).map_err(|err| {
        tracing::error!(error = %err, "tasks summary request failed");
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorBody::new("Something went wrong on the server.")),
        )
    })
}
