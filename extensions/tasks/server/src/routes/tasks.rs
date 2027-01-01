//! Tasks, artifacts, and task-thread steering routes:
//! - `GET /api/tasks`, `POST /api/tasks`
//! - `GET /api/tasks/{id}`, `PATCH /api/tasks/{id}`
//! - `POST /api/tasks/{id}/message`
//! - `GET /api/artifacts/{id}`, `GET /api/artifacts/{id}/thumb`
//! - `POST /api/rooms/{id}/steer`

use std::collections::BTreeMap;
use std::path::Path as FsPath;

use axum::Json;
use axum::body::{Body, Bytes};
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, RawQuery, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use opensecond_api::error::ErrorBody;
use opensecond_api::ids::{ArtifactId, MachineId, MessageId, RoomId, RunId, SessionId, TaskId};
use opensecond_api::task_actions::Edit;
use opensecond_api::task_message::{MessageTo, TaskMessageReply, TaskMessageRequest};
use opensecond_api::task_page::{LinkKind, Moment, Run, TaskLink, TaskPage};
use opensecond_api::task_rename::{RenameTask, TITLE_MAX};
use opensecond_api::task_search::FoundTasks;
use opensecond_api::task_thread::{ThreadSteerReply, ThreadSteerRequest};
use opensecond_api::tasks::{Artifact, Issue, NewTaskReply, NewTaskRequest};
use opensecond_core::RoomId as CoreRoomId;
use opensecond_core::task::BODY_MAX;
use opensecond_plugin_sdk::{CoreRunRequest, CoreRunStatus};
use serde::Deserialize;
use serde_json::{Value, json};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::store::tasks::{
    ArtifactRow, NewThreadWork, ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow,
};
use crate::store::work_items::NewWorkEvent;
use crate::store::workers::WorkerRow;

use super::{
    TasksRoutesContext, allocate_room_id, build_full_plan, build_plan_summary, ms_to_api_timestamp,
    now_ms, parse_json_body, parse_positive_i64, parse_query_pairs, refusal, storage_error,
    task_key, thread_work_to_issue,
};

const MESSAGE_FILES_MAX: usize = 20;
const LIST_LIMIT_DEFAULT: usize = 50;
const LIST_LIMIT_MAX: usize = 200;
const NO_SUCH_TASK: &str = "no such task";

/// Query parameters for `GET /api/tasks`.
#[derive(Debug, Clone, Default, Deserialize, utoipa::IntoParams)]
#[into_params(parameter_in = Query)]
struct TasksListQuery {
    /// Key, task number, or title/body search words.
    #[serde(default)]
    q: Option<String>,
    /// Maximum rows returned (default 50, max 200).
    #[serde(default)]
    limit: Option<u32>,
    /// Project id or `"none"`.
    #[serde(default)]
    project: Option<String>,
    /// When `"1"` or `"true"`, returns only done and canceled tasks.
    #[serde(default)]
    closed: Option<String>,
    /// When `"1"` or `"true"`, returns only canceled tasks.
    #[serde(default)]
    archived: Option<String>,
    /// Comma-separated status list.
    #[serde(default)]
    status: Option<String>,
    /// Owner filter.
    #[serde(default)]
    owner: Option<String>,
    /// Area id filter.
    #[serde(default)]
    area: Option<i64>,
    /// Space id filter.
    #[serde(default, rename = "spaceId")]
    space_id: Option<i64>,
    /// Channel room id filter.
    #[serde(default, rename = "channelId")]
    channel_id: Option<i64>,
}

pub(super) fn router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(list, create))
        .routes(routes!(detail, rename))
        .routes(routes!(message))
        .routes(routes!(artifact))
        .routes(routes!(thumb))
        .routes(routes!(steer))
        .with_state(ctx)
}

fn parse_list_query(raw: Option<&str>) -> TasksListQuery {
    let mut query = TasksListQuery::default();
    for (k, v) in parse_query_pairs(raw) {
        match k.as_str() {
            "q" => query.q = Some(v),
            "limit" => query.limit = v.trim().parse().ok(),
            "project" => query.project = Some(v),
            "closed" => query.closed = Some(v),
            "archived" => query.archived = Some(v),
            "status" => query.status = Some(v),
            "owner" => query.owner = Some(v),
            "area" => query.area = v.trim().parse().ok(),
            "spaceId" => query.space_id = v.trim().parse().ok(),
            "channelId" => query.channel_id = v.trim().parse().ok(),
            _ => {}
        }
    }
    query
}

