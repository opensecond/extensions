//! Core task, project, and area `MCP` tools:
//! `tasks`, `task`, `task_create`, `task_update`, `task_progress`, `task_note`, `task_ask`,
//! `task_findings`, `task_done`, `task_work`, `task_stop`, `projects`, `project_set`, `area_set`.

#![expect(
    clippy::option_option,
    reason = "partial updates distinguish omitted (unchanged) from explicit null (clear)"
)]

use futures_util::future::BoxFuture;
use opensecond_core::task::{Landed, Owner, Size, Status};
use opensecond_core::{RoomId, SpaceId};
use opensecond_plugin_sdk::{
    CoreRunError, CoreRunRequest, NoPluginArgs, PluginError, PluginTool, PluginToolContext,
    PluginToolOutput, PluginToolRegistrar, ToolScope,
};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use super::agent_tasks::{
    handle_agent_task_create, handle_agent_task_stop, handle_agent_tasks, map_core_run_err,
    stop_workers_for_task,
};
use super::work_items::complete_task_with_dod;
use super::{
    TaskArg, TasksToolsContext, allocate_room_id, attach_files, patch, resolve_task_row,
    task_detail_json, task_key, validate_date_opt, whole,
};
use crate::store::TasksStore;
use crate::store::scopes::{AreaPatch, NewArea, NewProject, ProjectPatch};
use crate::store::tasks::{
    NewArtifact, NewThreadWork, TaskLinkRow, ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow,
};
use crate::store::work_items::NewWorkEvent;
use crate::store::workers::NewWorker;

/// Whose task it is: the person's (`owner`) or the assistant's (`assistant`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, utoipa::ToSchema)]
enum OwnerArg {
    /// The person's own to do.
    #[serde(rename = "owner")]
    Person,
    /// The assistant's work.
    #[serde(rename = "assistant")]
    Assistant,
}

impl From<OwnerArg> for Owner {
    fn from(owner: OwnerArg) -> Self {
        match owner {
            OwnerArg::Person => Self::Person,
            OwnerArg::Assistant => Self::Assistant,
        }
    }
}

/// Task lifecycle status argument.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum StatusArg {
    /// Not started.
    Todo,
    /// Being worked on.
    Working,
    /// Waiting on the user (requires an action).
    Waiting,
    /// Done.
    Done,
    /// Canceled / archived.
    Canceled,
}

impl From<StatusArg> for Status {
    fn from(status: StatusArg) -> Self {
        match status {
            StatusArg::Todo => Self::Todo,
            StatusArg::Working => Self::Working,
            StatusArg::Waiting => Self::Waiting,
            StatusArg::Done => Self::Done,
            StatusArg::Canceled => Self::Canceled,
        }
    }
}

/// Rough size of the user's time.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, utoipa::ToSchema)]
enum SizeArg {
    /// About an hour.
    S,
    /// About three hours.
    M,
    /// About a day.
    L,
    /// Several days.
    #[serde(rename = "XL")]
    Xl,
}

impl From<SizeArg> for Size {
    fn from(size: SizeArg) -> Self {
        match size {
            SizeArg::S => Self::S,
            SizeArg::M => Self::M,
            SizeArg::L => Self::L,
            SizeArg::Xl => Self::Xl,
        }
    }
}

/// Whether a scan finding landed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "snake_case")]
enum LandedArg {
    /// It landed.
    Landed,
    /// Partly landed.
    Partly,
    /// Not landed.
    NotLanded,
    /// Superseded by later work.
    Superseded,
    /// Not checked yet.
    Unchecked,
}

impl From<LandedArg> for Landed {
    fn from(landed: LandedArg) -> Self {
        match landed {
            LandedArg::Landed => Self::Landed,
            LandedArg::Partly => Self::Partly,
            LandedArg::NotLanded => Self::NotLanded,
            LandedArg::Superseded => Self::Superseded,
            LandedArg::Unchecked => Self::Unchecked,
        }
    }
}

/// Status filter value accepted by `tasks`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "snake_case")]
enum StateArg {
    /// Waiting on the user.
    NeedsYou,
    /// Under way.
    Working,
    /// Not started.
    NotStarted,
    /// Done.
    Done,
}

impl StateArg {
    fn matches_row(self, row: &ThreadWorkRow) -> bool {
        match self {
            Self::NeedsYou => row.status == "waiting",
            Self::Working => row.status == "working",
            Self::NotStarted => matches!(row.status.as_str(), "todo" | "open" | "backlog"),
            Self::Done => row.status == "done",
        }
    }
}

fn to_opt_i32(val: Option<i64>, field: &str) -> Result<Option<i32>, PluginError> {
    val.map(|v| {
        i32::try_from(v)
            .map_err(|_| PluginError::ToolInvalid(format!("{field} out of i32 range: {v}")))
    })
    .transpose()
}

fn valid_runner(runner: &str) -> bool {
    let ok = |rest: &str, extra: &str| {
        !rest.is_empty()
            && rest
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_' || extra.contains(c))
    };
    runner
        .strip_prefix("unit:")
        .is_some_and(|rest| ok(rest, "@.:-"))
        || runner
            .strip_prefix("watch:")
            .is_some_and(|rest| !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_digit()))
}

fn parse_task_kind(kind: Option<&str>) -> Result<bool, PluginError> {
    match kind {
        None | Some("") => Ok(false),
        Some("finding") => Ok(true),
        Some(other) => Err(PluginError::ToolRefused(format!(
            "kind is \"finding\" or left out, not \"{other}\""
        ))),
    }
}

fn status_glyph(status: &str) -> &'static str {
    match status {
        "waiting" => "!",
        "working" => "~",
        "done" => "✓",
        "canceled" | "cancelled" => "×",
        _ => "○",
    }
}

fn format_outline(rows: &[ThreadWorkRow]) -> String {
    if rows.is_empty() {
        return "No matching tasks.".to_owned();
    }
    let mut lines = Vec::with_capacity(rows.len());
    for row in rows {
        let indent = if row.parent_thread_id.is_some() {
            "  "
        } else {
            ""
        };
        let action = row
            .action
            .as_deref()
            .map_or_else(String::new, |a| format!(" (action: {a})"));
        lines.push(format!(
            "{indent}{} {} [{}] {}{action}",
            status_glyph(&row.status),
            task_key(row.task_id),
            row.status,
            row.title
        ));
    }
    lines.join("\n")
}

/// Arguments for `tasks`.
#[derive(Clone, Debug, Default, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TasksArgs {
    /// One task with its full history, subtasks, findings, and links.
    #[garde(skip)]
    id: Option<i64>,
    /// Area id or name.
    #[garde(length(max = 200))]
    area: Option<String>,
    /// Restrict to one project id (0: tasks without a project).
    #[garde(skip)]
    project_id: Option<i64>,
    /// Restrict to one Space id.
    #[garde(skip)]
    space_id: Option<i64>,
    /// Restrict to one Channel room id.
    #[garde(skip)]
    channel_id: Option<i64>,
    /// Return flat `JSON` list with every field and Today.
    #[garde(skip)]
    full: Option<bool>,
    /// Filter by task states.
    #[garde(skip)]
    status: Option<Vec<StateArg>>,
    /// Filter by owner (`owner` or `assistant`).
    #[garde(skip)]
    owner: Option<OwnerArg>,
}

/// Lists tasks as an outline or JSON, or returns one task in full.
#[derive(Clone, Debug)]
struct Tasks {
    ctx: TasksToolsContext,
}

impl PluginTool for Tasks {
    type Args = TasksArgs;

    fn name(&self) -> &'static str {
        "tasks"
    }

    fn description(&self) -> &'static str {
        "Legacy alias for thread_list. The user's tasks as trees: space_id / channel_id filter \
         by Space or Channel, project_id by project, area by area, id for one task in full, \
         status (needs_you, working, not_started, done) and owner (owner, assistant) filter it. \
         full: flat JSON list with every field and Today."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let is_plain_agent_call = ctx.actor_agent_id.is_some()
                && args.area.is_none()
                && args.project_id.is_none()
                && args.space_id.is_none()
                && args.channel_id.is_none()
                && args.full != Some(true)
                && args.status.is_none()
                && args.owner.is_none();
            if is_plain_agent_call {
                return handle_agent_tasks(&store, ctx, args.id).await;
            }

            if let Some(id) = args.id.and_then(whole) {
                let Some(row) = store.get_by_task_id(id).await? else {
                    return Err(PluginError::ToolRefused(format!(
                        "No task {}.",
                        task_key(id)
                    )));
                };
                let detail = task_detail_json(&store, &row).await?;
                return PluginToolOutput::json(&detail);
            }

            let statuses = args.status.unwrap_or_default();
            let include_done = args.full == Some(true) || statuses.contains(&StateArg::Done);
            let mut rows = store
                .list_thread_work(&ThreadWorkFilter {
                    space_id: args.space_id.and_then(whole),
                    include_done,
                    ..ThreadWorkFilter::default()
                })
                .await?;

            if let Some(channel_id) = args.channel_id.and_then(whole) {
                rows.retain(|r| r.origin_room == Some(channel_id) || r.room_id == channel_id);
            }
            if let Some(pid) = args.project_id {
                if pid == 0 {
                    rows.retain(|r| r.pid.is_none());
                } else {
                    rows.retain(|r| r.pid == Some(pid));
                }
            }
            if let Some(area_query) = args
                .area
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                let areas = store
                    .list_areas(args.project_id.and_then(whole), None)
                    .await?;
                let matched = area_query
                    .parse::<i64>()
                    .ok()
                    .and_then(|aid| areas.iter().find(|a| a.id == aid))
                    .or_else(|| {
                        let lower = area_query.to_ascii_lowercase();
                        areas.iter().find(|a| a.name.to_ascii_lowercase() == lower)
                    });
                let Some(area_row) = matched else {
                    return Ok(PluginToolOutput::text(format!("No area \"{area_query}\".")));
                };
                rows.retain(|r| r.area == Some(area_row.id));
            }
            if let Some(owner) = args.owner {
                let owner_str = Owner::from(owner).as_str();
                rows.retain(|r| r.owner == owner_str);
            }
            if !statuses.is_empty() {
                rows.retain(|r| statuses.iter().any(|st| st.matches_row(r)));
            }

            if args.full == Some(true) {
                let today: Vec<&ThreadWorkRow> = rows.iter().filter(|r| r.today).collect();
                return PluginToolOutput::json(&json!({
                    "tasks": rows,
                    "today": today,
                }));
            }

            Ok(PluginToolOutput::text(format_outline(&rows)))
        })
    }
}

