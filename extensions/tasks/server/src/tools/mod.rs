//! `MCP` tools module for `opensecond-plugin-tasks`.
//!
//! Provides [`TasksToolsContext`] (self-contained runtime bindings for [`TasksStore`],
//! [`CoreRunService`], [`KernelEventPublisher`], optional [`RoomWriter`], and [`Clock`]) and
//! [`register`], which wires every task, plan, proposal, work-item, and agent-task `MCP` tool
//! into a [`PluginToolRegistrar`] with zero duplicate wire names.

mod agent_tasks;
mod plan;
mod proposals;
mod tasks;
mod work_items;

use std::sync::{Arc, OnceLock};

use jiff::Timestamp;
use opensecond_core::task::wire::KEY_PREFIX;
use opensecond_core::{Clock, RoomId};
use opensecond_plugin_sdk::{
    CoreRunService, KernelEventPublisher, NewPluginBoundedRoom, PluginError, PluginToolContext,
    PluginToolRegistrar, RoomWriter,
};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Value, json};

use crate::store::tasks::{NewArtifact, ThreadWorkFilter, ThreadWorkRow};
use crate::store::{TasksStore, row_i64};

/// Shared runtime bindings injected into `opensecond-plugin-tasks` `MCP` tools.
///
/// Constructed during plugin initialization and bound once handles become available in
/// `OpenSecondPlugin::init`.
#[derive(Clone, Debug, Default)]
pub struct TasksToolsContext {
    store: Arc<OnceLock<TasksStore>>,
    core_runs: Arc<OnceLock<Arc<dyn CoreRunService>>>,
    events: Arc<OnceLock<KernelEventPublisher>>,
    room_writer: Arc<OnceLock<Arc<dyn RoomWriter>>>,
    clock: Arc<OnceLock<Arc<dyn Clock>>>,
}

impl TasksToolsContext {
    /// Creates an unbound [`TasksToolsContext`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the [`TasksStore`] used by every tool.
    pub fn bind_store(&self, store: TasksStore) {
        drop(self.store.set(store));
    }

    /// Binds the optional [`CoreRunService`] used by `task_work`, `task_stop`, `task_send`, and
    /// `task_cancel`.
    pub fn bind_core_runs(&self, core_runs: Arc<dyn CoreRunService>) {
        drop(self.core_runs.set(core_runs));
    }

    /// Binds the optional [`KernelEventPublisher`] used to emit `plugin_event` notifications.
    pub fn bind_events(&self, events: KernelEventPublisher) {
        drop(self.events.set(events));
    }

    /// Binds the optional [`RoomWriter`] used to allocate Core bounded rooms when creating tasks.
    pub fn bind_room_writer(&self, room_writer: Arc<dyn RoomWriter>) {
        drop(self.room_writer.set(room_writer));
    }

    /// Binds an explicit [`Clock`] for deterministic timestamps.
    pub fn bind_clock(&self, clock: Arc<dyn Clock>) {
        drop(self.clock.set(clock));
    }

    /// Returns the bound [`TasksStore`] or [`PluginError::ToolFailed`] if unbound.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::ToolFailed`] if [`Self::bind_store`] has not been called yet.
    pub fn require_store(&self) -> Result<TasksStore, PluginError> {
        self.store
            .get()
            .cloned()
            .ok_or_else(|| PluginError::ToolFailed("tasks plugin store not bound".to_owned()))
    }

    /// Returns the bound [`CoreRunService`], if configured.
    #[must_use]
    pub fn core_runs(&self) -> Option<Arc<dyn CoreRunService>> {
        self.core_runs.get().cloned()
    }

    /// Returns the bound [`KernelEventPublisher`], if configured.
    #[must_use]
    pub fn events(&self) -> Option<KernelEventPublisher> {
        self.events.get().cloned()
    }

    /// Returns the bound [`RoomWriter`], if configured.
    #[must_use]
    pub fn room_writer(&self) -> Option<Arc<dyn RoomWriter>> {
        self.room_writer.get().cloned()
    }

    /// Returns the current [`Timestamp`] from the bound clock or system wall clock.
    #[must_use]
    pub fn now(&self) -> Timestamp {
        self.clock
            .get()
            .map_or_else(Timestamp::now, |clock| clock.now())
    }

    /// Returns the current epoch timestamp in milliseconds.
    #[must_use]
    pub fn now_ms(&self) -> i64 {
        self.now().as_millisecond()
    }

    /// Publishes a plugin event when [`KernelEventPublisher`] is bound, logging on error.
    pub(super) fn emit(&self, topic: &str, payload: Value) {
        if let Some(publisher) = self.events.get()
            && let Err(err) = publisher.publish(topic, payload)
        {
            tracing::warn!(topic, %err, "failed to emit tasks plugin event");
        }
    }
}

/// Registers every task, plan, proposal, work-item, and agent-task `MCP` tool into `registry`.
///
/// Each wire name is registered at most once across all scopes so `PluginToolRegistrar` never
/// rejects a duplicate name.
///
/// # Errors
///
/// Returns [`PluginError`] if the plugin manifest lacks `Capability::RegisterTools` or any tool
/// registration fails validation.
pub fn register(
    registry: &mut PluginToolRegistrar<'_>,
    ctx: &TasksToolsContext,
) -> Result<(), PluginError> {
    tasks::register(registry, ctx)?;
    plan::register(registry, ctx)?;
    proposals::register(registry, ctx)?;
    work_items::register(registry, ctx)?;
    agent_tasks::register(registry, ctx)?;
    Ok(())
}

