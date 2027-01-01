//! Space `# issues` tracker and board projection routes:
//! - `POST /api/issues/channel`
//! - `POST /api/issues/check-duplicate`
//! - `POST /api/issues/track`
//! - `POST /api/issues/resolve-duplicate`
//! - `GET /api/issues/board`

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::extract::{RawQuery, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use opensecond_api::error::ErrorBody;
use opensecond_api::ids::{RoomId, TaskId};
use opensecond_api::issues::{
    CheckDuplicateRequest, CheckDuplicateResponse, DuplicateIssueMatch, DuplicateResolutionAction,
    EnsureIssuesChannelRequest, EnsureIssuesChannelResponse, IssueDuplicateBlock,
    ResolveDuplicateRequest, TrackIssueReply, TrackIssueRequest,
};
use opensecond_api::task_rename::TITLE_MAX;
use opensecond_api::tasks::TaskStatus;
use opensecond_api::work_items::{IssuesBoardQuery, IssuesBoardResponse};
use opensecond_core::RoomId as CoreRoomId;
use opensecond_core::issues::DuplicateCandidate;
use opensecond_plugin_sdk::CoreRunRequest;
use serde_json::{Value, json};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::domain::work_items::{
    BoardBucketInput, BoardBucketOptions, DEFAULT_DONE_WINDOW_DAYS, MAX_DONE_WINDOW_DAYS,
    bucket_issues_board, compute_done_since, rank_duplicate_candidates,
};
use crate::store::TasksStore;
use crate::store::tasks::{NewThreadWork, ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow};
use crate::store::work_items::NewWorkEvent;

use super::work_items::project_work_item_summary;
use super::{
    TasksRoutesContext, allocate_room_id, ms_to_timestamp, now_ms, now_ts, parse_json_body,
    parse_optional_json_body, parse_query_pairs, refusal, storage_error, task_key,
};

const ISSUES_CHANNEL_NAME: &str = "issues";
const TRACK_TEXT_MAX: usize = 20_000;
const ASSIGNEE_MAX: usize = 120;

pub(super) fn router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(ensure_channel))
        .routes(routes!(check_duplicate))
        .routes(routes!(track))
        .routes(routes!(resolve_duplicate))
        .routes(routes!(board))
        .with_state(ctx)
}

async fn ensure_issues_channel_room(
    store: &TasksStore,
    space_id: i64,
) -> Result<(RoomId, bool), Response> {
    let key = format!("issues_channel_room:{space_id}");
    match store.handle().get_setting(&key).await {
        Ok(Some(val)) => {
            if let Some(existing_id) = val.as_i64().filter(|id| *id > 0) {
                return Ok((RoomId::new(existing_id), false));
            }
        }
        Ok(None) => {}
        Err(err) => return Err(storage_error("read issues channel setting", &err)),
    }

    let next_room = allocate_room_id(store, space_id.saturating_mul(1_000).max(100))
        .await
        .map_err(|err| storage_error("allocate issues channel room id", &err))?;
    store
        .handle()
        .set_setting(&key, Value::from(next_room))
        .await
        .map_err(|err| storage_error("persist issues channel setting", &err))?;
    Ok((RoomId::new(next_room), true))
}

async fn find_duplicate_matches(
    store: &TasksStore,
    text: &str,
    space_id: Option<i64>,
    exclude_task_id: Option<TaskId>,
) -> Result<Vec<DuplicateIssueMatch>, Response> {
    let open_rows = store
        .list_thread_work(&ThreadWorkFilter {
            space_id,
            status: None,
            work_kind: Some("issue".to_owned()),
            include_done: false,
        })
        .await
        .map_err(|err| storage_error("list open issues for duplicate check", &err))?;

    let filtered: Vec<&ThreadWorkRow> = open_rows
        .iter()
        .filter(|row| {
            exclude_task_id.is_none_or(|ex| ex.get() != row.task_id)
                && !matches!(
                    row.work_status.as_deref(),
                    Some("done" | "canceled" | "cancelled")
                )
        })
        .collect();

    let candidates: Vec<DuplicateCandidate<'_>> = filtered
        .iter()
        .map(|row| DuplicateCandidate {
            id: row.task_id,
            title: &row.title,
            body: row.body.as_deref(),
        })
        .collect();

    let ranked = rank_duplicate_candidates(text, &candidates);
    let mut matches = Vec::with_capacity(ranked.len());
    for hit in ranked {
        let Some(row) = filtered.iter().copied().find(|r| r.task_id == hit.id) else {
            continue;
        };
        let is_running = store
            .list_workers(Some(row.task_id), Some("running"))
            .await
            .ok()
            .map(|workers| !workers.is_empty());
        matches.push(DuplicateIssueMatch {
            id: TaskId::new(row.task_id),
            key: task_key(row.task_id),
            title: row.title.clone(),
            status: TaskStatus::from(row.status.as_str()),
            assignee_agent_id: row.assignee_agent_id.clone(),
            agent_name: row.assignee_agent_id.clone(),
            thread_room: Some(RoomId::new(row.room_id)),
            channel_id: row.origin_room.map(RoomId::new),
            is_running,
            score_bps: hit.score_bps,
        });
    }
    Ok(matches)
}