/// Arguments for `task`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskArgs {
    /// Task number.
    #[garde(range(min = 1))]
    id: i64,
}

/// Reads one task in full.
#[derive(Clone, Debug)]
struct TaskTool {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskTool {
    type Args = TaskArgs;

    fn name(&self) -> &'static str {
        "task"
    }

    fn description(&self) -> &'static str {
        "Legacy alias for thread_read. A task and its full history: its brief, status, ask, \
         subtasks, findings, links and runs. A worker reads its own task with it."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let Some(row) = store.get_by_task_id(args.id).await? else {
                return Err(PluginError::ToolRefused(format!(
                    "No task {}.",
                    task_key(args.id)
                )));
            };
            let detail = task_detail_json(&store, &row).await?;
            PluginToolOutput::json(&detail)
        })
    }
}

/// Arguments for `task_create` (unified Room + Agent schema).
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskCreateArgs {
    /// Short task title.
    #[garde(length(min = 1, max = 500))]
    title: String,
    /// Brief: what to do and what done looks like (alias `brief` for agent callers).
    #[serde(default, alias = "brief")]
    #[garde(skip)]
    body: Option<String>,
    /// `owner`: user's to do; `assistant`: assistant's work (defaults to `assistant`).
    #[serde(default)]
    #[garde(skip)]
    owner: Option<OwnerArg>,
    /// Project id.
    #[garde(skip)]
    project_id: Option<i64>,
    /// Space id.
    #[garde(skip)]
    space_id: Option<i64>,
    /// Channel room id.
    #[garde(skip)]
    channel_id: Option<i64>,
    /// Due date (`YYYY-MM-DD`).
    #[garde(skip)]
    deadline: Option<String>,
    /// Hard deadline flag.
    #[garde(skip)]
    hard: Option<bool>,
    /// Rough size (`S`, `M`, `L`, `XL`).
    #[garde(skip)]
    size: Option<SizeArg>,
    /// Pin to Today.
    #[garde(skip)]
    today: Option<bool>,
    /// Linked goal id.
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    goal: Option<Option<i64>>,
    /// Starting status (`waiting` requires `action`).
    #[garde(skip)]
    status: Option<StatusArg>,
    /// Parent task id (makes this a subtask).
    #[garde(skip)]
    parent_id: Option<i64>,
    /// Area id inside the project.
    #[garde(skip)]
    area_id: Option<i64>,
    /// `"finding"` for a scan finding.
    #[garde(length(max = 16))]
    kind: Option<String>,
    /// Finding landed state.
    #[garde(skip)]
    landed: Option<LandedArg>,
    /// Task id fixing a finding.
    #[garde(skip)]
    fixed_by: Option<i64>,
    /// Tracked outside a worker.
    #[garde(skip)]
    tracked: Option<bool>,
    /// Count progress numerator.
    #[garde(range(min = 0))]
    progress: Option<i64>,
    /// Count progress denominator.
    #[garde(range(min = 1))]
    total: Option<i64>,
    /// Count progress unit label.
    #[garde(length(max = 40))]
    unit: Option<String>,
    /// Action waiting on the user.
    #[garde(length(max = 300))]
    action: Option<String>,
    /// Decide-by date.
    #[garde(skip)]
    decide_by: Option<String>,
    /// Attached files or https links.
    #[garde(skip)]
    files: Option<Vec<String>>,
    /// Optional X reply drafts.
    #[garde(skip)]
    x_replies: Option<Vec<Value>>,
    /// Ultra mode flag.
    #[garde(skip)]
    ultra: Option<bool>,
    /// Optional preferred model override.
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    model: Option<Option<String>>,
    /// Who asked for this work (used by configured agent callers).
    #[serde(default)]
    #[garde(length(max = 120))]
    requested_by: Option<String>,
}

/// Creates a new task in `plugin_tasks_thread_work`.
#[derive(Clone, Debug)]
struct TaskCreate {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskCreate {
    type Args = TaskCreateArgs;

    fn name(&self) -> &'static str {
        "task_create"
    }

    fn description(&self) -> &'static str {
        "Create a task. space_id: its Space; channel_id: its Channel; project_id: legacy project. \
         owner: \"owner\" for the user's to do, \"assistant\" for work you own. deadline, hard, \
         size (S, M, L, XL), today, parent_id (subtask), progress/total/unit, area_id, kind \
         \"finding\" (with landed, fixed_by), action + decide_by. Configured agents may also pass \
         title, brief, and requested_by."
    }

    #[expect(
        clippy::too_many_lines,
        reason = "maps all task_create wire fields, parent inheritance, followups, and artifacts"
    )]
    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;

            if ctx.actor_agent_id.is_some()
                && let Some(requested_by) = args.requested_by.clone()
            {
                let brief = args.body.clone().unwrap_or_default();
                return handle_agent_task_create(
                    &store,
                    &self.ctx,
                    ctx,
                    args.title,
                    brief,
                    requested_by,
                    args.project_id,
                )
                .await;
            }

            if matches!(args.status, Some(StatusArg::Waiting))
                && args.action.as_deref().is_none_or(|x| x.trim().is_empty())
            {
                return Ok(PluginToolOutput::text(
                    "Not created: waiting needs an action (what the user should do). Work you're \
                     discussing with them is working.",
                ));
            }

            let is_finding = parse_task_kind(args.kind.as_deref())?;
            let due = validate_date_opt(args.deadline.as_deref())?;
            let decide_by = validate_date_opt(args.decide_by.as_deref())?;
            let progress = to_opt_i32(args.progress, "progress")?;
            let total = to_opt_i32(args.total, "total")?;

            let parent_row = match args.parent_id.and_then(whole) {
                Some(pid) => {
                    let Some(found) = store.get_by_task_id(pid).await? else {
                        return Err(PluginError::ToolRefused(format!(
                            "No parent task {}.",
                            task_key(pid)
                        )));
                    };
                    Some(found)
                }
                None => None,
            };

            let fixed_by_thread_id = match args.fixed_by.and_then(whole) {
                Some(fid) => store.get_by_task_id(fid).await?.map(|r| r.room_id),
                None => None,
            };

            let owner_str = args
                .owner
                .map(|o| Owner::from(o).as_str().to_owned())
                .or_else(|| parent_row.as_ref().map(|p| p.owner.clone()))
                .unwrap_or_else(|| "assistant".to_owned());
            let space_id = args
                .space_id
                .and_then(whole)
                .or_else(|| parent_row.as_ref().map(|p| p.space_id))
                .or_else(|| ctx.inbound_space.map(SpaceId::get))
                .unwrap_or(1);
            let pid = args
                .project_id
                .and_then(whole)
                .or_else(|| parent_row.as_ref().and_then(|p| p.pid));
            let area = args
                .area_id
                .and_then(whole)
                .or_else(|| parent_row.as_ref().and_then(|p| p.area));
            let goal = args
                .goal
                .flatten()
                .and_then(whole)
                .or_else(|| parent_row.as_ref().and_then(|p| p.goal));
            let tracked = args
                .tracked
                .unwrap_or_else(|| parent_row.as_ref().is_some_and(|p| p.tracked));

            let has_action = args.action.as_deref().is_some_and(|a| !a.trim().is_empty());
            let status_str = if has_action {
                "waiting".to_owned()
            } else {
                args.status.map_or_else(
                    || "todo".to_owned(),
                    |s| Status::from(s).as_str().to_owned(),
                )
            };
            let work_status = match status_str.as_str() {
                "working" | "waiting" => "working",
                "done" => "done",
                "canceled" => "canceled",
                _ => "todo",
            };
            let work_kind = if is_finding {
                "finding"
            } else if parent_row.is_some() {
                "subtask"
            } else if owner_str == "owner" {
                "personal_todo"
            } else {
                "issue"
            };

            let now_ms = self.ctx.now_ms();
            let task_id = store.next_task_id().await?;
            let assign_human = owner_str == "owner";
            let assignee_agent_id = if assign_human {
                None
            } else {
                ctx.actor_agent_id
                    .as_ref()
                    .map(|a| a.as_str().to_owned())
                    .or_else(|| Some("main".to_owned()))
            };
            let parent_room = args
                .channel_id
                .and_then(whole)
                .map_or(ctx.room, RoomId::new);
            let room_id = allocate_room_id(
                &store,
                &self.ctx,
                parent_room,
                args.title.trim(),
                assignee_agent_id.clone(),
                assign_human,
                task_id,
            )
            .await?;

            let created = store
                .create_thread_work(&NewThreadWork {
                    room_id,
                    task_id: Some(task_id),
                    title: args.title.trim().to_owned(),
                    space_id,
                    body: args.body.clone(),
                    owner: owner_str,
                    status: status_str.clone(),
                    goal,
                    pid,
                    hard: args.hard.unwrap_or(false),
                    size: args.size.map(|s| Size::from(s).as_str().to_owned()),
                    due,
                    today: args.today.unwrap_or(false),
                    parent_thread_id: parent_row.as_ref().map(|p| p.room_id),
                    area,
                    kind: is_finding.then(|| "finding".to_owned()),
                    origin_room: Some(parent_room.get()),
                    assignee_kind: if assign_human {
                        "human".to_owned()
                    } else {
                        "agent".to_owned()
                    },
                    assignee_agent_id,
                    work_status: Some(work_status.to_owned()),
                    child_required: !is_finding,
                    work_kind: work_kind.to_owned(),
                    created: now_ms,
                    updated: now_ms,
                    ..NewThreadWork::default()
                })
                .await?;

            let followup = ThreadWorkPatch {
                action: has_action.then(|| args.action.as_deref().map(|a| a.trim().to_owned())),
                decide_by: decide_by.map(Some),
                last_ask: has_action.then_some(Some(now_ms)),
                progress: progress.map(Some),
                total: total.map(Some),
                count_unit: args.unit.map(Some),
                tracked: tracked.then_some(true),
                ultra: args.ultra.filter(|u| *u),
                model: args.model.map(|m| m.filter(|s| !s.trim().is_empty())),
                landed: args
                    .landed
                    .map(|l| Some(Landed::from(l).as_str().to_owned())),
                fixed_by_thread_id: fixed_by_thread_id.map(Some),
                requested_by: args.requested_by.map(Some),
                updated: Some(now_ms),
                ..ThreadWorkPatch::default()
            };
            let task = store
                .update_thread_work(created.room_id, &followup)
                .await?
                .unwrap_or(created);

            if let Some(files) = args.files.as_deref() {
                attach_files(
                    &store,
                    task.room_id,
                    task.task_id,
                    files,
                    None,
                    None,
                    now_ms,
                )
                .await?;
            }
            if let Some(replies) = args.x_replies.as_deref()
                && !replies.is_empty()
            {
                let payload = serde_json::to_string(replies).ok();
                store
                    .add_artifact(&NewArtifact {
                        thread_id: task.room_id,
                        issue: task.task_id,
                        reference: format!("x_replies:{}", task.task_id),
                        kind: "x_replies".to_owned(),
                        caption: Some(format!("{} suggested reply(s)", replies.len())),
                        at: now_ms,
                        data: payload,
                        round: None,
                        round_label: None,
                        position: 0,
                    })
                    .await?;
            }

            store
                .append_event(&NewWorkEvent {
                    thread_id: task.room_id,
                    kind: "created".to_owned(),
                    from_status: None,
                    to_status: Some(status_str),
                    actor_kind: if ctx.actor_agent_id.is_some() {
                        "agent".to_owned()
                    } else {
                        "human".to_owned()
                    },
                    actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
                    reason: None,
                    evidence_id: None,
                    payload_json: json!({ "taskId": task.task_id }).to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            self.ctx.emit(
                "tasks.created",
                json!({
                    "roomId": task.room_id,
                    "taskId": task.task_id,
                    "title": task.title,
                }),
            );

            let place = match task.area {
                Some(aid) => format!(
                    " In area {aid}{}.",
                    parent_row
                        .as_ref()
                        .map_or_default(|p| format!(", under {}", task_key(p.task_id)))
                ),
                None => String::new(),
            };
            Ok(PluginToolOutput::text(format!(
                "{} created.{place}",
                task_key(task.task_id)
            )))
        })
    }
}

