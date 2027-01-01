//! Tasks list filtering, natural-language query parsing, and built-in/saved views:
//! - `POST /api/tasks/query`
//! - `POST /api/tasks/parse`
//! - `GET /api/task-views`
//! - `POST /api/task-views`
//! - `PATCH /api/task-views/{id}`
//! - `DELETE /api/task-views/{id}`

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use opensecond_api::error::{ErrorBody, OkReply};
use opensecond_api::task_filter::{
    NewTaskView, ParseRequest, ParsedFilter, TaskFilter, TaskQueryAnswer, TaskQueryRequest,
    TaskSort, TaskView, TaskViewPatch, TaskViews,
};
use serde_json::json;
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::domain::filter::{self, Facts, Profiled};
use crate::domain::parse;
use crate::store::scopes::{NewSavedView, SavedViewPatch, SavedViewRow};

use super::{
    TasksRoutesContext, load_facts_and_profiled, ms_to_api_timestamp, now_ms, parse_json_body,
    parse_positive_i64, refusal, storage_error,
};

const QUERY_LIMIT_DEFAULT: u32 = 200;
const QUERY_LIMIT_MAX: u32 = 500;
const PARSE_TEXT_MAX: usize = 500;
const VIEW_NAME_MAX: usize = 80;

pub(super) fn router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(query))
        .routes(routes!(parse_query))
        .routes(routes!(list, create))
        .routes(routes!(change, drop_view))
        .with_state(ctx)
}

fn view_id_from_path(path: Result<Path<String>, PathRejection>) -> Option<i64> {
    let Ok(Path(raw)) = path else {
        return None;
    };
    parse_positive_i64(&raw)
}

fn saved_row_to_view(row: &SavedViewRow, profiled: &[Profiled], facts: &Facts) -> TaskView {
    let parsed_filter: TaskFilter = serde_json::from_str(&row.filter).unwrap_or_default();
    let sort = row
        .sort
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(TaskSort::from);
    let count = filter::count(profiled, &parsed_filter, facts);
    TaskView {
        id: row.id.to_string(),
        name: row.name.clone(),
        builtin: false,
        pinned: row.pinned,
        position: row.position,
        filter: parsed_filter,
        sort,
        count,
        updated: Some(ms_to_api_timestamp(row.updated)),
    }
}

/// The tasks a filter keeps.
#[utoipa::path(
    post,
    path = "/api/tasks/query",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = TaskQueryRequest,
    responses(
        (status = 200, description = "The tasks kept, sorted, with each value's count", body = TaskQueryAnswer),
        (status = 400, description = "Not a query", body = ErrorBody),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
    )
)]
async fn query(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: TaskQueryRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    let (facts, profiled) = match load_facts_and_profiled(store).await {
        Ok(loaded) => loaded,
        Err(err) => return storage_error("load tasks for query", &err),
    };

    let sort = req.sort.unwrap_or(TaskSort::Board);
    let clamped_limit = req
        .limit
        .unwrap_or(QUERY_LIMIT_DEFAULT)
        .clamp(1, QUERY_LIMIT_MAX);
    let limit = usize::try_from(clamped_limit).unwrap_or(usize::MAX);
    let kept = filter::apply(&profiled, &req.filter, &sort, &facts);
    let total = u32::try_from(kept.len()).unwrap_or(u32::MAX);
    let tasks = kept
        .into_iter()
        .take(limit)
        .map(|p| p.issue.clone())
        .collect();
    let facet_counts = filter::counts(&profiled, &req.filter, &facts);

    Json(TaskQueryAnswer {
        tasks,
        total,
        facets: facet_counts,
    })
    .into_response()
}

/// Typed words read as a filter to offer, never applied on their own.
#[utoipa::path(
    post,
    path = "/api/tasks/parse",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = ParseRequest,
    responses(
        (status = 200, description = "The filter the words make, and the words left", body = ParsedFilter),
        (status = 400, description = "No text, or over 500 characters", body = ErrorBody),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
    )
)]
async fn parse_query(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: ParseRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req.text.chars().count() > PARSE_TEXT_MAX {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("query text is at most {PARSE_TEXT_MAX} characters"),
        );
    }
    let (facts, _) = match load_facts_and_profiled(store).await {
        Ok(loaded) => loaded,
        Err(err) => return storage_error("load facts for parse", &err),
    };

    let parsed = parse::parse_query_text(&req.text, &facts);
    Json(parsed).into_response()
}

/// The views, built in and saved, with their counts.
#[utoipa::path(
    get,
    path = "/api/task-views",
    tag = "tasks",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "Every view with its count", body = TaskViews),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
    )
)]
async fn list(State(ctx): State<TasksRoutesContext>) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let (facts, profiled) = match load_facts_and_profiled(store).await {
        Ok(loaded) => loaded,
        Err(err) => return storage_error("load tasks for views", &err),
    };
    let saved = match store.list_saved_views().await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list saved views", &err),
    };

    let mut views: Vec<TaskView> = filter::builtin_views()
        .into_iter()
        .map(|mut view| {
            view.count = filter::count(&profiled, &view.filter, &facts);
            view
        })
        .collect();
    views.extend(
        saved
            .iter()
            .map(|row| saved_row_to_view(row, &profiled, &facts)),
    );

    Json(TaskViews { views }).into_response()
}

