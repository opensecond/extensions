//! Typed `OpenApiRouter` HTTP endpoints for `opensecond-plugin-tasks`.
//!
//! Exposes [`full_router`] covering `/api/plugins/tasks/summary` and all Tasks, Views, Issues,
//! Work Items, Goals, and Proposals HTTP routes backed by [`TasksRoutesContext`].

mod goals;
mod issues;
mod proposals;
mod summary;
mod tasks;
mod views;
mod work_items;

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, OnceLock};

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use jiff::Timestamp;
use jiff::tz::TimeZone;
use opensecond_api::error::ErrorBody;
use opensecond_api::ids::RoomId as ApiRoomId;
use opensecond_api::task_plan::{CurrentStep, Plan, PlanStep, PlanSummary, StepState};
use opensecond_api::tasks::Issue;
use opensecond_api::time::Timestamp as ApiTimestamp;
use opensecond_core::agents::AgentId;
use opensecond_core::task::{AreaId, GoalId, Landed, Owner, ProjectId, Size, Status, Task, TaskId};
use opensecond_core::{RoomId, SpaceId};
use opensecond_plugin_sdk::{CoreRunService, KernelEventPublisher, PluginError};
use serde::de::DeserializeOwned;
use serde_json::Value;
use utoipa_axum::router::OpenApiRouter;

use crate::domain::filter::{Candidate, Facts, Profiled, ProjectFact, profile, task_to_issue};
use crate::domain::timestamp_to_api;
use crate::service::TasksPluginService;
use crate::store::TasksStore;
use crate::store::plan::PlanStepRow;
use crate::store::tasks::{ThreadWorkFilter, ThreadWorkRow};

/// Late-bound dependency container shared by all Tasks plugin HTTP routes.
#[derive(Clone, Debug, Default)]
pub struct TasksRoutesContext {
    store: Arc<OnceLock<TasksStore>>,
    service: Arc<OnceLock<TasksPluginService>>,
    core_runs: Arc<OnceLock<Arc<dyn CoreRunService>>>,
    events: Arc<OnceLock<KernelEventPublisher>>,
}

impl TasksRoutesContext {
    /// Creates an empty, unbound [`TasksRoutesContext`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the [`TasksStore`] used by all domain HTTP routes.
    pub fn bind_store(&self, store: TasksStore) {
        drop(self.store.set(store));
    }

    /// Binds the host-adapted [`TasksPluginService`] used by summary routes.
    pub fn bind_service(&self, service: TasksPluginService) {
        drop(self.service.set(service));
    }

    /// Binds the optional [`CoreRunService`] socket for spawning/steering runs.
    pub fn bind_core_runs(&self, core_runs: Arc<dyn CoreRunService>) {
        drop(self.core_runs.set(core_runs));
    }

    /// Binds the optional [`KernelEventPublisher`] for emitting domain change events.
    pub fn bind_events(&self, events: KernelEventPublisher) {
        drop(self.events.set(events));
    }

    /// Returns the bound [`TasksStore`], if initialized.
    #[must_use]
    pub fn store(&self) -> Option<&TasksStore> {
        self.store.get()
    }

    /// Returns the bound [`TasksPluginService`], if initialized.
    #[must_use]
    pub fn service(&self) -> Option<&TasksPluginService> {
        self.service.get()
    }

    /// Returns the bound [`CoreRunService`], if initialized.
    #[must_use]
    pub fn core_runs(&self) -> Option<&Arc<dyn CoreRunService>> {
        self.core_runs.get()
    }

    /// Returns the bound [`KernelEventPublisher`], if initialized.
    #[must_use]
    pub fn events(&self) -> Option<&KernelEventPublisher> {
        self.events.get()
    }

    pub(super) fn require_store(&self) -> Result<&TasksStore, Response> {
        self.store().ok_or_else(|| {
            tracing::error!("tasks plugin route called before store binding");
            refusal(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Tasks plugin store is not initialized.",
            )
        })
    }

    pub(super) fn emit_event(&self, topic: &str, payload: Value) {
        if let Some(publisher) = self.events()
            && let Err(err) = publisher.publish(topic, payload)
        {
            tracing::warn!(error = %err, topic, "failed to publish tasks plugin event");
        }
    }
}

