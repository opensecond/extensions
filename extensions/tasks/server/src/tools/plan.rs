//! Task plan and personal planning `MCP` tools:
//! - Per-task checklist plans: `plan_set`, `plan_step`, `plan_read`
//! - Whole plan, goals, watch items, open loops, and ultimate concern:
//!   `plan`, `goal_set`, `goal_drop`, `focus_set`, `focus_drop`, `loop_set`, `close_loop`,
//!   `concern_set`.

#![expect(
    clippy::option_option,
    reason = "partial updates distinguish omitted (unchanged) from explicit null (clear)"
)]

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::SpaceId;
use opensecond_core::task::plan::{
    self as core_plan, AddStep, Edit, NewStep, PreBlock, Step, StepRef, StepState,
};
use opensecond_plugin_sdk::{
    NoPluginArgs, PluginError, PluginTool, PluginToolContext, PluginToolOutput,
    PluginToolRegistrar, ToolScope,
};
use serde::{Deserialize, Serialize};
use serde_json::json;

use super::{
    TaskArg, TasksToolsContext, ThreadArg, patch, resolve_thread_row, task_key, validate_date_opt,
    whole,
};
use crate::store::TasksStore;
use crate::store::plan::{NewPlanStep, PlanStepRow};
use crate::store::scopes::{GoalLinkRow, GoalPatch, NewGoal};
use crate::store::tasks::{ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow};

const SETTING_FOCUS_ITEMS: &str = "plan_focus_items";
const SETTING_OPEN_LOOPS: &str = "plan_open_loops";
const SETTING_ULTIMATE_CONCERN: &str = "plan_ultimate_concern";

/// A step reference by id or exact title.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema)]
#[serde(untagged)]
enum StepArg {
    /// Step id as listed by `plan_read`.
    Id(u32),
    /// Step title (or numeric id as text).
    Title(String),
}

impl From<StepArg> for StepRef {
    fn from(arg: StepArg) -> Self {
        match arg {
            StepArg::Id(id) => Self::Id(id),
            StepArg::Title(title) => match title.trim().parse() {
                Ok(id) => Self::Id(id),
                Err(_) => Self::Title(title),
            },
        }
    }
}

/// Step lifecycle state argument.
#[derive(Clone, Copy, Debug, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "lowercase")]
enum StepStateArg {
    /// Not started.
    Todo,
    /// Currently being worked on.
    Doing,
    /// Done.
    Done,
    /// Blocked; note explains on what.
    Blocked,
    /// Not needed.
    Skipped,
}

impl From<StepStateArg> for StepState {
    fn from(arg: StepStateArg) -> Self {
        match arg {
            StepStateArg::Todo => Self::Todo,
            StepStateArg::Doing => Self::Doing,
            StepStateArg::Done => Self::Done,
            StepStateArg::Blocked => Self::Blocked,
            StepStateArg::Skipped => Self::Skipped,
        }
    }
}

/// A sub-step of a plan step (one nesting level max).
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
#[serde(deny_unknown_fields)]
struct SubStepArg {
    /// One short line.
    #[garde(length(chars, min = 1, max = 200))]
    title: String,
    /// Optional state override.
    #[garde(skip)]
    state: Option<StepStateArg>,
    /// Optional outcome or blocker note.
    #[garde(length(chars, max = 2000))]
    note: Option<String>,
    /// Optional link to what it produced.
    #[garde(length(chars, max = 2000))]
    link: Option<String>,
}

/// A top-level step of a whole plan, with optional sub-steps.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct PlanStepArg {
    /// One short line.
    #[garde(length(chars, min = 1, max = 200))]
    title: String,
    /// Optional state override.
    #[garde(skip)]
    state: Option<StepStateArg>,
    /// Optional outcome or blocker note.
    #[garde(length(chars, max = 2000))]
    note: Option<String>,
    /// Optional link to what it produced.
    #[garde(length(chars, max = 2000))]
    link: Option<String>,
    /// Sub-steps, one level deep.
    #[serde(default)]
    #[garde(dive)]
    steps: Vec<SubStepArg>,
}

impl From<SubStepArg> for NewStep {
    fn from(arg: SubStepArg) -> Self {
        Self {
            title: arg.title,
            state: arg.state.map(StepState::from),
            note: arg.note,
            link: arg.link,
            steps: Vec::new(),
        }
    }
}

impl From<PlanStepArg> for NewStep {
    fn from(arg: PlanStepArg) -> Self {
        Self {
            title: arg.title,
            state: arg.state.map(StepState::from),
            note: arg.note,
            link: arg.link,
            steps: arg.steps.into_iter().map(Self::from).collect(),
        }
    }
}

fn row_to_step(row: &PlanStepRow) -> Step {
    let id = u32::try_from(row.step).unwrap_or(0);
    let parent = row.parent.and_then(|p| u32::try_from(p).ok());
    let state = StepState::parse(&row.state).unwrap_or(StepState::Todo);
    let started = row
        .started
        .and_then(|ms| Timestamp::from_millisecond(ms).ok());
    let finished = row
        .finished
        .and_then(|ms| Timestamp::from_millisecond(ms).ok());
    let created = Timestamp::from_millisecond(row.created).unwrap_or(Timestamp::UNIX_EPOCH);
    let updated = Timestamp::from_millisecond(row.updated).unwrap_or(Timestamp::UNIX_EPOCH);
    let pre_block = row
        .pre_block_state
        .as_deref()
        .and_then(StepState::parse)
        .map(|pre_state| PreBlock {
            state: pre_state,
            note: row.pre_block_note.clone(),
        });
    Step {
        id,
        parent,
        title: row.title.clone(),
        state,
        note: row.note.clone(),
        link: row.link.clone(),
        started,
        finished,
        created,
        updated,
        blocked_reason: row.blocked_reason.clone(),
        pre_block,
    }
}

