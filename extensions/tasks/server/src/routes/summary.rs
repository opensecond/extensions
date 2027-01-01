//! Aggregate Tasks plugin summary route (`/api/plugins/tasks/summary`).

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use opensecond_api::error::ErrorBody;
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::host::TasksSummary;

use super::TasksRoutesContext;

type RouteResult<T> = Result<Json<T>, (StatusCode, Json<ErrorBody>)>;

/// Full absolute summary router mounted at `/api/plugins/tasks/summary`.
pub(super) fn full_router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(get_summary_absolute))
        .with_state(ctx)
}

/// Returns aggregate workspace counts for tasks, goals, issues, and open proposals.
#[utoipa::path(
    get,
    path = "/api/plugins/tasks/summary",
    tag = "tasks",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "Aggregate tasks summary counts", body = TasksSummary),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 500, description = "Tasks plugin is unbound or failed to compute summary", body = ErrorBody),
    )
)]
async fn get_summary_absolute(State(ctx): State<TasksRoutesContext>) -> RouteResult<TasksSummary> {
    if let Some(service) = ctx.service() {
        return service.summary().await.map(Json).map_err(|err| {
            tracing::error!(error = %err, "tasks summary request failed");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorBody::new("Something went wrong on the server.")),
            )
        });
    }
    if let Some(store) = ctx.store() {
        return store.summary_counts().await.map(Json).map_err(|err| {
            tracing::error!(error = %err, "tasks summary store query failed");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorBody::new("Something went wrong on the server.")),
            )
        });
    }
    tracing::error!("tasks summary route called before service or store binding");
    Err((
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(ErrorBody::new("Tasks plugin is not initialized.")),
    ))
}
