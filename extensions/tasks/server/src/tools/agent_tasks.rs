//! Configured agent task `MCP` tools (`task_send`, `task_cancel`) and agent-scoped dispatch
//! handlers shared with `tasks`, `task_create`, and `task_stop`.

use futures_util::future::BoxFuture;
use opensecond_core::{RoomId, SpaceId};
use opensecond_plugin_sdk::{
    CoreRunError, CoreRunRequest, PluginError, PluginTool, PluginToolContext, PluginToolOutput,
    PluginToolRegistrar, ToolScope,
};
use serde::Deserialize;
use serde_json::json;

use super::{TasksToolsContext, allocate_room_id, task_detail_json, task_key};
use crate::store::TasksStore;
use crate::store::tasks::{NewThreadWork, ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow};
use crate::store::work_items::NewWorkEvent;
use crate::store::workers::NewWorker;

/// Maximum characters shown for a task's last note in agent task listings.
const LAST_LINE_PREVIEW_CHARS: usize = 200;

fn preview_line(text: &str, max_chars: usize) -> String {
    let trimmed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut out = String::new();
    for (idx, ch) in trimmed.chars().enumerate() {
        if idx >= max_chars {
            out.push('…');
            break;
        }
        out.push(ch);
    }
    out
}

pub(super) fn map_core_run_err(err: &CoreRunError) -> PluginError {
    match err {
        CoreRunError::NotFound(msg) | CoreRunError::Refused(msg) => {
            PluginError::ToolRefused(msg.clone())
        }
        CoreRunError::InvalidInput(msg) => PluginError::ToolInvalid(msg.clone()),
        CoreRunError::Internal(msg) => PluginError::ToolFailed(msg.clone()),
    }
}

fn owns_task(ctx: &PluginToolContext, row: &ThreadWorkRow) -> bool {
    if let Some(agent_id) = ctx.actor_agent_id.as_ref()
        && row.assignee_agent_id.as_deref() == Some(agent_id.as_str())
    {
        return true;
    }
    row.origin_room == Some(ctx.room.get()) || row.room_id == ctx.room.get()
}

/// Fetches task `id` and enforces that it belongs to the calling agent or its room.
async fn verify_agent_owns_task(
    store: &TasksStore,
    ctx: &PluginToolContext,
    task_id: i64,
) -> Result<ThreadWorkRow, PluginError> {
    let Some(row) = store.get_by_task_id(task_id).await? else {
        return Err(PluginError::ToolRefused(format!(
            "No task {}.",
            task_key(task_id)
        )));
    };
    if !owns_task(ctx, &row) {
        return Err(PluginError::ToolRefused(format!(
            "Task {} does not belong to this agent.",
            task_key(task_id)
        )));
    }
    Ok(row)
}

/// Lists tasks owned by the calling agent or returns one task in full when `id` is provided.
pub(super) async fn handle_agent_tasks(
    store: &TasksStore,
    ctx: &PluginToolContext,
    id: Option<i64>,
) -> Result<PluginToolOutput, PluginError> {
    if let Some(task_id) = id.filter(|n| *n > 0) {
        let row = verify_agent_owns_task(store, ctx, task_id).await?;
        let detail = task_detail_json(store, &row).await?;
        return PluginToolOutput::json(&detail);
    }

    let all = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await?;
    let mut owned: Vec<ThreadWorkRow> = all.into_iter().filter(|row| owns_task(ctx, row)).collect();
    owned.sort_by(|a, b| {
        b.updated
            .cmp(&a.updated)
            .then_with(|| b.task_id.cmp(&a.task_id))
    });

    if owned.is_empty() {
        return Ok(PluginToolOutput::text("No tasks yet."));
    }

    let lines: Vec<String> = owned
        .iter()
        .map(|row| {
            let last = row.last_note.as_deref().map_or_else(String::new, |note| {
                format!(" → {}", preview_line(note, LAST_LINE_PREVIEW_CHARS))
            });
            format!(
                "{} [{}] {}{last}",
                task_key(row.task_id),
                row.status,
                row.title
            )
        })
        .collect();
    Ok(PluginToolOutput::text(lines.join("\n")))
}