fn title_and_body_from_report(raw: &str) -> (String, Option<String>) {
    let trimmed = raw.trim();
    let first_line = trimmed.lines().next().unwrap_or(trimmed).trim();
    let title: String = first_line.chars().take(TITLE_MAX).collect();
    let body = (!trimmed.is_empty()).then(|| trimmed.to_owned());
    (title, body)
}

async fn merge_report_into_issue(
    store: &TasksStore,
    target_task_id: TaskId,
    report_text: &str,
    issues_room: RoomId,
) -> Result<TrackIssueReply, Response> {
    let existing = match store.get_by_task_id(target_task_id.get()).await {
        Ok(Some(row)) => row,
        Ok(None) => return Err(refusal(StatusCode::NOT_FOUND, "target issue not found")),
        Err(err) => return Err(storage_error("lookup merge target issue", &err)),
    };

    let now = now_ms();
    let merged_body = match existing
        .body
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(prev) => format!("{prev}\n\n---\n{report_text}"),
        None => report_text.to_owned(),
    };
    store
        .update_thread_work(
            existing.room_id,
            &ThreadWorkPatch {
                body: Some(Some(merged_body)),
                last_note: Some(Some(report_text.to_owned())),
                updated: Some(now),
                ..ThreadWorkPatch::default()
            },
        )
        .await
        .map_err(|err| storage_error("merge report into issue", &err))?;

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: existing.room_id,
            kind: "merged_report".to_owned(),
            actor_kind: "human".to_owned(),
            reason: Some(report_text.to_owned()),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, task_id = existing.task_id, "failed to record merge event");
    }

    Ok(TrackIssueReply {
        ok: true,
        merged: true,
        duplicate_found: false,
        duplicate: None,
        task: Some(TaskId::new(existing.task_id)),
        key: Some(task_key(existing.task_id)),
        room: Some(RoomId::new(existing.room_id)),
        issues_room: Some(issues_room),
    })
}

struct TrackIssueCreate<'a> {
    space_id: i64,
    issues_room: RoomId,
    channel_id: Option<RoomId>,
    assignee_agent_id: Option<String>,
    report_text: &'a str,
    start_worker: bool,
}

async fn create_tracked_issue(
    ctx: &TasksRoutesContext,
    store: &TasksStore,
    input: TrackIssueCreate<'_>,
) -> Result<TrackIssueReply, Response> {
    let (title, body) = title_and_body_from_report(input.report_text);
    let task_id = store
        .next_task_id()
        .await
        .map_err(|err| storage_error("allocate issue task id", &err))?;
    let room_id = allocate_room_id(store, task_id)
        .await
        .map_err(|err| storage_error("allocate issue room id", &err))?;
    let now = now_ms();

    let created = store
        .create_thread_work(&NewThreadWork {
            room_id,
            task_id: Some(task_id),
            title: title.clone(),
            space_id: input.space_id,
            body,
            status: "todo".to_owned(),
            origin_room: Some(
                input
                    .channel_id
                    .map_or(input.issues_room.get(), RoomId::get),
            ),
            assignee_agent_id: input.assignee_agent_id,
            work_status: Some("todo".to_owned()),
            work_kind: "issue".to_owned(),
            created: now,
            updated: now,
            ..NewThreadWork::default()
        })
        .await
        .map_err(|err| storage_error("create tracked issue", &err))?;

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: created.room_id,
            kind: "created".to_owned(),
            to_status: Some("todo".to_owned()),
            actor_kind: "human".to_owned(),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, task_id = created.task_id, "failed to append issue created event");
    }

    let key = task_key(created.task_id);
    if input.start_worker
        && let Some(runs) = ctx.core_runs()
        && let Err(err) = runs
            .spawn_run(CoreRunRequest {
                room_id: CoreRoomId::new(created.room_id),
                prompt: input.report_text.to_owned(),
                label: Some(title),
                metadata: Some(json!({ "taskId": created.task_id, "key": key })),
            })
            .await
    {
        tracing::warn!(error = %err, task_id = created.task_id, "failed to start worker on tracked issue");
    }

    ctx.emit_event(
        "tasks.issue_tracked",
        json!({ "taskId": created.task_id, "roomId": created.room_id, "spaceId": input.space_id }),
    );
    Ok(TrackIssueReply {
        ok: true,
        merged: false,
        duplicate_found: false,
        duplicate: None,
        task: Some(TaskId::new(created.task_id)),
        key: Some(key),
        room: Some(RoomId::new(created.room_id)),
        issues_room: Some(input.issues_room),
    })
}