/// Builds the full Tasks plugin `OpenApiRouter` mounting every task-domain HTTP endpoint at its
/// canonical absolute path.
#[must_use]
pub fn full_router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .merge(summary::full_router(ctx.clone()))
        .merge(tasks::router(ctx.clone()))
        .merge(views::router(ctx.clone()))
        .merge(issues::router(ctx.clone()))
        .merge(work_items::router(ctx.clone()))
        .merge(goals::router(ctx.clone()))
        .merge(proposals::router(ctx))
}

pub(super) fn now_ts() -> Timestamp {
    Timestamp::now()
}

pub(super) fn now_ms() -> i64 {
    Timestamp::now().as_millisecond()
}

pub(super) fn ms_to_timestamp(ms: i64) -> Timestamp {
    Timestamp::from_millisecond(ms).unwrap_or(Timestamp::UNIX_EPOCH)
}

pub(super) fn ms_to_api_timestamp(ms: i64) -> ApiTimestamp {
    timestamp_to_api(ms_to_timestamp(ms))
}

pub(super) fn refusal(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(ErrorBody::new(message))).into_response()
}

pub(super) fn refusal_code(
    status: StatusCode,
    message: impl Into<String>,
    code: impl Into<String>,
) -> Response {
    (status, Json(ErrorBody::with_code(message, code))).into_response()
}

pub(super) fn storage_error(context: &'static str, err: &PluginError) -> Response {
    tracing::error!(error = %err, context, "tasks route storage operation failed");
    refusal(
        StatusCode::INTERNAL_SERVER_ERROR,
        "Something went wrong on the server.",
    )
}

pub(super) fn parse_json_body<T: DeserializeOwned>(
    bytes: Result<Bytes, BytesRejection>,
) -> Result<T, Response> {
    let raw = match bytes {
        Ok(b) => b,
        Err(err) => {
            return Err(refusal(
                StatusCode::BAD_REQUEST,
                format!("failed to read request body: {err}"),
            ));
        }
    };
    serde_json::from_slice(&raw)
        .map_err(|err| refusal(StatusCode::BAD_REQUEST, format!("invalid JSON body: {err}")))
}

pub(super) fn parse_optional_json_body<T: DeserializeOwned + Default>(
    bytes: Result<Bytes, BytesRejection>,
) -> Result<T, Response> {
    let raw = match bytes {
        Ok(b) => b,
        Err(err) => {
            return Err(refusal(
                StatusCode::BAD_REQUEST,
                format!("failed to read request body: {err}"),
            ));
        }
    };
    if raw.iter().all(u8::is_ascii_whitespace) {
        return Ok(T::default());
    }
    serde_json::from_slice(&raw)
        .map_err(|err| refusal(StatusCode::BAD_REQUEST, format!("invalid JSON body: {err}")))
}

pub(super) fn parse_positive_i64(raw: &str) -> Option<i64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    trimmed.parse::<i64>().ok().filter(|n| *n > 0)
}