fn flag_truthy(raw: Option<&str>) -> bool {
    raw.is_some_and(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
}

fn task_id_from_path(path: Result<Path<String>, PathRejection>) -> Option<i64> {
    let Ok(Path(raw)) = path else {
        return None;
    };
    parse_positive_i64(&raw)
}

fn truncate_chars(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

fn artifact_row_to_api(row: &ArtifactRow) -> Artifact {
    let name = FsPath::new(&row.reference)
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&row.reference)
        .to_owned();
    let is_visual = matches!(row.kind.as_str(), "image" | "video");
    Artifact {
        id: ArtifactId::new(row.id),
        kind: row.kind.clone(),
        caption: row.caption.clone(),
        at: ms_to_api_timestamp(row.at),
        name,
        url: format!("/api/artifacts/{}", row.id),
        thumb: is_visual.then(|| format!("/api/artifacts/{}/thumb", row.id)),
        x: None,
        round: row.round.map(i64::from),
        round_label: row.round_label.clone(),
        position: Some(row.position),
    }
}

fn worker_row_to_run(row: &WorkerRow) -> Run {
    Run {
        id: RunId::new(row.run.parse::<i64>().unwrap_or(row.id)),
        kind: row.kind.clone().unwrap_or_else(|| "worker".to_owned()),
        machine: MachineId::new(row.machine.clone().unwrap_or_else(|| "server".to_owned())),
        thread: row.key.clone(),
        title: row.name.clone(),
        asked: None,
        answer: row.last.clone(),
        status: Some(row.state.clone()),
        requested: row.started.map(ms_to_api_timestamp),
        started: row.started.map(ms_to_api_timestamp),
        ended: row.ended.map(ms_to_api_timestamp),
        outcome: row.ended.map(|_| row.state.clone()),
        account: row.account.clone(),
        live: row.ended.is_none() && matches!(row.state.as_str(), "running" | "queued"),
        session: Some(SessionId::new(format!("w-{}", row.task))),
        imported: false,
    }
}

fn matches_search_query(row: &ThreadWorkRow, query: &str) -> bool {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return true;
    }
    let words: Vec<String> = trimmed.split_whitespace().map(str::to_lowercase).collect();
    if let [one] = words.as_slice() {
        let candidate = one.rsplit('-').next().unwrap_or(one);
        if let Ok(num) = candidate.parse::<i64>()
            && num == row.task_id
        {
            return true;
        }
    }
    let title = row.title.to_lowercase();
    let body = row.body.as_deref().unwrap_or_default().to_lowercase();
    words.iter().all(|w| title.contains(w) || body.contains(w))
}

fn empty_response(status: StatusCode) -> Response {
    Response::builder()
        .status(status)
        .body(Body::empty())
        .unwrap_or_else(|_| status.into_response())
}

fn guess_content_type(kind: &str, reference: &str) -> &'static str {
    let ext = std::path::Path::new(reference)
        .extension()
        .and_then(std::ffi::OsStr::to_str)
        .map(str::to_ascii_lowercase);
    match ext.as_deref() {
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("mp4") => "video/mp4",
        Some("pdf") => "application/pdf",
        _ if kind == "pdf" => "application/pdf",
        Some("html") => "text/html; charset=utf-8",
        _ if kind == "html" => "text/html; charset=utf-8",
        Some("md") => "text/markdown; charset=utf-8",
        _ if kind == "md" => "text/markdown; charset=utf-8",
        Some("json") => "application/json",
        Some("txt") => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn parse_byte_range(raw: &str, len: usize) -> Option<(usize, usize)> {
    let spec = raw.trim().strip_prefix("bytes=")?;
    let first = spec.split(',').next()?.trim();
    let (start_s, end_s) = first.split_once('-')?;
    if len == 0 {
        return None;
    }
    if start_s.is_empty() {
        let suffix: usize = end_s.parse().ok()?;
        if suffix == 0 {
            return None;
        }
        let start = len.saturating_sub(suffix);
        return Some((start, len - 1));
    }
    let start: usize = start_s.parse().ok()?;
    if start >= len {
        return None;
    }
    let end = if end_s.is_empty() {
        len - 1
    } else {
        end_s.parse::<usize>().ok()?.min(len - 1)
    };
    (start <= end).then_some((start, end))
}

fn serve_bytes(bytes: Vec<u8>, content_type: &'static str, headers: &HeaderMap) -> Response {
    if let Some(range_raw) = headers.get(header::RANGE).and_then(|v| v.to_str().ok()) {
        let Some((start, end)) = parse_byte_range(range_raw, bytes.len()) else {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{}", bytes.len()))
                .body(Body::empty())
                .unwrap_or_else(|_| empty_response(StatusCode::RANGE_NOT_SATISFIABLE));
        };
        let slice = bytes[start..=end].to_vec();
        return Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, content_type)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(
                header::CONTENT_RANGE,
                format!("bytes {start}-{end}/{}", bytes.len()),
            )
            .header(header::CONTENT_LENGTH, slice.len())
            .body(Body::from(slice))
            .unwrap_or_else(|_| empty_response(StatusCode::INTERNAL_SERVER_ERROR));
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, bytes.len())
        .body(Body::from(bytes))
        .unwrap_or_else(|_| empty_response(StatusCode::INTERNAL_SERVER_ERROR))
}