/// Deserializer helper for `Option<Option<T>>` partial updates: omitted is `None` (unchanged),
/// explicit `null` is `Some(None)` (cleared).
#[expect(
    clippy::option_option,
    reason = "partial updates distinguish omitted (unchanged) from explicit null (clear)"
)]
pub(super) fn patch<'de, D, T>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Ok(Some(Option::deserialize(deserializer)?))
}

/// Filters non-positive ids (`<= 0`) to `None`.
pub(super) const fn whole(id: i64) -> Option<i64> {
    if id > 0 { Some(id) } else { None }
}

/// Formats a canonical task display key (`T-<id>`).
pub(super) fn task_key(task_id: i64) -> String {
    format!("{KEY_PREFIX}{task_id}")
}

/// Validates an optional `YYYY-MM-DD` date string via `opensecond_core::task::day`.
pub(super) fn validate_date_opt(raw: Option<&str>) -> Result<Option<String>, PluginError> {
    opensecond_core::task::day(raw)
        .map(|opt| opt.map(|date| date.to_string()))
        .map_err(PluginError::ToolRefused)
}

/// Task identifier argument: numeric id or key (`T-12`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, utoipa::ToSchema)]
#[serde(untagged)]
pub(super) enum TaskArg {
    /// Numeric task id.
    Number(i64),
    /// Task key (`T-12`) or numeric id as text.
    Key(String),
}

impl TaskArg {
    /// Extracts a positive task id if valid.
    pub(super) fn parse_id(&self) -> Option<i64> {
        let number = match self {
            Self::Number(n) => Some(*n),
            Self::Key(raw) => {
                let trimmed = raw.trim();
                let lower = trimmed.to_ascii_lowercase();
                let prefix = KEY_PREFIX.to_ascii_lowercase();
                let digits = lower.strip_prefix(&prefix).unwrap_or(&lower);
                digits.parse::<i64>().ok()
            }
        }?;
        whole(number)
    }
}

/// Thread identifier argument: room id, `thread-<id>`, or legacy `T-<task_id>`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, utoipa::ToSchema)]
#[serde(untagged)]
pub(super) enum ThreadArg {
    /// Numeric Thread room id (falls back to task id if no room matches).
    Number(i64),
    /// Handle (`thread-42`), plain number (`"42"`), or legacy key (`T-12`).
    Key(String),
}

/// Resolves a target task row for unified Room + Runner tools (`task_note`, `task_ask`,
/// `task_done`), checking runner/worker write scope when `writes` is `true`.
pub(super) async fn resolve_task_row(
    store: &TasksStore,
    ctx: &PluginToolContext,
    id: Option<i64>,
    task: Option<&TaskArg>,
    writes: bool,
) -> Result<ThreadWorkRow, PluginError> {
    let explicit_id = if let Some(raw) = id {
        Some(whole(raw).ok_or_else(|| {
            PluginError::ToolRefused("id: expected a positive task number".to_owned())
        })?)
    } else if let Some(arg) = task {
        Some(arg.parse_id().ok_or_else(|| {
            PluginError::ToolRefused("task: expected a task number or key (T-12)".to_owned())
        })?)
    } else {
        None
    };

    let row = if let Some(task_id) = explicit_id {
        store
            .get_by_task_id(task_id)
            .await?
            .ok_or_else(|| PluginError::ToolRefused(format!("No task {}.", task_key(task_id))))?
    } else {
        resolve_default_row(store, ctx).await?
    };

    if writes {
        check_write_scope(store, ctx, &row).await?;
    }
    Ok(row)
}

/// Resolves a target thread/task row from optional `thread` or `task` arguments, falling back
/// to the caller's own worker, runner session, or room thread.
pub(super) async fn resolve_thread_row(
    store: &TasksStore,
    ctx: &PluginToolContext,
    thread: Option<&ThreadArg>,
    task: Option<&TaskArg>,
    writes: bool,
) -> Result<ThreadWorkRow, PluginError> {
    let row = if let Some(thread_arg) = thread {
        resolve_named_thread(store, thread_arg).await?
    } else if let Some(task_arg) = task {
        let task_id = task_arg.parse_id().ok_or_else(|| {
            PluginError::ToolRefused("task: expected a task number or key (T-12)".to_owned())
        })?;
        store
            .get_by_task_id(task_id)
            .await?
            .ok_or_else(|| PluginError::ToolRefused(format!("No task {}.", task_key(task_id))))?
    } else {
        resolve_default_row(store, ctx).await?
    };

    if writes {
        check_write_scope(store, ctx, &row).await?;
    }
    Ok(row)
}

