//! Goals Compass and goal link management routes:
//! - `GET /api/goals/compass`
//! - `GET /api/goals/{id}/links`
//! - `POST /api/goals/{id}/links`
//! - `PUT /api/goals/{id}/links`
//! - `DELETE /api/goals/{id}/links`
//! - `PATCH /api/goals/{id}`
//! - `POST /api/goals/{id}/nudge/snooze`

use std::collections::BTreeMap;

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use jiff::Timestamp;
use jiff::civil::Date;
use jiff::tz::TimeZone;
use opensecond_api::error::ErrorBody;
use opensecond_api::goals::{
    GOALS_EVENT, GoalCompass, GoalLinkKind, GoalLinkRef, GoalLinkWrite, GoalLinks, GoalLinksPut,
    GoalPatch as ApiGoalPatch, GoalsEvent, SnoozeNudge,
};
use opensecond_api::ids::GoalId as ApiGoalId;
use opensecond_api::plan::GoalWeek;
use opensecond_api::task_actions::Edit;
use opensecond_api::tasks::Goal;
use opensecond_api::time::Day;
use opensecond_core::task::area::{Area, AreaStatus};
use opensecond_core::task::board::{Project, ProjectKind, ProjectStatus};
use opensecond_core::task::compass::{GoalLink, LinkKind};
use opensecond_core::task::rollup::{Family, Light};
use opensecond_core::task::{AreaId, GoalId, ProjectId, Task};
use serde::Deserialize;
use serde_json::{Map, Value};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::domain::compass::{
    CompassGoalInput, CompassInput, CompassTargetNames, default_snooze_until, parse_link_kind,
    parse_snooze_until, project_compass, resolve_link_refs,
};
use crate::store::TasksStore;
use crate::store::scopes::{
    AreaRow, GoalLinkRow, GoalPatch as StoreGoalPatch, GoalRow, ProjectRow,
};
use crate::store::tasks::{ThreadWorkFilter, ThreadWorkRow};

use super::{
    TasksRoutesContext, ms_to_api_timestamp, ms_to_timestamp, now_ms, now_ts, parse_json_body,
    parse_optional_json_body, parse_positive_i64, parse_query_pairs, refusal, storage_error,
    task_key, thread_work_to_core_task,
};

const NO_SUCH_GOAL: &str = "no such goal";

/// Query parameters for `DELETE /api/goals/{id}/links`.
#[derive(Debug, Clone, Default, Deserialize, utoipa::IntoParams)]
#[into_params(parameter_in = Query)]
struct LinkQuery {
    /// `space`, `channel` or `task`.
    #[serde(default, rename = "targetKind")]
    target_kind: Option<String>,
    /// The Space's, Channel's or task's id.
    #[serde(default, rename = "targetId")]
    target_id: Option<String>,
}

pub(super) fn router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(compass))
        .routes(routes!(links, link, set_links, unlink))
        .routes(routes!(patch))
        .routes(routes!(snooze))
        .with_state(ctx)
}

fn parse_meta_object(meta_json: &str) -> Map<String, Value> {
    match serde_json::from_str::<Value>(meta_json) {
        Ok(Value::Object(map)) => map,
        _ => Map::new(),
    }
}

fn goal_row_to_api(row: &GoalRow) -> Goal {
    let meta = parse_meta_object(&row.meta_json);
    let why = meta
        .get("why")
        .and_then(Value::as_str)
        .map_or_else(|| row.description.clone(), ToOwned::to_owned);
    let rank = meta
        .get("rank")
        .and_then(Value::as_i64)
        .and_then(|r| i32::try_from(r).ok())
        .unwrap_or(1);
    let short = meta
        .get("short")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned);
    let deadline = meta
        .get("deadline")
        .and_then(Value::as_str)
        .map(Day::new)
        .or_else(|| {
            row.target_at_ms.map(|ms| {
                let d = ms_to_timestamp(ms).to_zoned_datetime(TimeZone::UTC).date();
                Day::new(d.to_string())
            })
        });
    let nudge_snoozed_until = meta
        .get("nudgeSnoozedUntil")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned);
    let status = (!row.status.is_empty()).then(|| row.status.clone());

    Goal {
        id: ApiGoalId::new(row.id),
        title: row.title.clone(),
        why,
        rank,
        status,
        short,
        at: Some(ms_to_api_timestamp(row.updated_at_ms)),
        week: GoalWeek::default(),
        deadline,
        nudge_snoozed_until,
    }
}