fn step_to_new_row(step: &Step, position: usize) -> NewPlanStep {
    NewPlanStep {
        step: i32::try_from(step.id).unwrap_or(i32::MAX),
        parent: step.parent.and_then(|p| i32::try_from(p).ok()),
        position: i32::try_from(position).unwrap_or(i32::MAX),
        title: step.title.clone(),
        state: step.state.as_str().to_owned(),
        note: step.note.clone(),
        link: step.link.clone(),
        started: step.started.map(Timestamp::as_millisecond),
        finished: step.finished.map(Timestamp::as_millisecond),
        blocked_reason: step.blocked_reason.clone(),
        pre_block_state: step
            .pre_block
            .as_ref()
            .map(|pb| pb.state.as_str().to_owned()),
        pre_block_note: step.pre_block.as_ref().and_then(|pb| pb.note.clone()),
    }
}

fn last_step_id(row: &ThreadWorkRow, existing: &[Step]) -> u32 {
    let from_row = row
        .plan_last_step
        .and_then(|n| u32::try_from(n).ok())
        .unwrap_or(0);
    let from_steps = existing.iter().map(|s| s.id).max().unwrap_or(0);
    from_row.max(from_steps)
}

fn format_plan_answer(row: &ThreadWorkRow, steps: &[Step], eta: Option<&str>) -> PluginToolOutput {
    PluginToolOutput::text(format!(
        "Plan of {} \"{}\":\n{}",
        task_key(row.task_id),
        row.title,
        core_plan::checklist(steps, eta)
    ))
}

fn parse_eta_opt(raw: Option<&str>) -> Result<Option<Option<String>>, PluginError> {
    raw.map(|text| core_plan::eta(text).map_err(|err| PluginError::ToolRefused(err.to_string())))
        .transpose()
}

/// Arguments for `plan_set`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct PlanSetArgs {
    /// The Thread (`<id>` or `thread-<id>`); omitted for the Thread being worked on.
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Legacy alias: task number or key (`T-12`).
    #[garde(skip)]
    task: Option<TaskArg>,
    /// Every step of the work, in order; sub-steps one level deep.
    #[garde(length(max = 100), dive)]
    steps: Vec<PlanStepArg>,
    /// What is left, in words (empty clears).
    #[garde(length(chars, max = 120))]
    eta: Option<String>,
}

/// Writes a task's whole checklist plan while preserving matching step ids and states.
#[derive(Clone, Debug)]
struct PlanSet {
    ctx: TasksToolsContext,
}

impl PluginTool for PlanSet {
    type Args = PlanSetArgs;

    fn name(&self) -> &'static str {
        "plan_set"
    }

    fn description(&self) -> &'static str {
        "Write a task's whole plan: every step of the work, in order, each one short line, with \
         sub-steps one level deep. Calling it again replaces the plan while preserving every \
         step whose title matches one already there (its id, state and times). task: its number \
         or key (T-12), left out for the task you work on. state: todo, doing, done, blocked or \
         skipped. eta: what is left, in words."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row =
                resolve_thread_row(&store, ctx, args.thread.as_ref(), args.task.as_ref(), true)
                    .await?;
            let eta_change = parse_eta_opt(args.eta.as_deref())?;
            let existing_rows = store.list_plan_steps(row.room_id).await?;
            let existing: Vec<Step> = existing_rows.iter().map(row_to_step).collect();
            let last_id = last_step_id(&row, &existing);
            let now = self.ctx.now();
            let now_ms = now.as_millisecond();

            let new_steps: Vec<NewStep> = args.steps.into_iter().map(NewStep::from).collect();
            let outcome = core_plan::set(&existing, last_id, &new_steps, now)
                .map_err(|err| PluginError::ToolRefused(err.to_string()))?;

            let to_insert: Vec<NewPlanStep> = outcome
                .steps
                .iter()
                .enumerate()
                .map(|(idx, step)| step_to_new_row(step, idx))
                .collect();
            store
                .replace_plan(row.room_id, row.task_id, &to_insert, now_ms)
                .await?;

            let effective_eta = match &eta_change {
                Some(next) => next.clone(),
                None => row.eta.clone(),
            };
            let last_step_i32 = i32::try_from(outcome.last_id).unwrap_or(i32::MAX);
            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        eta: eta_change,
                        plan_updated: Some(Some(now_ms)),
                        plan_last_step: Some(Some(last_step_i32)),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            self.ctx.emit(
                "tasks.plan_updated",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                    "stepCount": outcome.steps.len(),
                }),
            );

            Ok(format_plan_answer(
                &row,
                &outcome.steps,
                effective_eta.as_deref(),
            ))
        })
    }
}

