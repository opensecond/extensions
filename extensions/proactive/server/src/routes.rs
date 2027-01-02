//! HTTP endpoints mounted under `/api/plugins/proactive/*` with `OpenAPI` 3.1 registration.

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use opensecond_proactive::{
    DarkPolicy, DispatchTarget, FeedbackOutcome, ProactiveError, QuietHours, RoutineRecord,
    RoutineSchedule, Signal, TrustLevel, WatchRecord,
};
use serde::Deserialize;
use serde_json::{Value, json};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::ProactivePluginState;
use crate::store::now_unix_secs;

pub(crate) fn router(state: ProactivePluginState) -> OpenApiRouter {
    OpenApiRouter::new()
        .routes(routes!(handle_status))
        .routes(routes!(handle_toggle))
        .routes(routes!(handle_list_watches, handle_create_watch))
        .routes(routes!(handle_delete_watch))
        .routes(routes!(handle_list_routines, handle_create_routine))
        .routes(routes!(handle_delete_routine))
        .routes(routes!(handle_get_focus, handle_set_focus))
        .routes(routes!(handle_get_dark, handle_set_dark))
        .routes(routes!(handle_list_briefings))
        .routes(routes!(handle_compose_briefing))
        .routes(routes!(handle_list_timeline))
        .routes(routes!(handle_record_feedback))
        .routes(routes!(handle_ingest_signal))
        .routes(routes!(handle_tick))
        .with_state(state)
}

#[derive(Debug, Deserialize)]
struct SpaceQuery {
    space: Option<String>,
    limit: Option<usize>,
}

/// Returns proactive engine status, global kill-switch state, and microkernel manifest.
#[utoipa::path(
    get,
    path = "/status",
    tag = "proactive",
    responses((status = 200, description = "Proactive engine status"))
)]
async fn handle_status(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    let space = q.space.unwrap_or_else(|| "personal".to_owned());
    let store = state.store();
    let enabled = store.is_proactive_enabled().unwrap_or(true);
    let focus = store.get_focus_state(&space).unwrap_or_default();
    let dark = store.get_dark_policy(&space).unwrap_or_default();
    let watches = store.list_watches(Some(&space)).unwrap_or_default();
    let routines = store.list_routines(Some(&space)).unwrap_or_default();
    let pending = store
        .list_pending_briefing_items(&space)
        .unwrap_or_default();
    let timeline = store.list_timeline(Some(&space), 50).unwrap_or_default();
    let calibration = store.list_source_stats(Some(&space)).unwrap_or_default();
    let legacy_archived = state.legacy_archive_count().await;

    Json(json!({
        "proactive_enabled": enabled,
        "space": space,
        "focus": focus,
        "dark": dark,
        "watches": watches,
        "routines": routines,
        "pending_briefing_items": pending.len(),
        "recent_suppressions": timeline.iter().filter(|e| e.suppression.is_some()).count(),
        "recent_dispatches": timeline.iter().filter(|e| e.harness.is_some()).count(),
        "calibration": calibration,
        "legacy_archived_rows": legacy_archived,
        "manifest": state.kernel().manifest()
    }))
    .into_response()
}

#[derive(Debug, Deserialize)]
struct ToggleBody {
    enabled: bool,
}

/// Toggles the global proactive kill switch ON or OFF.
#[utoipa::path(
    post,
    path = "/toggle",
    tag = "proactive",
    responses((status = 200, description = "Updated global kill-switch state"))
)]
async fn handle_toggle(
    State(state): State<ProactivePluginState>,
    Json(body): Json<ToggleBody>,
) -> Response {
    if let Err(err) = state
        .store()
        .set_proactive_enabled(body.enabled, now_unix_secs())
    {
        return err_response(&err);
    }
    state.persist_best_effort().await;
    Json(json!({ "proactive_enabled": body.enabled })).into_response()
}

