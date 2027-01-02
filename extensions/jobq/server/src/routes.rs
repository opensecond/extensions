//! HTTP and SSE routes mounted under `/api/plugins/jobq/*`.

use std::convert::Infallible;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use futures_util::StreamExt as _;
use futures_util::stream;
use opensecond_api::error::ErrorBody;
use serde::Deserialize;
use serde_json::json;
use tokio::sync::broadcast;
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::JobqPluginState;
use crate::model::{
    JobRowDto, JobSubmitRequest, JobqStateResponse, LaneConfig, LanePatch, MachineConfig,
    MachineConfigPatch, PriorityPatch,
};
use crate::service::JobqError;

fn map_error(err: &JobqError) -> Response {
    match err {
        JobqError::Invalid(msg) => {
            (StatusCode::BAD_REQUEST, Json(ErrorBody::new(msg.clone()))).into_response()
        }
        JobqError::NotFound(msg) => {
            (StatusCode::NOT_FOUND, Json(ErrorBody::new(msg.clone()))).into_response()
        }
        JobqError::Internal(msg) => {
            tracing::error!(error = %msg, "jobq route internal error");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorBody::new("Something went wrong on the server.")),
            )
                .into_response()
        }
    }
}

fn unavailable() -> Response {
    (
        StatusCode::SERVICE_UNAVAILABLE,
        Json(ErrorBody::new("jobq plugin service is not initialized.")),
    )
        .into_response()
}

/// Query parameters for `GET /api/plugins/jobq/state`.
#[derive(Debug, Default, Deserialize)]
pub struct StateQuery {
    /// Pass `refresh=1` to bypass the 3-second plan cache.
    pub refresh: Option<String>,
}

/// Unified queue snapshot: summary, machines, running, waiting (with blockers), lanes, history.
#[utoipa::path(
    get,
    path = "/api/plugins/jobq/state",
    tag = "jobq",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "Live jobq fleet & queue snapshot", body = JobqStateResponse),
    )
)]
async fn get_state(State(state): State<JobqPluginState>, Query(q): Query<StateQuery>) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    let force = q
        .refresh
        .as_deref()
        .is_some_and(|v| v == "1" || v.eq_ignore_ascii_case("true"));
    match svc.state(force).await {
        Ok(resp) => Json(resp).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Live SSE notifications whenever queue state changes.
#[utoipa::path(
    get,
    path = "/api/plugins/jobq/events",
    tag = "jobq",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "SSE stream of jobq state change notifications"),
    )
)]
async fn events_sse(State(state): State<JobqPluginState>) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    let rx = svc.subscribe_sse();
    let stream = stream::unfold(rx, |mut rx| async move {
        match rx.recv().await {
            Ok(payload) => {
                let ev: Result<Event, Infallible> =
                    Ok(Event::default().event("jobq").data(payload));
                Some((ev, rx))
            }
            Err(broadcast::error::RecvError::Lagged(_)) => {
                let ev: Result<Event, Infallible> = Ok(Event::default()
                    .event("jobq")
                    .data(json!({ "type": "jobq.changed", "reason": "lagged" }).to_string()));
                Some((ev, rx))
            }
            Err(broadcast::error::RecvError::Closed) => None,
        }
    })
    .boxed();
    Sse::new(stream)
        .keep_alive(KeepAlive::new().interval(Duration::from_secs(15)))
        .into_response()
}

/// Submit a new batch job to the distributed queue.
#[utoipa::path(
    post,
    path = "/api/plugins/jobq/jobs",
    tag = "jobq",
    security(("bearer" = [])),
    request_body = JobSubmitRequest,
    responses(
        (status = 201, description = "Job accepted into the queue", body = JobRowDto),
        (status = 400, description = "Invalid submission", body = ErrorBody),
    )
)]
async fn submit_job(
    State(state): State<JobqPluginState>,
    Json(req): Json<JobSubmitRequest>,
) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.submit(req).await {
        Ok(row) => (StatusCode::CREATED, Json(row)).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Read one job's live status, ETA, and per-machine blocker breakdown.
#[utoipa::path(
    get,
    path = "/api/plugins/jobq/jobs/{id}",
    tag = "jobq",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Job id")),
    responses(
        (status = 200, description = "Job details", body = JobRowDto),
        (status = 404, description = "Job not found", body = ErrorBody),
    )
)]
async fn get_job(State(state): State<JobqPluginState>, Path(id): Path<String>) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.get_job_row(&id).await {
        Ok(Some(row)) => Json(row).into_response(),
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(ErrorBody::new(format!("unknown job: {id}"))),
        )
            .into_response(),
        Err(err) => map_error(&err),
    }
}