fn parse_board_query(raw: Option<&str>) -> Result<IssuesBoardQuery, Response> {
    let mut query = IssuesBoardQuery::default();
    for (k, v) in parse_query_pairs(raw) {
        match k.as_str() {
            "spaceId" => {
                let parsed = v.trim().parse::<i64>().map_err(|_| {
                    refusal(StatusCode::BAD_REQUEST, "invalid spaceId query parameter")
                })?;
                query.space_id = Some(parsed);
            }
            "includeBacklog" => {
                let parsed = match v.trim().to_ascii_lowercase().as_str() {
                    "true" | "1" => true,
                    "false" | "0" => false,
                    _ => {
                        return Err(refusal(
                            StatusCode::BAD_REQUEST,
                            "invalid includeBacklog query parameter",
                        ));
                    }
                };
                query.include_backlog = Some(parsed);
            }
            "doneWindowDays" => {
                let parsed = v.trim().parse::<u32>().map_err(|_| {
                    refusal(
                        StatusCode::BAD_REQUEST,
                        "invalid doneWindowDays query parameter",
                    )
                })?;
                query.done_window_days = Some(parsed);
            }
            _ => {}
        }
    }
    Ok(query)
}

/// Ensures the requested Space has an active `# issues` channel (idempotent).
#[utoipa::path(
    post,
    path = "/api/issues/channel",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = EnsureIssuesChannelRequest,
    responses(
        (status = 200, description = "The Space's # issues channel", body = EnsureIssuesChannelResponse),
        (status = 400, description = "Invalid Space id or malformed body", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
    )
)]
async fn ensure_channel(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: EnsureIssuesChannelRequest = match parse_optional_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    let space_id = req.space_id.unwrap_or(1);
    if space_id < 1 {
        return refusal(StatusCode::BAD_REQUEST, "spaceId must be at least 1");
    }
    match ensure_issues_channel_room(store, space_id).await {
        Ok((room, created)) => Json(EnsureIssuesChannelResponse {
            room,
            name: ISSUES_CHANNEL_NAME.to_owned(),
            space_id,
            created,
        })
        .into_response(),
        Err(resp) => resp,
    }
}

/// Checks whether candidate text resembles an existing open issue.
#[utoipa::path(
    post,
    path = "/api/issues/check-duplicate",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = CheckDuplicateRequest,
    responses(
        (status = 200, description = "Ranked likely duplicate open issues", body = CheckDuplicateResponse),
        (status = 400, description = "Blank text or malformed body", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
    )
)]
async fn check_duplicate(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: CheckDuplicateRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req.text.trim().is_empty() {
        return refusal(StatusCode::BAD_REQUEST, "text cannot be blank");
    }
    if req.space_id.is_some_and(|s| s < 1) {
        return refusal(StatusCode::BAD_REQUEST, "spaceId must be at least 1");
    }
    match find_duplicate_matches(store, &req.text, req.space_id, req.exclude_task_id).await {
        Ok(duplicates) => Json(CheckDuplicateResponse { duplicates }).into_response(),
        Err(resp) => resp,
    }
}