fn project_row_to_core(row: &ProjectRow) -> Project {
    Project {
        id: ProjectId::new(row.id),
        name: row.name.clone(),
        goal: row.goal.map(GoalId::new),
        priority: row.priority,
        kind: ProjectKind::parse(&row.kind).unwrap_or(ProjectKind::Deliverable),
        deadline: row.deadline.as_deref().and_then(|d| d.parse().ok()),
        hard: row.hard,
        status: ProjectStatus::parse(&row.status).unwrap_or(ProjectStatus::Active),
        paused_until: row.paused_until.as_deref().and_then(|d| d.parse().ok()),
        created: ms_to_timestamp(row.created),
        updated: ms_to_timestamp(row.updated),
    }
}

fn area_row_to_core(row: &AreaRow) -> Area {
    Area {
        id: AreaId::new(row.id),
        pid: ProjectId::new(row.pid),
        name: row.name.clone(),
        status: AreaStatus::parse(&row.status).unwrap_or(AreaStatus::Active),
        goal: row.goal.clone(),
        about: row.about.clone(),
        created: ms_to_timestamp(row.created),
        updated: ms_to_timestamp(row.updated),
    }
}

fn build_target_names(rows: &[ThreadWorkRow], links: &[GoalLinkRow]) -> CompassTargetNames {
    let mut names = CompassTargetNames::default();
    for row in rows {
        names.spaces.entry(row.space_id).or_insert_with(|| {
            if row.space_id == 1 {
                "Personal".to_owned()
            } else {
                format!("Space {}", row.space_id)
            }
        });
        if let Some(origin) = row.origin_room {
            names
                .channels
                .entry(origin)
                .or_insert_with(|| (format!("Channel {origin}"), Some(row.space_id)));
        }
        names.tasks.insert(
            row.task_id,
            (row.title.clone(), task_key(row.task_id), Some(row.space_id)),
        );
    }
    for link in links {
        if let Ok(target_num) = link.target_id.parse::<i64>() {
            match link.target_kind.as_str() {
                "space" => {
                    names.spaces.entry(target_num).or_insert_with(|| {
                        if target_num == 1 {
                            "Personal".to_owned()
                        } else {
                            format!("Space {target_num}")
                        }
                    });
                }
                "channel" => {
                    names
                        .channels
                        .entry(target_num)
                        .or_insert_with(|| (format!("Channel {target_num}"), None));
                }
                _ => {}
            }
        }
    }
    names
}

fn goal_links_to_core(rows: &[GoalLinkRow]) -> Vec<GoalLink> {
    rows.iter()
        .filter_map(|row| {
            let kind = LinkKind::parse(&row.target_kind)?;
            let target = row.target_id.parse::<i64>().ok()?;
            Some(GoalLink {
                goal: GoalId::new(row.goal_id),
                kind,
                target,
            })
        })
        .collect()
}

async fn load_goal_links_response(store: &TasksStore, goal_id: i64) -> Result<GoalLinks, Response> {
    let link_rows = store
        .list_goal_links(goal_id)
        .await
        .map_err(|err| storage_error("list goal links", &err))?;
    let work_rows = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
        .map_err(|err| storage_error("list thread work for goal links", &err))?;
    let names = build_target_names(&work_rows, &link_rows);
    let core_links = goal_links_to_core(&link_rows);
    let resolved: Vec<GoalLinkRef> = resolve_link_refs(&core_links, &names);
    Ok(GoalLinks {
        goal_id: ApiGoalId::new(goal_id),
        links: resolved,
    })
}