fn matches_list_filters(
    row: &ThreadWorkRow,
    query: &TasksListQuery,
    closed_only: bool,
    archived_only: bool,
    status_filter: &[String],
) -> bool {
    let status_lower = row.status.to_ascii_lowercase();
    if archived_only && !matches!(status_lower.as_str(), "canceled" | "cancelled") {
        return false;
    }
    if closed_only && !matches!(status_lower.as_str(), "done" | "canceled" | "cancelled") {
        return false;
    }
    if !status_filter.is_empty() && !status_filter.contains(&status_lower) {
        return false;
    }
    if let Some(owner) = query
        .owner
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        && !row.owner.eq_ignore_ascii_case(owner)
    {
        return false;
    }
    if let Some(project) = query
        .project
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if project.eq_ignore_ascii_case("none") {
            if row.pid.is_some() {
                return false;
            }
        } else if let Ok(pid) = project.parse::<i64>() {
            if row.pid != Some(pid) {
                return false;
            }
        } else {
            return false;
        }
    }
    if let Some(area) = query.area
        && row.area != Some(area)
    {
        return false;
    }
    if let Some(channel) = query.channel_id
        && row.origin_room != Some(channel)
    {
        return false;
    }
    if let Some(q) = query.q.as_deref()
        && !matches_search_query(row, q)
    {
        return false;
    }
    true
}

/// Lists tasks by key or search words, filtered by Space, Channel, statuses, owner, project,
/// area, or closed/archived flags, newest first.
#[utoipa::path(
    get,
    path = "/api/tasks",
    tag = "tasks",
    security(("bearer" = [])),
    params(TasksListQuery),
    responses(
        (status = 200, description = "The tasks found, at most `limit` (50; 200 at most)", body = FoundTasks),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
    )
)]
async fn list(State(ctx): State<TasksRoutesContext>, RawQuery(raw_query): RawQuery) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let query = parse_list_query(raw_query.as_deref());
    let rows = match store
        .list_thread_work(&ThreadWorkFilter {
            space_id: query.space_id,
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
    {
        Ok(rows) => rows,
        Err(err) => return storage_error("list tasks", &err),
    };
    let project_names: BTreeMap<i64, String> = match store.list_projects(None).await {
        Ok(list) => list.into_iter().map(|p| (p.id, p.name)).collect(),
        Err(err) => return storage_error("list projects for tasks", &err),
    };
    let task_id_by_room: BTreeMap<i64, i64> = rows.iter().map(|r| (r.room_id, r.task_id)).collect();

    let closed_only = flag_truthy(query.closed.as_deref());
    let archived_only = flag_truthy(query.archived.as_deref());
    let status_filter: Vec<String> = query.status.as_deref().map_or_else(Vec::new, |raw| {
        raw.split(',')
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty())
            .collect()
    });

    let mut matched: Vec<&ThreadWorkRow> = rows
        .iter()
        .filter(|row| matches_list_filters(row, &query, closed_only, archived_only, &status_filter))
        .collect();

    matched.sort_by(|a, b| {
        b.updated
            .cmp(&a.updated)
            .then_with(|| b.task_id.cmp(&a.task_id))
    });
    let limit = query.limit.map_or(LIST_LIMIT_DEFAULT, |n| {
        usize::try_from(n)
            .unwrap_or(LIST_LIMIT_MAX)
            .clamp(1, LIST_LIMIT_MAX)
    });

    let tasks: Vec<Issue> = matched
        .into_iter()
        .take(limit)
        .map(|row| {
            let proj_name = row.pid.and_then(|pid| project_names.get(&pid).cloned());
            thread_work_to_issue(row, proj_name, &task_id_by_room)
        })
        .collect();

    Json(FoundTasks { tasks }).into_response()
}