async fn resolve_named_thread(
    store: &TasksStore,
    arg: &ThreadArg,
) -> Result<ThreadWorkRow, PluginError> {
    match arg {
        ThreadArg::Number(n) if *n > 0 => {
            if let Some(row) = store.get_by_room(*n).await? {
                return Ok(row);
            }
            if let Some(row) = store.get_by_task_id(*n).await? {
                return Ok(row);
            }
            Err(PluginError::ToolRefused(format!("No thread {n}.")))
        }
        ThreadArg::Key(raw) => {
            let trimmed = raw.trim();
            let lower = trimmed.to_ascii_lowercase();
            if let Some(rest) = lower.strip_prefix("thread-") {
                let n = rest.parse::<i64>().ok().and_then(whole).ok_or_else(|| {
                    PluginError::ToolRefused(format!("Invalid thread handle: {trimmed}"))
                })?;
                return store
                    .get_by_room(n)
                    .await?
                    .ok_or_else(|| PluginError::ToolRefused(format!("No thread thread-{n}.")));
            }
            let prefix = KEY_PREFIX.to_ascii_lowercase();
            if let Some(rest) = lower.strip_prefix(&prefix) {
                let n =
                    rest.parse::<i64>().ok().and_then(whole).ok_or_else(|| {
                        PluginError::ToolRefused(format!("Invalid key: {trimmed}"))
                    })?;
                return store
                    .get_by_task_id(n)
                    .await?
                    .ok_or_else(|| PluginError::ToolRefused(format!("No task {trimmed}.")));
            }
            let n = trimmed.parse::<i64>().ok().and_then(whole).ok_or_else(|| {
                PluginError::ToolRefused(format!(
                    "thread: expected a thread id or handle (thread-42), got \"{trimmed}\""
                ))
            })?;
            if let Some(row) = store.get_by_room(n).await? {
                return Ok(row);
            }
            if let Some(row) = store.get_by_task_id(n).await? {
                return Ok(row);
            }
            Err(PluginError::ToolRefused(format!("No thread {n}.")))
        }
        ThreadArg::Number(_) => Err(PluginError::ToolRefused(
            "thread: expected a positive thread id or handle (thread-42).".to_owned(),
        )),
    }
}

async fn resolve_default_row(
    store: &TasksStore,
    ctx: &PluginToolContext,
) -> Result<ThreadWorkRow, PluginError> {
    if let Some(worker_task) = ctx.worker {
        return store
            .get_by_task_id(worker_task.get())
            .await?
            .ok_or_else(|| {
                PluginError::ToolRefused(format!("No task {}.", task_key(worker_task.get())))
            });
    }

    if let Some(session) = ctx.session.as_deref() {
        let linked = session_linked_rows(store, session).await?;
        match linked.as_slice() {
            [only] => return Ok(only.clone()),
            many if many.len() > 1 => {
                let keys = many
                    .iter()
                    .map(|r| task_key(r.task_id))
                    .collect::<Vec<_>>()
                    .join(", ");
                return Err(PluginError::ToolRefused(format!(
                    "Say which task (task): this session is linked to {keys}."
                )));
            }
            _ => {}
        }
    }

    if let Some(row) = store.get_by_room(ctx.room.get()).await? {
        return Ok(row);
    }

    if ctx.runner {
        return Err(PluginError::ToolRefused(
            "Say which task (task: its number or key, T-12): no linked runner session task was \
             found for this call."
                .to_owned(),
        ));
    }

    Err(PluginError::ToolRefused(
        "Say which task or thread (id / task / thread).".to_owned(),
    ))
}

async fn session_linked_rows(
    store: &TasksStore,
    session: &str,
) -> Result<Vec<ThreadWorkRow>, PluginError> {
    let all = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await?;
    Ok(all
        .into_iter()
        .filter(|row| {
            row.session.as_deref() == Some(session)
                || row.made_for_session.as_deref() == Some(session)
        })
        .collect())
}

async fn check_write_scope(
    store: &TasksStore,
    ctx: &PluginToolContext,
    target: &ThreadWorkRow,
) -> Result<(), PluginError> {
    if let Some(own_task) = ctx.worker
        && target.task_id != own_task.get()
    {
        return Err(PluginError::ToolRefused(format!(
            "You work on {}: you may not modify {}.",
            task_key(own_task.get()),
            task_key(target.task_id)
        )));
    }
    if ctx.runner
        && let Some(session) = ctx.session.as_deref()
    {
        let linked = session_linked_rows(store, session).await?;
        if !linked.is_empty() && !linked.iter().any(|r| r.task_id == target.task_id) {
            let keys = linked
                .iter()
                .map(|r| task_key(r.task_id))
                .collect::<Vec<_>>()
                .join(", ");
            return Err(PluginError::ToolRefused(format!(
                "You work on {keys}: you may not modify {}.",
                task_key(target.task_id)
            )));
        }
    }
    Ok(())
}

/// Allocates a bounded room id via [`RoomWriter`] when bound, or a collision-free synthetic id
/// inside `plugin_tasks_thread_work` when running standalone.
pub(super) async fn allocate_room_id(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    parent_room: RoomId,
    title: &str,
    assignee_agent_id: Option<String>,
    assign_human: bool,
    task_id: i64,
) -> Result<i64, PluginError> {
    if let Some(writer) = tools_ctx.room_writer() {
        let created = writer
            .create_bounded_room(NewPluginBoundedRoom {
                parent_room_id: parent_room,
                anchor_message_id: None,
                title: title.to_owned(),
                assignee_agent_id,
                assign_human,
            })
            .await?;
        return Ok(created.get());
    }
    if store.get_by_room(task_id).await?.is_none() {
        return Ok(task_id);
    }
    let rows = store
        .handle()
        .query(
            "SELECT COALESCE(MAX(room_id), 0) AS max_id FROM plugin_tasks_thread_work",
            Vec::new(),
        )
        .await?;
    let max_id = match rows.first() {
        Some(row) => row_i64(row, "max_id")?,
        None => 0,
    };
    Ok(max_id.saturating_add(1).max(1))
}