/// Cancel a queued or running job.
#[utoipa::path(
    post,
    path = "/api/plugins/jobq/jobs/{id}/cancel",
    tag = "jobq",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Job id")),
    responses(
        (status = 200, description = "Cancelled job", body = JobRowDto),
        (status = 404, description = "Job not found", body = ErrorBody),
    )
)]
async fn cancel_job(State(state): State<JobqPluginState>, Path(id): Path<String>) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.cancel(&id).await {
        Ok(row) => Json(row).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Change a queued job's priority tier.
#[utoipa::path(
    post,
    path = "/api/plugins/jobq/jobs/{id}/priority",
    tag = "jobq",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Job id")),
    request_body = PriorityPatch,
    responses(
        (status = 200, description = "Updated job", body = JobRowDto),
    )
)]
async fn patch_priority(
    State(state): State<JobqPluginState>,
    Path(id): Path<String>,
    Json(body): Json<PriorityPatch>,
) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.set_priority(&id, body.priority).await {
        Ok(row) => Json(row).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Read the secret-redacted log output of a job.
#[utoipa::path(
    get,
    path = "/api/plugins/jobq/jobs/{id}/log",
    tag = "jobq",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Job id")),
    responses(
        (status = 200, description = "Secret-redacted log text"),
        (status = 404, description = "Job not found", body = ErrorBody),
    )
)]
async fn get_job_log(State(state): State<JobqPluginState>, Path(id): Path<String>) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.read_log(&id).await {
        Ok(text) => Json(json!({ "id": id, "log": text })).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Download the gzip-compressed artifact archive kept by a job.
#[utoipa::path(
    get,
    path = "/api/plugins/jobq/jobs/{id}/artifacts",
    tag = "jobq",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Job id")),
    responses(
        (status = 200, description = "Gzip artifact archive"),
        (status = 404, description = "Artifact not found", body = ErrorBody),
    )
)]
async fn get_job_artifacts(
    State(state): State<JobqPluginState>,
    Path(id): Path<String>,
) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.read_artifact(&id).await {
        Ok(bytes) => (
            StatusCode::OK,
            [(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/gzip"),
            )],
            bytes,
        )
            .into_response(),
        Err(err) => map_error(&err),
    }
}

/// Update a machine's scheduler config (on/off switch, budgets, GPU pages, never caps).
#[utoipa::path(
    patch,
    path = "/api/plugins/jobq/machines/{name}",
    tag = "jobq",
    security(("bearer" = [])),
    params(("name" = String, Path, description = "Machine id")),
    request_body = MachineConfigPatch,
    responses(
        (status = 200, description = "Updated machine config", body = MachineConfig),
    )
)]
async fn patch_machine(
    State(state): State<JobqPluginState>,
    Path(name): Path<String>,
    Json(patch): Json<MachineConfigPatch>,
) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.patch_machine(&name, patch).await {
        Ok(cfg) => Json(cfg).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Pause or resume a fairness lane.
#[utoipa::path(
    patch,
    path = "/api/plugins/jobq/lanes/{lane}",
    tag = "jobq",
    security(("bearer" = [])),
    params(("lane" = String, Path, description = "Lane name")),
    request_body = LanePatch,
    responses(
        (status = 200, description = "Updated lane config", body = LaneConfig),
    )
)]
async fn patch_lane(
    State(state): State<JobqPluginState>,
    Path(lane): Path<String>,
    Json(patch): Json<LanePatch>,
) -> Response {
    let Some(svc) = state.service() else {
        return unavailable();
    };
    match svc.patch_lane(&lane, patch.paused).await {
        Ok(cfg) => Json(cfg).into_response(),
        Err(err) => map_error(&err),
    }
}

/// Builds the full `/api/plugins/jobq/*` `OpenApiRouter`.
pub(crate) fn router(state: JobqPluginState) -> OpenApiRouter {
    OpenApiRouter::new()
        .routes(routes!(get_state))
        .routes(routes!(events_sse))
        .routes(routes!(submit_job))
        .routes(routes!(get_job))
        .routes(routes!(cancel_job))
        .routes(routes!(patch_priority))
        .routes(routes!(get_job_log))
        .routes(routes!(get_job_artifacts))
        .routes(routes!(patch_machine))
        .routes(routes!(patch_lane))
        .with_state(state)
}