/// Step to add with `plan_step`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct AddArg {
    /// One short line.
    #[garde(length(chars, min = 1, max = 200))]
    title: String,
    /// Optional parent top-level step (id or title).
    #[garde(skip)]
    parent: Option<StepArg>,
    /// Optional sibling/parent step to insert right after.
    #[garde(skip)]
    after: Option<StepArg>,
}

/// Arguments for `plan_step`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct PlanStepArgs {
    /// The Thread (`<id>` or `thread-<id>`).
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Legacy alias: task number or key (`T-12`).
    #[garde(skip)]
    task: Option<TaskArg>,
    /// Step to change (id or exact title).
    #[garde(skip)]
    step: Option<StepArg>,
    /// Step to add; `state`, `note`, and `link` apply to it.
    #[garde(dive)]
    add: Option<AddArg>,
    /// New title when renaming an existing step.
    #[garde(length(chars, min = 1, max = 200))]
    title: Option<String>,
    /// New state (`todo`, `doing`, `done`, `blocked`, `skipped`).
    #[garde(skip)]
    state: Option<StepStateArg>,
    /// Step note (empty clears).
    #[garde(length(chars, max = 2000))]
    note: Option<String>,
    /// Step link (empty clears).
    #[garde(length(chars, max = 2000))]
    link: Option<String>,
    /// Estimate for the whole plan (empty clears).
    #[garde(length(chars, max = 120))]
    eta: Option<String>,
}

/// Changes or adds one step in a task's plan.
#[derive(Clone, Debug)]
struct PlanStepTool {
    ctx: TasksToolsContext,
}

impl PluginTool for PlanStepTool {
    type Args = PlanStepArgs;

    fn name(&self) -> &'static str {
        "plan_step"
    }

    fn description(&self) -> &'static str {
        "Change one step of a task's plan, or add one: state doing when you start a step, done \
         the moment it's finished, blocked with a note when stuck, skipped when not needed. \
         step: its id (plan_read lists them) or exact title. add: {title, parent?, after?} adds \
         a step. title renames the step; note and link show with it; eta updates the plan \
         estimate. task: its number or key, left out for the task you work on."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row =
                resolve_thread_row(&store, ctx, args.thread.as_ref(), args.task.as_ref(), true)
                    .await?;
            let eta_change = parse_eta_opt(args.eta.as_deref())?;
            let existing_rows = store.list_plan_steps(row.room_id).await?;
            let existing: Vec<Step> = existing_rows.iter().map(row_to_step).collect();
            let now = self.ctx.now();
            let now_ms = now.as_millisecond();

            let only_eta = args.step.is_none()
                && args.add.is_none()
                && args.title.is_none()
                && args.state.is_none()
                && args.note.is_none()
                && args.link.is_none();

            if only_eta {
                if eta_change.is_none() {
                    return Err(PluginError::ToolRefused(
                        "nothing to change: give a state, note, link, title or estimate".to_owned(),
                    ));
                }
                let effective_eta = eta_change.clone().flatten();
                store
                    .update_thread_work(
                        row.room_id,
                        &ThreadWorkPatch {
                            eta: eta_change,
                            plan_updated: Some(Some(now_ms)),
                            updated: Some(now_ms),
                            ..ThreadWorkPatch::default()
                        },
                    )
                    .await?;
                self.ctx.emit(
                    "tasks.plan_updated",
                    json!({ "roomId": row.room_id, "taskId": row.task_id }),
                );
                return Ok(format_plan_answer(
                    &row,
                    &existing,
                    effective_eta.as_deref(),
                ));
            }

            let edit = Edit {
                step: args.step.map(StepRef::from),
                add: args.add.map(|add| AddStep {
                    title: add.title,
                    parent: add.parent.map(StepRef::from),
                    after: add.after.map(StepRef::from),
                }),
                title: args.title,
                state: args.state.map(StepState::from),
                note: args.note,
                link: args.link,
            };
            let last_id = last_step_id(&row, &existing);
            let outcome = core_plan::edit(&existing, last_id, &edit, now)
                .map_err(|err| PluginError::ToolRefused(err.to_string()))?;

            let to_insert: Vec<NewPlanStep> = outcome
                .steps
                .iter()
                .enumerate()
                .map(|(idx, step)| step_to_new_row(step, idx))
                .collect();
            store
                .replace_plan(row.room_id, row.task_id, &to_insert, now_ms)
                .await?;

            let effective_eta = match &eta_change {
                Some(next) => next.clone(),
                None => row.eta.clone(),
            };
            let last_step_i32 = i32::try_from(outcome.last_id).unwrap_or(i32::MAX);
            store
                .update_thread_work(
                    row.room_id,
                    &ThreadWorkPatch {
                        eta: eta_change,
                        plan_updated: Some(Some(now_ms)),
                        plan_last_step: Some(Some(last_step_i32)),
                        updated: Some(now_ms),
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;

            self.ctx.emit(
                "tasks.plan_updated",
                json!({
                    "roomId": row.room_id,
                    "taskId": row.task_id,
                    "line": outcome.line,
                }),
            );

            Ok(format_plan_answer(
                &row,
                &outcome.steps,
                effective_eta.as_deref(),
            ))
        })
    }
}