/// Creates a worker-backed task for a configured agent caller.
pub(super) async fn handle_agent_task_create(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    ctx: &PluginToolContext,
    title: String,
    brief: String,
    requested_by: String,
    project_id: Option<i64>,
) -> Result<PluginToolOutput, PluginError> {
    let title = title.trim().to_owned();
    let brief = brief.trim().to_owned();
    let requested_by = requested_by.trim().to_owned();
    if title.is_empty() || brief.is_empty() || requested_by.is_empty() {
        return Err(PluginError::ToolRefused(
            "agent task_create requires non-empty title, brief, and requested_by".to_owned(),
        ));
    }

    let agent_id = ctx.actor_agent_id.as_ref().map(|id| id.as_str().to_owned());
    let now_ms = tools_ctx.now_ms();
    let task_id = store.next_task_id().await?;
    let room_id = allocate_room_id(
        store,
        tools_ctx,
        ctx.room,
        &title,
        agent_id.clone(),
        false,
        task_id,
    )
    .await?;

    let space_id = ctx.inbound_space.map_or(1, SpaceId::get);
    let created = store
        .create_thread_work(&NewThreadWork {
            room_id,
            task_id: Some(task_id),
            title: title.clone(),
            space_id,
            body: Some(brief.clone()),
            owner: "assistant".to_owned(),
            status: "todo".to_owned(),
            pid: project_id.filter(|id| *id > 0),
            origin_room: Some(ctx.room.get()),
            assignee_kind: "agent".to_owned(),
            assignee_agent_id: agent_id.clone(),
            work_status: Some("todo".to_owned()),
            work_kind: "issue".to_owned(),
            created: now_ms,
            updated: now_ms,
            ..NewThreadWork::default()
        })
        .await?;

    store
        .update_thread_work(
            created.room_id,
            &ThreadWorkPatch {
                requested_by: Some(Some(requested_by)),
                updated: Some(now_ms),
                ..ThreadWorkPatch::default()
            },
        )
        .await?;

    store
        .append_event(&NewWorkEvent {
            thread_id: created.room_id,
            kind: "created".to_owned(),
            from_status: None,
            to_status: Some("todo".to_owned()),
            actor_kind: "agent".to_owned(),
            actor_id: agent_id.clone(),
            reason: None,
            evidence_id: None,
            payload_json: json!({ "taskId": created.task_id }).to_string(),
            idempotency_key: None,
            at_ms: now_ms,
        })
        .await?;

    let key = task_key(created.task_id);
    let started_msg =
        maybe_start_agent_run(store, tools_ctx, &created, brief, title, agent_id, now_ms).await?;
    tools_ctx.emit(
        "tasks.created",
        json!({
            "roomId": created.room_id,
            "taskId": created.task_id,
            "started": started_msg.is_some(),
        }),
    );
    Ok(PluginToolOutput::text(
        started_msg.unwrap_or_else(|| format!("{key} created.")),
    ))
}

async fn maybe_start_agent_run(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    created: &ThreadWorkRow,
    brief: String,
    title: String,
    agent_id: Option<String>,
    now_ms: i64,
) -> Result<Option<String>, PluginError> {
    let Some(core_runs) = tools_ctx.core_runs() else {
        return Ok(None);
    };
    let key = task_key(created.task_id);
    let req = CoreRunRequest {
        room_id: RoomId::new(created.room_id),
        prompt: brief,
        label: Some(title),
        metadata: Some(json!({
            "taskId": created.task_id,
            "agentId": agent_id,
        })),
    };
    match core_runs.spawn_run(req).await {
        Ok(handle) => {
            store
                .upsert_worker(&NewWorker {
                    task: created.task_id,
                    run: handle.run_id,
                    key: "primary".to_owned(),
                    source: Some("agent_task".to_owned()),
                    state: "running".to_owned(),
                    started: Some(now_ms),
                    ..NewWorker::default()
                })
                .await?;
            store
                .update_thread_work(
                    created.room_id,
                    &ThreadWorkPatch {
                        status: Some("working".to_owned()),
                        work_status: Some(Some("working".to_owned())),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;
            Ok(Some(format!("{key} created and started on its runner.")))
        }
        Err(err) => Ok(Some(format!("{key} created, not yet running: {err}"))),
    }
}

/// Cancels any active worker runs on `row` and marks them with `terminal_state`.
pub(super) async fn stop_workers_for_task(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    task_id: i64,
    terminal_state: &str,
    now_ms: i64,
) -> Result<(), PluginError> {
    let workers = store.list_workers(Some(task_id), None).await?;
    let core_runs = tools_ctx.core_runs();
    for worker in workers {
        if matches!(worker.state.as_str(), "running" | "pending" | "queued") {
            if let Some(runs) = &core_runs {
                drop(runs.cancel_run(&worker.run).await);
            }
            store
                .upsert_worker(&NewWorker {
                    task: worker.task,
                    run: worker.run,
                    key: worker.key,
                    tool_use: worker.tool_use,
                    source: worker.source,
                    kind: worker.kind,
                    name: worker.name,
                    part: worker.part,
                    state: terminal_state.to_owned(),
                    last: worker.last,
                    tokens: worker.tokens,
                    tools: worker.tools,
                    account: worker.account,
                    machine: worker.machine,
                    started: worker.started,
                    ended: Some(now_ms),
                })
                .await?;
        }
    }
    Ok(())
}

/// Stops the worker on one of the calling agent's tasks.
pub(super) async fn handle_agent_task_stop(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    ctx: &PluginToolContext,
    task_id: i64,
) -> Result<PluginToolOutput, PluginError> {
    let row = verify_agent_owns_task(store, ctx, task_id).await?;
    let now_ms = tools_ctx.now_ms();
    stop_workers_for_task(store, tools_ctx, row.task_id, "stopped", now_ms).await?;

    let next_status = if row.status == "working" {
        Some("todo".to_owned())
    } else {
        None
    };
    store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                status: next_status,
                work_status: if row.work_status.as_deref() == Some("working") {
                    Some(Some("todo".to_owned()))
                } else {
                    None
                },
                updated: Some(now_ms),
                ..ThreadWorkPatch::default()
            },
        )
        .await?;

    tools_ctx.emit(
        "tasks.worker_stopped",
        json!({
            "roomId": row.room_id,
            "taskId": row.task_id,
        }),
    );
    Ok(PluginToolOutput::text("Stopped."))
}