/// Creates a new task handed in by a program or caller.
#[utoipa::path(
    post,
    path = "/api/tasks",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = NewTaskRequest,
    responses(
        (status = 200, description = "The task made", body = NewTaskReply),
        (
            status = 400,
            description = "No title or no body, or a Space, Channel or parent task that isn't there",
            body = ErrorBody
        ),
        (status = 401, description = "Not authorized", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "parses flexible task payload, resolves parent, allocates ids, and persists work row"
)]
async fn create(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let value: Value = match parse_json_body(body) {
        Ok(v) => v,
        Err(resp) => return resp,
    };
    if !value.is_object() {
        return refusal(StatusCode::BAD_REQUEST, "expected a JSON object");
    }

    let text_field = |key: &str| value.get(key).and_then(Value::as_str).map(str::to_owned);
    let id_field = |key: &str| {
        value.get(key).and_then(|v| {
            v.as_i64()
                .or_else(|| v.as_str().and_then(|t| t.trim().parse().ok()))
        })
    };

    let req = NewTaskRequest {
        title: text_field("title"),
        body: text_field("body"),
        from: text_field("from"),
        space_id: id_field("spaceId"),
        channel_id: id_field("channelId").map(RoomId::new),
        parent_id: id_field("parentId").map(TaskId::new),
    };

    let Some(title) = req
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| truncate_chars(s, TITLE_MAX))
    else {
        return refusal(StatusCode::BAD_REQUEST, "title is required");
    };
    let Some(task_body) = req
        .body
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| truncate_chars(s, BODY_MAX))
    else {
        return refusal(StatusCode::BAD_REQUEST, "body is required");
    };

    let (parent_thread_id, parent_space) = match req.parent_id {
        Some(parent_task_id) => match store.get_by_task_id(parent_task_id.get()).await {
            Ok(Some(parent)) => (Some(parent.room_id), Some(parent.space_id)),
            Ok(None) => return refusal(StatusCode::BAD_REQUEST, "no such parent task"),
            Err(err) => return storage_error("lookup parent task", &err),
        },
        None => (None, None),
    };

    let space_id = match req.space_id.or(parent_space) {
        Some(id) if id <= 0 => return refusal(StatusCode::BAD_REQUEST, "invalid spaceId"),
        Some(id) => id,
        None => 1,
    };

    let task_id = match store.next_task_id().await {
        Ok(id) => id,
        Err(err) => return storage_error("allocate task id", &err),
    };
    let room_id = match allocate_room_id(store, task_id).await {
        Ok(id) => id,
        Err(err) => return storage_error("allocate room id", &err),
    };

    let now = now_ms();
    let created = match store
        .create_thread_work(&NewThreadWork {
            room_id,
            task_id: Some(task_id),
            title,
            space_id,
            body: Some(task_body),
            status: "todo".to_owned(),
            parent_thread_id,
            origin_room: req.channel_id.map(RoomId::get),
            work_status: Some("todo".to_owned()),
            work_kind: if parent_thread_id.is_some() {
                "subtask".to_owned()
            } else {
                "issue".to_owned()
            },
            created: now,
            updated: now,
            ..NewThreadWork::default()
        })
        .await
    {
        Ok(row) => row,
        Err(err) => return storage_error("create task", &err),
    };

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: created.room_id,
            kind: "created".to_owned(),
            to_status: Some("todo".to_owned()),
            actor_kind: "human".to_owned(),
            reason: req.from.map(|src| format!("created from {src}")),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, task_id = created.task_id, "failed to record task created event");
    }

    let key = task_key(created.task_id);
    ctx.emit_event(
        "tasks.created",
        json!({ "taskId": created.task_id, "roomId": created.room_id, "key": key }),
    );
    Json(NewTaskReply {
        ok: true,
        id: TaskId::new(created.task_id),
        key,
    })
    .into_response()
}