async fn require_goal(
    store: &TasksStore,
    path: Result<Path<i64>, PathRejection>,
) -> Result<GoalRow, Response> {
    let Ok(Path(id)) = path else {
        return Err(refusal(StatusCode::NOT_FOUND, NO_SUCH_GOAL));
    };
    match store.get_goal(id).await {
        Ok(Some(goal)) => Ok(goal),
        Ok(None) => Err(refusal(StatusCode::NOT_FOUND, NO_SUCH_GOAL)),
        Err(err) => Err(storage_error("get goal", &err)),
    }
}

async fn validate_link_write(
    store: &TasksStore,
    goal_id: i64,
    write: &GoalLinkWrite,
    now: i64,
) -> Result<GoalLinkRow, Response> {
    let Some(kind) = parse_link_kind(&write.target_kind) else {
        return Err(refusal(
            StatusCode::BAD_REQUEST,
            format!("unsupported goal link kind: {}", write.target_kind.as_str()),
        ));
    };
    let Some(target_num) = parse_positive_i64(write.target_id.trim()) else {
        return Err(refusal(
            StatusCode::BAD_REQUEST,
            format!("invalid targetId: {}", write.target_id),
        ));
    };
    let thread_id = if kind == LinkKind::Task {
        let task = store
            .get_by_task_id(target_num)
            .await
            .map_err(|err| storage_error("lookup task for goal link", &err))?;
        let Some(row) = task else {
            return Err(refusal(
                StatusCode::BAD_REQUEST,
                format!("task {target_num} does not exist"),
            ));
        };
        Some(row.room_id)
    } else {
        None
    };

    Ok(GoalLinkRow {
        goal_id,
        target_kind: kind.as_str().to_owned(),
        target_id: target_num.to_string(),
        thread_id,
        created_at_ms: now,
    })
}

fn emit_goals_event(ctx: &TasksRoutesContext, goal_id: i64, change: &str) {
    if let Ok(payload) = serde_json::to_value(GoalsEvent {
        goal_id: Some(ApiGoalId::new(goal_id)),
        change: change.to_owned(),
    }) {
        ctx.emit_event(GOALS_EVENT, payload);
    }
}

/// The owner's goals, ranked, each with its links, weekly momentum, open tasks, nearest
/// deadline, and active drift nudges.
#[utoipa::path(
    get,
    path = "/api/goals/compass",
    tag = "goals",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "The Goals Compass", body = GoalCompass),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
    )
)]
async fn compass(State(ctx): State<TasksRoutesContext>) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let goal_rows = match store.list_goals(None, None).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list goals", &err),
    };
    let work_rows = match store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
    {
        Ok(rows) => rows,
        Err(err) => return storage_error("list thread work for compass", &err),
    };
    let project_rows = match store.list_projects(None).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list projects for compass", &err),
    };
    let area_rows = match store.list_areas(None, None).await {
        Ok(rows) => rows,
        Err(err) => return storage_error("list areas for compass", &err),
    };

    let mut all_link_rows = Vec::new();
    for g in &goal_rows {
        match store.list_goal_links(g.id).await {
            Ok(mut rows) => all_link_rows.append(&mut rows),
            Err(err) => return storage_error("list goal links for compass", &err),
        }
    }

    let task_id_by_room: BTreeMap<i64, i64> =
        work_rows.iter().map(|r| (r.room_id, r.task_id)).collect();
    let core_tasks: Vec<Task> = work_rows
        .iter()
        .map(|row| thread_work_to_core_task(row, &task_id_by_room))
        .collect();
    let family = Family::new(core_tasks.iter().map(|t| Light {
        id: t.id,
        parent: t.parent,
        status: t.status,
        progress: t.progress,
        total: t.total,
        unit: t.unit.clone(),
        finding: t.finding,
    }));
    let core_projects: Vec<Project> = project_rows.iter().map(project_row_to_core).collect();
    let core_areas: Vec<Area> = area_rows.iter().map(area_row_to_core).collect();
    let core_links = goal_links_to_core(&all_link_rows);
    let names = build_target_names(&work_rows, &all_link_rows);

    let mut goal_inputs: Vec<CompassGoalInput> = goal_rows
        .iter()
        .map(|row| CompassGoalInput {
            goal: goal_row_to_api(row),
            since: Some(ms_to_timestamp(row.created_at_ms)),
        })
        .collect();
    goal_inputs.sort_by(|a, b| {
        a.goal
            .rank
            .cmp(&b.goal.rank)
            .then_with(|| a.goal.id.cmp(&b.goal.id))
    });

    let zone = TimeZone::UTC;
    let projected = project_compass(&CompassInput {
        now: now_ts(),
        zone: &zone,
        ultimate_concern: None,
        goals: &goal_inputs,
        links: &core_links,
        tasks: &core_tasks,
        projects: &core_projects,
        areas: &core_areas,
        family: &family,
        names: &names,
    });

    Json(projected).into_response()
}