/// Arguments for `plan_read`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct PlanReadArgs {
    /// The Thread (`<id>` or `thread-<id>`).
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Legacy alias: task number or key (`T-12`).
    #[garde(skip)]
    task: Option<TaskArg>,
}

/// Reads a task's checklist plan back.
#[derive(Clone, Debug)]
struct PlanRead {
    ctx: TasksToolsContext,
}

impl PluginTool for PlanRead {
    type Args = PlanReadArgs;

    fn name(&self) -> &'static str {
        "plan_read"
    }

    fn description(&self) -> &'static str {
        "A task's plan as a checklist with each step's id ([x] done, [>] doing, [!] blocked, \
         [ ] to do, [-] skipped; sub-steps indented) and how far it is. task: its number or \
         key (T-12), left out for the task you work on."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row =
                resolve_thread_row(&store, ctx, args.thread.as_ref(), args.task.as_ref(), false)
                    .await?;
            let step_rows = store.list_plan_steps(row.room_id).await?;
            let steps: Vec<Step> = step_rows.iter().map(row_to_step).collect();
            Ok(format_plan_answer(&row, &steps, row.eta.as_deref()))
        })
    }
}

/// Extra metadata stored in `plugin_tasks_goals.meta_json`.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoalMeta {
    #[serde(default)]
    rank: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    status_line: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    short: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    deadline: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    nudge_snoozed_until: Option<String>,
}

fn decode_goal_meta(raw: &str) -> GoalMeta {
    serde_json::from_str(raw).unwrap_or_default()
}

/// Persisted watch/focus item stored in plugin settings.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredFocusItem {
    id: i64,
    title: String,
    section: String,
    line: String,
    next: Option<String>,
    tags: Vec<String>,
    goal: Option<i64>,
    parked_until: Option<String>,
    parked_why: Option<String>,
    links: Vec<StoredFocusLink>,
    pinned: bool,
    timeline: Vec<String>,
    updated_at_ms: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct StoredFocusLink {
    kind: String,
    label: String,
}

/// Persisted open loop stored in plugin settings.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredLoopItem {
    id: i64,
    who: String,
    what: String,
    due: Option<String>,
    source: Option<String>,
    chat: Option<String>,
    room_id: i64,
    open: bool,
    updated_at_ms: i64,
}

/// Persisted ultimate concern stored in plugin settings.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredConcern {
    title: String,
    why: String,
    updated_at_ms: i64,
}

async fn load_focus_items(store: &TasksStore) -> Result<Vec<StoredFocusItem>, PluginError> {
    Ok(store
        .handle()
        .get_setting_as::<Vec<StoredFocusItem>>(SETTING_FOCUS_ITEMS)
        .await?
        .unwrap_or_default())
}

async fn load_open_loops(store: &TasksStore) -> Result<Vec<StoredLoopItem>, PluginError> {
    Ok(store
        .handle()
        .get_setting_as::<Vec<StoredLoopItem>>(SETTING_OPEN_LOOPS)
        .await?
        .unwrap_or_default())
}

/// Reads the user's whole plan: goals, links, open tasks, watch items, loops, and concern.
#[derive(Clone, Debug)]
struct Plan {
    ctx: TasksToolsContext,
}

impl PluginTool for Plan {
    type Args = NoPluginArgs;

    fn name(&self) -> &'static str {
        "plan"
    }

    fn description(&self) -> &'static str {
        "The user's plan: goals (ranked, with deadline, status line and links), open todos, \
         watch items (focus list), open loops, and ultimate concern."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        _args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let goals_rows = store.list_goals(None, None).await?;
            let mut goals = Vec::with_capacity(goals_rows.len());
            for goal in goals_rows {
                let meta = decode_goal_meta(&goal.meta_json);
                let links = store.list_goal_links(goal.id).await?;
                goals.push(json!({
                    "id": goal.id,
                    "title": goal.title,
                    "why": goal.description,
                    "rank": meta.rank,
                    "status": meta.status_line,
                    "short": meta.short,
                    "deadline": meta.deadline,
                    "nudgeSnoozedUntil": meta.nudge_snoozed_until,
                    "links": links,
                }));
            }
            let todos = store
                .list_thread_work(&ThreadWorkFilter {
                    include_done: false,
                    ..ThreadWorkFilter::default()
                })
                .await?;
            let focus = load_focus_items(&store).await?;
            let loops: Vec<StoredLoopItem> = load_open_loops(&store)
                .await?
                .into_iter()
                .filter(|item| item.open)
                .collect();
            let concern = store
                .handle()
                .get_setting_as::<StoredConcern>(SETTING_ULTIMATE_CONCERN)
                .await?;

            PluginToolOutput::json(&json!({
                "goals": goals,
                "todos": todos,
                "projects": focus,
                "loops": loops,
                "concern": concern,
            }))
        })
    }
}

/// One link attached to a goal.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema)]
struct GoalLinkArg {
    /// `space`, `channel`, `thread`, or `task`.
    kind: String,
    /// Target identifier.
    id: i64,
}