/// One task with everything its page shows: its history, subtasks, findings, links, and runs.
#[utoipa::path(
    get,
    path = "/api/tasks/{id}",
    tag = "tasks",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The task's number")),
    responses(
        (status = 200, description = "The task", body = TaskPage),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 404, description = "No such task", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "hydrates full TaskPage from artifacts, links, plan, events, workers, and subtasks"
)]
async fn detail(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = task_id_from_path(path) else {
        return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK);
    };
    let row = match store.get_by_task_id(id).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK),
        Err(err) => return storage_error("get task detail", &err),
    };

    let all_rows = match store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
    {
        Ok(rows) => rows,
        Err(err) => return storage_error("list related tasks", &err),
    };
    let project_names: BTreeMap<i64, String> = match store.list_projects(None).await {
        Ok(list) => list.into_iter().map(|p| (p.id, p.name)).collect(),
        Err(err) => return storage_error("list projects for detail", &err),
    };
    let task_id_by_room: BTreeMap<i64, i64> =
        all_rows.iter().map(|r| (r.room_id, r.task_id)).collect();

    let artifact_rows = match store.list_artifacts_for_room(row.room_id).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list task artifacts", &err),
    };
    let link_rows = match store.list_links_for_room(row.room_id).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list task links", &err),
    };
    let plan_rows = match store.list_plan_steps(row.room_id).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list task plan steps", &err),
    };
    let event_rows = match store.list_events(row.room_id, Some(200)).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list task events", &err),
    };
    let worker_rows = match store.list_workers(Some(row.task_id), None).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list task workers", &err),
    };

    let proj_name = row.pid.and_then(|pid| project_names.get(&pid).cloned());
    let mut task = thread_work_to_issue(&row, proj_name, &task_id_by_room);
    task.artifacts = artifact_rows.iter().map(artifact_row_to_api).collect();
    if !plan_rows.is_empty() {
        task.plan = Some(build_plan_summary(
            &plan_rows,
            row.eta.as_deref(),
            row.plan_updated,
            row.unplanned_turn.map(i64::from),
        ));
    }

    let mut subtasks = Vec::new();
    let mut findings = Vec::new();
    for child in &all_rows {
        if child.parent_thread_id == Some(row.room_id) {
            let child_proj = child.pid.and_then(|pid| project_names.get(&pid).cloned());
            let child_issue = thread_work_to_issue(child, child_proj, &task_id_by_room);
            if child.kind.as_deref() == Some("finding") || child.work_kind == "finding" {
                findings.push(child_issue);
            } else {
                subtasks.push(child_issue);
            }
        }
    }

    let links: Vec<TaskLink> = link_rows
        .iter()
        .map(|l| TaskLink {
            kind: LinkKind::from(l.kind.as_str()),
            reference: l.reference.clone(),
            machine: l.machine.clone().map(MachineId::new),
            title: l.reference.clone(),
            status: None,
            at: None,
            line: None,
        })
        .collect();

    let mut history: Vec<Moment> = event_rows
        .iter()
        .rev()
        .map(|ev| Moment {
            at: ms_to_api_timestamp(ev.at_ms),
            who: ev.actor_id.clone().unwrap_or_else(|| ev.actor_kind.clone()),
            text: ev.reason.clone().unwrap_or_else(|| ev.kind.clone()),
            kind: Some(ev.kind.clone()),
            round: None,
        })
        .collect();
    if history.is_empty()
        && let Some(note) = &row.last_note
    {
        history.push(Moment {
            at: ms_to_api_timestamp(row.updated),
            who: row.owner.clone(),
            text: note.clone(),
            kind: Some("checkpoint".to_owned()),
            round: None,
        });
    }

    let runs: Vec<Run> = worker_rows.iter().map(worker_row_to_run).collect();
    let plan = build_full_plan(
        &plan_rows,
        row.eta.as_deref(),
        row.plan_updated,
        row.unplanned_turn.map(i64::from),
    );

    Json(TaskPage {
        task,
        history,
        subtasks,
        findings,
        links,
        runs: Some(runs),
        sessions: Vec::new(),
        ultra_run: None,
        plan,
        thread: None,
    })
    .into_response()
}