/// Thread link entry accepted by `task_update`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema)]
struct LinkThread {
    /// Machine running the thread.
    machine: String,
    /// Thread identifier.
    thread: String,
}

/// Arguments for `task_update`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskUpdateArgs {
    /// Task number.
    #[garde(range(min = 1))]
    id: i64,
    /// Updated status.
    #[garde(skip)]
    status: Option<StatusArg>,
    /// Updated title.
    #[garde(length(min = 1, max = 500))]
    title: Option<String>,
    /// Updated brief body.
    #[garde(skip)]
    body: Option<String>,
    /// Updated owner.
    #[garde(skip)]
    owner: Option<OwnerArg>,
    /// Updated project id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    project_id: Option<Option<i64>>,
    /// Move to Space id.
    #[garde(skip)]
    space_id: Option<i64>,
    /// Updated Channel room id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    channel_id: Option<Option<i64>>,
    /// Updated due date (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    deadline: Option<Option<String>>,
    /// Hard deadline flag.
    #[garde(skip)]
    hard: Option<bool>,
    /// Updated size (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    size: Option<Option<SizeArg>>,
    /// Updated goal id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    goal: Option<Option<i64>>,
    /// Pin to Today.
    #[garde(skip)]
    today: Option<bool>,
    /// Parked-until date (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    parked_until: Option<Option<String>>,
    /// Parent task id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    parent_id: Option<Option<i64>>,
    /// Area id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    area_id: Option<Option<i64>>,
    /// Finding landed state.
    #[garde(skip)]
    landed: Option<LandedArg>,
    /// Fixing task id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    fixed_by: Option<Option<i64>>,
    /// Tracked outside a worker.
    #[garde(skip)]
    tracked: Option<bool>,
    /// Progress numerator.
    #[garde(range(min = 0))]
    progress: Option<i64>,
    /// Progress denominator.
    #[garde(range(min = 1))]
    total: Option<i64>,
    /// Progress unit label.
    #[garde(length(max = 40))]
    unit: Option<String>,
    /// Plain-text `ETA` (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    eta: Option<Option<String>>,
    /// Action waiting on the user (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    action: Option<Option<String>>,
    /// Decide-by date (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    decide_by: Option<Option<String>>,
    /// Threads to link.
    #[garde(skip)]
    link_threads: Option<Vec<LinkThread>>,
    /// Tickets to link.
    #[garde(skip)]
    link_tickets: Option<Vec<String>>,
    /// Chats to link.
    #[garde(skip)]
    link_chats: Option<Vec<String>>,
    /// References to unlink.
    #[garde(skip)]
    unlink: Option<Vec<String>>,
    /// Files or https links to attach.
    #[garde(skip)]
    files: Option<Vec<String>>,
    /// Optional X reply drafts.
    #[garde(skip)]
    x_replies: Option<Vec<Value>>,
    /// Runner binding (`unit:<name>` or `watch:<id>`, null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    runner: Option<Option<String>>,
    /// Ultra mode flag.
    #[garde(skip)]
    ultra: Option<bool>,
    /// Preferred model override (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    model: Option<Option<String>>,
}

/// Updates fields, links, and status on an existing task.
#[derive(Clone, Debug)]
struct TaskUpdate {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskUpdate {
    type Args = TaskUpdateArgs;

    fn name(&self) -> &'static str {
        "task_update"
    }