/// Attaches file paths or URLs as `plugin_tasks_artifacts` rows.
pub(super) async fn attach_files(
    store: &TasksStore,
    room_id: i64,
    task_id: i64,
    files: &[String],
    captions: Option<&[String]>,
    round_label: Option<&str>,
    now_ms: i64,
) -> Result<(), PluginError> {
    for (idx, raw) in files.iter().enumerate() {
        let reference = raw.trim();
        if reference.is_empty() {
            continue;
        }
        let kind = if reference.starts_with("http://") || reference.starts_with("https://") {
            "link"
        } else {
            "file"
        };
        let caption = captions
            .and_then(|caps| caps.get(idx))
            .map(|c| c.trim().to_owned())
            .filter(|c| !c.is_empty());
        store
            .add_artifact(&NewArtifact {
                thread_id: room_id,
                issue: task_id,
                reference: reference.to_owned(),
                kind: kind.to_owned(),
                caption,
                at: now_ms,
                data: None,
                round: None,
                round_label: round_label.map(ToOwned::to_owned),
                position: i32::try_from(idx).unwrap_or(i32::MAX),
            })
            .await?;
    }
    Ok(())
}

/// Builds a rich `JSON` detail view for one task row including subtasks, plan, artifacts, links,
/// checks, relations, assignments, and workers.
pub(super) async fn task_detail_json(
    store: &TasksStore,
    row: &ThreadWorkRow,
) -> Result<Value, PluginError> {
    let all_rows = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await?;
    let subtasks: Vec<&ThreadWorkRow> = all_rows
        .iter()
        .filter(|r| r.parent_thread_id == Some(row.room_id) && r.work_kind != "finding")
        .collect();
    let findings: Vec<&ThreadWorkRow> = all_rows
        .iter()
        .filter(|r| r.parent_thread_id == Some(row.room_id) && r.work_kind == "finding")
        .collect();
    let plan_steps = store.list_plan_steps(row.room_id).await?;
    let artifacts = store.list_artifacts_for_room(row.room_id).await?;
    let links = store.list_links_for_room(row.room_id).await?;
    let checks = store.list_checks(row.room_id).await?;
    let evidence = store.list_evidence(row.room_id).await?;
    let relations = store.list_relations(row.room_id).await?;
    let assignments = store.list_assignments(row.room_id).await?;
    let workers = store.list_workers(Some(row.task_id), None).await?;
    let events = store.list_events(row.room_id, Some(50)).await?;

    Ok(json!({
        "key": task_key(row.task_id),
        "task": row,
        "subtasks": subtasks,
        "findings": findings,
        "plan": plan_steps,
        "artifacts": artifacts,
        "links": links,
        "checks": checks,
        "evidence": evidence,
        "relations": relations,
        "assignments": assignments,
        "workers": workers,
        "events": events,
    }))
}

#[cfg(test)]
mod tests {
    use std::borrow::Cow;
    use std::collections::{BTreeMap, BTreeSet};
    use std::sync::{Arc, Mutex};

    use futures_util::future::BoxFuture;
    use opensecond_api::mcp::Content;
    use opensecond_core::agents::AgentId;
    use opensecond_core::{ManualClock, RoomId};
    use opensecond_plugin_sdk::{
        AnyPluginTool, Capability, CoreRunError, CoreRunHandle, CoreRunRequest, CoreRunService,
        CoreRunStatus, EventPublisher, KernelEventPublisher, PluginError, PluginEvent,
        PluginManifest, PluginToolContext, PluginToolOutput, PluginToolRegistrar, ToolScope,
    };
    use serde_json::{Value, json};

    use super::*;
    use crate::store::tasks::ThreadWorkPatch;
    use crate::store::test_sqlite::test_store;

    const TEST_MANIFEST: PluginManifest = PluginManifest {
        id: Cow::Borrowed("tasks"),
        name: Cow::Borrowed("Tasks"),
        version: Cow::Borrowed("0.1.0"),
        description: Cow::Borrowed("Tasks plugin tool tests"),
        capabilities: Cow::Borrowed(&[
            Capability::RegisterTools,
            Capability::PluginStorage,
            Capability::EmitEvents,
        ]),
        hooks: Cow::Borrowed(&[]),
        migrations: Cow::Borrowed(&[]),
        ui_slots: Cow::Borrowed(&[]),
        settings_schema: None,
        default_enabled: true,
    };

    #[derive(Debug, Default)]
    struct RecordingEvents {
        topics: Mutex<Vec<String>>,
    }

    impl EventPublisher for RecordingEvents {
        fn publish(&self, event: PluginEvent) -> Result<(), PluginError> {
            if let Ok(mut guard) = self.topics.lock() {
                guard.push(event.topic);
            }
            Ok(())
        }
    }

    #[derive(Debug, Default)]
    struct MockRunService {
        spawned: Mutex<Vec<String>>,
        cancelled: Mutex<Vec<String>>,
    }

    impl CoreRunService for MockRunService {
        fn spawn_run(
            &self,
            req: CoreRunRequest,
        ) -> BoxFuture<'_, Result<CoreRunHandle, CoreRunError>> {
            Box::pin(async move {
                let run_id = format!("run-room-{}", req.room_id.get());
                if let Ok(mut guard) = self.spawned.lock() {
                    guard.push(run_id.clone());
                }
                Ok(CoreRunHandle {
                    run_id,
                    room_id: req.room_id,
                    status: CoreRunStatus::Running,
                })
            })
        }

        fn cancel_run<'a>(&'a self, run_id: &'a str) -> BoxFuture<'a, Result<(), CoreRunError>> {
            let id = run_id.to_owned();
            Box::pin(async move {
                if let Ok(mut guard) = self.cancelled.lock() {
                    guard.push(id);
                }
                Ok(())
            })
        }