/// Arguments for `goal_set`.
#[derive(Clone, Debug, Default, Deserialize, utoipa::ToSchema, garde::Validate)]
struct GoalSetArgs {
    /// Goal to update (omitted creates a new one with `title` and `why`).
    #[garde(range(min = 1))]
    id: Option<i64>,
    /// Goal title.
    #[garde(length(max = 200))]
    title: Option<String>,
    /// Why it matters.
    #[garde(length(max = 2000))]
    why: Option<String>,
    /// 1 matters most.
    #[garde(range(min = 1))]
    rank: Option<i64>,
    /// One-line status note on how it is going (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    status: Option<Option<String>>,
    /// 1-2 word short label (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(inner(inner(length(max = 16))))]
    short: Option<Option<String>>,
    /// Target deadline date (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    deadline: Option<Option<String>>,
    /// Date or instant until which drift nudges stay hidden (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    nudge_snoozed_until: Option<Option<String>>,
    /// Replacing links serving this goal (`[]` clears).
    #[garde(skip)]
    links: Option<Vec<GoalLinkArg>>,
}

/// Creates or updates one of the user's goals.
#[derive(Clone, Debug)]
struct GoalSet {
    ctx: TasksToolsContext,
}

impl PluginTool for GoalSet {
    type Args = GoalSetArgs;

    fn name(&self) -> &'static str {
        "goal_set"
    }

    fn description(&self) -> &'static str {
        "Save one of the user's goals, only as they state or confirm it: the big, long-term things \
         they work towards (not tasks). New: title and why. rank 1 = matters most. status: your \
         own one line on how it's going this week. short: its 1-2 word label. deadline: a day. \
         links: the Spaces, Channels or tasks that serve it. nudge_snoozed_until: hide its drift \
         nudge until that day."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();
            let validated_deadline = args
                .deadline
                .as_ref()
                .map(|opt| validate_date_opt(opt.as_deref()))
                .transpose()?;
            let links = args.links.clone();

            let (goal_id, rank) = if let Some(id) = args.id.and_then(whole) {
                update_existing_goal(&store, id, args, validated_deadline, now_ms).await?
            } else {
                create_new_goal(&store, ctx, args, validated_deadline, now_ms).await?
            };

            let mut linked = String::new();
            if let Some(links) = links {
                let rows: Vec<GoalLinkRow> = links
                    .into_iter()
                    .map(|l| {
                        let kind = l.kind.trim().to_ascii_lowercase();
                        let thread_id = matches!(kind.as_str(), "thread" | "task").then_some(l.id);
                        GoalLinkRow {
                            goal_id,
                            target_kind: kind,
                            target_id: l.id.to_string(),
                            thread_id,
                            created_at_ms: now_ms,
                        }
                    })
                    .collect();
                let saved = store.replace_goal_links(goal_id, &rows).await?;
                linked = format!(" {} link(s).", saved.len());
            }

            self.ctx.emit(
                "tasks.goal_saved",
                json!({ "goalId": goal_id, "rank": rank }),
            );
            Ok(PluginToolOutput::text(format!(
                "Goal #{goal_id}, rank {rank}.{linked}"
            )))
        })
    }
}

async fn update_existing_goal(
    store: &TasksStore,
    id: i64,
    args: GoalSetArgs,
    validated_deadline: Option<Option<String>>,
    now_ms: i64,
) -> Result<(i64, i64), PluginError> {
    let Some(existing) = store.get_goal(id).await? else {
        return Err(PluginError::ToolRefused(format!("No goal #{id}.")));
    };
    let mut meta = decode_goal_meta(&existing.meta_json);
    if let Some(rank) = args.rank {
        meta.rank = rank;
    }
    if let Some(status_line) = args.status {
        meta.status_line = status_line
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
    }
    if let Some(short) = args.short {
        meta.short = short.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty());
    }
    if let Some(deadline) = validated_deadline {
        meta.deadline = deadline;
    }
    if let Some(snooze) = args.nudge_snoozed_until {
        meta.nudge_snoozed_until = snooze
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
    }
    let meta_json =
        serde_json::to_string(&meta).map_err(|err| PluginError::ToolFailed(err.to_string()))?;
    let title = args
        .title
        .map(|t| t.trim().to_owned())
        .filter(|t| !t.is_empty());
    let description = args.why.map(|w| w.trim().to_owned());
    store
        .update_goal(
            id,
            &GoalPatch {
                title,
                description,
                meta_json: Some(meta_json),
                updated_at_ms: now_ms,
                ..GoalPatch::default()
            },
        )
        .await?;
    Ok((id, meta.rank.max(1)))
}

async fn create_new_goal(
    store: &TasksStore,
    ctx: &PluginToolContext,
    args: GoalSetArgs,
    validated_deadline: Option<Option<String>>,
    now_ms: i64,
) -> Result<(i64, i64), PluginError> {
    let title = args
        .title
        .as_deref()
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .ok_or_else(|| PluginError::ToolRefused("new goal requires a non-empty title".to_owned()))?
        .to_owned();
    let description = args.why.as_deref().map_or("", str::trim).to_owned();
    let existing = store.list_goals(None, None).await?;
    let default_rank = i64::try_from(existing.len()).unwrap_or(0).saturating_add(1);
    let rank = args.rank.unwrap_or(default_rank).max(1);
    let meta = GoalMeta {
        rank,
        status_line: args
            .status
            .flatten()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        short: args
            .short
            .flatten()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        deadline: validated_deadline.flatten(),
        nudge_snoozed_until: args
            .nudge_snoozed_until
            .flatten()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
    };
    let meta_json =
        serde_json::to_string(&meta).map_err(|err| PluginError::ToolFailed(err.to_string()))?;
    let created = store
        .create_goal(&NewGoal {
            space_id: ctx.inbound_space.map(SpaceId::get),
            room_id: Some(ctx.room.get()),
            title,
            description,
            status: "active".to_owned(),
            target_at_ms: None,
            progress: 0.0,
            meta_json,
            created_at_ms: now_ms,
            updated_at_ms: now_ms,
            achieved_at_ms: None,
        })
        .await?;
    Ok((created.id, rank))
}

