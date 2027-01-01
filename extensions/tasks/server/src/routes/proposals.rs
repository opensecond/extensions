//! `POST /api/rooms/{id}/proposals/{proposal_id}/start` and `.../dismiss`:
//! the person's response to a task the assistant proposed under one of its replies.

use axum::Json;
use axum::extract::rejection::PathRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use opensecond_api::error::ErrorBody;
use opensecond_api::ids::{ProposalId, RoomId, TaskId};
use opensecond_api::proposals::{ProposalKind, ProposalReply, ProposalState, TaskProposal};
use opensecond_core::RoomId as CoreRoomId;
use opensecond_plugin_sdk::CoreRunRequest;
use serde_json::{Map, Value, json};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::store::tasks::NewThreadWork;
use crate::store::work_items::NewWorkEvent;

use super::{TasksRoutesContext, allocate_room_id, now_ms, refusal, storage_error, task_key};

pub(super) fn router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(start))
        .routes(routes!(dismiss))
        .with_state(ctx)
}

fn parse_ids(path: &Result<Path<(i64, i64)>, PathRejection>) -> Result<(i64, i64), Response> {
    let Ok(&Path((room_id, proposal_id))) = path.as_ref() else {
        return Err(refusal(
            StatusCode::BAD_REQUEST,
            "Room and proposal ids must be positive numbers",
        ));
    };
    if room_id <= 0 || proposal_id <= 0 {
        return Err(refusal(
            StatusCode::BAD_REQUEST,
            "Room and proposal ids must be positive numbers",
        ));
    }
    Ok((room_id, proposal_id))
}

fn decode_proposal_body(
    proposal_id: i64,
    room_id: i64,
    raw: &str,
) -> Result<(TaskProposal, Map<String, Value>), Response> {
    let Ok(Value::Object(map)) = serde_json::from_str::<Value>(raw) else {
        return Err(refusal(StatusCode::BAD_REQUEST, "corrupt proposal payload"));
    };

    if let Some(bound_room) = map
        .get("roomId")
        .or_else(|| map.get("room"))
        .and_then(Value::as_i64)
        && bound_room != room_id
    {
        return Err(refusal(
            StatusCode::NOT_FOUND,
            "no such proposal in this room",
        ));
    }

    let kind = map
        .get("kind")
        .and_then(Value::as_str)
        .map_or(ProposalKind::Task, ProposalKind::from);
    let title = map
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("Proposed task")
        .to_owned();
    let summary = map
        .get("summary")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    let scope = map
        .get("scope")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned);
    let eta = map
        .get("eta")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned);
    let state = map
        .get("state")
        .and_then(Value::as_str)
        .map_or(ProposalState::Proposed, ProposalState::from);
    let task_id = map.get("taskId").and_then(Value::as_i64).map(TaskId::new);
    let task_key_str = map
        .get("taskKey")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned);
    let thread_room = map
        .get("threadRoom")
        .and_then(Value::as_i64)
        .map(RoomId::new);

    let proposal = TaskProposal {
        id: ProposalId::new(proposal_id),
        kind,
        title,
        summary,
        scope,
        eta,
        state,
        task_id,
        task_key: task_key_str,
        thread_room,
    };
    Ok((proposal, map))
}

fn encode_proposal_body(
    mut map: Map<String, Value>,
    proposal: &TaskProposal,
) -> Result<String, Response> {
    map.insert(
        "kind".to_owned(),
        Value::String(proposal.kind.as_str().to_owned()),
    );
    map.insert("title".to_owned(), Value::String(proposal.title.clone()));
    map.insert(
        "summary".to_owned(),
        Value::String(proposal.summary.clone()),
    );
    map.insert(
        "state".to_owned(),
        Value::String(proposal.state.as_str().to_owned()),
    );
    if let Some(scope) = &proposal.scope {
        map.insert("scope".to_owned(), Value::String(scope.clone()));
    }
    if let Some(eta) = &proposal.eta {
        map.insert("eta".to_owned(), Value::String(eta.clone()));
    }
    if let Some(task_id) = proposal.task_id {
        map.insert("taskId".to_owned(), Value::from(task_id.get()));
    }
    if let Some(key) = &proposal.task_key {
        map.insert("taskKey".to_owned(), Value::String(key.clone()));
    }
    if let Some(thread_room) = proposal.thread_room {
        map.insert("threadRoom".to_owned(), Value::from(thread_room.get()));
    }
    serde_json::to_string(&Value::Object(map)).map_err(|err| {
        tracing::error!(error = %err, "failed to serialize proposal body");
        refusal(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Something went wrong on the server.",
        )
    })
}