    fn description(&self) -> &'static str {
        "Legacy alias for thread_update. Change a task: status (done evaluates DoD checks), \
         title, body, owner, space_id, channel_id, project_id, deadline, hard, size, today, \
         parked_until, link_threads, link_tickets, link_chats, unlink, action, decide_by, \
         parent_id, area_id, landed, fixed_by, progress/total/unit, eta, runner, ultra, model."
    }

    #[expect(
        clippy::too_many_lines,
        reason = "applies full partial patch, links, attachments, and DoD-gated completion"
    )]
    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let Some(existing) = store.get_by_task_id(args.id).await? else {
                return Err(PluginError::ToolRefused(format!(
                    "No task {}.",
                    task_key(args.id)
                )));
            };

            if let Some(Some(runner)) = &args.runner
                && !valid_runner(runner)
            {
                return Err(PluginError::ToolRefused(
                    "runner is \"unit:<systemd user unit>\" or \"watch:<id>\"".to_owned(),
                ));
            }

            let due = args
                .deadline
                .as_ref()
                .map(|opt| validate_date_opt(opt.as_deref()))
                .transpose()?;
            let decide_by = args
                .decide_by
                .as_ref()
                .map(|opt| validate_date_opt(opt.as_deref()))
                .transpose()?;
            let progress = to_opt_i32(args.progress, "progress")?;
            let total = to_opt_i32(args.total, "total")?;

            let parent_thread_id = match args.parent_id {
                Some(Some(pid)) if pid > 0 => {
                    let Some(parent) = store.get_by_task_id(pid).await? else {
                        return Err(PluginError::ToolRefused(format!(
                            "No parent task {}.",
                            task_key(pid)
                        )));
                    };
                    Some(Some(parent.room_id))
                }
                Some(_) => Some(None),
                None => None,
            };

            let fixed_by_thread_id = match args.fixed_by {
                Some(Some(fid)) if fid > 0 => {
                    let found = store.get_by_task_id(fid).await?.map(|r| r.room_id);
                    Some(found)
                }
                Some(_) => Some(None),
                None => None,
            };

            let now_ms = self.ctx.now_ms();
            let wants_done = args.status == Some(StatusArg::Done);

            let normalized_action = args.action.as_ref().map(|opt| {
                opt.as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToOwned::to_owned)
            });

            if args.status == Some(StatusArg::Waiting) {
                let effective_action = match &normalized_action {
                    Some(next) => next.as_deref(),
                    None => existing.action.as_deref(),
                };
                if effective_action.is_none_or(|a| a.trim().is_empty()) {
                    return Err(PluginError::ToolRefused(
                        "waiting requires an action (what the user should do)".to_owned(),
                    ));
                }
            }

            let mut next_status = if wants_done {
                None
            } else {
                args.status.map(|s| Status::from(s).as_str().to_owned())
            };
            let mut last_ask = None;
            if let Some(Some(_)) = &normalized_action {
                if next_status.is_none() && !wants_done {
                    next_status = Some("waiting".to_owned());
                }
                last_ask = Some(Some(now_ms));
            } else if matches!(&normalized_action, Some(None))
                && next_status.is_none()
                && !wants_done
                && existing.status == "waiting"
            {
                next_status = Some("working".to_owned());
            }

            let effective_progress = progress.or(existing.progress);
            let effective_total = total.or(existing.total);
            let auto_done = !wants_done
                && next_status.is_none()
                && matches!((effective_progress, effective_total), (Some(p), Some(t)) if t > 0 && p >= t);

            let work_status = next_status.as_deref().map(|st| match st {
                "working" | "waiting" => Some("working".to_owned()),
                "canceled" => Some("canceled".to_owned()),
                _ => Some("todo".to_owned()),
            });

            let patch = ThreadWorkPatch {
                title: args.title.map(|t| t.trim().to_owned()),
                space_id: args.space_id.and_then(whole),
                body: args.body.map(Some),
                owner: args.owner.map(|o| Owner::from(o).as_str().to_owned()),
                status: next_status,
                goal: args.goal.map(|g| g.and_then(whole)),
                pid: args.project_id.map(|p| p.and_then(whole)),
                hard: args.hard,
                size: args
                    .size
                    .map(|s| s.map(|v| Size::from(v).as_str().to_owned())),
                due,
                today: args.today,
                parked_until: args.parked_until,
                decide_by,
                last_ask,
                action: normalized_action,
                updated: Some(now_ms),
                parent_thread_id,
                progress: progress.map(Some),
                total: total.map(Some),
                count_unit: args.unit.map(Some),
                tracked: args.tracked,
                eta: args.eta,
                ultra: args.ultra,
                model: args.model.map(|m| m.filter(|s| !s.trim().is_empty())),
                area: args.area_id.map(|a| a.and_then(whole)),
                landed: args
                    .landed
                    .map(|l| Some(Landed::from(l).as_str().to_owned())),
                fixed_by_thread_id,
                runner: args.runner,
                origin_room: args.channel_id.map(|c| c.and_then(whole)),
                work_status,
                ..ThreadWorkPatch::default()
            };

            let updated = store
                .update_thread_work(existing.room_id, &patch)
                .await?
                .unwrap_or(existing);

            apply_update_links(
                &store,
                updated.room_id,
                updated.task_id,
                args.link_threads.as_deref(),
                args.link_tickets.as_deref(),
                args.link_chats.as_deref(),
                args.unlink.as_deref(),
            )
            .await?;

            if let Some(files) = args.files.as_deref() {
                attach_files(
                    &store,
                    updated.room_id,
                    updated.task_id,
                    files,
                    None,
                    None,
                    now_ms,
                )
                .await?;
            }
            if let Some(replies) = args.x_replies.as_deref()
                && !replies.is_empty()
            {
                let payload = serde_json::to_string(replies).ok();
                store
                    .add_artifact(&NewArtifact {
                        thread_id: updated.room_id,
                        issue: updated.task_id,
                        reference: format!("x_replies:{}", updated.task_id),
                        kind: "x_replies".to_owned(),
                        caption: Some(format!("{} suggested reply(s)", replies.len())),
                        at: now_ms,
                        data: payload,
                        round: None,
                        round_label: None,
                        position: 0,
                    })
                    .await?;
            }

            if wants_done || auto_done {
                let summary = updated
                    .last_note
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "Completed.".to_owned());
                return complete_task_with_dod(
                    &store,
                    &self.ctx,
                    ctx,
                    &updated,
                    &summary,
                    false,
                    format!("{}: done.", task_key(updated.task_id)),
                )
                .await;
            }

            self.ctx.emit(
                "tasks.updated",
                json!({
                    "roomId": updated.room_id,
                    "taskId": updated.task_id,
                    "status": updated.status,
                }),
            );

            let action = updated
                .action
                .as_deref()
                .map_or_default(|a| format!(" (the user: {a})"));
            let count = match (updated.progress, updated.total) {
                (Some(p), Some(t)) if t != 0 => format!(
                    " ({p}/{t} {})",
                    updated.count_unit.as_deref().unwrap_or_default()
                )
                .trim_end()
                .to_owned(),
                _ => String::new(),
            };
            Ok(PluginToolOutput::text(format!(
                "{}: {}{action}{count}.",
                task_key(updated.task_id),
                updated.status
            )))
        })
    }
}

async fn apply_update_links(
    store: &TasksStore,
    room_id: i64,
    task_id: i64,
    threads: Option<&[LinkThread]>,
    tickets: Option<&[String]>,
    chats: Option<&[String]>,
    unlink: Option<&[String]>,
) -> Result<(), PluginError> {
    for link in threads.into_iter().flatten() {
        store
            .upsert_link(&TaskLinkRow {
                thread_id: room_id,
                issue: Some(task_id),
                kind: "thread".to_owned(),
                reference: link.thread.clone(),
                machine: Some(link.machine.clone()),
            })
            .await?;
    }
    for ticket in tickets.into_iter().flatten() {
        store
            .upsert_link(&TaskLinkRow {
                thread_id: room_id,
                issue: Some(task_id),
                kind: "ticket".to_owned(),
                reference: ticket.clone(),
                machine: None,
            })
            .await?;
    }
    for chat in chats.into_iter().flatten() {
        store
            .upsert_link(&TaskLinkRow {
                thread_id: room_id,
                issue: Some(task_id),
                kind: "chat".to_owned(),
                reference: chat.clone(),
                machine: None,
            })
            .await?;
    }
    if let Some(to_remove) = unlink
        && !to_remove.is_empty()
    {
        let existing_links = store.list_links_for_room(room_id).await?;
        for reference in to_remove {
            for link in existing_links.iter().filter(|l| l.reference == *reference) {
                store
                    .delete_link(room_id, &link.kind, &link.reference)
                    .await?;
            }
        }
    }
    Ok(())
}

/// One subtask item to keep in sync via `task_progress`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct ProgressArg {
    /// Subtask id.
    #[garde(skip)]
    id: Option<i64>,
    /// Subtask title (creates a new subtask if missing).
    #[garde(length(max = 500))]
    title: Option<String>,
    /// Updated status.
    #[garde(skip)]
    status: Option<StatusArg>,
    /// Progress numerator.
    #[garde(range(min = 0))]
    progress: Option<i64>,
    /// Progress denominator.
    #[garde(range(min = 1))]
    total: Option<i64>,
    /// Progress unit label.
    #[garde(length(max = 40))]
    unit: Option<String>,
}

/// Arguments for `task_progress`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskProgressArgs {
    /// Parent task number.
    #[garde(range(min = 1))]
    parent_id: i64,
    /// Subtasks to create or update.
    #[garde(length(min = 1, max = 100), dive)]
    items: Vec<ProgressArg>,
}

/// Keeps multiple subtasks under one parent task in sync and returns a rollup.
#[derive(Clone, Debug)]
struct TaskProgress {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskProgress {
    type Args = TaskProgressArgs;

    fn name(&self) -> &'static str {
        "task_progress"
    }