/// Goal id argument.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct IdArgs {
    /// Goal identifier.
    #[garde(range(min = 1))]
    id: i64,
}

/// Removes a goal and its links.
#[derive(Clone, Debug)]
struct GoalDrop {
    ctx: TasksToolsContext,
}

impl PluginTool for GoalDrop {
    type Args = IdArgs;

    fn name(&self) -> &'static str {
        "goal_drop"
    }

    fn description(&self) -> &'static str {
        "Remove a goal, only when the user says so. Its watch items keep going, untied; its \
         links go with it."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let removed = store.delete_goal(args.id).await?;
            if !removed {
                return Err(PluginError::ToolRefused(format!("No goal #{}.", args.id)));
            }
            self.ctx
                .emit("tasks.goal_dropped", json!({ "goalId": args.id }));
            Ok(PluginToolOutput::text("Removed."))
        })
    }
}

/// Link attached to a watch/focus item.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema)]
struct LinkArg {
    /// Link kind (Thread, Watch, Loop, Ticket, PR, Person, Note, ...).
    kind: String,
    /// Human-readable label.
    label: String,
}

/// Watch item section.
#[derive(Clone, Copy, Debug, Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "snake_case")]
enum SectionArg {
    /// Needs the user.
    NeedsYou,
    /// Moving.
    Moving,
    /// Personal life.
    Personal,
    /// Quiet.
    Quiet,
}

impl SectionArg {
    const fn as_str(self) -> &'static str {
        match self {
            Self::NeedsYou => "needs_you",
            Self::Moving => "moving",
            Self::Personal => "personal",
            Self::Quiet => "quiet",
        }
    }
}

/// Arguments for `focus_set`.
#[derive(Clone, Debug, Default, Deserialize, utoipa::ToSchema, garde::Validate)]
struct FocusSetArgs {
    /// Existing watch item id (omitted creates a new item).
    #[garde(skip)]
    id: Option<i64>,
    /// Item title.
    #[garde(length(max = 200))]
    title: Option<String>,
    /// Section (`needs_you`, `moving`, `personal`, or `quiet`).
    #[garde(skip)]
    section: Option<SectionArg>,
    /// Current status line.
    #[garde(length(max = 2000))]
    line: Option<String>,
    /// Next step (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    next: Option<Option<String>>,
    /// 1-3 short tags.
    #[garde(length(max = 4))]
    tags: Option<Vec<String>>,
    /// Linked goal id (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    goal: Option<Option<i64>>,
    /// Date parked until (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    parked_until: Option<Option<String>>,
    /// Short park reason (null clears).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    parked_why: Option<Option<String>>,
    /// Linked items.
    #[garde(length(max = 12))]
    links: Option<Vec<LinkArg>>,
    /// Pinned flag.
    #[garde(skip)]
    pinned: Option<bool>,
    /// Optional short timeline line.
    #[garde(length(max = 500))]
    happened: Option<String>,
}

/// Adds or updates a watch item on the plan.
#[derive(Clone, Debug)]
struct FocusSet {
    ctx: TasksToolsContext,
}

impl PluginTool for FocusSet {
    type Args = FocusSetArgs;

    fn name(&self) -> &'static str {
        "focus_set"
    }

    fn description(&self) -> &'static str {
        "Add a watch item (no id: title and line) or update one (id; fields left out stay). \
         line: where it stands now. next: its next step. goal: the goal id it serves. section: \
         needs_you, moving, personal, quiet. parked_until: the date the user parks it until \
         (null brings it back), with parked_why. tags: 1-3 chips. links: what it ties to. \
         happened: a short timeline line. pinned: only when the user asks to keep it."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();
            let mut items = load_focus_items(&store).await?;

            let saved_id = if let Some(id) = args.id.and_then(whole) {
                update_focus_item(&mut items, id, args, now_ms)?
            } else {
                create_focus_item(&mut items, args, now_ms)?
            };

            store
                .handle()
                .set_setting_as(SETTING_FOCUS_ITEMS, &items)
                .await?;
            self.ctx
                .emit("tasks.focus_saved", json!({ "focusId": saved_id }));
            Ok(PluginToolOutput::text(format!("Saved as #{saved_id}.")))
        })
    }
}