/// Renames a task or moves it and every task under it to another Space or Channel.
#[utoipa::path(
    patch,
    path = "/api/tasks/{id}",
    tag = "tasks",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The task's number")),
    request_body = RenameTask,
    responses(
        (status = 200, description = "The task, changed", body = Issue),
        (
            status = 400,
            description = "Nothing to change, a blank title or one over 200 characters, or an invalid Space/Channel",
            body = ErrorBody
        ),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "No such task", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates patch, updates task row, appends rename event, and cascades Space moves"
)]
async fn rename(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = task_id_from_path(path) else {
        return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK);
    };
    let change: RenameTask = match parse_json_body(body) {
        Ok(c) => c,
        Err(_) => {
            return refusal(
                StatusCode::BAD_REQUEST,
                "say what changes: { title }, { spaceId } or { channelId }",
            );
        }
    };

    if change.title.is_none() && change.space_id.is_none() && change.channel_id.is_keep() {
        return refusal(
            StatusCode::BAD_REQUEST,
            "say what changes: { title }, { spaceId } or { channelId }",
        );
    }

    let new_title = match change.title {
        Some(raw) => {
            let trimmed = raw.trim().to_owned();
            if trimmed.is_empty() {
                return refusal(StatusCode::BAD_REQUEST, "a task's title can't be blank");
            }
            if trimmed.chars().count() > TITLE_MAX {
                return refusal(
                    StatusCode::BAD_REQUEST,
                    format!("a task's title is at most {TITLE_MAX} characters"),
                );
            }
            Some(trimmed)
        }
        None => None,
    };

    if let Some(space_id) = change.space_id
        && space_id <= 0
    {
        return refusal(StatusCode::BAD_REQUEST, "spaceId must be positive");
    }

    let existing = match store.get_by_task_id(id).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK),
        Err(err) => return storage_error("lookup task for rename", &err),
    };

    let now = now_ms();
    let origin_room = match change.channel_id {
        Edit::Keep => None,
        Edit::Clear => Some(None),
        Edit::Set(room) => Some(Some(room.get())),
    };
    let rename_note = new_title.as_ref().and_then(|next| {
        (next != &existing.title).then(|| format!("Renamed: {} → {next}", existing.title))
    });

    let updated = match store
        .update_thread_work(
            existing.room_id,
            &ThreadWorkPatch {
                title: new_title,
                space_id: change.space_id,
                origin_room,
                last_note: rename_note.clone().map(Some),
                updated: Some(now),
                ..ThreadWorkPatch::default()
            },
        )
        .await
    {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK),
        Err(err) => return storage_error("update task", &err),
    };

    if let Some(note) = rename_note
        && let Err(err) = store
            .append_event(&NewWorkEvent {
                thread_id: updated.room_id,
                kind: "renamed".to_owned(),
                actor_kind: "human".to_owned(),
                reason: Some(note),
                at_ms: now,
                ..NewWorkEvent::default()
            })
            .await
    {
        tracing::warn!(error = %err, task_id = updated.task_id, "failed to record task rename event");
    }

    // Cascade Space move to descendant subtasks.
    if let Some(new_space) = change.space_id
        && new_space != existing.space_id
        && let Ok(all) = store
            .list_thread_work(&ThreadWorkFilter {
                include_done: true,
                ..ThreadWorkFilter::default()
            })
            .await
    {
        let mut queue = vec![existing.room_id];
        while let Some(parent_room) = queue.pop() {
            for candidate in &all {
                if candidate.parent_thread_id == Some(parent_room) {
                    if let Err(err) = store
                        .update_thread_work(
                            candidate.room_id,
                            &ThreadWorkPatch {
                                space_id: Some(new_space),
                                updated: Some(now),
                                ..ThreadWorkPatch::default()
                            },
                        )
                        .await
                    {
                        tracing::warn!(error = %err, room_id = candidate.room_id, "failed to cascade space move");
                    }
                    queue.push(candidate.room_id);
                }
            }
        }
    }

    let all_rows = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
        .unwrap_or_default();
    let task_id_by_room: BTreeMap<i64, i64> =
        all_rows.iter().map(|r| (r.room_id, r.task_id)).collect();
    let proj_name = match updated.pid {
        Some(pid) => store.get_project(pid).await.ok().flatten().map(|p| p.name),
        None => None,
    };

    ctx.emit_event(
        "tasks.updated",
        json!({ "taskId": updated.task_id, "roomId": updated.room_id }),
    );
    Json(thread_work_to_issue(&updated, proj_name, &task_id_by_room)).into_response()
}