/// Lists configured proactive event watches.
#[utoipa::path(
    get,
    path = "/watches",
    tag = "proactive",
    responses((status = 200, description = "Configured watches"))
)]
async fn handle_list_watches(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    match state.store().list_watches(q.space.as_deref()) {
        Ok(watches) => Json(json!({ "watches": watches })).into_response(),
        Err(err) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct CreateWatchBody {
    id: Option<String>,
    space: Option<String>,
    name: String,
    source_pattern: Option<String>,
    query_filter: Option<String>,
    harness: Option<String>,
    destination: Option<String>,
    enabled: Option<bool>,
}

/// Creates or updates a proactive event watch.
#[utoipa::path(
    post,
    path = "/watches",
    tag = "proactive",
    responses((status = 201, description = "Watch created"))
)]
async fn handle_create_watch(
    State(state): State<ProactivePluginState>,
    Json(body): Json<CreateWatchBody>,
) -> Response {
    let now = now_unix_secs();
    let mut target = DispatchTarget::new(body.harness.unwrap_or_else(|| "opensecond".to_owned()));
    if let Some(dest) = body.destination {
        target = target.with_destination(dest);
    }
    let watch = WatchRecord {
        id: body.id.unwrap_or_else(|| format!("watch-{now}")),
        space: body.space.unwrap_or_else(|| "personal".to_owned()),
        name: body.name,
        source_pattern: body.source_pattern.unwrap_or_else(|| "*".to_owned()),
        query_filter: body.query_filter,
        target,
        enabled: body.enabled.unwrap_or(true),
        min_urgency_pct: None,
        created_at: now,
        updated_at: now,
    };
    if let Err(err) = state.store().upsert_watch(&watch) {
        return err_response(&err);
    }
    state.persist_best_effort().await;
    (StatusCode::CREATED, Json(json!({ "watch": watch }))).into_response()
}

/// Deletes a watch rule by ID.
#[utoipa::path(
    delete,
    path = "/watches/{id}",
    tag = "proactive",
    params(("id" = String, Path, description = "Watch identifier")),
    responses((status = 200, description = "Watch deletion status"))
)]
async fn handle_delete_watch(
    State(state): State<ProactivePluginState>,
    Path(id): Path<String>,
) -> Response {
    match state.store().delete_watch(&id) {
        Ok(deleted) => {
            state.persist_best_effort().await;
            Json(json!({ "deleted": deleted, "id": id })).into_response()
        }
        Err(err) => err_response(&err),
    }
}

/// Lists configured durable routines.
#[utoipa::path(
    get,
    path = "/routines",
    tag = "proactive",
    responses((status = 200, description = "Configured routines"))
)]
async fn handle_list_routines(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    match state.store().list_routines(q.space.as_deref()) {
        Ok(routines) => Json(json!({ "routines": routines })).into_response(),
        Err(err) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct CreateRoutineBody {
    id: Option<String>,
    space: Option<String>,
    name: String,
    prompt: Option<String>,
    cron: Option<String>,
    every_secs: Option<u64>,
    run_at: Option<i64>,
    tz_offset_minutes: Option<i32>,
    harness: Option<String>,
    destination: Option<String>,
    is_briefing: Option<bool>,
    enabled: Option<bool>,
    next_run_at: Option<i64>,
}

/// Creates or updates a durable routine.
#[utoipa::path(
    post,
    path = "/routines",
    tag = "proactive",
    responses((status = 201, description = "Routine created"))
)]
async fn handle_create_routine(
    State(state): State<ProactivePluginState>,
    Json(body): Json<CreateRoutineBody>,
) -> Response {
    let now = now_unix_secs();
    let schedule = if let Some(expr) = body.cron {
        RoutineSchedule::Cron {
            expr,
            tz_offset_minutes: body.tz_offset_minutes.unwrap_or(0),
        }
    } else if let Some(run_at) = body.run_at {
        RoutineSchedule::Once { run_at }
    } else {
        RoutineSchedule::Interval {
            every_secs: body.every_secs.unwrap_or(3_600).max(60),
        }
    };
    let mut target = DispatchTarget::new(body.harness.unwrap_or_else(|| "opensecond".to_owned()));
    if let Some(dest) = body.destination {
        target = target.with_destination(dest);
    }
    let next_run_at = body.next_run_at.or_else(|| match &schedule {
        RoutineSchedule::Interval { every_secs } => {
            Some(now + i64::try_from(*every_secs).unwrap_or(3_600))
        }
        RoutineSchedule::Once { run_at } => Some(*run_at),
        RoutineSchedule::Cron { .. } => Some(now + 3_600),
    });
    let prompt = body.prompt.unwrap_or_else(|| body.name.clone());
    let routine = RoutineRecord {
        id: body.id.unwrap_or_else(|| format!("routine-{now}")),
        space: body.space.unwrap_or_else(|| "personal".to_owned()),
        name: body.name,
        prompt,
        schedule,
        target,
        is_briefing: body.is_briefing.unwrap_or(false),
        enabled: body.enabled.unwrap_or(true),
        next_run_at,
        last_run_at: None,
        created_at: now,
        updated_at: now,
    };
    if let Err(err) = state.store().upsert_routine(&routine) {
        return err_response(&err);
    }
    state.persist_best_effort().await;
    (StatusCode::CREATED, Json(json!({ "routine": routine }))).into_response()
}