/// A goal's links, with what each points at by name.
#[utoipa::path(
    get,
    path = "/api/goals/{id}/links",
    tag = "goals",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The goal's id")),
    responses(
        (status = 200, description = "Its links", body = GoalLinks),
        (status = 401, description = "Sign-in is enforced and there is no session", body = ErrorBody),
        (status = 404, description = "No such goal", body = ErrorBody),
    )
)]
async fn links(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let goal = match require_goal(store, path).await {
        Ok(g) => g,
        Err(resp) => return resp,
    };
    match load_goal_links_response(store, goal.id).await {
        Ok(resp) => Json(resp).into_response(),
        Err(resp) => resp,
    }
}

/// Links a goal to a Space, a Channel or a task (with every task under it).
#[utoipa::path(
    post,
    path = "/api/goals/{id}/links",
    tag = "goals",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The goal's id")),
    request_body = GoalLinkWrite,
    responses(
        (status = 200, description = "Its links now", body = GoalLinks),
        (status = 400, description = "A kind it doesn't take, or a target that isn't there", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such goal", body = ErrorBody),
    )
)]
async fn link(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let goal = match require_goal(store, path).await {
        Ok(g) => g,
        Err(resp) => return resp,
    };
    let write: GoalLinkWrite = match parse_json_body(body) {
        Ok(w) => w,
        Err(resp) => return resp,
    };
    let row = match validate_link_write(store, goal.id, &write, now_ms()).await {
        Ok(r) => r,
        Err(resp) => return resp,
    };
    if let Err(err) = store.link_goal(&row).await {
        return storage_error("link goal", &err);
    }
    emit_goals_event(&ctx, goal.id, "links");
    match load_goal_links_response(store, goal.id).await {
        Ok(resp) => Json(resp).into_response(),
        Err(resp) => resp,
    }
}

/// Replaces a goal's links with the list given (empty: none).
#[utoipa::path(
    put,
    path = "/api/goals/{id}/links",
    tag = "goals",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The goal's id")),
    request_body = GoalLinksPut,
    responses(
        (status = 200, description = "Its links now", body = GoalLinks),
        (status = 400, description = "A kind it doesn't take, or a target that isn't there", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such goal", body = ErrorBody),
    )
)]
async fn set_links(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let goal = match require_goal(store, path).await {
        Ok(g) => g,
        Err(resp) => return resp,
    };
    let put: GoalLinksPut = match parse_json_body(body) {
        Ok(p) => p,
        Err(resp) => return resp,
    };

    let now = now_ms();
    let mut rows = Vec::with_capacity(put.links.len());
    for write in &put.links {
        match validate_link_write(store, goal.id, write, now).await {
            Ok(row) => rows.push(row),
            Err(resp) => return resp,
        }
    }
    if let Err(err) = store.replace_goal_links(goal.id, &rows).await {
        return storage_error("replace goal links", &err);
    }
    emit_goals_event(&ctx, goal.id, "links");
    match load_goal_links_response(store, goal.id).await {
        Ok(resp) => Json(resp).into_response(),
        Err(resp) => resp,
    }
}