/// Saves a view.
#[utoipa::path(
    post,
    path = "/api/task-views",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = NewTaskView,
    responses(
        (status = 200, description = "The view saved", body = TaskView),
        (status = 400, description = "No name, or one over 80 characters", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
    )
)]
async fn create(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: NewTaskView = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    let name = req.name.trim().to_owned();
    if name.is_empty() {
        return refusal(StatusCode::BAD_REQUEST, "give the view a name");
    }
    if name.chars().count() > VIEW_NAME_MAX {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("view name is at most {VIEW_NAME_MAX} characters"),
        );
    }

    let filter_json = match serde_json::to_string(&req.filter) {
        Ok(json_str) => json_str,
        Err(err) => {
            return refusal(
                StatusCode::BAD_REQUEST,
                format!("invalid filter payload: {err}"),
            );
        }
    };
    let existing = match store.list_saved_views().await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list saved views", &err),
    };
    let next_pos = existing
        .iter()
        .map(|v| v.position)
        .max()
        .map_or(0, |m| m.saturating_add(1));

    let now = now_ms();
    let created = match store
        .create_saved_view(&NewSavedView {
            name,
            filter: filter_json,
            sort: req.sort.map(|s| s.as_str().to_owned()),
            pinned: req.pinned,
            position: next_pos,
            created: now,
            updated: now,
        })
        .await
    {
        Ok(row) => row,
        Err(err) => return storage_error("create saved view", &err),
    };

    let (facts, profiled) = match load_facts_and_profiled(store).await {
        Ok(loaded) => loaded,
        Err(err) => return storage_error("load tasks for new view", &err),
    };
    let view = saved_row_to_view(&created, &profiled, &facts);
    ctx.emit_event(
        "tasks.views",
        json!({ "viewId": created.id, "change": "created" }),
    );
    Json(view).into_response()
}

/// Changes a saved view: its name, filter, order, pin or place.
#[utoipa::path(
    patch,
    path = "/api/task-views/{id}",
    tag = "tasks",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The saved view's number")),
    request_body = TaskViewPatch,
    responses(
        (status = 200, description = "The view, changed", body = TaskView),
        (status = 400, description = "A blank name, or one over 80 characters", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "No such saved view (built-in views can't be changed)", body = ErrorBody),
    )
)]
async fn change(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = view_id_from_path(path) else {
        return refusal(StatusCode::NOT_FOUND, "no such view");
    };
    let wanted: TaskViewPatch = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };

    let name = match wanted.name {
        Some(raw) => {
            let trimmed = raw.trim().to_owned();
            if trimmed.is_empty() {
                return refusal(StatusCode::BAD_REQUEST, "a view's name can't be blank");
            }
            if trimmed.chars().count() > VIEW_NAME_MAX {
                return refusal(
                    StatusCode::BAD_REQUEST,
                    format!("view name is at most {VIEW_NAME_MAX} characters"),
                );
            }
            Some(trimmed)
        }
        None => None,
    };

    let filter_json = match wanted.filter {
        Some(f) => match serde_json::to_string(&f) {
            Ok(serialized) => Some(serialized),
            Err(err) => {
                return refusal(
                    StatusCode::BAD_REQUEST,
                    format!("invalid filter payload: {err}"),
                );
            }
        },
        None => None,
    };

    let update = SavedViewPatch {
        name,
        filter: filter_json,
        sort: wanted.sort.map(|s| Some(s.as_str().to_owned())),
        pinned: wanted.pinned,
        position: wanted.position,
        updated: now_ms(),
    };

    let updated = match store.update_saved_view(id, &update).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "no such view"),
        Err(err) => return storage_error("update saved view", &err),
    };

    let (facts, profiled) = match load_facts_and_profiled(store).await {
        Ok(loaded) => loaded,
        Err(err) => return storage_error("load tasks for updated view", &err),
    };
    let view = saved_row_to_view(&updated, &profiled, &facts);
    ctx.emit_event(
        "tasks.views",
        json!({ "viewId": updated.id, "change": "updated" }),
    );
    Json(view).into_response()
}

/// Drops a saved view.
#[utoipa::path(
    delete,
    path = "/api/task-views/{id}",
    tag = "tasks",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The saved view's number")),
    responses(
        (status = 200, description = "Dropped", body = OkReply),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "No such saved view", body = ErrorBody),
    )
)]
async fn drop_view(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = view_id_from_path(path) else {
        return refusal(StatusCode::NOT_FOUND, "no such view");
    };
    match store.delete_saved_view(id).await {
        Ok(true) => {
            ctx.emit_event("tasks.views", json!({ "viewId": id, "change": "deleted" }));
            Json(OkReply::OK).into_response()
        }
        Ok(false) => refusal(StatusCode::NOT_FOUND, "no such view"),
        Err(err) => storage_error("delete saved view", &err),
    }
}