fn hex_nibble(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                if let (Some(hi), Some(lo)) = (hex_nibble(bytes[i + 1]), hex_nibble(bytes[i + 2])) {
                    out.push((hi << 4) | lo);
                    i += 3;
                } else {
                    out.push(b'%');
                    i += 1;
                }
            }
            other => {
                out.push(other);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub(super) fn parse_query_pairs(raw: Option<&str>) -> Vec<(String, String)> {
    let Some(query) = raw else {
        return Vec::new();
    };
    query
        .split('&')
        .filter(|pair| !pair.is_empty())
        .map(|pair| match pair.split_once('=') {
            Some((k, v)) => (percent_decode(k), percent_decode(v)),
            None => (percent_decode(pair), String::new()),
        })
        .collect()
}

pub(super) fn task_key(task_id: i64) -> String {
    format!("T-{task_id}")
}

pub(super) async fn allocate_room_id(store: &TasksStore, min_id: i64) -> Result<i64, PluginError> {
    let existing = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await?;
    let max_room = existing.iter().map(|r| r.room_id).max().unwrap_or(0);
    Ok(max_room.saturating_add(1).max(min_id.max(1)))
}

pub(super) async fn resolve_thread_ref(
    store: &TasksStore,
    id_ref: &str,
) -> Result<Option<ThreadWorkRow>, PluginError> {
    let trimmed = id_ref.trim();
    if let Some(num) = parse_positive_i64(trimmed) {
        if let Some(row) = store.get_by_room(num).await? {
            return Ok(Some(row));
        }
        return store.get_by_task_id(num).await;
    }
    if let Some(rest) = trimmed.strip_prefix("thread-")
        && let Some(room_id) = parse_positive_i64(rest)
    {
        return store.get_by_room(room_id).await;
    }
    if let Some(rest) = trimmed
        .strip_prefix("task:")
        .or_else(|| trimmed.strip_prefix("T-"))
        .or_else(|| trimmed.strip_prefix("t-"))
        && let Some(task_id) = parse_positive_i64(rest)
    {
        return store.get_by_task_id(task_id).await;
    }
    if let Some((_, tail)) = trimmed.rsplit_once('-')
        && let Some(task_id) = parse_positive_i64(tail)
    {
        return store.get_by_task_id(task_id).await;
    }
    Ok(None)
}

pub(super) fn thread_work_to_core_task(
    row: &ThreadWorkRow,
    task_id_by_room: &BTreeMap<i64, i64>,
) -> Task {
    let owner = Owner::parse(&row.owner).unwrap_or(Owner::Assistant);
    let status = Status::parse(&row.status).unwrap_or(Status::Todo);
    let parent = row
        .parent_thread_id
        .and_then(|parent_room| task_id_by_room.get(&parent_room).copied())
        .map(TaskId::new);
    Task {
        id: TaskId::new(row.task_id),
        title: row.title.clone(),
        body: row.body.clone(),
        owner,
        status,
        goal: row.goal.map(GoalId::new),
        project: row.project.clone(),
        pid: row.pid.map(ProjectId::new),
        hard: row.hard,
        size: row.size.as_deref().and_then(Size::parse),
        priority: row.priority,
        due: row.due.as_deref().and_then(|d| d.parse().ok()),
        today: row.today,
        parked_until: row.parked_until.clone(),
        decide_by: row.decide_by.as_deref().and_then(|d| d.parse().ok()),
        decision: row.decision.clone(),
        action: row.action.clone(),
        created: ms_to_timestamp(row.created),
        updated: ms_to_timestamp(row.updated),
        done_at: row.done_at.map(ms_to_timestamp),
        last: row.last_note.clone(),
        parent,
        progress: row.progress.map(i64::from),
        total: row.total.map(i64::from),
        unit: row.count_unit.clone().or_else(|| row.unit.clone()),
        tracked: row.tracked,
        eta: row.eta.clone(),
        ultra: row.ultra,
        model: row.model.clone(),
        area: row.area.map(AreaId::new),
        finding: row.kind.as_deref() == Some("finding") || row.work_kind == "finding",
        landed: row.landed.as_deref().and_then(Landed::parse),
        fixed_by: row
            .fixed_by_thread_id
            .and_then(|fid| task_id_by_room.get(&fid).copied())
            .map(TaskId::new),
        runner: row.runner.clone(),
        next: row.next.clone(),
        worker: None,
        session: row.session.clone(),
        requested: row.requested.clone(),
        requested_by: row.requested_by.clone(),
        verified_requester: row.verified_requester.clone(),
        space: Some(SpaceId::new(row.space_id)),
        room: row.origin_room.map(RoomId::new),
        assignee_agent_id: row
            .assignee_agent_id
            .as_deref()
            .and_then(|s| AgentId::parse(s).ok()),
        fence_token: u64::try_from(row.fence_token).unwrap_or(1),
    }
}

pub(super) fn thread_work_to_issue(
    row: &ThreadWorkRow,
    project_name: Option<String>,
    task_id_by_room: &BTreeMap<i64, i64>,
) -> Issue {
    let core_task = thread_work_to_core_task(row, task_id_by_room);
    let mut issue = task_to_issue(&core_task, project_name);
    issue.key = task_key(row.task_id);
    issue.thread_room = Some(ApiRoomId::new(row.room_id));
    issue
}

pub(super) async fn load_facts_and_profiled(
    store: &TasksStore,
) -> Result<(Facts, Vec<Profiled>), PluginError> {
    let rows = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await?;
    let project_rows = store.list_projects(None).await?;
    let area_rows = store.list_areas(None, None).await?;
    let goal_rows = store.list_goals(None, None).await?;

    let project_names: BTreeMap<i64, String> = project_rows
        .iter()
        .map(|p| (p.id, p.name.clone()))
        .collect();
    let projects: Vec<ProjectFact> = project_rows
        .iter()
        .map(|p| ProjectFact {
            id: p.id,
            name: p.name.clone(),
            resting: matches!(p.status.as_str(), "paused" | "archived"),
            goal: p.goal,
        })
        .collect();
    let areas: BTreeMap<i64, String> = area_rows.into_iter().map(|a| (a.id, a.name)).collect();
    let goals: BTreeMap<i64, String> = goal_rows.into_iter().map(|g| (g.id, g.title)).collect();

    let facts = Facts {
        now: now_ts(),
        zone: TimeZone::UTC,
        projects,
        areas,
        goals,
        huts: BTreeMap::new(),
    };

    let task_id_by_room: BTreeMap<i64, i64> = rows.iter().map(|r| (r.room_id, r.task_id)).collect();
    let mut profiled = Vec::with_capacity(rows.len());
    for row in &rows {
        let proj_name = row.pid.and_then(|pid| project_names.get(&pid).cloned());
        let issue = thread_work_to_issue(row, proj_name, &task_id_by_room);
        let link_rows = store.list_links_for_room(row.room_id).await?;
        let mut links = BTreeSet::new();
        let mut huts = BTreeSet::new();
        for link in link_rows {
            links.insert(link.kind);
            if let Some(machine) = link.machine {
                huts.insert(machine);
            }
        }
        profiled.push(profile(Candidate { issue, links, huts }, &facts));
    }

    Ok((facts, profiled))
}

pub(super) fn build_plan_summary(
    steps: &[PlanStepRow],
    eta: Option<&str>,
    plan_updated: Option<i64>,
    unplanned_turn: Option<i64>,
) -> PlanSummary {
    let mut done = 0u32;
    let mut total = 0u32;
    let mut current: Option<CurrentStep> = None;
    let mut blocker: Option<String> = None;

    for step in steps {
        let state = StepState::from(step.state.as_str());
        if state == StepState::Skipped {
            continue;
        }
        total = total.saturating_add(1);
        if state == StepState::Done {
            done = done.saturating_add(1);
        }
        if state == StepState::Blocked && blocker.is_none() {
            blocker = step
                .blocked_reason
                .clone()
                .or_else(|| step.note.clone())
                .or_else(|| Some(step.title.clone()));
        }
        if matches!(
            state,
            StepState::Doing | StepState::Todo | StepState::Blocked
        ) && (current.is_none() || state == StepState::Doing)
            && current.as_ref().is_none_or(|c| c.state != StepState::Doing)
        {
            current = Some(CurrentStep {
                id: u32::try_from(step.step).unwrap_or(0),
                title: step.title.clone(),
                state,
            });
        }
    }

    PlanSummary {
        done,
        total,
        current,
        blocker,
        eta: eta.map(ToOwned::to_owned),
        updated: plan_updated.map(ms_to_api_timestamp),
        unplanned_turn: unplanned_turn.map(ms_to_api_timestamp),
    }
}

pub(super) fn build_full_plan(
    steps: &[PlanStepRow],
    eta: Option<&str>,
    plan_updated: Option<i64>,
    unplanned_turn: Option<i64>,
) -> Option<Plan> {
    if steps.is_empty() {
        return None;
    }
    let summary = build_plan_summary(steps, eta, plan_updated, unplanned_turn);
    let api_steps = steps
        .iter()
        .map(|s| PlanStep {
            id: u32::try_from(s.step).unwrap_or(0),
            parent: s.parent.and_then(|p| u32::try_from(p).ok()),
            title: s.title.clone(),
            state: StepState::from(s.state.as_str()),
            note: s.note.clone(),
            link: s.link.clone(),
            started: s.started.map(ms_to_api_timestamp),
            finished: s.finished.map(ms_to_api_timestamp),
            updated: ms_to_api_timestamp(s.updated),
            blocked_reason: s.blocked_reason.clone(),
        })
        .collect();
    Some(Plan {
        steps: api_steps,
        summary,
    })
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode, header};
    use http_body_util::BodyExt as _;
    use serde_json::{Value, json};
    use tower::ServiceExt as _;

    use crate::store::scopes::NewGoal;
    use crate::store::tasks::NewThreadWork;
    use crate::store::test_sqlite::test_store;

    use super::*;

    type TestResult = Result<(), Box<dyn std::error::Error>>;

    async fn send_json(
        app: &axum::Router,
        method: Method,
        uri: &str,
        body: Option<Value>,
    ) -> Result<(StatusCode, Value), Box<dyn std::error::Error>> {
        let mut builder = Request::builder().method(method).uri(uri);
        let req = match body {
            Some(payload) => {
                builder = builder.header(header::CONTENT_TYPE, "application/json");
                builder.body(Body::from(serde_json::to_vec(&payload)?))?
            }
            None => builder.body(Body::empty())?,
        };
        let resp = app.clone().oneshot(req).await?;
        let status = resp.status();
        let bytes = resp.into_body().collect().await?.to_bytes();
        let parsed = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes)?
        };
        Ok((status, parsed))
    }

    #[test]
    fn full_router_openapi_contains_all_expected_paths_and_operations() {
        let ctx = TasksRoutesContext::new();
        let doc = full_router(ctx).into_openapi();

        let expected_paths = [
            "/api/plugins/tasks/summary",
            "/api/tasks",
            "/api/tasks/{id}",
            "/api/tasks/{id}/message",
            "/api/artifacts/{id}",
            "/api/artifacts/{id}/thumb",
            "/api/rooms/{id}/steer",
            "/api/tasks/query",
            "/api/tasks/parse",
            "/api/task-views",
            "/api/task-views/{id}",
            "/api/issues/channel",
            "/api/issues/check-duplicate",
            "/api/issues/track",
            "/api/issues/resolve-duplicate",
            "/api/issues/board",
            "/api/threads/{id}/work",
            "/api/threads/{id}/work/stage",
            "/api/threads/{id}/work/accept",
            "/api/threads/{id}/work/checks",
            "/api/threads/{id}/work/checks/{check_id}",
            "/api/threads/{id}/work/assignments",
            "/api/threads/{id}/work/assignments/{assignment_id}",
            "/api/threads/{id}/work/relations",
            "/api/threads/{id}/work/relations/{relation_id}",
            "/api/threads/{id}/work/revert-before-ship",
            "/api/threads/{id}/work/evidence/link-pr",
            "/api/goals/compass",
            "/api/goals/{id}/links",
            "/api/goals/{id}",
            "/api/goals/{id}/nudge/snooze",
            "/api/rooms/{id}/proposals/{proposal_id}/start",
            "/api/rooms/{id}/proposals/{proposal_id}/dismiss",
        ];

        assert_eq!(doc.paths.paths.len(), expected_paths.len());
        assert!(doc.paths.paths.len() >= 33);

        let mut total_ops = 0usize;
        for path in expected_paths {
            let item = doc.paths.paths.get(path);
            assert!(item.is_some(), "missing OpenAPI path {path}");
            if let Some(item) = item {
                total_ops += usize::from(item.get.is_some())
                    + usize::from(item.post.is_some())
                    + usize::from(item.put.is_some())
                    + usize::from(item.patch.is_some())
                    + usize::from(item.delete.is_some());
            }
        }
        assert!(
            total_ops >= 39,
            "expected >= 39 operations, got {total_ops}"
        );
        assert_eq!(total_ops, 41);

        // Core-owned routes must not be mounted here.
        assert!(!doc.paths.paths.contains_key("/api/scheduled"));
        assert!(!doc.paths.paths.contains_key("/api/messages/{id}/branch"));
    }

    #[tokio::test]
    async fn end_to_end_summary_and_tasks_crud() -> TestResult {
        let store = test_store().await?;
        let ctx = TasksRoutesContext::new();
        ctx.bind_store(store);
        let (app, _) = full_router(ctx).split_for_parts();

        let (status, created) = send_json(
            &app,
            Method::POST,
            "/api/tasks",
            Some(json!({
                "title": "Fix login timeout",
                "body": "Investigate why session refresh times out on slow links."
            })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(created["ok"], true);
        let task_id = created["id"].as_i64().ok_or("missing task id")?;

        let (status, summary) =
            send_json(&app, Method::GET, "/api/plugins/tasks/summary", None).await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(summary["activeCount"], 1);
        assert_eq!(summary["issuesCount"], 1);

        let (status, list) = send_json(&app, Method::GET, "/api/tasks?q=login", None).await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(list["tasks"].as_array().map(Vec::len), Some(1));

        let (status, detail) =
            send_json(&app, Method::GET, &format!("/api/tasks/{task_id}"), None).await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(detail["title"], "Fix login timeout");

        let (status, renamed) = send_json(
            &app,
            Method::PATCH,
            &format!("/api/tasks/{task_id}"),
            Some(json!({ "title": "Fix login refresh timeout" })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(renamed["title"], "Fix login refresh timeout");
        Ok(())
    }

    #[tokio::test]
    async fn end_to_end_query_parse_and_views() -> TestResult {
        let store = test_store().await?;
        let ctx = TasksRoutesContext::new();
        ctx.bind_store(store);
        let (app, _) = full_router(ctx).split_for_parts();

        let (status, _) = send_json(
            &app,
            Method::POST,
            "/api/tasks",
            Some(json!({
                "title": "Fix login refresh timeout",
                "body": "Session refresh times out on slow links."
            })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);

        let (status, queried) = send_json(
            &app,
            Method::POST,
            "/api/tasks/query",
            Some(json!({ "filter": { "text": "refresh", "facets": [] } })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(queried["total"], 1);

        let (status, parsed) = send_json(
            &app,
            Method::POST,
            "/api/tasks/parse",
            Some(json!({ "text": "blocked urgent login", "quick": true })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(parsed["rest"], "login");
        assert!(parsed["chips"].as_array().is_some_and(|c| c.len() >= 2));

        let (status, created_view) = send_json(
            &app,
            Method::POST,
            "/api/task-views",
            Some(json!({
                "name": "Refresh queue",
                "filter": { "text": "refresh", "facets": [] },
                "pinned": true
            })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        let view_id = created_view["id"]
            .as_str()
            .ok_or("missing view id")?
            .to_owned();
        assert_eq!(created_view["count"], 1);

        let (status, views_list) = send_json(&app, Method::GET, "/api/task-views", None).await?;
        assert_eq!(status, StatusCode::OK);
        assert!(
            views_list["views"]
                .as_array()
                .is_some_and(|v| v.iter().any(|item| item["id"] == view_id))
        );

        let (status, patched_view) = send_json(
            &app,
            Method::PATCH,
            &format!("/api/task-views/{view_id}"),
            Some(json!({ "name": "Renamed queue" })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(patched_view["name"], "Renamed queue");

        let (status, deleted) = send_json(
            &app,
            Method::DELETE,
            &format!("/api/task-views/{view_id}"),
            None,
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(deleted["ok"], true);
        Ok(())
    }

    #[tokio::test]
    async fn end_to_end_issues_and_work_items() -> TestResult {
        let store = test_store().await?;
        let work_a = store
            .create_thread_work(&NewThreadWork {
                room_id: 101,
                title: "Database connection pool leaks under load".to_owned(),
                space_id: 1,
                status: "todo".to_owned(),
                work_status: Some("todo".to_owned()),
                work_kind: "issue".to_owned(),
                created: 1_700_000_000_000,
                updated: 1_700_000_000_000,
                ..NewThreadWork::default()
            })
            .await?;
        let work_b = store
            .create_thread_work(&NewThreadWork {
                room_id: 102,
                title: "Add pool saturation metrics".to_owned(),
                space_id: 1,
                status: "todo".to_owned(),
                work_status: Some("todo".to_owned()),
                work_kind: "issue".to_owned(),
                created: 1_700_000_000_000,
                updated: 1_700_000_000_000,
                ..NewThreadWork::default()
            })
            .await?;

        let ctx = TasksRoutesContext::new();
        ctx.bind_store(store);
        let (app, _) = full_router(ctx).split_for_parts();

        let (status, board) =
            send_json(&app, Method::GET, "/api/issues/board?spaceId=1", None).await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(board["columns"]["todo"].as_array().map(Vec::len), Some(2));

        let (status, dup) = send_json(
            &app,
            Method::POST,
            "/api/issues/check-duplicate",
            Some(json!({
                "text": "Database connection pool leaks under load",
                "spaceId": 1
            })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert!(
            dup["duplicates"]
                .as_array()
                .is_some_and(|list| list.iter().any(|m| m["id"] == work_a.task_id))
        );

        let (status, staged) = send_json(
            &app,
            Method::POST,
            &format!("/api/threads/{}/work/stage", work_a.room_id),
            Some(json!({ "stage": "working", "reason": "Starting investigation" })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(staged["workItem"]["stage"], "working");

        let (status, added_check) = send_json(
            &app,
            Method::POST,
            &format!("/api/threads/{}/work/checks", work_a.room_id),
            Some(json!({ "kind": "custom", "label": "Load test passes", "required": true })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(added_check["check"]["label"], "Load test passes");

        let (status, assigned) = send_json(
            &app,
            Method::POST,
            &format!("/api/threads/{}/work/assignments", work_a.room_id),
            Some(json!({
                "principalKind": "agent",
                "agentId": "worker-1",
                "role": "contributor"
            })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(assigned["assignment"]["role"], "contributor");

        let (status, related) = send_json(
            &app,
            Method::POST,
            &format!("/api/threads/{}/work/relations", work_a.room_id),
            Some(json!({
                "toThreadId": work_b.room_id,
                "kind": "blocks",
                "note": "Metrics depend on pool fix"
            })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(related["relation"]["kind"], "blocks");
        Ok(())
    }

    #[tokio::test]
    async fn end_to_end_goals_and_proposals() -> TestResult {
        let store = test_store().await?;
        let work_a = store
            .create_thread_work(&NewThreadWork {
                room_id: 101,
                title: "Database connection pool leaks under load".to_owned(),
                space_id: 1,
                status: "todo".to_owned(),
                work_status: Some("todo".to_owned()),
                work_kind: "issue".to_owned(),
                created: 1_700_000_000_000,
                updated: 1_700_000_000_000,
                ..NewThreadWork::default()
            })
            .await?;
        let goal = store
            .create_goal(&NewGoal {
                space_id: Some(1),
                title: "Zero downtime deploys".to_owned(),
                description: "Keep latency stable across releases".to_owned(),
                status: "active".to_owned(),
                created_at_ms: 1_700_000_000_000,
                updated_at_ms: 1_700_000_000_000,
                ..NewGoal::default()
            })
            .await?;
        let proposal = store
            .create_proposal(
                500,
                &json!({
                    "roomId": 77,
                    "kind": "task",
                    "title": "Audit connection pool config",
                    "summary": "Review max idle timeout and pool caps.",
                    "state": "proposed"
                })
                .to_string(),
            )
            .await?;

        let ctx = TasksRoutesContext::new();
        ctx.bind_store(store);
        let (app, _) = full_router(ctx).split_for_parts();

        let (status, compass) = send_json(&app, Method::GET, "/api/goals/compass", None).await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(compass["goals"].as_array().map(Vec::len), Some(1));

        let (status, linked) = send_json(
            &app,
            Method::POST,
            &format!("/api/goals/{}/links", goal.id),
            Some(json!({ "targetKind": "task", "targetId": work_a.task_id })),
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(linked["links"].as_array().map(Vec::len), Some(1));

        let (status, dismissed) = send_json(
            &app,
            Method::POST,
            &format!("/api/rooms/77/proposals/{}/dismiss", proposal.id),
            None,
        )
        .await?;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(dismissed["ok"], true);
        assert_eq!(dismissed["proposal"]["state"], "dismissed");
        Ok(())
    }
}