/// Unlinks a goal from a Space, a Channel or a task, named by query or body.
#[utoipa::path(
    delete,
    path = "/api/goals/{id}/links",
    tag = "goals",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The goal's id"), LinkQuery),
    request_body(content = Option<GoalLinkWrite>, description = "The link, when the query doesn't name it"),
    responses(
        (status = 200, description = "Its links now", body = GoalLinks),
        (status = 400, description = "No link named, or a kind it doesn't take", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such goal", body = ErrorBody),
    )
)]
async fn unlink(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
    RawQuery(raw_query): RawQuery,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let goal = match require_goal(store, path).await {
        Ok(g) => g,
        Err(resp) => return resp,
    };

    let mut query = LinkQuery::default();
    for (k, v) in parse_query_pairs(raw_query.as_deref()) {
        if k == "targetKind" {
            query.target_kind = Some(v);
        } else if k == "targetId" {
            query.target_id = Some(v);
        }
    }

    let write = match (query.target_kind, query.target_id) {
        (Some(kind), Some(target)) if !kind.trim().is_empty() && !target.trim().is_empty() => {
            GoalLinkWrite {
                target_kind: GoalLinkKind::from(kind.trim()),
                target_id: target.trim().to_owned(),
            }
        }
        _ => match parse_json_body::<GoalLinkWrite>(body) {
            Ok(w) => w,
            Err(_) => {
                return refusal(
                    StatusCode::BAD_REQUEST,
                    "say which link: ?targetKind=&targetId= or { targetKind, targetId }",
                );
            }
        },
    };

    let Some(kind) = parse_link_kind(&write.target_kind) else {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("unsupported goal link kind: {}", write.target_kind.as_str()),
        );
    };
    if let Err(err) = store
        .unlink_goal(goal.id, kind.as_str(), write.target_id.trim())
        .await
    {
        return storage_error("unlink goal", &err);
    }
    emit_goals_event(&ctx, goal.id, "links");
    match load_goal_links_response(store, goal.id).await {
        Ok(resp) => Json(resp).into_response(),
        Err(resp) => resp,
    }
}

enum TargetAtPatch {
    Keep,
    Clear,
    Set(i64),
}

struct AppliedGoalPatch {
    title: Option<String>,
    description: Option<String>,
    target_at_ms: TargetAtPatch,
    meta_json: String,
}

fn apply_goal_patch(
    existing: &GoalRow,
    change: ApiGoalPatch,
) -> Result<AppliedGoalPatch, Response> {
    let mut meta = parse_meta_object(&existing.meta_json);
    let title = match change.title {
        Some(raw) => {
            let trimmed = raw.trim().to_owned();
            if trimmed.is_empty() {
                return Err(refusal(
                    StatusCode::BAD_REQUEST,
                    "goal title cannot be blank",
                ));
            }
            Some(trimmed)
        }
        None => None,
    };

    let description = change.why.inspect(|why| {
        meta.insert("why".to_owned(), Value::String(why.clone()));
    });

    if let Some(rank) = change.rank {
        if rank < 1 {
            return Err(refusal(
                StatusCode::BAD_REQUEST,
                "goal rank must be at least 1",
            ));
        }
        meta.insert("rank".to_owned(), Value::from(rank));
    }

    match change.short {
        Edit::Keep => {}
        Edit::Clear => {
            meta.remove("short");
        }
        Edit::Set(short) => {
            meta.insert("short".to_owned(), Value::String(short));
        }
    }

    let mut target_at_ms = TargetAtPatch::Keep;
    match change.deadline {
        Edit::Keep => {}
        Edit::Clear => {
            meta.remove("deadline");
            target_at_ms = TargetAtPatch::Clear;
        }
        Edit::Set(day) => {
            let Ok(parsed_date) = day.as_str().trim().parse::<Date>() else {
                return Err(refusal(
                    StatusCode::BAD_REQUEST,
                    format!("invalid deadline day: {}", day.as_str()),
                ));
            };
            let date_str = parsed_date.to_string();
            meta.insert("deadline".to_owned(), Value::String(date_str.clone()));
            if let Ok(ts) = format!("{date_str}T00:00:00Z").parse::<Timestamp>() {
                target_at_ms = TargetAtPatch::Set(ts.as_millisecond());
            }
        }
    }

    match change.nudge_snoozed_until {
        Edit::Keep => {}
        Edit::Clear => {
            meta.remove("nudgeSnoozedUntil");
        }
        Edit::Set(raw) => match parse_snooze_until(&raw) {
            Ok(valid) => {
                meta.insert("nudgeSnoozedUntil".to_owned(), Value::String(valid));
            }
            Err(msg) => return Err(refusal(StatusCode::BAD_REQUEST, msg)),
        },
    }

    let meta_json = serde_json::to_string(&Value::Object(meta)).map_err(|err| {
        tracing::error!(error = %err, "failed to serialize goal meta");
        refusal(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Something went wrong on the server.",
        )
    })?;

    Ok(AppliedGoalPatch {
        title,
        description,
        target_at_ms,
        meta_json,
    })
}