    fn description(&self) -> &'static str {
        "Keep many subtasks of one parent in sync at once. items: each found by id, or by title \
         under the parent (made as a new subtask if missing). status, progress, total, unit as on \
         task_update; progress reaching total finishes it. A parent is done when all its subtasks \
         are. Returns the parent's rollup."
    }

    #[expect(
        clippy::too_many_lines,
        reason = "reconciles existing and new subtasks and computes parent completion rollup"
    )]
    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let Some(parent) = store.get_by_task_id(args.parent_id).await? else {
                return Err(PluginError::ToolRefused(format!(
                    "No parent task {}.",
                    task_key(args.parent_id)
                )));
            };
            let now_ms = self.ctx.now_ms();
            let all_rows = store
                .list_thread_work(&ThreadWorkFilter {
                    include_done: true,
                    ..ThreadWorkFilter::default()
                })
                .await?;
            let mut children: Vec<ThreadWorkRow> = all_rows
                .into_iter()
                .filter(|r| r.parent_thread_id == Some(parent.room_id))
                .collect();

            for item in args.items {
                let progress = to_opt_i32(item.progress, "progress")?;
                let total = to_opt_i32(item.total, "total")?;
                let matched_idx = item
                    .id
                    .and_then(whole)
                    .and_then(|id| children.iter().position(|c| c.task_id == id))
                    .or_else(|| {
                        let title = item.title.as_deref()?.trim().to_ascii_lowercase();
                        children
                            .iter()
                            .position(|c| c.title.to_ascii_lowercase() == title)
                    });

                if let Some(idx) = matched_idx {
                    let current = &children[idx];
                    let eff_progress = progress.or(current.progress);
                    let eff_total = total.or(current.total);
                    let mut next_status = item.status.map(|s| Status::from(s).as_str().to_owned());
                    if next_status.is_none()
                        && matches!((eff_progress, eff_total), (Some(p), Some(t)) if t > 0 && p >= t)
                    {
                        next_status = Some("done".to_owned());
                    }
                    let done_at = (next_status.as_deref() == Some("done")).then_some(Some(now_ms));
                    let patch = ThreadWorkPatch {
                        status: next_status.clone(),
                        work_status: next_status.map(Some),
                        progress: progress.map(Some),
                        total: total.map(Some),
                        count_unit: item.unit.map(Some),
                        done_at,
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    };
                    if let Some(updated) = store.update_thread_work(current.room_id, &patch).await?
                    {
                        children[idx] = updated;
                    }
                } else {
                    let title = item
                        .title
                        .as_deref()
                        .map(str::trim)
                        .filter(|t| !t.is_empty())
                        .ok_or_else(|| {
                            PluginError::ToolRefused(
                                "progress item needs an existing id or a title".to_owned(),
                            )
                        })?
                        .to_owned();
                    let mut status = item.status.map_or_else(
                        || "todo".to_owned(),
                        |s| Status::from(s).as_str().to_owned(),
                    );
                    if matches!((progress, total), (Some(p), Some(t)) if t > 0 && p >= t) {
                        "done".clone_into(&mut status);
                    }
                    let sub_task_id = store.next_task_id().await?;
                    let sub_room_id = allocate_room_id(
                        &store,
                        &self.ctx,
                        ctx.room,
                        &title,
                        parent.assignee_agent_id.clone(),
                        parent.owner == "owner",
                        sub_task_id,
                    )
                    .await?;
                    let created = store
                        .create_thread_work(&NewThreadWork {
                            room_id: sub_room_id,
                            task_id: Some(sub_task_id),
                            title,
                            space_id: parent.space_id,
                            owner: parent.owner.clone(),
                            status: status.clone(),
                            goal: parent.goal,
                            pid: parent.pid,
                            parent_thread_id: Some(parent.room_id),
                            area: parent.area,
                            origin_room: parent.origin_room,
                            assignee_kind: parent.assignee_kind.clone(),
                            assignee_agent_id: parent.assignee_agent_id.clone(),
                            work_status: Some(status.clone()),
                            work_kind: "subtask".to_owned(),
                            created: now_ms,
                            updated: now_ms,
                            ..NewThreadWork::default()
                        })
                        .await?;
                    let patched = store
                        .update_thread_work(
                            created.room_id,
                            &ThreadWorkPatch {
                                progress: progress.map(Some),
                                total: total.map(Some),
                                count_unit: item.unit.map(Some),
                                done_at: (status == "done").then_some(Some(now_ms)),
                                updated: Some(now_ms),
                                ..ThreadWorkPatch::default()
                            },
                        )
                        .await?
                        .unwrap_or(created);
                    children.push(patched);
                }
            }

            let done_count = children.iter().filter(|c| c.status == "done").count();
            let all_done = !children.is_empty() && done_count == children.len();
            let parent_status = if all_done && parent.status != "done" {
                store
                    .update_thread_work(
                        parent.room_id,
                        &ThreadWorkPatch {
                            status: Some("done".to_owned()),
                            work_status: Some(Some("done".to_owned())),
                            done_at: Some(Some(now_ms)),
                            updated: Some(now_ms),
                            ..ThreadWorkPatch::default()
                        },
                    )
                    .await?;
                "done"
            } else {
                parent.status.as_str()
            };

            self.ctx.emit(
                "tasks.progress",
                json!({
                    "parentTaskId": parent.task_id,
                    "done": done_count,
                    "total": children.len(),
                }),
            );

            let items_json: Vec<Value> = children
                .iter()
                .map(|c| {
                    json!({
                        "id": c.task_id,
                        "key": task_key(c.task_id),
                        "title": c.title,
                        "status": c.status,
                        "progress": c.progress,
                        "total": c.total,
                        "unit": c.count_unit,
                    })
                })
                .collect();
            PluginToolOutput::json(&json!({
                "parentId": parent.task_id,
                "parentKey": task_key(parent.task_id),
                "status": parent_status,
                "done": done_count,
                "total": children.len(),
                "items": items_json,
            }))
        })
    }
}

/// Where a note appears.
#[derive(Clone, Copy, Debug, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum NoteKindArg {
    /// Progress line kept in the activity log.
    Trace,
    /// Short update shown in the task's conversation.
    Checkpoint,
}

/// Arguments for unified `task_note` (Room + Runner).
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskNoteArgs {
    /// Task number (Room callers).
    #[garde(skip)]
    id: Option<i64>,
    /// Task number or key (`T-12`); omitted on Runner/Worker to target own task.
    #[garde(skip)]
    task: Option<TaskArg>,
    /// What you did or found.
    #[garde(length(min = 1, max = 20_000))]
    text: String,
    /// Files or https links produced.
    #[garde(skip)]
    files: Option<Vec<String>>,
    /// `trace` (default) or `checkpoint`.
    #[garde(skip)]
    kind: Option<NoteKindArg>,
    /// Optional round label for media artifacts.
    #[garde(length(max = 120))]
    round_label: Option<String>,
    /// Optional per-file captions in the same order as `files`.
    #[garde(inner(length(max = 300)))]
    captions: Option<Vec<String>>,
}

/// Appends a note and optional files to a task's history.
#[derive(Clone, Debug)]
struct TaskNote {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskNote {
    type Args = TaskNoteArgs;

    fn name(&self) -> &'static str {
        "task_note"
    }

    fn description(&self) -> &'static str {
        "Legacy alias for thread_reply. Add a line to a task's history (what you did or found). \
         kind checkpoint shows in the conversation; files attaches outputs with optional \
         round_label and captions. Runner sessions may omit id/task to target their own task."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = resolve_task_row(&store, ctx, args.id, args.task.as_ref(), true).await?;
            let now_ms = self.ctx.now_ms();
            let text = args.text.trim().to_owned();
            let note_kind = match args.kind {
                Some(NoteKindArg::Checkpoint) => "checkpoint",
                Some(NoteKindArg::Trace) | None => "trace",
            };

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
                    kind: note_kind.to_owned(),
                    from_status: None,
                    to_status: None,
                    actor_kind: if ctx.runner
                        || ctx.worker.is_some()
                        || ctx.actor_agent_id.is_some()
                    {
                        "agent".to_owned()
                    } else {
                        "human".to_owned()
                    },
                    actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
                    reason: Some(text),
                    evidence_id: None,
                    payload_json: json!({
                        "taskId": row.task_id,
                        "kind": note_kind,
                    })
                    .to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            if let Some(files) = args.files.as_deref() {
                attach_files(
                    &store,
                    row.room_id,
                    row.task_id,
                    files,
                    args.captions.as_deref(),
                    args.round_label.as_deref(),
                    now_ms,
                )
                .await?;
            }

            self.ctx.emit(
                "tasks.noted",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                    "kind": note_kind,
                }),
            );

            if ctx.runner {
                Ok(PluginToolOutput::text(format!(
                    "Noted on {}.",
                    task_key(row.task_id)
                )))
            } else {
                Ok(PluginToolOutput::text("Noted."))
            }
        })
    }
}

/// Option card inside `task_ask`.
#[derive(Clone, Debug, Serialize, Deserialize, utoipa::ToSchema)]
struct OptionCard {
    /// Button label sent back as the answer.
    label: String,
    /// Card title.
    #[serde(default)]
    title: Option<String>,
    /// Short summary.
    #[serde(default)]
    summary: Option<String>,
    /// Structured comparison fields.
    #[serde(default)]
    #[schema(value_type = Option<Object>)]
    fields: Option<Map<String, Value>>,
    /// Short badge text.
    #[serde(default)]
    badge: Option<String>,
    /// Whether recommended.
    #[serde(default)]
    pick: Option<bool>,
    /// Rationale for the pick.
    #[serde(default)]
    why: Option<String>,
    /// What happens when picked.
    #[serde(default)]
    then: Option<String>,
    /// Longer details.
    #[serde(default)]
    more: Option<String>,
    /// Attached media files.
    #[serde(default)]
    files: Option<Vec<String>>,
}

/// An ask option: plain string or comparison card.
#[derive(Clone, Debug, Serialize, Deserialize, utoipa::ToSchema)]
#[serde(untagged)]
enum AskOption {
    /// Plain answer string.
    Plain(String),
    /// Structured comparison card.
    Card(Box<OptionCard>),
}

/// Ask decision kind.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum AskKindArg {
    /// Yes/no approval.
    Approve,
    /// Choice between options.
    Choose,
    /// Action only the user can perform.
    Do,
}

/// Arguments for unified `task_ask` (Room + Runner).
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskAskArgs {
    /// Task number (Room callers).
    #[garde(skip)]
    id: Option<i64>,
    /// Task number or key (`T-12`); omitted on Runner/Worker to target own task.
    #[garde(skip)]
    task: Option<TaskArg>,
    /// Short headline of what the user should do.
    #[garde(length(min = 1, max = 300))]
    action: String,
    /// Question and advice.
    #[garde(length(min = 1))]
    question: String,
    /// 1-6 answer options (plain strings or cards).
    #[garde(length(min = 1, max = 6))]
    options: Vec<AskOption>,
    /// Why now, one line.
    #[garde(length(max = 400))]
    context: Option<String>,
    /// Ask kind (`approve`, `choose`, `do`).
    #[garde(skip)]
    kind: Option<AskKindArg>,
    /// 2-4 concise decision bullets.
    #[garde(length(max = 4), inner(length(max = 160)))]
    brief: Option<Vec<String>>,
    /// Per-option consequence lines.
    #[garde(inner(length(max = 140)))]
    notes: Option<Vec<String>>,
    /// Index of the recommended option.
    #[garde(skip)]
    recommend: Option<usize>,
    /// Backing files or links.
    #[garde(skip)]
    files: Option<Vec<String>>,
    /// Re-checking an existing ask.
    #[garde(skip)]
    same: Option<bool>,
    /// Decide-by date (`YYYY-MM-DD`).
    #[garde(skip)]
    decide_by: Option<String>,
    /// Draft message text.
    #[garde(skip)]
    draft: Option<String>,
    /// Destination chat id for the draft.
    #[garde(skip)]
    chat: Option<String>,
    /// Runner override explanation when prior words did not cover the ask.
    #[garde(length(max = 300))]
    not_covered: Option<String>,
}