/// Deletes a durable routine by ID.
#[utoipa::path(
    delete,
    path = "/routines/{id}",
    tag = "proactive",
    params(("id" = String, Path, description = "Routine identifier")),
    responses((status = 200, description = "Routine deletion status"))
)]
async fn handle_delete_routine(
    State(state): State<ProactivePluginState>,
    Path(id): Path<String>,
) -> Response {
    match state.store().delete_routine(&id) {
        Ok(deleted) => {
            state.persist_best_effort().await;
            Json(json!({ "deleted": deleted, "id": id })).into_response()
        }
        Err(err) => err_response(&err),
    }
}

/// Returns active focus mode and quiet-hours configuration.
#[utoipa::path(
    get,
    path = "/focus",
    tag = "proactive",
    responses((status = 200, description = "Focus state"))
)]
async fn handle_get_focus(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    let space = q.space.unwrap_or_else(|| "personal".to_owned());
    match state.store().get_focus_state(&space) {
        Ok(focus) => Json(json!({ "focus": focus })).into_response(),
        Err(err) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct UpdateFocusBody {
    space: Option<String>,
    focus_mode: Option<bool>,
    active_label: Option<String>,
    snooze_mins: Option<i64>,
    quiet_hours: Option<QuietHours>,
    max_interrupts_per_hour: Option<u32>,
    allow_vip_breakthrough: Option<bool>,
}

/// Updates focus mode, snooze window, quiet hours, or hourly interrupt cap.
#[utoipa::path(
    put,
    path = "/focus",
    tag = "proactive",
    responses((status = 200, description = "Updated focus state"))
)]
async fn handle_set_focus(
    State(state): State<ProactivePluginState>,
    Json(body): Json<UpdateFocusBody>,
) -> Response {
    let now = now_unix_secs();
    let space = body.space.unwrap_or_else(|| "personal".to_owned());
    let mut focus = match state.store().get_focus_state(&space) {
        Ok(f) => f,
        Err(err) => return err_response(&err),
    };
    if let Some(m) = body.focus_mode {
        focus.focus_mode = m;
    }
    if let Some(label) = body.active_label {
        focus.active_label = (!label.trim().is_empty()).then_some(label);
    }
    if let Some(mins) = body.snooze_mins {
        focus.snooze_until = if mins <= 0 {
            None
        } else {
            Some(now + mins * 60)
        };
    }
    if let Some(qh) = body.quiet_hours {
        focus.quiet_hours = qh;
    }
    if let Some(max_hr) = body.max_interrupts_per_hour {
        focus.max_interrupts_per_hour = max_hr;
    }
    if let Some(vip) = body.allow_vip_breakthrough {
        focus.allow_vip_breakthrough = vip;
    }
    focus.updated_at = now;
    if let Err(err) = state.store().set_focus_state(&focus) {
        return err_response(&err);
    }
    state.persist_best_effort().await;
    Json(json!({ "focus": focus })).into_response()
}