fn update_focus_item(
    items: &mut [StoredFocusItem],
    id: i64,
    args: FocusSetArgs,
    now_ms: i64,
) -> Result<i64, PluginError> {
    let Some(item) = items.iter_mut().find(|it| it.id == id) else {
        return Err(PluginError::ToolRefused(format!("No watch item #{id}.")));
    };
    if let Some(title) = args.title.filter(|t| !t.trim().is_empty()) {
        title.trim().clone_into(&mut item.title);
    }
    if let Some(section) = args.section {
        section.as_str().clone_into(&mut item.section);
    }
    if let Some(line) = args.line {
        line.trim().clone_into(&mut item.line);
    }
    if let Some(next) = args.next {
        item.next = next.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty());
    }
    if let Some(tags) = args.tags {
        item.tags = tags;
    }
    if let Some(goal) = args.goal {
        item.goal = goal.and_then(whole);
    }
    if let Some(parked_until) = args.parked_until {
        item.parked_until = parked_until
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
    }
    if let Some(parked_why) = args.parked_why {
        item.parked_why = parked_why
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
    }
    if let Some(links) = args.links {
        item.links = links
            .into_iter()
            .map(|l| StoredFocusLink {
                kind: l.kind,
                label: l.label,
            })
            .collect();
    }
    if let Some(pinned) = args.pinned {
        item.pinned = pinned;
    }
    if let Some(happened) = args
        .happened
        .map(|h| h.trim().to_owned())
        .filter(|h| !h.is_empty())
    {
        item.timeline.push(happened);
    }
    item.updated_at_ms = now_ms;
    Ok(id)
}

fn create_focus_item(
    items: &mut Vec<StoredFocusItem>,
    args: FocusSetArgs,
    now_ms: i64,
) -> Result<i64, PluginError> {
    let title = args
        .title
        .as_deref()
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .ok_or_else(|| {
            PluginError::ToolRefused("new watch item requires title and line".to_owned())
        })?
        .to_owned();
    let line = args
        .line
        .as_deref()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .ok_or_else(|| {
            PluginError::ToolRefused("new watch item requires title and line".to_owned())
        })?
        .to_owned();
    let next_id = items
        .iter()
        .map(|it| it.id)
        .max()
        .unwrap_or(0)
        .saturating_add(1);
    let mut timeline = Vec::new();
    if let Some(happened) = args
        .happened
        .map(|h| h.trim().to_owned())
        .filter(|h| !h.is_empty())
    {
        timeline.push(happened);
    }
    items.push(StoredFocusItem {
        id: next_id,
        title,
        section: args
            .section
            .unwrap_or(SectionArg::Moving)
            .as_str()
            .to_owned(),
        line,
        next: args
            .next
            .flatten()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        tags: args.tags.unwrap_or_default(),
        goal: args.goal.flatten().and_then(whole),
        parked_until: args
            .parked_until
            .flatten()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        parked_why: args
            .parked_why
            .flatten()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty()),
        links: args
            .links
            .unwrap_or_default()
            .into_iter()
            .map(|l| StoredFocusLink {
                kind: l.kind,
                label: l.label,
            })
            .collect(),
        pinned: args.pinned.unwrap_or(false),
        timeline,
        updated_at_ms: now_ms,
    });
    Ok(next_id)
}

/// Arguments for `focus_drop`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct FocusDropArgs {
    /// Watch item identifier.
    #[garde(range(min = 1))]
    id: i64,
    /// Must be `true` to drop a pinned item.
    #[serde(default)]
    #[garde(skip)]
    owner_asked: bool,
}

/// Removes a watch item from the plan.
#[derive(Clone, Debug)]
struct FocusDrop {
    ctx: TasksToolsContext,
}

impl PluginTool for FocusDrop {
    type Args = FocusDropArgs;

    fn name(&self) -> &'static str {
        "focus_drop"
    }

    fn description(&self) -> &'static str {
        "Take a watch item off the plan when it is over or no longer matters. Pinned ones only \
         when the user asks (owner_asked: true)."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let mut items = load_focus_items(&store).await?;
            let Some(pos) = items.iter().position(|it| it.id == args.id) else {
                return Err(PluginError::ToolRefused(format!(
                    "No watch item #{}.",
                    args.id
                )));
            };
            if items[pos].pinned && !args.owner_asked {
                return Err(PluginError::ToolRefused(
                    "That watch item is pinned; pass owner_asked: true only when the user asks to drop it."
                        .to_owned(),
                ));
            }
            items.remove(pos);
            store
                .handle()
                .set_setting_as(SETTING_FOCUS_ITEMS, &items)
                .await?;
            self.ctx
                .emit("tasks.focus_dropped", json!({ "focusId": args.id }));
            Ok(PluginToolOutput::text("Dropped."))
        })
    }
}

/// Arguments for `loop_set`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct LoopSetArgs {
    /// Loop id to update (omitted creates a new loop).
    #[garde(skip)]
    id: Option<i64>,
    /// Who it is about.
    #[garde(length(min = 1, max = 200))]
    who: String,
    /// What is open.
    #[garde(length(min = 1, max = 2000))]
    what: String,
    /// Optional due date (or null to clear).
    #[serde(default, deserialize_with = "patch")]
    #[garde(skip)]
    due: Option<Option<String>>,
    /// Where it came from.
    #[garde(length(max = 200))]
    source: Option<String>,
    /// Associated chat id.
    #[garde(length(max = 200))]
    chat: Option<String>,
}

/// Creates or updates an open loop.
#[derive(Clone, Debug)]
struct LoopSet {
    ctx: TasksToolsContext,
}

impl PluginTool for LoopSet {
    type Args = LoopSetArgs;