/// Starts a proposed task: branches its answer into a task thread whose worker starts now.
/// Starting one already started answers it as it is.
#[utoipa::path(
    post,
    path = "/api/rooms/{id}/proposals/{proposal_id}/start",
    tag = "tasks",
    security(("bearer" = [])),
    params(
        ("id" = i64, Path, description = "The room the proposal was made in"),
        ("proposal_id" = i64, Path, description = "The proposal's id")
    ),
    responses(
        (status = 200, description = "The proposal, started, with its task and thread", body = ProposalReply),
        (status = 400, description = "Invalid room or proposal id, or the answer can't be branched", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such proposal in this room", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates proposal, creates thread work, records audit event, and spawns run"
)]
async fn start(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<(i64, i64)>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let (room_id, proposal_id) = match parse_ids(&path) {
        Ok(ids) => ids,
        Err(resp) => return resp,
    };
    let row = match store.get_proposal(proposal_id).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "no such proposal in this room"),
        Err(err) => return storage_error("get proposal", &err),
    };
    let (mut proposal, map) = match decode_proposal_body(proposal_id, room_id, &row.body) {
        Ok(decoded) => decoded,
        Err(resp) => return resp,
    };

    if proposal.state == ProposalState::Started {
        return Json(ProposalReply { ok: true, proposal }).into_response();
    }

    let now = now_ms();
    let task_id = match store.next_task_id().await {
        Ok(id) => id,
        Err(err) => return storage_error("allocate task id for proposal", &err),
    };
    let thread_room_id = match allocate_room_id(store, task_id).await {
        Ok(id) => id,
        Err(err) => return storage_error("allocate room id for proposal", &err),
    };
    let space_id = map
        .get("spaceId")
        .and_then(Value::as_i64)
        .filter(|id| *id > 0)
        .unwrap_or(1);

    let created = match store
        .create_thread_work(&NewThreadWork {
            room_id: thread_room_id,
            task_id: Some(task_id),
            title: proposal.title.clone(),
            space_id,
            body: (!proposal.summary.is_empty()).then(|| proposal.summary.clone()),
            status: "working".to_owned(),
            work_status: Some("working".to_owned()),
            work_kind: "issue".to_owned(),
            origin_room: Some(room_id),
            created: now,
            updated: now,
            ..NewThreadWork::default()
        })
        .await
    {
        Ok(created) => created,
        Err(err) => return storage_error("create thread work for proposal", &err),
    };

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: created.room_id,
            kind: "created".to_owned(),
            to_status: Some("working".to_owned()),
            actor_kind: "human".to_owned(),
            reason: Some(format!("started from proposal {proposal_id}")),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, proposal_id, "failed to append proposal start event");
    }

    let key = task_key(created.task_id);
    proposal.state = ProposalState::Started;
    proposal.task_id = Some(TaskId::new(created.task_id));
    proposal.task_key = Some(key.clone());
    proposal.thread_room = Some(RoomId::new(created.room_id));

    let encoded = match encode_proposal_body(map, &proposal) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    if let Err(err) = store.update_proposal_body(proposal_id, &encoded).await {
        return storage_error("update started proposal", &err);
    }

    if let Some(runs) = ctx.core_runs() {
        let prompt = if proposal.summary.is_empty() {
            proposal.title.clone()
        } else {
            format!("{}\n\n{}", proposal.title, proposal.summary)
        };
        if let Err(err) = runs
            .spawn_run(CoreRunRequest {
                room_id: CoreRoomId::new(created.room_id),
                prompt,
                label: Some(proposal.title.clone()),
                metadata: Some(json!({
                    "proposalId": proposal_id,
                    "taskId": created.task_id,
                    "taskKey": key,
                })),
            })
            .await
        {
            tracing::warn!(error = %err, proposal_id, "failed to spawn run for started proposal");
        }
    }

    ctx.emit_event(
        "tasks.proposal_started",
        json!({
            "roomId": room_id,
            "proposalId": proposal_id,
            "taskId": created.task_id,
            "threadRoom": created.room_id,
        }),
    );

    Json(ProposalReply { ok: true, proposal }).into_response()
}

/// Sets a proposed task aside (Not now). One already started stays started.
#[utoipa::path(
    post,
    path = "/api/rooms/{id}/proposals/{proposal_id}/dismiss",
    tag = "tasks",
    security(("bearer" = [])),
    params(
        ("id" = i64, Path, description = "The room the proposal was made in"),
        ("proposal_id" = i64, Path, description = "The proposal's id")
    ),
    responses(
        (status = 200, description = "The proposal as it is now", body = ProposalReply),
        (status = 400, description = "Invalid room or proposal id", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such proposal in this room", body = ErrorBody),
    )
)]
async fn dismiss(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<(i64, i64)>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let (room_id, proposal_id) = match parse_ids(&path) {
        Ok(ids) => ids,
        Err(resp) => return resp,
    };
    let row = match store.get_proposal(proposal_id).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "no such proposal in this room"),
        Err(err) => return storage_error("get proposal", &err),
    };
    let (mut proposal, map) = match decode_proposal_body(proposal_id, room_id, &row.body) {
        Ok(decoded) => decoded,
        Err(resp) => return resp,
    };

    if proposal.state != ProposalState::Started {
        proposal.state = ProposalState::Dismissed;
        let encoded = match encode_proposal_body(map, &proposal) {
            Ok(body) => body,
            Err(resp) => return resp,
        };
        if let Err(err) = store.update_proposal_body(proposal_id, &encoded).await {
            return storage_error("update dismissed proposal", &err);
        }
        ctx.emit_event(
            "tasks.proposal_dismissed",
            json!({ "roomId": room_id, "proposalId": proposal_id }),
        );
    }

    Json(ProposalReply { ok: true, proposal }).into_response()
}