/// Returns active dark/off-the-record isolation policy.
#[utoipa::path(
    get,
    path = "/dark",
    tag = "proactive",
    responses((status = 200, description = "Dark policy"))
)]
async fn handle_get_dark(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    let space = q.space.unwrap_or_else(|| "personal".to_owned());
    match state.store().get_dark_policy(&space) {
        Ok(dark) => Json(json!({ "dark": dark })).into_response(),
        Err(err) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct UpdateDarkBody {
    space: Option<String>,
    active: bool,
    duration_mins: Option<i64>,
    reason: Option<String>,
    suppress_digests: Option<bool>,
}

/// Updates dark/off-the-record isolation policy.
#[utoipa::path(
    put,
    path = "/dark",
    tag = "proactive",
    responses((status = 200, description = "Updated dark policy"))
)]
async fn handle_set_dark(
    State(state): State<ProactivePluginState>,
    Json(body): Json<UpdateDarkBody>,
) -> Response {
    let now = now_unix_secs();
    let policy = DarkPolicy {
        space: body.space.unwrap_or_else(|| "personal".to_owned()),
        active: body.active,
        until: body.duration_mins.map(|m| now + m.max(1) * 60),
        reason: body.reason,
        suppress_digests: body.suppress_digests.unwrap_or(false),
        updated_at: now,
    };
    if let Err(err) = state.store().set_dark_policy(&policy) {
        return err_response(&err);
    }
    state.persist_best_effort().await;
    Json(json!({ "dark": policy })).into_response()
}

/// Lists composed briefings and pending digest items.
#[utoipa::path(
    get,
    path = "/briefings",
    tag = "proactive",
    responses((status = 200, description = "Composed briefings and pending items"))
)]
async fn handle_list_briefings(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    let space = q.space.unwrap_or_else(|| "personal".to_owned());
    let limit = q.limit.unwrap_or(20).min(100);
    match (
        state.store().list_briefings(Some(&space), limit),
        state.store().list_pending_briefing_items(&space),
    ) {
        (Ok(briefings), Ok(pending_items)) => {
            Json(json!({ "briefings": briefings, "pending_items": pending_items })).into_response()
        }
        (Err(err), _) | (_, Err(err)) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct ComposeBriefingBody {
    space: Option<String>,
    window: Option<String>,
}

/// Composes a batched briefing from pending items on demand.
#[utoipa::path(
    post,
    path = "/briefings/compose",
    tag = "proactive",
    responses((status = 200, description = "Composed briefing"))
)]
async fn handle_compose_briefing(
    State(state): State<ProactivePluginState>,
    Json(body): Json<ComposeBriefingBody>,
) -> Response {
    let space = body.space.unwrap_or_else(|| "personal".to_owned());
    let window = body.window.unwrap_or_else(|| "on_demand".to_owned());
    match state
        .kernel()
        .compose_briefing(state.store().as_ref(), &space, &window, now_unix_secs())
    {
        Ok(briefing) => {
            state.persist_best_effort().await;
            Json(json!({ "briefing": briefing })).into_response()
        }
        Err(err) => err_response(&err),
    }
}