/// Sends a reply on a task's page to the task's worker, session, or assistant and clears any ask.
#[utoipa::path(
    post,
    path = "/api/tasks/{id}/message",
    tag = "tasks",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The task's number")),
    request_body = TaskMessageRequest,
    responses(
        (status = 200, description = "Where it went", body = TaskMessageReply),
        (
            status = 400,
            description = "Nothing to send, no such task, or a reply over 20 000 characters or 20 files",
            body = ErrorBody
        ),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "No such task", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates reply, clears ask, persists note and event, and dispatches core run"
)]
async fn message(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = task_id_from_path(path) else {
        return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK);
    };
    let value: Value = match parse_json_body(body) {
        Ok(v) => v,
        Err(resp) => return resp,
    };
    let text = value
        .get("text")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if text.chars().count() > BODY_MAX {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("A reply is at most {BODY_MAX} characters."),
        );
    }
    let files_len = value
        .get("files")
        .and_then(Value::as_array)
        .map_or(0, Vec::len);
    if files_len > MESSAGE_FILES_MAX {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("A reply takes at most {MESSAGE_FILES_MAX} files."),
        );
    }
    if text.trim().is_empty() && files_len == 0 {
        return refusal(StatusCode::BAD_REQUEST, "nothing to send");
    }

    let row = match store.get_by_task_id(id).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, NO_SUCH_TASK),
        Err(err) => return storage_error("lookup task for message", &err),
    };

    let now = now_ms();
    if (row.action.is_some() || row.decision.is_some() || row.status == "waiting")
        && let Err(err) = store
            .clear_ask(row.room_id, None, Some("working"), now)
            .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to clear ask on task message");
    }
    if let Err(err) = store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                next: Some(Some(text.to_owned())),
                last_note: Some(Some(text.to_owned())),
                updated: Some(now),
                ..ThreadWorkPatch::default()
            },
        )
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to update task note on message");
    }
    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "message".to_owned(),
            actor_kind: "human".to_owned(),
            reason: Some(text.to_owned()),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to append task message event");
    }

    let has_worker = store
        .list_workers(Some(row.task_id), None)
        .await
        .is_ok_and(|w| !w.is_empty());

    let to = if row.session.is_some() {
        MessageTo::Session
    } else if has_worker {
        MessageTo::Worker
    } else {
        MessageTo::Assistant
    };

    let queued = if let Some(runs) = ctx.core_runs() {
        match runs
            .spawn_run(CoreRunRequest {
                room_id: CoreRoomId::new(row.room_id),
                prompt: text.to_owned(),
                label: Some(row.title.clone()),
                metadata: Some(json!({ "taskId": row.task_id, "source": "task_message" })),
            })
            .await
        {
            Ok(handle) => Some(handle.status == CoreRunStatus::Pending),
            Err(err) => {
                tracing::warn!(error = %err, task_id = row.task_id, "failed to dispatch task message run");
                Some(false)
            }
        }
    } else {
        Some(false)
    };

    ctx.emit_event(
        "tasks.message",
        json!({ "taskId": row.task_id, "roomId": row.room_id }),
    );
    Json(TaskMessageReply {
        ok: true,
        to,
        session: row.session.map(SessionId::new),
        queued,
    })
    .into_response()
}

/// Serves an artifact produced by a task by its artifact id, with optional byte-range support.
#[utoipa::path(
    get,
    path = "/api/artifacts/{id}",
    tag = "tasks",
    security(("bearer" = [])),
    params(
        ("id" = i64, Path, description = "The artifact's id"),
        ("range" = Option<String>, Header, description = "One byte range: bytes=a-b, a- or -n"),
    ),
    responses(
        (status = 200, description = "The whole file", content_type = "application/octet-stream"),
        (status = 206, description = "The bytes asked for", content_type = "application/octet-stream"),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 404, description = "No such file"),
        (status = 416, description = "The range starts past the end of the file"),
    )
)]
async fn artifact(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    headers: HeaderMap,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = task_id_from_path(path) else {
        return empty_response(StatusCode::NOT_FOUND);
    };
    let row = match store.get_artifact(id).await {
        Ok(Some(row)) => row,
        Ok(None) => return empty_response(StatusCode::NOT_FOUND),
        Err(err) => return storage_error("get artifact", &err),
    };
    if row.kind == "link" {
        return empty_response(StatusCode::NOT_FOUND);
    }

    let content_type = guess_content_type(&row.kind, &row.reference);
    if let Some(data) = row.data {
        return serve_bytes(data.into_bytes(), content_type, &headers);
    }
    let fs_path = FsPath::new(&row.reference);
    if fs_path.is_file()
        && let Ok(bytes) = std::fs::read(fs_path)
    {
        return serve_bytes(bytes, content_type, &headers);
    }
    empty_response(StatusCode::NOT_FOUND)
}