/// Puts a structured decision card on a task and marks it `waiting`.
#[derive(Clone, Debug)]
struct TaskAsk {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskAsk {
    type Args = TaskAskArgs;

    fn name(&self) -> &'static str {
        "task_ask"
    }

    fn description(&self) -> &'static str {
        "Legacy alias for thread_ask. Put the one decision a task needs in front of the user: \
         action (headline), context, question, and options (plain strings or comparison cards), \
         plus optional kind, brief, notes, recommend, files, draft, chat, decide_by. Marks the \
         task waiting under Needs you. Runner sessions may omit id/task to target their own task."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = resolve_task_row(&store, ctx, args.id, args.task.as_ref(), true).await?;
            let now_ms = self.ctx.now_ms();
            let decide_by = validate_date_opt(args.decide_by.as_deref())?;
            let action = args.action.trim().to_owned();
            if action.is_empty() {
                return Err(PluginError::ToolRefused(
                    "task_ask requires a non-empty action".to_owned(),
                ));
            }

            let files_to_attach = collect_ask_files(&args);
            if !files_to_attach.is_empty() {
                attach_files(
                    &store,
                    row.room_id,
                    row.task_id,
                    &files_to_attach,
                    None,
                    None,
                    now_ms,
                )
                .await?;
            }

            let card_json = serialize_ask_card(&action, &args, decide_by.as_deref())?;

            store
                .set_ask(row.room_id, &action, decide_by.as_deref(), now_ms, now_ms)
                .await?;
            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        decision: Some(Some(card_json)),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            store
                .append_event(&NewWorkEvent {
                    thread_id: row.room_id,
                    kind: "ask_raised".to_owned(),
                    from_status: Some(row.status),
                    to_status: Some("waiting".to_owned()),
                    actor_kind: if ctx.runner
                        || ctx.worker.is_some()
                        || ctx.actor_agent_id.is_some()
                    {
                        "agent".to_owned()
                    } else {
                        "human".to_owned()
                    },
                    actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
                    reason: Some(action.clone()),
                    evidence_id: None,
                    payload_json: json!({
                        "taskId": row.task_id,
                        "decideBy": decide_by,
                    })
                    .to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            self.ctx.emit(
                "tasks.asked",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                    "action": action,
                }),
            );

            if ctx.runner {
                Ok(PluginToolOutput::text(
                    "Asked. Stop now; you'll be resumed with their answer.",
                ))
            } else {
                let by = decide_by
                    .as_deref()
                    .map_or_default(|d| format!(" (decide by {d})"));
                Ok(PluginToolOutput::text(format!(
                    "Waiting on the user: {action}{by}."
                )))
            }
        })
    }
}

fn collect_ask_files(args: &TaskAskArgs) -> Vec<String> {
    let mut files = Vec::new();
    for opt in &args.options {
        if let AskOption::Card(card) = opt
            && let Some(card_files) = &card.files
        {
            files.extend(card_files.iter().cloned());
        }
    }
    if let Some(top_files) = &args.files {
        files.extend(top_files.iter().cloned());
    }
    files
}

fn serialize_ask_card(
    action: &str,
    args: &TaskAskArgs,
    decide_by: Option<&str>,
) -> Result<String, PluginError> {
    serde_json::to_string(&json!({
        "action": action,
        "question": args.question,
        "options": args.options,
        "context": args.context,
        "kind": args.kind,
        "brief": args.brief,
        "notes": args.notes,
        "recommend": args.recommend,
        "same": args.same.unwrap_or(false),
        "decideBy": decide_by,
        "draft": args.draft,
        "chat": args.chat,
        "notCovered": args.not_covered,
    }))
    .map_err(|err| PluginError::ToolFailed(format!("serialize ask card: {err}")))
}

/// One finding item for `task_findings`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct FindingArg {
    /// Existing finding task id.
    #[garde(skip)]
    id: Option<i64>,
    /// Finding title.
    #[garde(length(max = 500))]
    title: Option<String>,
    /// Details of what and where.
    #[garde(skip)]
    body: Option<String>,
    /// Landed state.
    #[garde(skip)]
    landed: Option<LandedArg>,
    /// Fixing task id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    fixed_by: Option<Option<i64>>,
    /// Existing finding id duplicated by this finding (marks superseded).
    #[garde(skip)]
    duplicate_of: Option<i64>,
}

/// Arguments for `task_findings`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskFindingsArgs {
    /// Scan or review task id.
    #[garde(range(min = 1))]
    scan_id: i64,
    /// Findings to file or update.
    #[garde(length(min = 1, max = 100), dive)]
    items: Vec<FindingArg>,
}

/// Files or updates findings under a scan/review task.
#[derive(Clone, Debug)]
struct TaskFindings {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskFindings {
    type Args = TaskFindingsArgs;

    fn name(&self) -> &'static str {
        "task_findings"
    }

    fn description(&self) -> &'static str {
        "File a scan's or review's findings as items under it, or update them: each its own task \
         (kind finding) with landed (landed, partly, not_landed, superseded, unchecked) and \
         fixed_by. Found by id or title under that scan so filing again updates."
    }

    #[expect(
        clippy::too_many_lines,
        reason = "upserts scan findings with duplicate suppression and open finding rollup"
    )]
    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let Some(scan) = store.get_by_task_id(args.scan_id).await? else {
                return Err(PluginError::ToolRefused(format!(
                    "No scan task {}.",
                    task_key(args.scan_id)
                )));
            };
            let now_ms = self.ctx.now_ms();
            let all_rows = store
                .list_thread_work(&ThreadWorkFilter {
                    include_done: true,
                    ..ThreadWorkFilter::default()
                })
                .await?;
            let mut findings: Vec<ThreadWorkRow> = all_rows
                .into_iter()
                .filter(|r| {
                    r.parent_thread_id == Some(scan.room_id)
                        && (r.work_kind == "finding" || r.kind.as_deref() == Some("finding"))
                })
                .collect();

            let mut changes = Vec::new();
            for item in args.items {
                let matched_idx = item
                    .id
                    .and_then(whole)
                    .and_then(|id| findings.iter().position(|f| f.task_id == id))
                    .or_else(|| {
                        let title = item.title.as_deref()?.trim().to_ascii_lowercase();
                        findings
                            .iter()
                            .position(|f| f.title.to_ascii_lowercase() == title)
                    });

                let landed_str = if item.duplicate_of.and_then(whole).is_some() {
                    Some("superseded".to_owned())
                } else {
                    item.landed.map(|l| Landed::from(l).as_str().to_owned())
                };
                let fixed_by_room = match item.fixed_by {
                    Some(Some(fid)) if fid > 0 => {
                        Some(store.get_by_task_id(fid).await?.map(|r| r.room_id))
                    }
                    Some(_) => Some(None),
                    None => None,
                };

                if let Some(idx) = matched_idx {
                    let current = &findings[idx];
                    let closed = matches!(landed_str.as_deref(), Some("landed" | "superseded"));
                    let patch = ThreadWorkPatch {
                        body: item.body.map(Some),
                        landed: landed_str.clone().map(Some),
                        fixed_by_thread_id: fixed_by_room,
                        status: closed.then(|| "done".to_owned()),
                        work_status: closed.then(|| Some("done".to_owned())),
                        done_at: closed.then_some(Some(now_ms)),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    };
                    if let Some(updated) = store.update_thread_work(current.room_id, &patch).await?
                    {
                        changes.push(format!("updated {}", task_key(updated.task_id)));
                        findings[idx] = updated;
                    }
                } else {
                    let title = item
                        .title
                        .as_deref()
                        .map(str::trim)
                        .filter(|t| !t.is_empty())
                        .ok_or_else(|| {
                            PluginError::ToolRefused(
                                "new finding requires a non-empty title".to_owned(),
                            )
                        })?
                        .to_owned();
                    let effective_landed = landed_str.unwrap_or_else(|| "unchecked".to_owned());
                    let closed = matches!(effective_landed.as_str(), "landed" | "superseded");
                    let status = if closed { "done" } else { "todo" };
                    let fid = store.next_task_id().await?;
                    let room_id = allocate_room_id(
                        &store,
                        &self.ctx,
                        ctx.room,
                        &title,
                        scan.assignee_agent_id.clone(),
                        false,
                        fid,
                    )
                    .await?;
                    let created = store
                        .create_thread_work(&NewThreadWork {
                            room_id,
                            task_id: Some(fid),
                            title,
                            space_id: scan.space_id,
                            body: item.body,
                            owner: scan.owner.clone(),
                            status: status.to_owned(),
                            goal: scan.goal,
                            pid: scan.pid,
                            parent_thread_id: Some(scan.room_id),
                            area: scan.area,
                            kind: Some("finding".to_owned()),
                            origin_room: scan.origin_room,
                            assignee_kind: scan.assignee_kind.clone(),
                            assignee_agent_id: scan.assignee_agent_id.clone(),
                            work_status: Some(status.to_owned()),
                            child_required: false,
                            work_kind: "finding".to_owned(),
                            created: now_ms,
                            updated: now_ms,
                            ..NewThreadWork::default()
                        })
                        .await?;
                    let patched = store
                        .update_thread_work(
                            created.room_id,
                            &ThreadWorkPatch {
                                landed: Some(Some(effective_landed)),
                                fixed_by_thread_id: fixed_by_room,
                                done_at: closed.then_some(Some(now_ms)),
                                updated: Some(now_ms),
                                ..ThreadWorkPatch::default()
                            },
                        )
                        .await?
                        .unwrap_or(created);
                    changes.push(format!("filed {}", task_key(patched.task_id)));
                    findings.push(patched);
                }
            }

            let open = findings
                .iter()
                .filter(|f| !matches!(f.landed.as_deref(), Some("landed" | "superseded")))
                .count();
            self.ctx.emit(
                "tasks.findings_updated",
                json!({
                    "scanTaskId": scan.task_id,
                    "total": findings.len(),
                    "open": open,
                }),
            );

            let summary = if changes.is_empty() {
                "Nothing changed".to_owned()
            } else {
                changes.join("; ")
            };
            Ok(PluginToolOutput::text(format!(
                "{summary}. {}: {} findings, {open} not landed.",
                task_key(scan.task_id),
                findings.len()
            )))
        })
    }
}