/// Returns auditable timeline of fired and suppressed proactive decisions.
#[utoipa::path(
    get,
    path = "/timeline",
    tag = "proactive",
    responses((status = 200, description = "Proactive decision timeline"))
)]
async fn handle_list_timeline(
    State(state): State<ProactivePluginState>,
    Query(q): Query<SpaceQuery>,
) -> Response {
    let limit = q.limit.unwrap_or(50).min(200);
    match (
        state.store().list_timeline(q.space.as_deref(), limit),
        state.store().list_source_stats(q.space.as_deref()),
    ) {
        (Ok(entries), Ok(calibration)) => {
            Json(json!({ "entries": entries, "calibration": calibration })).into_response()
        }
        (Err(err), _) | (_, Err(err)) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct FeedbackBody {
    dispatch_id: String,
    outcome: String,
    reason: Option<String>,
}

/// Records closed-loop feedback (`helpful|acted|snoozed|noisy|wrong`) for a dispatch.
#[utoipa::path(
    post,
    path = "/feedback",
    tag = "proactive",
    responses((status = 200, description = "Feedback recorded and source calibration updated"))
)]
async fn handle_record_feedback(
    State(state): State<ProactivePluginState>,
    Json(body): Json<FeedbackBody>,
) -> Response {
    let Some(outcome) = FeedbackOutcome::parse(&body.outcome) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "invalid outcome; expected helpful|acted|snoozed|noisy|wrong" })),
        )
            .into_response();
    };
    match state.kernel().record_feedback(
        state.store().as_ref(),
        &body.dispatch_id,
        outcome,
        body.reason,
        now_unix_secs(),
    ) {
        Ok(updated) => {
            state.persist_best_effort().await;
            Json(json!({ "recorded": true, "source_stats": updated })).into_response()
        }
        Err(err) => err_response(&err),
    }
}

#[derive(Debug, Deserialize)]
struct IngestSignalBody {
    id: Option<String>,
    source: String,
    space: Option<String>,
    trust_level: Option<TrustLevel>,
    dedupe_key: Option<String>,
    title: String,
    body: String,
    is_vip: Option<bool>,
    requests_privileged_action: Option<bool>,
    harness: Option<String>,
    destination: Option<String>,
    occurred_at: Option<i64>,
}

/// Processes a signal through the 6-stage proactive loop.
#[utoipa::path(
    post,
    path = "/signals",
    tag = "proactive",
    responses((status = 200, description = "Proactive decision"))
)]
async fn handle_ingest_signal(
    State(state): State<ProactivePluginState>,
    Json(req): Json<IngestSignalBody>,
) -> Response {
    let now = req.occurred_at.unwrap_or_else(now_unix_secs);
    let id = req.id.unwrap_or_else(|| format!("sig-{now}"));
    let space = req.space.unwrap_or_else(|| "personal".to_owned());
    let mut sig = Signal::new(id, req.source, space, req.title, req.body, now)
        .with_trust_level(req.trust_level.unwrap_or(TrustLevel::ExternalUntrusted))
        .with_vip(req.is_vip.unwrap_or(false))
        .with_privileged_request(req.requests_privileged_action.unwrap_or(false));
    if let Some(dk) = req.dedupe_key {
        sig = sig.with_dedupe_key(dk);
    }
    if let Some(h) = req.harness {
        let mut target = DispatchTarget::new(h);
        if let Some(dest) = req.destination {
            target = target.with_destination(dest);
        }
        sig = sig.with_target(target);
    }
    match state
        .kernel()
        .process_signal(state.store().as_ref(), &sig, now)
    {
        Ok(decision) => {
            state.persist_best_effort().await;
            Json(json!({ "decision": decision })).into_response()
        }
        Err(err) => err_response(&err),
    }
}

/// Executes any due durable routines immediately.
#[utoipa::path(
    post,
    path = "/tick",
    tag = "proactive",
    responses((status = 200, description = "Routine tick results"))
)]
async fn handle_tick(State(state): State<ProactivePluginState>) -> Response {
    let now = now_unix_secs();
    match state
        .kernel()
        .tick_routines(state.store().as_ref(), None, now)
    {
        Ok(decisions) => {
            state.persist_best_effort().await;
            Json(json!({ "decisions": decisions })).into_response()
        }
        Err(err) => err_response(&err),
    }
}

fn err_response(err: &ProactiveError) -> Response {
    let status = match err {
        ProactiveError::InvalidInput(_) => StatusCode::BAD_REQUEST,
        ProactiveError::NotFound(_) => StatusCode::NOT_FOUND,
        ProactiveError::TrustViolation(_) => StatusCode::FORBIDDEN,
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    };
    let body: Value = json!({ "error": err.to_string() });
    (status, Json(body)).into_response()
}