/// Arguments for `task_send`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct AgentTaskSendArgs {
    /// Your task's number.
    #[garde(range(min = 1))]
    id: i64,
    /// What to pass on.
    #[garde(length(min = 2, max = 20_000))]
    text: String,
}

/// Passes a message to one of the agent's tasks' worker.
#[derive(Clone, Debug)]
struct AgentTaskSend {
    ctx: TasksToolsContext,
}

impl PluginTool for AgentTaskSend {
    type Args = AgentTaskSendArgs;

    fn name(&self) -> &'static str {
        "task_send"
    }

    fn description(&self) -> &'static str {
        "Pass something to one of your tasks' worker (a follow-up, an answer to its question, \
         something missing in what it handed back): the same worker carries on with it."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = verify_agent_owns_task(&store, ctx, args.id).await?;
            let now_ms = self.ctx.now_ms();
            let text = args.text.trim().to_owned();

            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        last_note: Some(Some(text.clone())),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            store
                .append_event(&NewWorkEvent {
                    thread_id: row.room_id,
                    kind: "agent_message".to_owned(),
                    from_status: None,
                    to_status: None,
                    actor_kind: "agent".to_owned(),
                    actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
                    reason: Some(text.clone()),
                    evidence_id: None,
                    payload_json: json!({ "taskId": row.task_id }).to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            let active_workers = store
                .list_workers(Some(row.task_id), Some("running"))
                .await?;
            let mut resumed = false;
            if let Some(worker) = active_workers.first() {
                resumed = true;
                if let Some(core_runs) = self.ctx.core_runs() {
                    drop(core_runs.resume_run(&worker.run, Some(text)).await);
                }
            }

            self.ctx.emit(
                "tasks.agent_message_sent",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                    "running": resumed,
                }),
            );

            Ok(PluginToolOutput::text(if resumed {
                "Its worker gets it as soon as its current step ends."
            } else {
                "Its worker picks it up within a minute."
            }))
        })
    }
}

/// Arguments for `task_cancel`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct AgentTaskCancelArgs {
    /// Your task's number.
    #[garde(range(min = 1))]
    id: i64,
    /// Why (for example `"they changed their mind"` or `"a duplicate"`).
    #[garde(length(min = 1, max = 500))]
    why: String,
}

/// Cancels one of the agent's tasks and stops its worker.
#[derive(Clone, Debug)]
struct AgentTaskCancel {
    ctx: TasksToolsContext,
}

impl PluginTool for AgentTaskCancel {
    type Args = AgentTaskCancelArgs;

    fn name(&self) -> &'static str {
        "task_cancel"
    }

    fn description(&self) -> &'static str {
        "Cancel one of your tasks (they changed their mind, or it's a duplicate): its worker \
         stops."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = verify_agent_owns_task(&store, ctx, args.id).await?;
            if row.status == "canceled" || row.status == "cancelled" {
                return Ok(PluginToolOutput::text("It was canceled already."));
            }

            let now_ms = self.ctx.now_ms();
            let why = args.why.trim().to_owned();
            stop_workers_for_task(&store, &self.ctx, row.task_id, "canceled", now_ms).await?;

            store
                .set_work_status(row.room_id, "canceled", None, now_ms)
                .await?;
            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        status: Some("canceled".to_owned()),
                        action: Some(None),
                        decide_by: Some(None),
                        last_note: Some(Some(format!("Canceled: {why}"))),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            store
                .append_event(&NewWorkEvent {
                    thread_id: row.room_id,
                    kind: "status_changed".to_owned(),
                    from_status: Some(row.status),
                    to_status: Some("canceled".to_owned()),
                    actor_kind: "agent".to_owned(),
                    actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
                    reason: Some(why),
                    evidence_id: None,
                    payload_json: json!({ "taskId": row.task_id }).to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            self.ctx.emit(
                "tasks.canceled",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                }),
            );

            Ok(PluginToolOutput::text("Canceled."))
        })
    }
}

/// Registers agent-only task tools (`task_send`, `task_cancel`) on [`ToolScope::Agent`].
///
/// Shared wire names (`tasks`, `task_create`, `task_stop`) are registered once in `tasks.rs` on
/// `&[ToolScope::Room, ToolScope::Agent]` and dispatch into this module when invoked by an agent.
pub(super) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    ctx: &TasksToolsContext,
) -> Result<(), PluginError> {
    registry.register(&[ToolScope::Agent], AgentTaskSend { ctx: ctx.clone() })?;
    registry.register(&[ToolScope::Agent], AgentTaskCancel { ctx: ctx.clone() })?;
    Ok(())
}