/// Arguments for unified `task_done` (Room + Runner).
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskDoneArgs {
    /// Task number (Room callers).
    #[garde(skip)]
    id: Option<i64>,
    /// Task number or key (`T-12`); omitted on Runner/Worker to target own task.
    #[garde(skip)]
    task: Option<TaskArg>,
    /// Plain summary of the result.
    #[garde(length(min = 1, max = 20_000))]
    summary: String,
    /// Explicit opt-in for 0-check manual close by the assigned lead agent.
    #[serde(default, alias = "manualClose")]
    #[garde(skip)]
    manual_close: bool,
}

/// Finishes a task after evaluating `DoD` checks and required children.
#[derive(Clone, Debug)]
struct TaskDone {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskDone {
    type Args = TaskDoneArgs;

    fn name(&self) -> &'static str {
        "task_done"
    }

    fn description(&self) -> &'static str {
        "Legacy alias for thread_update (status done + summary). Records the summary and \
         evaluates Definition-of-Done checks; demotes to in_review when required checks are \
         unmet. Runner sessions may omit id/task to target their own task."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = resolve_task_row(&store, ctx, args.id, args.task.as_ref(), true).await?;
            let closed_text = if ctx.runner {
                format!("{} is done.", task_key(row.task_id))
            } else {
                "Done.".to_owned()
            };
            complete_task_with_dod(
                &store,
                &self.ctx,
                ctx,
                &row,
                &args.summary,
                args.manual_close,
                closed_text,
            )
            .await
        })
    }
}

/// Single task id argument for `task_work` and `task_stop`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct TaskIdArgs {
    /// Task number.
    #[garde(range(min = 1))]
    id: i64,
}

/// Starts a background worker run on a task via `CoreRunService`.
#[derive(Clone, Debug)]
struct TaskWork {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskWork {
    type Args = TaskIdArgs;

    fn name(&self) -> &'static str {
        "task_work"
    }

    fn description(&self) -> &'static str {
        "Start a worker on one of your tasks now (it needs a body, the brief), instead of waiting \
         for a free slot."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let Some(row) = store.get_by_task_id(args.id).await? else {
                return Err(PluginError::ToolRefused(format!(
                    "No task {}.",
                    task_key(args.id)
                )));
            };
            if matches!(row.status.as_str(), "done" | "canceled" | "cancelled") {
                return Ok(PluginToolOutput::text(
                    "Not started: task is already closed.",
                ));
            }
            if row.tracked {
                return Ok(PluginToolOutput::text(
                    "Not started: task is tracked outside a worker.",
                ));
            }
            let Some(brief) = row.body.as_deref().map(str::trim).filter(|b| !b.is_empty()) else {
                return Ok(PluginToolOutput::text(
                    "Not started: task needs a body (the brief) before starting a worker.",
                ));
            };
            let Some(core_runs) = self.ctx.core_runs() else {
                return Ok(PluginToolOutput::text(
                    "Not started: core run service is not configured.",
                ));
            };

            let req = CoreRunRequest {
                room_id: RoomId::new(row.room_id),
                prompt: brief.to_owned(),
                label: Some(row.title.clone()),
                metadata: Some(json!({ "taskId": row.task_id })),
            };
            let handle = match core_runs.spawn_run(req).await {
                Ok(handle) => handle,
                Err(CoreRunError::Refused(why)) => {
                    return Ok(PluginToolOutput::text(format!("Not started: {why}")));
                }
                Err(err) => return Err(map_core_run_err(&err)),
            };

            let now_ms = self.ctx.now_ms();
            store
                .upsert_worker(&NewWorker {
                    task: row.task_id,
                    run: handle.run_id.clone(),
                    key: "primary".to_owned(),
                    source: Some("task_work".to_owned()),
                    state: "running".to_owned(),
                    started: Some(now_ms),
                    ..NewWorker::default()
                })
                .await?;
            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        status: Some("working".to_owned()),
                        work_status: Some(Some("working".to_owned())),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            self.ctx.emit(
                "tasks.worker_started",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                    "runId": handle.run_id,
                }),
            );
            Ok(PluginToolOutput::text("Worker started."))
        })
    }
}

/// Stops active worker runs on a task (unified Room + Agent).
#[derive(Clone, Debug)]
struct TaskStop {
    ctx: TasksToolsContext,
}

impl PluginTool for TaskStop {
    type Args = TaskIdArgs;

    fn name(&self) -> &'static str {
        "task_stop"
    }

    fn description(&self) -> &'static str {
        "Stop the worker on a task (it goes back to to do)."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            if ctx.actor_agent_id.is_some() {
                return handle_agent_task_stop(&store, &self.ctx, ctx, args.id).await;
            }
            let Some(row) = store.get_by_task_id(args.id).await? else {
                return Err(PluginError::ToolRefused(format!(
                    "No task {}.",
                    task_key(args.id)
                )));
            };
            let now_ms = self.ctx.now_ms();
            stop_workers_for_task(&store, &self.ctx, row.task_id, "stopped", now_ms).await?;

            let next_status = (row.status == "working").then(|| "todo".to_owned());
            let next_work_status =
                (row.work_status.as_deref() == Some("working")).then(|| Some("todo".to_owned()));
            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        status: next_status,
                        work_status: next_work_status,
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            self.ctx.emit(
                "tasks.worker_stopped",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                }),
            );
            Ok(PluginToolOutput::text("Stopped."))
        })
    }
}

/// Lists all projects and areas with live task counts.
#[derive(Clone, Debug)]
struct Projects {
    ctx: TasksToolsContext,
}

impl PluginTool for Projects {
    type Args = NoPluginArgs;

    fn name(&self) -> &'static str {
        "projects"
    }

    fn description(&self) -> &'static str {
        "The user's projects: goal, priority, kind (deliverable or ongoing), deadline, hard, \
         status, open and done counts, and areas (id, name, status, goal, about, open, needsYou, \
         findingsOpen)."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        _args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let projects = store.list_projects(None).await?;
            let areas = store.list_areas(None, None).await?;
            let tasks = store
                .list_thread_work(&ThreadWorkFilter {
                    include_done: true,
                    ..ThreadWorkFilter::default()
                })
                .await?;

            let projects_json: Vec<Value> = projects
                .iter()
                .map(|project| {
                    let project_tasks: Vec<&ThreadWorkRow> =
                        tasks.iter().filter(|t| t.pid == Some(project.id)).collect();
                    let open = project_tasks
                        .iter()
                        .filter(|t| !matches!(t.status.as_str(), "done" | "canceled" | "cancelled"))
                        .count();
                    let done = project_tasks.iter().filter(|t| t.status == "done").count();
                    let needs_you = project_tasks
                        .iter()
                        .filter(|t| t.status == "waiting")
                        .count();
                    let project_areas: Vec<Value> = areas
                        .iter()
                        .filter(|a| a.pid == project.id)
                        .map(|area| {
                            let area_tasks: Vec<&&ThreadWorkRow> = project_tasks
                                .iter()
                                .filter(|t| t.area == Some(area.id))
                                .collect();
                            let area_open = area_tasks
                                .iter()
                                .filter(|t| {
                                    !matches!(t.status.as_str(), "done" | "canceled" | "cancelled")
                                })
                                .count();
                            let area_needs_you =
                                area_tasks.iter().filter(|t| t.status == "waiting").count();
                            let findings_open = area_tasks
                                .iter()
                                .filter(|t| {
                                    (t.work_kind == "finding"
                                        || t.kind.as_deref() == Some("finding"))
                                        && !matches!(
                                            t.landed.as_deref(),
                                            Some("landed" | "superseded")
                                        )
                                })
                                .count();
                            json!({
                                "id": area.id,
                                "projectId": area.pid,
                                "name": area.name,
                                "status": area.status,
                                "goal": area.goal,
                                "about": area.about,
                                "open": area_open,
                                "needsYou": area_needs_you,
                                "findingsOpen": findings_open,
                            })
                        })
                        .collect();

                    json!({
                        "id": project.id,
                        "name": project.name,
                        "goal": project.goal,
                        "priority": project.priority,
                        "kind": project.kind,
                        "deadline": project.deadline,
                        "hard": project.hard,
                        "status": project.status,
                        "pausedUntil": project.paused_until,
                        "open": open,
                        "done": done,
                        "needsYou": needs_you,
                        "areas": project_areas,
                    })
                })
                .collect();

            PluginToolOutput::json(&json!({ "projects": projects_json }))
        })
    }
}