/// Tracks a message or text report as an issue (or merges it into an existing open issue).
#[utoipa::path(
    post,
    path = "/api/issues/track",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = TrackIssueRequest,
    responses(
        (status = 200, description = "Tracked, merged, or paused on duplicate match", body = TrackIssueReply),
        (status = 400, description = "Missing text/messageId or malformed body", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "Referenced message or merge task not found", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates input, checks duplicates, merges or creates tracked issue"
)]
async fn track(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: TrackIssueRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req.space_id.is_some_and(|s| s < 1) {
        return refusal(StatusCode::BAD_REQUEST, "spaceId must be at least 1");
    }
    if req
        .text
        .as_deref()
        .is_some_and(|t| t.chars().count() > TRACK_TEXT_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("text is at most {TRACK_TEXT_MAX} characters"),
        );
    }
    if req
        .assignee_agent_id
        .as_deref()
        .is_some_and(|a| a.chars().count() > ASSIGNEE_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("assigneeAgentId is at most {ASSIGNEE_MAX} characters"),
        );
    }

    let report_text = match req.text.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(t) => t.to_owned(),
        None => match req.message_id {
            Some(msg_id) => format!("Issue tracked from message {}", msg_id.get()),
            None => {
                return refusal(
                    StatusCode::BAD_REQUEST,
                    "text or messageId is required to track an issue",
                );
            }
        },
    };

    let space_id = req.space_id.unwrap_or(1);
    let (issues_room, _) = match ensure_issues_channel_room(store, space_id).await {
        Ok(res) => res,
        Err(resp) => return resp,
    };

    if let Some(target_task_id) = req.merge_into_task_id {
        return match merge_report_into_issue(store, target_task_id, &report_text, issues_room).await
        {
            Ok(reply) => Json(reply).into_response(),
            Err(resp) => resp,
        };
    }

    if !req.force_new {
        let duplicates =
            match find_duplicate_matches(store, &report_text, Some(space_id), None).await {
                Ok(list) => list,
                Err(resp) => return resp,
            };
        if let Some(top) = duplicates.into_iter().next() {
            if let Some(msg_id) = req.message_id {
                let block = IssueDuplicateBlock {
                    candidate_text: report_text,
                    existing_task_id: top.id,
                    existing_key: top.key.clone(),
                    existing_title: top.title.clone(),
                    existing_status: top.status.clone(),
                    existing_assignee_agent_id: top.assignee_agent_id.clone(),
                    existing_agent_name: top.agent_name.clone(),
                    existing_thread_room: top.thread_room,
                    source_room_id: req.channel_id,
                    source_message_id: Some(msg_id),
                    resolved_action: None,
                    created_task_id: None,
                    created_key: None,
                };
                if let Ok(val) = serde_json::to_value(block)
                    && let Err(err) = store
                        .handle()
                        .set_setting(&format!("issue_duplicate_prompt:{}", msg_id.get()), val)
                        .await
                {
                    tracing::warn!(error = %err, "failed to store duplicate prompt block");
                }
            }
            return Json(TrackIssueReply {
                ok: true,
                merged: false,
                duplicate_found: true,
                duplicate: Some(top),
                task: None,
                key: None,
                room: None,
                issues_room: Some(issues_room),
            })
            .into_response();
        }
    }

    match create_tracked_issue(
        &ctx,
        store,
        TrackIssueCreate {
            space_id,
            issues_room,
            channel_id: req.channel_id,
            assignee_agent_id: req.assignee_agent_id,
            report_text: &report_text,
            start_worker: req.start.unwrap_or(false),
        },
    )
    .await
    {
        Ok(reply) => Json(reply).into_response(),
        Err(resp) => resp,
    }
}