        fn resume_run<'a>(
            &'a self,
            run_id: &'a str,
            _input: Option<String>,
        ) -> BoxFuture<'a, Result<CoreRunHandle, CoreRunError>> {
            let id = run_id.to_owned();
            Box::pin(async move {
                Ok(CoreRunHandle {
                    run_id: id,
                    room_id: RoomId::MAIN,
                    status: CoreRunStatus::Running,
                })
            })
        }

        fn run_status<'a>(
            &'a self,
            _run_id: &'a str,
        ) -> BoxFuture<'a, Result<Option<CoreRunStatus>, CoreRunError>> {
            Box::pin(async { Ok(Some(CoreRunStatus::Running)) })
        }
    }

    fn room_ctx() -> PluginToolContext {
        PluginToolContext {
            room: RoomId::MAIN,
            worker: None,
            session: None,
            runner: false,
            hut: None,
            inbound_space: None,
            actor_agent_id: None,
        }
    }

    fn runner_ctx(session: &str) -> PluginToolContext {
        PluginToolContext {
            room: RoomId::MAIN,
            worker: None,
            session: Some(session.to_owned()),
            runner: true,
            hut: Some("dev-box".to_owned()),
            inbound_space: None,
            actor_agent_id: None,
        }
    }

    fn agent_ctx(agent_id: &str) -> Result<PluginToolContext, PluginError> {
        let parsed =
            AgentId::parse(agent_id).map_err(|err| PluginError::ToolInvalid(err.to_string()))?;
        Ok(PluginToolContext {
            room: RoomId::new(77),
            worker: None,
            session: None,
            runner: false,
            hut: None,
            inbound_space: None,
            actor_agent_id: Some(parsed),
        })
    }

    fn output_text(out: &PluginToolOutput) -> Result<&str, PluginError> {
        out.content
            .first()
            .and_then(Content::as_text)
            .ok_or_else(|| PluginError::ToolFailed("expected text tool output".to_owned()))
    }

    fn output_json(out: &PluginToolOutput) -> Result<Value, PluginError> {
        let text = output_text(out)?;
        serde_json::from_str(text).map_err(|err| PluginError::ToolFailed(err.to_string()))
    }

    async fn build_harness() -> Result<
        (
            BTreeMap<String, Arc<dyn AnyPluginTool>>,
            TasksStore,
            Arc<RecordingEvents>,
            Arc<MockRunService>,
        ),
        PluginError,
    > {
        let store = test_store().await?;
        let events = Arc::new(RecordingEvents::default());
        let runs = Arc::new(MockRunService::default());
        let tools_ctx = TasksToolsContext::new();
        tools_ctx.bind_store(store.clone());
        tools_ctx.bind_events(KernelEventPublisher::new(
            "tasks",
            Arc::clone(&events) as Arc<dyn EventPublisher>,
        ));
        tools_ctx.bind_core_runs(Arc::clone(&runs) as Arc<dyn CoreRunService>);
        let fixed_ts = Timestamp::from_second(1_780_000_000)
            .map_err(|err| PluginError::Internal(err.to_string()))?;
        tools_ctx.bind_clock(Arc::new(ManualClock::new(fixed_ts)));

        let mut registrar = PluginToolRegistrar::new(&TEST_MANIFEST);
        register(&mut registrar, &tools_ctx)?;
        let tools = registrar
            .into_tools()
            .into_iter()
            .map(|entry| (entry.tool.name().to_owned(), entry.tool))
            .collect();
        Ok((tools, store, events, runs))
    }

    async fn call_tool(
        tools: &BTreeMap<String, Arc<dyn AnyPluginTool>>,
        name: &str,
        ctx: &PluginToolContext,
        args: Value,
    ) -> Result<PluginToolOutput, PluginError> {
        let tool = tools
            .get(name)
            .ok_or_else(|| PluginError::ToolFailed(format!("tool '{name}' not registered")))?;
        tool.call(ctx, args).await
    }

    #[test]
    fn register_wires_all_expected_tools_and_scopes_with_zero_duplicates() -> Result<(), PluginError>
    {
        let tools_ctx = TasksToolsContext::new();
        let mut registrar = PluginToolRegistrar::new(&TEST_MANIFEST);
        register(&mut registrar, &tools_ctx)?;

        let registered = registrar.into_tools();
        let mut by_name: BTreeMap<String, BTreeSet<&'static str>> = BTreeMap::new();
        for entry in registered {
            let name = entry.tool.name().to_owned();
            let scopes: BTreeSet<&'static str> = entry
                .scopes
                .iter()
                .copied()
                .map(ToolScope::as_str)
                .collect();
            let previous = by_name.insert(name.clone(), scopes);
            assert!(previous.is_none(), "duplicate tool '{name}'");
        }

        let expected: &[(&str, &[&str])] = &[
            ("tasks", &["room", "agent"]),
            ("task", &["room", "runner"]),
            ("task_create", &["room", "agent"]),
            ("task_update", &["room"]),
            ("task_progress", &["room"]),
            ("task_note", &["room", "runner"]),
            ("task_ask", &["room", "runner"]),
            ("task_findings", &["room"]),
            ("task_done", &["room", "runner"]),
            ("task_work", &["room"]),
            ("task_stop", &["room", "agent"]),
            ("projects", &["room"]),
            ("project_set", &["room"]),
            ("area_set", &["room"]),
            ("plan_set", &["room", "runner", "agent"]),
            ("plan_step", &["room", "runner", "agent"]),
            ("plan_read", &["room", "runner", "agent"]),
            ("plan", &["room"]),
            ("goal_set", &["room"]),
            ("goal_drop", &["room"]),
            ("focus_set", &["room"]),
            ("focus_drop", &["room"]),
            ("loop_set", &["room"]),
            ("close_loop", &["room"]),
            ("concern_set", &["room"]),
            ("propose_task", &["room"]),
            ("thread_propose", &["room"]),
            ("thread_link_pr", &["room", "runner", "agent"]),
            ("thread_add_check", &["room", "agent"]),
            ("thread_link_relation", &["room", "agent"]),
            ("thread_assign_helper", &["room", "agent"]),
            ("task_send", &["agent"]),
            ("task_cancel", &["agent"]),
        ];

        assert_eq!(by_name.len(), expected.len());
        for (name, scopes) in expected {
            let expected_set: BTreeSet<&'static str> = scopes.iter().copied().collect();
            assert_eq!(
                by_name.get(*name),
                Some(&expected_set),
                "unexpected scopes for tool '{name}'"
            );
        }
        Ok(())
    }

    #[tokio::test]
    #[expect(
        clippy::too_many_lines,
        reason = "comprehensive end-to-end tasks, projects, areas, and workers test"
    )]
    async fn end_to_end_tasks_projects_areas_and_workers() -> Result<(), PluginError> {
        let (tools, _store, events, runs) = build_harness().await?;
        let ctx = room_ctx();

        // Projects & areas
        let proj = call_tool(
            &tools,
            "project_set",
            &ctx,
            json!({ "name": "Alpha", "priority": 1, "kind": "deliverable" }),
        )
        .await?;
        assert_eq!(output_text(&proj)?, "Project #1.");

        let area = call_tool(
            &tools,
            "area_set",
            &ctx,
            json!({ "project_id": 1, "name": "Backend", "goal": "Zero downtime" }),
        )
        .await?;
        assert_eq!(output_text(&area)?, "Area #1 (Backend).");

        // Task creation, listing, reading, updating, progress, note, ask, findings, work, stop, done
        let created = call_tool(
            &tools,
            "task_create",
            &ctx,
            json!({
                "title": "Build API",
                "body": "Implement endpoints and tests",
                "owner": "assistant",
                "project_id": 1,
                "area_id": 1,
                "deadline": "2027-06-01"
            }),
        )
        .await?;
        assert!(output_text(&created)?.contains("T-1 created."));

        let listed = call_tool(&tools, "tasks", &ctx, json!({ "project_id": 1 })).await?;
        assert!(output_text(&listed)?.contains("T-1"));
        assert!(output_text(&listed)?.contains("Build API"));

        let detail = call_tool(&tools, "task", &ctx, json!({ "id": 1 })).await?;
        let detail_json = output_json(&detail)?;
        assert_eq!(detail_json["key"], "T-1");
        assert_eq!(detail_json["task"]["title"], "Build API");

        let updated = call_tool(
            &tools,
            "task_update",
            &ctx,
            json!({
                "id": 1,
                "status": "working",
                "today": true,
                "link_tickets": ["ENG-42"]
            }),
        )
        .await?;
        assert_eq!(output_text(&updated)?, "T-1: working.");

        let progress = call_tool(
            &tools,
            "task_progress",
            &ctx,
            json!({
                "parent_id": 1,
                "items": [
                    { "title": "Write schema", "progress": 2, "total": 2, "unit": "files" },
                    { "title": "Write handlers", "progress": 1, "total": 3, "unit": "files" }
                ]
            }),
        )
        .await?;
        let prog_json = output_json(&progress)?;
        assert_eq!(prog_json["done"], 1);
        assert_eq!(prog_json["total"], 2);

        let noted = call_tool(
            &tools,
            "task_note",
            &ctx,
            json!({
                "id": 1,
                "text": "Handlers halfway done",
                "kind": "checkpoint",
                "files": ["https://example.invalid/spec"]
            }),
        )
        .await?;
        assert_eq!(output_text(&noted)?, "Noted.");

        let asked = call_tool(
            &tools,
            "task_ask",
            &ctx,
            json!({
                "id": 1,
                "action": "Approve schema cutover",
                "question": "Ready to switch traffic?",
                "options": ["Yes", "Wait"],
                "decide_by": "2027-06-05"
            }),
        )
        .await?;
        assert_eq!(
            output_text(&asked)?,
            "Waiting on the user: Approve schema cutover (decide by 2027-06-05)."
        );

        let findings = call_tool(
            &tools,
            "task_findings",
            &ctx,
            json!({
                "scan_id": 1,
                "items": [
                    { "title": "Missing index", "landed": "not_landed" },
                    { "title": "Unused var", "landed": "landed" }
                ]
            }),
        )
        .await?;
        assert!(output_text(&findings)?.contains("2 findings, 1 not landed."));

        let started = call_tool(&tools, "task_work", &ctx, json!({ "id": 1 })).await?;
        assert_eq!(output_text(&started)?, "Worker started.");
        assert_eq!(runs.spawned.lock().map_or(0, |g| g.len()), 1);

        let stopped = call_tool(&tools, "task_stop", &ctx, json!({ "id": 1 })).await?;
        assert_eq!(output_text(&stopped)?, "Stopped.");
        assert_eq!(runs.cancelled.lock().map_or(0, |g| g.len()), 1);

        // Complete child T-3 and finish T-1 (0 required checks, all children done).
        drop(
            call_tool(
                &tools,
                "task_done",
                &ctx,
                json!({ "id": 3, "summary": "Handlers finished" }),
            )
            .await?,
        );
        let done_parent = call_tool(
            &tools,
            "task_done",
            &ctx,
            json!({ "id": 1, "summary": "API shipped" }),
        )
        .await?;
        assert_eq!(output_text(&done_parent)?, "Done.");

        let projects_out = call_tool(&tools, "projects", &ctx, json!({})).await?;
        let projects_json = output_json(&projects_out)?;
        assert_eq!(projects_json["projects"][0]["name"], "Alpha");
        assert_eq!(projects_json["projects"][0]["areas"][0]["name"], "Backend");

        assert!(
            events.topics.lock().is_ok_and(|g| !g.is_empty()),
            "expected mutation events to be published"
        );
        Ok(())
    }

    #[tokio::test]
    #[expect(
        clippy::too_many_lines,
        reason = "comprehensive end-to-end plan, goals, focus, loops, concern, and proposals test"
    )]
    async fn end_to_end_plan_goals_focus_loops_concern_and_proposals() -> Result<(), PluginError> {
        let (tools, store, _events, _runs) = build_harness().await?;
        let ctx = room_ctx();

        drop(
            call_tool(
                &tools,
                "task_create",
                &ctx,
                json!({ "title": "Ship release", "owner": "assistant" }),
            )
            .await?,
        );

        // plan_set, plan_step, plan_read
        let set_out = call_tool(
            &tools,
            "plan_set",
            &ctx,
            json!({
                "task": "T-1",
                "eta": "about 2 hours",
                "steps": [
                    { "title": "Run tests", "state": "doing" },
                    { "title": "Tag release", "steps": [{ "title": "Push tag" }] }
                ]
            }),
        )
        .await?;
        let set_text = output_text(&set_out)?;
        assert!(set_text.contains("Plan of T-1"));
        assert!(set_text.contains("[>] 1 Run tests"));

        let step_out = call_tool(
            &tools,
            "plan_step",
            &ctx,
            json!({ "task": 1, "step": 1, "state": "done", "note": "all green" }),
        )
        .await?;
        assert!(output_text(&step_out)?.contains("[x] 1 Run tests — all green"));

        let read_out = call_tool(&tools, "plan_read", &ctx, json!({ "task": "T-1" })).await?;
        assert!(output_text(&read_out)?.contains("Push tag"));

        // goal_set, focus_set, loop_set, concern_set, plan, goal_drop, focus_drop, close_loop
        let goal_out = call_tool(
            &tools,
            "goal_set",
            &ctx,
            json!({
                "title": "Launch v2",
                "why": "Grow adoption",
                "rank": 1,
                "links": [{ "kind": "task", "id": 1 }]
            }),
        )
        .await?;
        assert_eq!(output_text(&goal_out)?, "Goal #1, rank 1. 1 link(s).");

        let focus_out = call_tool(
            &tools,
            "focus_set",
            &ctx,
            json!({ "title": "Release train", "line": "On track", "section": "moving" }),
        )
        .await?;
        assert_eq!(output_text(&focus_out)?, "Saved as #1.");

        let loop_out = call_tool(
            &tools,
            "loop_set",
            &ctx,
            json!({ "who": "Design", "what": "Confirm icon pack" }),
        )
        .await?;
        assert_eq!(output_text(&loop_out)?, "Loop #1.");

        let concern_out = call_tool(
            &tools,
            "concern_set",
            &ctx,
            json!({ "title": "Reliability", "why": "Users depend on it daily" }),
        )
        .await?;
        assert_eq!(output_text(&concern_out)?, "Saved.");

        let plan_out = call_tool(&tools, "plan", &ctx, json!({})).await?;
        let plan_json = output_json(&plan_out)?;
        assert_eq!(plan_json["goals"][0]["title"], "Launch v2");
        assert_eq!(plan_json["projects"][0]["title"], "Release train");
        assert_eq!(plan_json["loops"][0]["who"], "Design");
        assert_eq!(plan_json["concern"]["title"], "Reliability");

        let drop_goal = call_tool(&tools, "goal_drop", &ctx, json!({ "id": 1 })).await?;
        assert_eq!(output_text(&drop_goal)?, "Removed.");

        let drop_focus = call_tool(&tools, "focus_drop", &ctx, json!({ "id": 1 })).await?;
        assert_eq!(output_text(&drop_focus)?, "Dropped.");

        let close_loop = call_tool(&tools, "close_loop", &ctx, json!({ "id": 1 })).await?;
        assert_eq!(output_text(&close_loop)?, "Closed.");

        // propose_task and thread_propose
        let prop1 = call_tool(
            &tools,
            "propose_task",
            &ctx,
            json!({
                "title": "Audit dependencies",
                "summary": "Check outdated crates and licenses.",
                "eta": "30 minutes"
            }),
        )
        .await?;
        assert!(output_text(&prop1)?.contains("Proposed \"Audit dependencies\""));

        let prop2 = call_tool(
            &tools,
            "thread_propose",
            &ctx,
            json!({
                "title": "Benchmark parser",
                "summary": "Measure throughput on large inputs."
            }),
        )
        .await?;
        assert!(output_text(&prop2)?.contains("Proposed thread \"Benchmark parser\""));
        assert_eq!(store.list_open().await?.len(), 2);

        Ok(())
    }

    #[tokio::test]
    #[expect(
        clippy::too_many_lines,
        reason = "comprehensive end-to-end work items, DoD demotion, runner, and agent tools test"
    )]
    async fn end_to_end_work_items_dod_demotion_runner_and_agent_tools() -> Result<(), PluginError>
    {
        let (tools, store, _events, _runs) = build_harness().await?;
        let ctx = room_ctx();

        drop(
            call_tool(
                &tools,
                "task_create",
                &ctx,
                json!({ "title": "Feature A", "owner": "assistant" }),
            )
            .await?,
        );
        drop(
            call_tool(
                &tools,
                "task_create",
                &ctx,
                json!({ "title": "Feature B", "owner": "assistant" }),
            )
            .await?,
        );

        // thread_link_pr creates unverified PR evidence + pending pr_merged/ci_green checks
        let linked = call_tool(
            &tools,
            "thread_link_pr",
            &ctx,
            json!({
                "thread": "T-1",
                "repo": "Acme/App",
                "number": 42
            }),
        )
        .await?;
        let linked_json = output_json(&linked)?;
        assert_eq!(linked_json["trustLevel"], "unverified_claim");
        assert!(linked_json["prMergedCheckId"].is_i64());
        assert!(linked_json["ciGreenCheckId"].is_i64());

        // thread_add_check adds an additional custom required check
        let check = call_tool(
            &tools,
            "thread_add_check",
            &ctx,
            json!({
                "thread": "T-1",
                "kind": "custom",
                "label": "Smoke test verified",
                "required": true
            }),
        )
        .await?;
        let check_json = output_json(&check)?;
        assert_eq!(check_json["label"], "Smoke test verified");

        // thread_link_relation links T-1 blocks T-2 and rejects a cycle T-2 blocks T-1
        let rel = call_tool(
            &tools,
            "thread_link_relation",
            &ctx,
            json!({
                "thread": "T-1",
                "toThread": "T-2",
                "kind": "blocks",
                "note": "API must ship first"
            }),
        )
        .await?;
        let rel_json = output_json(&rel)?;
        assert_eq!(rel_json["kind"], "blocks");

        let cycle = call_tool(
            &tools,
            "thread_link_relation",
            &ctx,
            json!({
                "thread": "T-2",
                "toThread": "T-1",
                "kind": "blocks"
            }),
        )
        .await;
        assert!(matches!(cycle, Err(PluginError::ToolRefused(_))));

        // thread_assign_helper assigns a reviewer agent
        let assigned = call_tool(
            &tools,
            "thread_assign_helper",
            &ctx,
            json!({
                "thread": "T-1",
                "principalKind": "agent",
                "agentId": "reviewer-1",
                "role": "reviewer"
            }),
        )
        .await?;
        let assigned_json = output_json(&assigned)?;
        assert_eq!(assigned_json["role"], "reviewer");
        assert_eq!(assigned_json["agent_id"], "reviewer-1");

        // Attempting task_done on T-1 with pending PR/CI/custom checks demotes to in_review
        let demoted = call_tool(
            &tools,
            "task_done",
            &ctx,
            json!({ "id": 1, "summary": "PR opened" }),
        )
        .await?;
        let demoted_json = output_json(&demoted)?;
        assert_eq!(demoted_json["status"], "in_review");
        assert_eq!(
            demoted_json["pendingCheckIds"].as_array().map(Vec::len),
            Some(3)
        );

        // Runner session bound to T-2 can call task_note / task_done without naming task
        store
            .update_thread_work(
                2,
                &ThreadWorkPatch {
                    session: Some(Some("sess-2".to_owned())),
                    ..ThreadWorkPatch::default()
                },
            )
            .await?;
        let r_ctx = runner_ctx("sess-2");
        let r_note = call_tool(
            &tools,
            "task_note",
            &r_ctx,
            json!({ "text": "Runner checkpoint" }),
        )
        .await?;
        assert_eq!(output_text(&r_note)?, "Noted on T-2.");

        let r_wrong = call_tool(
            &tools,
            "task_note",
            &r_ctx,
            json!({ "task": "T-1", "text": "Should fail" }),
        )
        .await;
        assert!(matches!(r_wrong, Err(PluginError::ToolRefused(_))));

        let r_ask = call_tool(
            &tools,
            "task_ask",
            &r_ctx,
            json!({
                "action": "Confirm rollout",
                "question": "Proceed to canary?",
                "options": ["Yes", "No"]
            }),
        )
        .await?;
        assert!(output_text(&r_ask)?.contains("Asked."));

        let r_done = call_tool(
            &tools,
            "task_done",
            &r_ctx,
            json!({ "summary": "Runner finished Feature B" }),
        )
        .await?;
        assert_eq!(output_text(&r_done)?, "T-2 is done.");

        // Agent-scoped task_create, tasks, task_send, task_stop, task_cancel
        let a_ctx = agent_ctx("ops-agent")?;
        let a_create = call_tool(
            &tools,
            "task_create",
            &a_ctx,
            json!({
                "title": "Rotate staging keys",
                "brief": "Rotate the staging signing keys and verify health checks.",
                "requested_by": "Requester"
            }),
        )
        .await?;
        assert!(output_text(&a_create)?.contains("T-3 created and started on its runner."));

        let a_list = call_tool(&tools, "tasks", &a_ctx, json!({})).await?;
        assert!(output_text(&a_list)?.contains("T-3"));

        let a_send = call_tool(
            &tools,
            "task_send",
            &a_ctx,
            json!({ "id": 3, "text": "Also verify webhook signatures." }),
        )
        .await?;
        assert!(output_text(&a_send)?.contains("Its worker gets it"));

        let a_stop = call_tool(&tools, "task_stop", &a_ctx, json!({ "id": 3 })).await?;
        assert_eq!(output_text(&a_stop)?, "Stopped.");

        let a_cancel = call_tool(
            &tools,
            "task_cancel",
            &a_ctx,
            json!({ "id": 3, "why": "superseded" }),
        )
        .await?;
        assert_eq!(output_text(&a_cancel)?, "Canceled.");

        Ok(())
    }
}