/// Serves a JPEG thumbnail for an image or video artifact when available.
#[utoipa::path(
    get,
    path = "/api/artifacts/{id}/thumb",
    tag = "tasks",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The artifact's id")),
    responses(
        (status = 200, description = "The thumbnail", content_type = "image/jpeg"),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 404, description = "No such picture or video, or no thumbnail could be made"),
    )
)]
async fn thumb(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    headers: HeaderMap,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Some(id) = task_id_from_path(path) else {
        return empty_response(StatusCode::NOT_FOUND);
    };
    let row = match store.get_artifact(id).await {
        Ok(Some(row)) => row,
        Ok(None) => return empty_response(StatusCode::NOT_FOUND),
        Err(err) => return storage_error("get artifact thumb", &err),
    };
    if !matches!(row.kind.as_str(), "image" | "video") {
        return empty_response(StatusCode::NOT_FOUND);
    }
    if let Some(data) = row.data {
        return serve_bytes(data.into_bytes(), "image/jpeg", &headers);
    }
    empty_response(StatusCode::NOT_FOUND)
}

/// Sends a steering message from a task thread's composer straight to its worker or session.
#[utoipa::path(
    post,
    path = "/api/rooms/{id}/steer",
    tag = "talk",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The task thread room's id")),
    request_body = ThreadSteerRequest,
    responses(
        (status = 200, description = "Delivered to the task's worker or session", body = ThreadSteerReply),
        (status = 400, description = "Invalid room id, not a task thread, blank text without files, or malformed body", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such room", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates steer payload, clears ask, appends steer event, and dispatches core run"
)]
async fn steer(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(room_id)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "Room id must be a positive number");
    };
    if room_id <= 0 {
        return refusal(StatusCode::BAD_REQUEST, "Room id must be a positive number");
    }
    let req: ThreadSteerRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    let has_quote_comment = req
        .quotes
        .iter()
        .any(|q| q.comment.as_deref().is_some_and(|c| !c.trim().is_empty()));
    if req.text.trim().is_empty() && req.files.is_empty() && !has_quote_comment {
        return refusal(StatusCode::BAD_REQUEST, "nothing to send");
    }
    if req.quotes.len() > opensecond_api::talk::MAX_REPLY_QUOTES {
        return refusal(StatusCode::BAD_REQUEST, "too many quotes attached");
    }

    let row = match store.get_by_room(room_id).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "no such room"),
        Err(err) => return storage_error("lookup room for steer", &err),
    };

    let now = now_ms();
    if (row.action.is_some() || row.decision.is_some() || row.status == "waiting")
        && let Err(err) = store
            .clear_ask(row.room_id, None, Some("working"), now)
            .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to clear ask on steer");
    }
    if let Err(err) = store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                next: Some(Some(req.text.clone())),
                last_note: Some(Some(req.text.clone())),
                updated: Some(now),
                ..ThreadWorkPatch::default()
            },
        )
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to update thread work on steer");
    }
    let event = match store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "steer".to_owned(),
            actor_kind: "human".to_owned(),
            reason: Some(req.text.clone()),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        Ok(ev) => ev,
        Err(err) => return storage_error("record steer event", &err),
    };

    let has_worker = store
        .list_workers(Some(row.task_id), None)
        .await
        .is_ok_and(|w| !w.is_empty());
    let to = if row.session.is_some() {
        MessageTo::Session
    } else if has_worker {
        MessageTo::Worker
    } else {
        MessageTo::Assistant
    };

    let queued = if let Some(runs) = ctx.core_runs() {
        match runs
            .spawn_run(CoreRunRequest {
                room_id: CoreRoomId::new(row.room_id),
                prompt: req.text,
                label: Some(row.title.clone()),
                metadata: Some(json!({ "taskId": row.task_id, "source": "steer" })),
            })
            .await
        {
            Ok(handle) => handle.status == CoreRunStatus::Pending,
            Err(err) => {
                tracing::warn!(error = %err, room_id, "failed to dispatch steer run");
                false
            }
        }
    } else {
        false
    };

    ctx.emit_event(
        "tasks.steered",
        json!({ "roomId": row.room_id, "taskId": row.task_id }),
    );
    Json(ThreadSteerReply {
        ok: true,
        room: RoomId::new(row.room_id),
        task: TaskId::new(row.task_id),
        message: MessageId::new(event.id),
        to,
        session: row.session.map(SessionId::new),
        queued,
    })
    .into_response()
}