/// Resolves an inline duplicate-check prompt (`merge` or `create_new`).
#[utoipa::path(
    post,
    path = "/api/issues/resolve-duplicate",
    tag = "tasks",
    security(("bearer" = [])),
    request_body = ResolveDuplicateRequest,
    responses(
        (status = 200, description = "Settled duplicate resolution", body = TrackIssueReply),
        (status = 400, description = "Malformed body or corrupt block", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "Duplicate prompt message not found", body = ErrorBody),
    )
)]
async fn resolve_duplicate(
    State(ctx): State<TasksRoutesContext>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let req: ResolveDuplicateRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };

    let setting_key = format!("issue_duplicate_prompt:{}", req.message_id.get());
    let stored = match store.handle().get_setting(&setting_key).await {
        Ok(Some(val)) => val,
        Ok(None) => {
            return refusal(StatusCode::NOT_FOUND, "duplicate prompt message not found");
        }
        Err(err) => return storage_error("read duplicate prompt", &err),
    };
    let mut block: IssueDuplicateBlock = match serde_json::from_value(stored) {
        Ok(block) => block,
        Err(_) => return refusal(StatusCode::BAD_REQUEST, "corrupt duplicate prompt block"),
    };

    let existing_row = store
        .get_by_task_id(block.existing_task_id.get())
        .await
        .ok()
        .flatten();
    let space_id = existing_row.as_ref().map_or(1, |r| r.space_id);
    let (issues_room, _) = match ensure_issues_channel_room(store, space_id).await {
        Ok(res) => res,
        Err(resp) => return resp,
    };

    let reply = match req.action {
        DuplicateResolutionAction::Merge => {
            block.resolved_action = Some("merged".to_owned());
            match merge_report_into_issue(
                store,
                block.existing_task_id,
                &block.candidate_text,
                issues_room,
            )
            .await
            {
                Ok(reply) => reply,
                Err(resp) => return resp,
            }
        }
        DuplicateResolutionAction::CreateNew => {
            let reply = match create_tracked_issue(
                &ctx,
                store,
                TrackIssueCreate {
                    space_id,
                    issues_room,
                    channel_id: block.source_room_id,
                    assignee_agent_id: block.existing_assignee_agent_id.clone(),
                    report_text: &block.candidate_text,
                    start_worker: false,
                },
            )
            .await
            {
                Ok(reply) => reply,
                Err(resp) => return resp,
            };
            block.resolved_action = Some("created_new".to_owned());
            block.created_task_id = reply.task;
            block.created_key = reply.key.clone();
            reply
        }
    };

    if let Ok(val) = serde_json::to_value(&block)
        && let Err(err) = store.handle().set_setting(&setting_key, val).await
    {
        tracing::warn!(error = %err, "failed to update resolved duplicate prompt");
    }

    Json(reply).into_response()
}

/// Returns the Space issues board grouped by canonical lifecycle stage (`to do`, `working`,
/// `in review`, `done`, plus optional `backlog`), excluding subtasks, findings, personal todos,
/// and session tasks.
#[utoipa::path(
    get,
    path = "/api/issues/board",
    tag = "tasks",
    security(("bearer" = [])),
    params(IssuesBoardQuery),
    responses(
        (status = 200, description = "Grouped issues board projection", body = IssuesBoardResponse),
        (status = 400, description = "Invalid query parameter", body = ErrorBody),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 403, description = "Cross-Space access denied", body = ErrorBody),
    )
)]
async fn board(State(ctx): State<TasksRoutesContext>, RawQuery(raw_query): RawQuery) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let query = match parse_board_query(raw_query.as_deref()) {
        Ok(q) => q,
        Err(resp) => return resp,
    };
    let space_id = query.space_id.unwrap_or(1);
    if space_id < 1 {
        return refusal(StatusCode::BAD_REQUEST, "spaceId must be at least 1");
    }
    let include_backlog = query.include_backlog.unwrap_or(false);
    let done_window_days = query
        .done_window_days
        .unwrap_or(DEFAULT_DONE_WINDOW_DAYS)
        .clamp(1, MAX_DONE_WINDOW_DAYS);

    let rows = match store
        .list_thread_work(&ThreadWorkFilter {
            space_id: Some(space_id),
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
    {
        Ok(rows) => rows,
        Err(err) => return storage_error("list issues for board", &err),
    };

    let mut inputs = Vec::new();
    for row in &rows {
        if row.work_kind != "issue" {
            continue;
        }
        let summary = match project_work_item_summary(store, row, &rows).await {
            Ok(summary) => summary,
            Err(err) => return storage_error("project board work item", &err),
        };
        inputs.push(BoardBucketInput {
            summary,
            done_at: row.done_at.map(ms_to_timestamp),
            updated_at: ms_to_timestamp(row.updated),
        });
    }

    let done_since = compute_done_since(now_ts(), done_window_days);
    let bucketed = bucket_issues_board(
        inputs,
        &BoardBucketOptions {
            include_backlog,
            done_since,
        },
    );

    Json(IssuesBoardResponse {
        space_id,
        done_window_days,
        needs_you: bucketed.needs_you,
        columns: bucketed.columns,
        canceled_count: bucketed.canceled_count,
        older_done_count: bucketed.older_done_count,
        sync_seq: 0,
    })
    .into_response()
}