/// Project kind argument.
#[derive(Clone, Copy, Debug, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum KindOfProject {
    /// Ends with a deliverable.
    Deliverable,
    /// Ongoing stream.
    Ongoing,
}

impl KindOfProject {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Deliverable => "deliverable",
            Self::Ongoing => "ongoing",
        }
    }
}

/// Project status argument.
#[derive(Clone, Copy, Debug, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum ProjectStatusArg {
    /// Active.
    Active,
    /// Paused.
    Paused,
    /// Archived.
    Archived,
    /// Done.
    Done,
}

impl ProjectStatusArg {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Paused => "paused",
            Self::Archived => "archived",
            Self::Done => "done",
        }
    }
}

/// Arguments for `project_set`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct ProjectSetArgs {
    /// Existing project id (omitted creates a new project).
    #[garde(skip)]
    id: Option<i64>,
    /// Project name.
    #[garde(length(max = 200))]
    name: Option<String>,
    /// Goal id it serves (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    goal: Option<Option<i64>>,
    /// Priority `0..=4`.
    #[garde(range(min = 0, max = 4))]
    priority: Option<i32>,
    /// `deliverable` or `ongoing`.
    #[garde(skip)]
    kind: Option<KindOfProject>,
    /// Project deadline date (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    deadline: Option<Option<String>>,
    /// Hard deadline flag.
    #[garde(skip)]
    hard: Option<bool>,
    /// Project status (`active`, `paused`, `archived`, `done`).
    #[garde(skip)]
    status: Option<ProjectStatusArg>,
    /// Date until which the project is paused (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    paused_until: Option<Option<String>>,
}

/// Creates or updates a project.
#[derive(Clone, Debug)]
struct ProjectSet {
    ctx: TasksToolsContext,
}

impl PluginTool for ProjectSet {
    type Args = ProjectSetArgs;

    fn name(&self) -> &'static str {
        "project_set"
    }

    fn description(&self) -> &'static str {
        "Create a project (no id: name) or change one. goal: the goal id it serves. priority: \
         0..4. kind: deliverable or ongoing. deadline: a date; hard: hard deadline. status: \
         active, paused (with paused_until), archived, or done."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();
            let deadline = args
                .deadline
                .as_ref()
                .map(|opt| validate_date_opt(opt.as_deref()))
                .transpose()?;
            let paused_until = args
                .paused_until
                .as_ref()
                .map(|opt| validate_date_opt(opt.as_deref()))
                .transpose()?;

            let project_id = if let Some(id) = args.id.and_then(whole) {
                let updated = store
                    .update_project(
                        id,
                        &ProjectPatch {
                            name: args
                                .name
                                .map(|n| n.trim().to_owned())
                                .filter(|n| !n.is_empty()),
                            goal: args.goal.map(|g| g.and_then(whole)),
                            priority: args.priority,
                            kind: args.kind.map(|k| k.as_str().to_owned()),
                            deadline,
                            hard: args.hard,
                            status: args.status.map(|s| s.as_str().to_owned()),
                            paused_until,
                            updated: now_ms,
                        },
                    )
                    .await?;
                let Some(row) = updated else {
                    return Err(PluginError::ToolRefused(format!("No project #{id}.")));
                };
                row.id
            } else {
                let name = args
                    .name
                    .as_deref()
                    .map(str::trim)
                    .filter(|n| !n.is_empty())
                    .ok_or_else(|| {
                        PluginError::ToolRefused("new project requires a non-empty name".to_owned())
                    })?
                    .to_owned();
                let created = store
                    .create_project(&NewProject {
                        name,
                        goal: args.goal.flatten().and_then(whole),
                        priority: args.priority.unwrap_or(0),
                        kind: args
                            .kind
                            .unwrap_or(KindOfProject::Deliverable)
                            .as_str()
                            .to_owned(),
                        deadline: deadline.flatten(),
                        hard: args.hard.unwrap_or(false),
                        status: args
                            .status
                            .unwrap_or(ProjectStatusArg::Active)
                            .as_str()
                            .to_owned(),
                        paused_until: paused_until.flatten(),
                        created: now_ms,
                        updated: now_ms,
                    })
                    .await?;
                created.id
            };

            self.ctx
                .emit("tasks.project_saved", json!({ "projectId": project_id }));
            Ok(PluginToolOutput::text(format!("Project #{project_id}.")))
        })
    }
}

/// Area status argument.
#[derive(Clone, Copy, Debug, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum AreaStatusArg {
    /// Active.
    Active,
    /// Paused.
    Paused,
    /// Done.
    Done,
}

impl AreaStatusArg {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Paused => "paused",
            Self::Done => "done",
        }
    }
}

/// Arguments for `area_set`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct AreaSetArgs {
    /// Existing area id (omitted creates a new area with `project_id` and `name`).
    #[garde(skip)]
    id: Option<i64>,
    /// Owning project id for a new area.
    #[garde(skip)]
    project_id: Option<i64>,
    /// Area name, unique within its project.
    #[garde(length(max = 200))]
    name: Option<String>,
    /// Area status (`active`, `paused`, or `done`).
    #[garde(skip)]
    status: Option<AreaStatusArg>,
    /// What done looks like (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    goal: Option<Option<String>>,
    /// One short line on what it is (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    about: Option<Option<String>>,
}

/// Creates or updates an area within a project.
#[derive(Clone, Debug)]
struct AreaSet {
    ctx: TasksToolsContext,
}

impl PluginTool for AreaSet {
    type Args = AreaSetArgs;

    fn name(&self) -> &'static str {
        "area_set"
    }

    fn description(&self) -> &'static str {
        "Create an area in a project (no id: project_id and name) or change one: rename it, \
         close it (status done), pause it or bring it back (active), set its goal and about."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();

            let row = if let Some(id) = args.id.and_then(whole) {
                let updated = store
                    .update_area(
                        id,
                        &AreaPatch {
                            pid: args.project_id.and_then(whole),
                            name: args
                                .name
                                .map(|n| n.trim().to_owned())
                                .filter(|n| !n.is_empty()),
                            status: args.status.map(|s| s.as_str().to_owned()),
                            goal: args.goal,
                            about: args.about,
                            updated: now_ms,
                        },
                    )
                    .await?;
                let Some(area) = updated else {
                    return Err(PluginError::ToolRefused(format!("No area #{id}.")));
                };
                area
            } else {
                let pid = args.project_id.and_then(whole).ok_or_else(|| {
                    PluginError::ToolRefused(
                        "new area requires project_id and a non-empty name".to_owned(),
                    )
                })?;
                if store.get_project(pid).await?.is_none() {
                    return Err(PluginError::ToolRefused(format!("No project #{pid}.")));
                }
                let name = args
                    .name
                    .as_deref()
                    .map(str::trim)
                    .filter(|n| !n.is_empty())
                    .ok_or_else(|| {
                        PluginError::ToolRefused(
                            "new area requires project_id and a non-empty name".to_owned(),
                        )
                    })?
                    .to_owned();
                let existing = store.list_areas(Some(pid), None).await?;
                if existing.iter().any(|a| a.name.eq_ignore_ascii_case(&name)) {
                    return Err(PluginError::ToolRefused(format!(
                        "Area \"{name}\" already exists in project #{pid}."
                    )));
                }
                store
                    .create_area(&NewArea {
                        pid,
                        name,
                        status: args
                            .status
                            .unwrap_or(AreaStatusArg::Active)
                            .as_str()
                            .to_owned(),
                        goal: args.goal.flatten(),
                        about: args.about.flatten(),
                        created: now_ms,
                        updated: now_ms,
                    })
                    .await?
            };

            self.ctx.emit(
                "tasks.area_saved",
                json!({ "areaId": row.id, "projectId": row.pid, "name": row.name }),
            );
            Ok(PluginToolOutput::text(format!(
                "Area #{} ({}).",
                row.id, row.name
            )))
        })
    }
}

/// Registers all 14 task, project, and area tools on their declared scopes.
pub(super) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    ctx: &TasksToolsContext,
) -> Result<(), PluginError> {
    let room = &[ToolScope::Room];
    let room_runner = &[ToolScope::Room, ToolScope::Runner];
    let room_agent = &[ToolScope::Room, ToolScope::Agent];

    registry.register(room_agent, Tasks { ctx: ctx.clone() })?;
    registry.register(room_runner, TaskTool { ctx: ctx.clone() })?;
    registry.register(room_agent, TaskCreate { ctx: ctx.clone() })?;
    registry.register(room, TaskUpdate { ctx: ctx.clone() })?;
    registry.register(room, TaskProgress { ctx: ctx.clone() })?;
    registry.register(room_runner, TaskNote { ctx: ctx.clone() })?;
    registry.register(room_runner, TaskAsk { ctx: ctx.clone() })?;
    registry.register(room, TaskFindings { ctx: ctx.clone() })?;
    registry.register(room_runner, TaskDone { ctx: ctx.clone() })?;
    registry.register(room, TaskWork { ctx: ctx.clone() })?;
    registry.register(room_agent, TaskStop { ctx: ctx.clone() })?;
    registry.register(room, Projects { ctx: ctx.clone() })?;
    registry.register(room, ProjectSet { ctx: ctx.clone() })?;
    registry.register(room, AreaSet { ctx: ctx.clone() })?;
    Ok(())
}