/// Changes a goal: its title, why, rank, label, deadline, or when its drift nudges come back.
#[utoipa::path(
    patch,
    path = "/api/goals/{id}",
    tag = "goals",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The goal's id")),
    request_body = ApiGoalPatch,
    responses(
        (status = 200, description = "The goal now", body = Goal),
        (status = 400, description = "A day or a time it can't read", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such goal", body = ErrorBody),
    )
)]
async fn patch(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let existing = match require_goal(store, path).await {
        Ok(g) => g,
        Err(resp) => return resp,
    };
    let change: ApiGoalPatch = match parse_json_body(body) {
        Ok(c) => c,
        Err(resp) => return resp,
    };
    let applied = match apply_goal_patch(&existing, change) {
        Ok(a) => a,
        Err(resp) => return resp,
    };

    let updated = match store
        .update_goal(
            existing.id,
            &StoreGoalPatch {
                title: applied.title,
                description: applied.description,
                target_at_ms: match applied.target_at_ms {
                    TargetAtPatch::Keep => None,
                    TargetAtPatch::Clear => Some(None),
                    TargetAtPatch::Set(ms) => Some(Some(ms)),
                },
                meta_json: Some(applied.meta_json),
                updated_at_ms: now_ms(),
                ..StoreGoalPatch::default()
            },
        )
        .await
    {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, NO_SUCH_GOAL),
        Err(err) => return storage_error("update goal", &err),
    };

    emit_goals_event(&ctx, updated.id, "set");
    Json(goal_row_to_api(&updated)).into_response()
}

/// Snoozes a goal's drift nudges until a day or an instant (left out: a week from now).
#[utoipa::path(
    post,
    path = "/api/goals/{id}/nudge/snooze",
    tag = "goals",
    security(("bearer" = [])),
    params(("id" = i64, Path, description = "The goal's id")),
    request_body(content = Option<SnoozeNudge>, description = "Until when; no body: a week"),
    responses(
        (status = 200, description = "The goal, with its `nudgeSnoozedUntil`", body = Goal),
        (status = 400, description = "A time it can't read", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such goal", body = ErrorBody),
    )
)]
async fn snooze(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<i64>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let existing = match require_goal(store, path).await {
        Ok(g) => g,
        Err(resp) => return resp,
    };
    let req: SnoozeNudge = match parse_optional_json_body(body) {
        Ok(s) => s,
        Err(resp) => return resp,
    };

    let until = match req.until.as_deref() {
        Some(raw) => match parse_snooze_until(raw) {
            Ok(valid) => valid,
            Err(msg) => return refusal(StatusCode::BAD_REQUEST, msg),
        },
        None => default_snooze_until(now_ts()),
    };

    let mut meta = parse_meta_object(&existing.meta_json);
    meta.insert("nudgeSnoozedUntil".to_owned(), Value::String(until));
    let meta_json = match serde_json::to_string(&Value::Object(meta)) {
        Ok(s) => s,
        Err(err) => {
            tracing::error!(error = %err, "failed to serialize goal snooze meta");
            return refusal(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Something went wrong on the server.",
            );
        }
    };

    let updated = match store
        .update_goal(
            existing.id,
            &StoreGoalPatch {
                meta_json: Some(meta_json),
                updated_at_ms: now_ms(),
                ..StoreGoalPatch::default()
            },
        )
        .await
    {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, NO_SUCH_GOAL),
        Err(err) => return storage_error("snooze goal nudge", &err),
    };

    emit_goals_event(&ctx, updated.id, "snoozed");
    Json(goal_row_to_api(&updated)).into_response()
}