    fn name(&self) -> &'static str {
        "loop_set"
    }

    fn description(&self) -> &'static str {
        "Keep an open loop in your context: someone waiting on the user, a promise they made, a \
         deadline. New: no id. who, what, due (a date or null), source, chat."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();
            let mut loops = load_open_loops(&store).await?;
            let due = args
                .due
                .flatten()
                .map(|d| d.trim().to_owned())
                .filter(|d| !d.is_empty());

            let loop_id = if let Some(id) = args.id.and_then(whole) {
                let Some(item) = loops.iter_mut().find(|it| it.id == id) else {
                    return Err(PluginError::ToolRefused(format!("No loop #{id}.")));
                };
                args.who.trim().clone_into(&mut item.who);
                args.what.trim().clone_into(&mut item.what);
                item.due = due;
                if args.source.is_some() {
                    item.source = args.source;
                }
                if args.chat.is_some() {
                    item.chat = args.chat;
                }
                item.open = true;
                item.updated_at_ms = now_ms;
                id
            } else {
                let next_id = loops
                    .iter()
                    .map(|it| it.id)
                    .max()
                    .unwrap_or(0)
                    .saturating_add(1);
                loops.push(StoredLoopItem {
                    id: next_id,
                    who: args.who.trim().to_owned(),
                    what: args.what.trim().to_owned(),
                    due,
                    source: args.source,
                    chat: args.chat,
                    room_id: ctx.room.get(),
                    open: true,
                    updated_at_ms: now_ms,
                });
                next_id
            };

            store
                .handle()
                .set_setting_as(SETTING_OPEN_LOOPS, &loops)
                .await?;
            self.ctx
                .emit("tasks.loop_saved", json!({ "loopId": loop_id }));
            Ok(PluginToolOutput::text(format!("Loop #{loop_id}.")))
        })
    }
}

/// Arguments for `close_loop`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct CloseLoopArgs {
    /// Loop identifier.
    #[garde(skip)]
    id: i64,
}

/// Closes an open loop.
#[derive(Clone, Debug)]
struct CloseLoop {
    ctx: TasksToolsContext,
}

impl PluginTool for CloseLoop {
    type Args = CloseLoopArgs;

    fn name(&self) -> &'static str {
        "close_loop"
    }

    fn description(&self) -> &'static str {
        "Close an open loop that is done or no longer matters."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();
            let mut loops = load_open_loops(&store).await?;
            let Some(item) = loops.iter_mut().find(|it| it.id == args.id) else {
                return Err(PluginError::ToolRefused(format!("No loop #{}.", args.id)));
            };
            item.open = false;
            item.updated_at_ms = now_ms;
            store
                .handle()
                .set_setting_as(SETTING_OPEN_LOOPS, &loops)
                .await?;
            self.ctx
                .emit("tasks.loop_closed", json!({ "loopId": args.id }));
            Ok(PluginToolOutput::text("Closed."))
        })
    }
}

/// Arguments for `concern_set`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
struct ConcernSetArgs {
    /// What the ultimate concern is.
    #[garde(length(min = 1, max = 300))]
    title: String,
    /// Why it matters.
    #[garde(length(min = 1, max = 2000))]
    why: String,
}

/// Saves the user's ultimate concern.
#[derive(Clone, Debug)]
struct ConcernSet {
    ctx: TasksToolsContext,
}

impl PluginTool for ConcernSet {
    type Args = ConcernSetArgs;

    fn name(&self) -> &'static str {
        "concern_set"
    }

    fn description(&self) -> &'static str {
        "Save the user's ultimate concern (the one thing all their goals serve, shown in their \
         weekly report), only as they state or confirm it."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let now_ms = self.ctx.now_ms();
            let concern = StoredConcern {
                title: args.title.trim().to_owned(),
                why: args.why.trim().to_owned(),
                updated_at_ms: now_ms,
            };
            store
                .handle()
                .set_setting_as(SETTING_ULTIMATE_CONCERN, &concern)
                .await?;
            self.ctx
                .emit("tasks.concern_saved", json!({ "title": concern.title }));
            Ok(PluginToolOutput::text("Saved."))
        })
    }
}

/// Registers all 11 plan and goal tools on their declared scopes.
pub(super) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    ctx: &TasksToolsContext,
) -> Result<(), PluginError> {
    let plan_step_scopes = &[ToolScope::Room, ToolScope::Runner, ToolScope::Agent];
    registry.register(plan_step_scopes, PlanSet { ctx: ctx.clone() })?;
    registry.register(plan_step_scopes, PlanStepTool { ctx: ctx.clone() })?;
    registry.register(plan_step_scopes, PlanRead { ctx: ctx.clone() })?;

    let room = &[ToolScope::Room];
    registry.register(room, Plan { ctx: ctx.clone() })?;
    registry.register(room, GoalSet { ctx: ctx.clone() })?;
    registry.register(room, GoalDrop { ctx: ctx.clone() })?;
    registry.register(room, FocusSet { ctx: ctx.clone() })?;
    registry.register(room, FocusDrop { ctx: ctx.clone() })?;
    registry.register(room, LoopSet { ctx: ctx.clone() })?;
    registry.register(room, CloseLoop { ctx: ctx.clone() })?;
    registry.register(room, ConcernSet { ctx: ctx.clone() })?;
    Ok(())
}
