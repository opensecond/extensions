//! Microkernel lifecycle hooks for `opensecond-plugin-tasks`.
//!
//! Implements [`RoomDeletedHook`], [`SpaceDeletedHook`], [`RunEventHook`],
//! [`BeforeTurnContextHook`], and [`AfterTurnHook`] over the plugin-private [`TasksStore`],
//! generic [`RoomBadgePort`], and [`KernelEventPublisher`].

use std::borrow::Cow;
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_core::{RoomId, SpaceId};
use opensecond_plugin_sdk::{
    AfterTurnHook, BeforeTurnContextHook, ContextFrame, HookRegistrar, KernelEventPublisher,
    PluginError, RoomBadge, RoomBadgePort, RoomDeletedEvent, RoomDeletedHook, RunEventHook,
    RunLifecycleEvent, RunLifecycleKind, SpaceDeletedEvent, SpaceDeletedHook, SqlParam,
    TurnCompletedEvent, TurnContextInput, TurnOutcome,
};
use serde_json::{Value, json};

use crate::TASKS_PLUGIN_ID;
use crate::domain::timestamp_to_api;
use crate::store::plan::PlanStepRow;
use crate::store::tasks::{ThreadWorkPatch, ThreadWorkRow};
use crate::store::work_items::WorkCheckRow;
use crate::store::{TasksStore, row_i64};

/// Event topic emitted after room-scoped tasks data is cleaned up.
pub const TOPIC_ROOM_DELETED: &str = "tasks.room_deleted";

/// Event topic emitted after Space-scoped tasks data is cleaned up.
pub const TOPIC_SPACE_DELETED: &str = "tasks.space_deleted";

/// Event topic emitted after a core background run lifecycle transition is processed.
pub const TOPIC_RUN_EVENT: &str = "tasks.run_event";

/// Generic [`RoomBadge::kind`] managed by the Tasks plugin.
pub const TASK_BADGE_KIND: &str = "task_status";

/// Priority assigned to task context frames packed into `before_turn_context`.
const TURN_CONTEXT_PRIORITY: u16 = 70;

/// Maximum number of active plan steps rendered in a pre-turn context frame.
const MAX_CONTEXT_PLAN_STEPS: usize = 8;

/// Maximum number of open checks rendered in a pre-turn context frame.
const MAX_CONTEXT_CHECKS: usize = 8;

/// Lifecycle hook handler for `opensecond-plugin-tasks`.
///
/// Dependencies are bound lazily during plugin initialization via [`Self::bind_store`],
/// [`Self::bind_room_badges`], and [`Self::bind_events`]. Unbound dependencies degrade safely to
/// no-ops so hooks never panic or fail startup before `init`.
#[derive(Clone, Debug, Default)]
pub struct TasksHooks {
    store: Arc<OnceLock<TasksStore>>,
    room_badges: Arc<OnceLock<Arc<dyn RoomBadgePort>>>,
    events: Arc<OnceLock<KernelEventPublisher>>,
}

impl TasksHooks {
    /// Creates an unbound [`TasksHooks`] instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the [`TasksStore`] used for plugin-private `SQLite` reads and writes.
    pub fn bind_store(&self, store: TasksStore) {
        drop(self.store.set(store));
    }

    /// Binds the kernel [`RoomBadgePort`] used to set and clear room status badges.
    pub fn bind_room_badges(&self, badges: Arc<dyn RoomBadgePort>) {
        drop(self.room_badges.set(badges));
    }

    /// Binds the [`KernelEventPublisher`] used to publish `tasks.*` plugin events.
    pub fn bind_events(&self, events: KernelEventPublisher) {
        drop(self.events.set(events));
    }

    fn emit_event(&self, topic: &str, payload: Value) {
        if let Some(publisher) = self.events.get()
            && let Err(err) = publisher.publish(topic, payload)
        {
            tracing::warn!(topic, %err, "failed to publish tasks plugin event");
        }
    }

    async fn clear_room_badges(&self, room_id: RoomId) {
        let Some(badges) = self.room_badges.get() else {
            return;
        };

        let existing = match badges.badges_for_room(room_id).await {
            Ok(list) => list,
            Err(err) => {
                tracing::warn!(
                    room_id = room_id.get(),
                    %err,
                    "failed to list room badges before clearing"
                );
                Vec::new()
            }
        };

        let mut cleared_default = false;
        for badge in existing {
            if badge.plugin_id != TASKS_PLUGIN_ID {
                continue;
            }
            if badge.kind == TASK_BADGE_KIND {
                cleared_default = true;
            }
            if let Err(err) = badges
                .clear_badge(TASKS_PLUGIN_ID, room_id, &badge.kind)
                .await
            {
                tracing::warn!(
                    room_id = room_id.get(),
                    kind = %badge.kind,
                    %err,
                    "failed to clear tasks room badge"
                );
            }
        }

        if !cleared_default
            && let Err(err) = badges
                .clear_badge(TASKS_PLUGIN_ID, room_id, TASK_BADGE_KIND)
                .await
        {
            tracing::warn!(
                room_id = room_id.get(),
                %err,
                "failed to clear default tasks room badge"
            );
        }
    }

    async fn update_run_badge(&self, event: &RunLifecycleEvent) {
        let Some(badges) = self.room_badges.get() else {
            return;
        };

        let (label, count, tone) = match event.kind {
            RunLifecycleKind::Started => ("Working", 0, "info"),
            RunLifecycleKind::WaitingForApproval => ("Needs you", 1, "warning"),
            RunLifecycleKind::Completed => ("Done", 0, "neutral"),
            RunLifecycleKind::Failed => ("Failed", 1, "danger"),
            RunLifecycleKind::Cancelled => ("Canceled", 0, "neutral"),
        };

        let badge = RoomBadge {
            plugin_id: TASKS_PLUGIN_ID.to_owned(),
            room_id: event.room_id,
            kind: TASK_BADGE_KIND.to_owned(),
            label: label.to_owned(),
            count,
            tone: tone.to_owned(),
            updated_at: timestamp_to_api(event.occurred_at).as_str().to_owned(),
        };

        if let Err(err) = badges.set_badge(badge).await {
            tracing::warn!(
                room_id = event.room_id.get(),
                run_id = %event.run_id,
                %err,
                "failed to update tasks room badge on run event"
            );
        }
    }
}

/// Registers all five [`TasksHooks`] handlers with `hooks`.
///
/// # Errors
///
/// Returns [`PluginError`] if the plugin manifest does not declare any of the required hooks or
/// capabilities (`before_turn_context`, `after_turn`, `on_run_event`, `on_room_deleted`,
/// `on_space_deleted`).
pub fn register(
    hooks: &mut HookRegistrar<'_>,
    handler: Arc<TasksHooks>,
) -> Result<(), PluginError> {
    hooks.on_before_turn_context(Arc::clone(&handler) as Arc<dyn BeforeTurnContextHook>)?;
    hooks.on_after_turn(Arc::clone(&handler) as Arc<dyn AfterTurnHook>)?;
    hooks.on_run_event(Arc::clone(&handler) as Arc<dyn RunEventHook>)?;
    hooks.on_room_deleted(Arc::clone(&handler) as Arc<dyn RoomDeletedHook>)?;
    hooks.on_space_deleted(handler as Arc<dyn SpaceDeletedHook>)?;
    Ok(())
}

impl RoomDeletedHook for TasksHooks {
    fn on_room_deleted<'a>(
        &'a self,
        event: &'a RoomDeletedEvent,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            if let Some(store) = self.store.get() {
                store.on_room_deleted(event.room_id.get()).await?;
            }
            self.clear_room_badges(event.room_id).await;
            self.emit_event(
                TOPIC_ROOM_DELETED,
                json!({
                    "roomId": event.room_id.get(),
                    "spaceId": event.space_id.map(SpaceId::get),
                    "occurredAt": timestamp_to_api(event.occurred_at).as_str(),
                }),
            );
            Ok(())
        })
    }
}

impl SpaceDeletedHook for TasksHooks {
    fn on_space_deleted<'a>(
        &'a self,
        event: &'a SpaceDeletedEvent,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            if let Some(store) = self.store.get() {
                store.on_space_deleted(event.space_id.get()).await?;
            }
            self.emit_event(
                TOPIC_SPACE_DELETED,
                json!({
                    "spaceId": event.space_id.get(),
                    "occurredAt": timestamp_to_api(event.occurred_at).as_str(),
                }),
            );
            Ok(())
        })
    }
}

impl RunEventHook for TasksHooks {
    fn on_run_event<'a>(
        &'a self,
        event: &'a RunLifecycleEvent,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            let run_state = run_lifecycle_word(event.kind);
            let now_ms = event.occurred_at.as_millisecond();

            if let Some(store) = self.store.get() {
                let thread_work = store.get_by_room(event.room_id.get()).await?;
                let task_id = thread_work.as_ref().map(|row| row.task_id);
                let space_id = event
                    .space_id
                    .map(SpaceId::get)
                    .or_else(|| thread_work.as_ref().map(|row| row.space_id));

                upsert_run_link(store, event, task_id, space_id, run_state, now_ms).await?;

                if let Some(work) = thread_work.as_ref() {
                    apply_run_event_to_thread_work(store, work, event, now_ms).await?;
                }
            }

            self.update_run_badge(event).await;
            self.emit_event(
                TOPIC_RUN_EVENT,
                json!({
                    "runId": event.run_id,
                    "roomId": event.room_id.get(),
                    "spaceId": event.space_id.map(SpaceId::get),
                    "kind": run_state,
                    "summary": event.summary,
                    "occurredAt": timestamp_to_api(event.occurred_at).as_str(),
                }),
            );
            Ok(())
        })
    }
}

impl BeforeTurnContextHook for TasksHooks {
    fn before_turn_context<'a>(
        &'a self,
        input: &'a TurnContextInput,
    ) -> BoxFuture<'a, Result<Vec<ContextFrame>, PluginError>> {
        Box::pin(async move {
            if input.remaining_token_budget == 0 {
                return Ok(Vec::new());
            }
            let Some(store) = self.store.get() else {
                return Ok(Vec::new());
            };

            let room_id = input.room.get();
            let work = store.get_by_room(room_id).await?;
            let steps = store.list_plan_steps(room_id).await?;
            if work.is_none() && steps.is_empty() {
                return Ok(Vec::new());
            }
            let checks = store.list_checks(room_id).await?;

            let raw_content = format_turn_context(room_id, work.as_ref(), &steps, &checks);
            let (content, estimated_tokens) =
                truncate_to_budget(raw_content, input.remaining_token_budget);

            Ok(vec![ContextFrame {
                id: format!("tasks:room:{room_id}"),
                source_plugin: Cow::Borrowed(TASKS_PLUGIN_ID),
                priority: TURN_CONTEXT_PRIORITY,
                estimated_tokens,
                content,
                ttl_turns: 1,
            }])
        })
    }
}

impl AfterTurnHook for TasksHooks {
    fn after_turn<'a>(
        &'a self,
        event: &'a TurnCompletedEvent,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            if event.author_is_guest {
                return Ok(());
            }
            let Some(store) = self.store.get() else {
                return Ok(());
            };

            let room_id = event.room.get();
            let Some(work) = store.get_by_room(room_id).await? else {
                return Ok(());
            };

            let completed_ms = event.completed_at.as_millisecond();
            let is_closed = is_terminal_status(&work.status);
            let unplanned_turn = if !is_closed && matches!(event.outcome, TurnOutcome::Replied) {
                let steps = store.list_plan_steps(room_id).await?;
                if steps.is_empty() {
                    let next = work.unplanned_turn.unwrap_or(0).saturating_add(1);
                    Some(Some(next))
                } else {
                    None
                }
            } else {
                None
            };

            store
                .update_thread_work(
                    room_id,
                    &ThreadWorkPatch {
                        updated: Some(completed_ms),
                        unplanned_turn,
                        ..ThreadWorkPatch::default()
                    },
                )
                .await?;
            Ok(())
        })
    }
}

const fn run_lifecycle_word(kind: RunLifecycleKind) -> &'static str {
    match kind {
        RunLifecycleKind::Started => "running",
        RunLifecycleKind::WaitingForApproval => "waiting",
        RunLifecycleKind::Completed => "completed",
        RunLifecycleKind::Failed => "failed",
        RunLifecycleKind::Cancelled => "cancelled",
    }
}

fn is_terminal_status(status: &str) -> bool {
    matches!(status, "done" | "canceled" | "cancelled")
}

async fn upsert_run_link(
    store: &TasksStore,
    event: &RunLifecycleEvent,
    task_id: Option<i64>,
    space_id: Option<i64>,
    run_state: &str,
    now_ms: i64,
) -> Result<(), PluginError> {
    let existing = store
        .handle()
        .query(
            "SELECT id FROM plugin_tasks_room_links \
             WHERE run_id = ? OR room_id = ? \
             ORDER BY CASE WHEN run_id = ? THEN 0 ELSE 1 END, id ASC LIMIT 1",
            vec![
                SqlParam::Text(event.run_id.clone()),
                SqlParam::Integer(event.room_id.get()),
                SqlParam::Text(event.run_id.clone()),
            ],
        )
        .await?;

    if let Some(row) = existing.first() {
        let link_id = row_i64(row, "id")?;
        store
            .handle()
            .execute(
                "UPDATE plugin_tasks_room_links \
                 SET run_id = ?, space_id = COALESCE(?, space_id), \
                     task_id = COALESCE(?, task_id), last_state = ?, \
                     last_summary = ?, updated_at_ms = ? \
                 WHERE id = ?",
                vec![
                    SqlParam::Text(event.run_id.clone()),
                    SqlParam::from(space_id),
                    SqlParam::from(task_id),
                    SqlParam::Text(run_state.to_owned()),
                    SqlParam::from(event.summary.clone()),
                    SqlParam::Integer(now_ms),
                    SqlParam::Integer(link_id),
                ],
            )
            .await?;
    } else {
        store
            .handle()
            .execute(
                "INSERT INTO plugin_tasks_room_links \
                 (room_id, space_id, task_id, run_id, relation, last_state, \
                  last_summary, created_at_ms, updated_at_ms) \
                 VALUES (?, ?, ?, ?, 'run', ?, ?, ?, ?)",
                vec![
                    SqlParam::Integer(event.room_id.get()),
                    SqlParam::from(space_id),
                    SqlParam::from(task_id),
                    SqlParam::Text(event.run_id.clone()),
                    SqlParam::Text(run_state.to_owned()),
                    SqlParam::from(event.summary.clone()),
                    SqlParam::Integer(now_ms),
                    SqlParam::Integer(now_ms),
                ],
            )
            .await?;
    }

    Ok(())
}

async fn apply_run_event_to_thread_work(
    store: &TasksStore,
    work: &ThreadWorkRow,
    event: &RunLifecycleEvent,
    now_ms: i64,
) -> Result<(), PluginError> {
    if is_terminal_status(&work.status) {
        return Ok(());
    }

    let mut patch = ThreadWorkPatch {
        updated: Some(now_ms),
        last_note: event.summary.as_ref().map(|text| Some(text.clone())),
        ..ThreadWorkPatch::default()
    };

    match event.kind {
        RunLifecycleKind::Started => {
            if matches!(work.status.as_str(), "open" | "todo") {
                patch.status = Some("working".to_owned());
                if work.work_status.is_some() {
                    patch.work_status = Some(Some("working".to_owned()));
                }
            }
        }
        RunLifecycleKind::WaitingForApproval => {
            patch.status = Some("waiting".to_owned());
            patch.last_ask = Some(Some(now_ms));
            patch.action =
                Some(Some(event.summary.clone().unwrap_or_else(|| {
                    "Run waiting for owner approval".to_owned()
                })));
        }
        RunLifecycleKind::Completed => {
            patch.status = Some("done".to_owned());
            patch.done_at = Some(Some(now_ms));
            if work.first_done_at.is_none() {
                patch.first_done_at = Some(Some(now_ms));
            }
            patch.closure_kind = Some(Some("completed".to_owned()));
            patch.action = Some(None);
            if work.work_status.is_some() {
                patch.work_status = Some(Some("done".to_owned()));
            }
        }
        RunLifecycleKind::Failed => {
            patch.status = Some("waiting".to_owned());
            patch.last_ask = Some(Some(now_ms));
            patch.action = Some(Some(
                event
                    .summary
                    .clone()
                    .unwrap_or_else(|| "Background run failed".to_owned()),
            ));
        }
        RunLifecycleKind::Cancelled => {
            patch.status = Some("canceled".to_owned());
            patch.closure_kind = Some(Some("cancelled".to_owned()));
            patch.action = Some(None);
            if work.work_status.is_some() {
                patch.work_status = Some(Some("canceled".to_owned()));
            }
        }
    }

    store.update_thread_work(work.room_id, &patch).await?;
    Ok(())
}

fn format_turn_context(
    room_id: i64,
    work: Option<&ThreadWorkRow>,
    steps: &[PlanStepRow],
    checks: &[WorkCheckRow],
) -> String {
    let mut lines: Vec<String> = Vec::new();

    if let Some(task) = work {
        lines.push(format!("## Task T-{}: {}", task.task_id, task.title));

        let mut meta = vec![format!("status: {}", task.status)];
        if let Some(ws) = task.work_status.as_deref()
            && ws != task.status
        {
            meta.push(format!("stage: {ws}"));
        }
        meta.push(format!("priority: {}", task.priority));
        if let Some(due) = task.due.as_deref() {
            if task.hard {
                meta.push(format!("due: {due} (hard)"));
            } else {
                meta.push(format!("due: {due}"));
            }
        }
        if task.today {
            meta.push("today: yes".to_owned());
        }
        lines.push(meta.join(" | "));

        if let Some(action) = task.action.as_deref().filter(|s| !s.trim().is_empty()) {
            lines.push(format!("Pending ask: {action}"));
        }
    } else {
        lines.push(format!("## Task Plan (room {room_id})"));
    }

    if !steps.is_empty() {
        let total = steps.iter().filter(|s| s.state != "skipped").count();
        let done = steps.iter().filter(|s| s.state == "done").count();
        let active: Vec<&PlanStepRow> = steps
            .iter()
            .filter(|s| !matches!(s.state.as_str(), "done" | "skipped"))
            .collect();
        lines.push(format!("Active plan steps ({done}/{total} done):"));
        for step in active.iter().take(MAX_CONTEXT_PLAN_STEPS) {
            if let Some(reason) = step
                .blocked_reason
                .as_deref()
                .filter(|r| !r.trim().is_empty())
            {
                lines.push(format!(
                    "- [{}] #{} {} (blocked: {reason})",
                    step.state, step.step, step.title
                ));
            } else {
                lines.push(format!("- [{}] #{} {}", step.state, step.step, step.title));
            }
        }
        if active.len() > MAX_CONTEXT_PLAN_STEPS {
            let remaining = active.len() - MAX_CONTEXT_PLAN_STEPS;
            lines.push(format!("- ... and {remaining} more active step(s)"));
        }
    }

    let open_checks: Vec<&WorkCheckRow> = checks
        .iter()
        .filter(|c| !matches!(c.status.as_str(), "passed" | "waived"))
        .collect();
    if !open_checks.is_empty() {
        lines.push(format!(
            "Open checks ({}/{}):",
            open_checks.len(),
            checks.len()
        ));
        for check in open_checks.iter().take(MAX_CONTEXT_CHECKS) {
            let req = if check.required { ", required" } else { "" };
            lines.push(format!("- [{}{req}] {}", check.status, check.label));
        }
        if open_checks.len() > MAX_CONTEXT_CHECKS {
            let remaining = open_checks.len() - MAX_CONTEXT_CHECKS;
            lines.push(format!("- ... and {remaining} more open check(s)"));
        }
    }

    lines.join("\n")
}

fn truncate_to_budget(content: String, remaining_token_budget: u32) -> (String, u32) {
    let estimated = u32::try_from(content.len().div_ceil(4))
        .unwrap_or(u32::MAX)
        .max(1);
    if estimated <= remaining_token_budget {
        return (content, estimated);
    }

    let max_bytes = usize::try_from(remaining_token_budget)
        .unwrap_or(usize::MAX)
        .saturating_mul(4);
    let mut end = max_bytes.min(content.len());
    while end > 0 && !content.is_char_boundary(end) {
        end -= 1;
    }
    let mut truncated = content[..end].to_owned();
    if truncated.len() >= 3 {
        let mut cut = truncated.len() - 3;
        while cut > 0 && !truncated.is_char_boundary(cut) {
            cut -= 1;
        }
        truncated.truncate(cut);
        truncated.push_str("...");
    }
    let tokens = u32::try_from(truncated.len().div_ceil(4))
        .unwrap_or(remaining_token_budget)
        .clamp(1, remaining_token_budget);
    (truncated, tokens)
}

#[cfg(test)]
mod tests {
    use std::sync::{Mutex, PoisonError};

    use jiff::Timestamp;
    use opensecond_core::MessageId;
    use opensecond_core::memory::recall::ReadableScope;
    use opensecond_plugin_sdk::{
        Capability, EventPublisher, HookKind, PluginEvent, PluginManifest,
    };

    use super::*;
    use crate::store::plan::NewPlanStep;
    use crate::store::scopes::NewGoal;
    use crate::store::tasks::NewThreadWork;
    use crate::store::test_sqlite::test_store;
    use crate::store::work_items::NewWorkCheck;

    #[derive(Debug, Default)]
    struct RecordingBadges {
        badges: Mutex<Vec<RoomBadge>>,
        cleared: Mutex<Vec<(String, i64, String)>>,
    }

    impl RoomBadgePort for RecordingBadges {
        fn set_badge(&self, badge: RoomBadge) -> BoxFuture<'_, Result<(), PluginError>> {
            let mut guard = self.badges.lock().unwrap_or_else(PoisonError::into_inner);
            guard.retain(|b| {
                !(b.plugin_id == badge.plugin_id
                    && b.room_id == badge.room_id
                    && b.kind == badge.kind)
            });
            guard.push(badge);
            Box::pin(async { Ok(()) })
        }

        fn clear_badge<'a>(
            &'a self,
            plugin_id: &'a str,
            room_id: RoomId,
            kind: &'a str,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            self.cleared
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .push((plugin_id.to_owned(), room_id.get(), kind.to_owned()));
            let mut guard = self.badges.lock().unwrap_or_else(PoisonError::into_inner);
            guard.retain(|b| !(b.plugin_id == plugin_id && b.room_id == room_id && b.kind == kind));
            Box::pin(async { Ok(()) })
        }

        fn badges_for_room(
            &self,
            room_id: RoomId,
        ) -> BoxFuture<'_, Result<Vec<RoomBadge>, PluginError>> {
            let list = self
                .badges
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .iter()
                .filter(|b| b.room_id == room_id)
                .cloned()
                .collect();
            Box::pin(async move { Ok(list) })
        }

        fn badges_for_rooms<'a>(
            &'a self,
            room_ids: &'a [RoomId],
        ) -> BoxFuture<'a, Result<Vec<RoomBadge>, PluginError>> {
            let list = self
                .badges
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .iter()
                .filter(|b| room_ids.contains(&b.room_id))
                .cloned()
                .collect();
            Box::pin(async move { Ok(list) })
        }
    }

    #[derive(Debug, Default)]
    struct RecordingEvents {
        published: Mutex<Vec<PluginEvent>>,
    }

    impl EventPublisher for RecordingEvents {
        fn publish(&self, event: PluginEvent) -> Result<(), PluginError> {
            self.published
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .push(event);
            Ok(())
        }
    }

    fn test_timestamp(ms: i64) -> Result<Timestamp, PluginError> {
        Timestamp::from_millisecond(ms)
            .map_err(|err| PluginError::Internal(format!("invalid test timestamp: {err}")))
    }

    #[test]
    fn register_wires_all_five_hooks() -> Result<(), PluginError> {
        const MANIFEST: PluginManifest = PluginManifest {
            id: Cow::Borrowed(TASKS_PLUGIN_ID),
            name: Cow::Borrowed("Tasks"),
            version: Cow::Borrowed("0.1.0"),
            description: Cow::Borrowed("Tasks hook registration test"),
            capabilities: Cow::Borrowed(&[
                Capability::InjectTurnContext,
                Capability::ObserveTurns,
                Capability::ReadRooms,
            ]),
            hooks: Cow::Borrowed(&[
                HookKind::BeforeTurnContext,
                HookKind::AfterTurn,
                HookKind::OnRunEvent,
                HookKind::OnRoomDeleted,
                HookKind::OnSpaceDeleted,
            ]),
            migrations: Cow::Borrowed(&[]),
            ui_slots: Cow::Borrowed(&[]),
            settings_schema: None,
            default_enabled: true,
        };

        let mut registrar = HookRegistrar::new(&MANIFEST);
        register(&mut registrar, Arc::new(TasksHooks::new()))?;
        let regs = registrar.into_registrations();
        assert_eq!(regs.before_turn_context.len(), 1);
        assert_eq!(regs.after_turn.len(), 1);
        assert_eq!(regs.on_run_event.len(), 1);
        assert_eq!(regs.on_room_deleted.len(), 1);
        assert_eq!(regs.on_space_deleted.len(), 1);
        Ok(())
    }

    #[tokio::test]
    async fn room_deleted_hook_cleans_store_badges_and_emits_event() -> Result<(), PluginError> {
        let store = test_store().await?;
        let badges = Arc::new(RecordingBadges::default());
        let events = Arc::new(RecordingEvents::default());

        let hooks = TasksHooks::new();
        hooks.bind_store(store.clone());
        hooks.bind_room_badges(Arc::clone(&badges) as Arc<dyn RoomBadgePort>);
        hooks.bind_events(KernelEventPublisher::new(
            TASKS_PLUGIN_ID,
            Arc::clone(&events) as Arc<dyn EventPublisher>,
        ));

        store
            .create_thread_work(&NewThreadWork {
                room_id: 55,
                space_id: 3,
                title: "Delete me".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;
        badges
            .set_badge(RoomBadge {
                plugin_id: TASKS_PLUGIN_ID.to_owned(),
                room_id: RoomId::new(55),
                kind: TASK_BADGE_KIND.to_owned(),
                label: "Working".to_owned(),
                count: 0,
                tone: "info".to_owned(),
                updated_at: "2027-01-01T00:00:00.000Z".to_owned(),
            })
            .await?;

        hooks
            .on_room_deleted(&RoomDeletedEvent {
                room_id: RoomId::new(55),
                space_id: Some(SpaceId::new(3)),
                occurred_at: test_timestamp(1_798_761_600_000)?,
            })
            .await?;

        assert!(store.get_by_room(55).await?.is_none());
        assert_eq!(badges.badges_for_room(RoomId::new(55)).await?.len(), 0);
        let cleared = badges
            .cleared
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        assert_eq!(
            cleared,
            vec![(TASKS_PLUGIN_ID.to_owned(), 55, TASK_BADGE_KIND.to_owned())]
        );

        let published = events
            .published
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        assert_eq!(published.len(), 1);
        assert_eq!(published[0].topic, TOPIC_ROOM_DELETED);
        assert_eq!(published[0].payload["roomId"], 55);
        assert_eq!(published[0].payload["spaceId"], 3);
        Ok(())
    }

    #[tokio::test]
    async fn space_deleted_hook_cleans_space_and_emits_event() -> Result<(), PluginError> {
        let store = test_store().await?;
        let events = Arc::new(RecordingEvents::default());

        let hooks = TasksHooks::new();
        hooks.bind_store(store.clone());
        hooks.bind_events(KernelEventPublisher::new(
            TASKS_PLUGIN_ID,
            Arc::clone(&events) as Arc<dyn EventPublisher>,
        ));

        store
            .create_thread_work(&NewThreadWork {
                room_id: 71,
                space_id: 12,
                title: "Space work".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;
        let goal = store
            .create_goal(&NewGoal {
                space_id: Some(12),
                title: "Space goal".to_owned(),
                status: "active".to_owned(),
                created_at_ms: 100,
                updated_at_ms: 100,
                ..NewGoal::default()
            })
            .await?;

        hooks
            .on_space_deleted(&SpaceDeletedEvent {
                space_id: SpaceId::new(12),
                occurred_at: test_timestamp(1_798_761_600_000)?,
            })
            .await?;

        assert!(store.get_by_room(71).await?.is_none());
        assert!(store.get_goal(goal.id).await?.is_none());
        let published = events
            .published
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        assert_eq!(published.len(), 1);
        assert_eq!(published[0].topic, TOPIC_SPACE_DELETED);
        assert_eq!(published[0].payload["spaceId"], 12);
        Ok(())
    }

    #[tokio::test]
    async fn run_event_hook_updates_links_thread_work_badge_and_events() -> Result<(), PluginError>
    {
        let store = test_store().await?;
        let badges = Arc::new(RecordingBadges::default());
        let events = Arc::new(RecordingEvents::default());

        let hooks = TasksHooks::new();
        hooks.bind_store(store.clone());
        hooks.bind_room_badges(Arc::clone(&badges) as Arc<dyn RoomBadgePort>);
        hooks.bind_events(KernelEventPublisher::new(
            TASKS_PLUGIN_ID,
            Arc::clone(&events) as Arc<dyn EventPublisher>,
        ));

        store
            .create_thread_work(&NewThreadWork {
                room_id: 88,
                space_id: 2,
                title: "Deploy pipeline".to_owned(),
                status: "todo".to_owned(),
                ..NewThreadWork::default()
            })
            .await?;

        hooks
            .on_run_event(&RunLifecycleEvent {
                run_id: "run-42".to_owned(),
                room_id: RoomId::new(88),
                space_id: Some(SpaceId::new(2)),
                kind: RunLifecycleKind::WaitingForApproval,
                summary: Some("Approve production rollout?".to_owned()),
                occurred_at: test_timestamp(1_798_761_601_000)?,
            })
            .await?;

        let Some(waiting_row) = store.get_by_room(88).await? else {
            return Err(PluginError::Storage("expected room 88 row".to_owned()));
        };
        assert_eq!(waiting_row.status, "waiting");
        assert_eq!(
            waiting_row.action.as_deref(),
            Some("Approve production rollout?")
        );

        let room_badges = badges.badges_for_room(RoomId::new(88)).await?;
        assert_eq!(room_badges.len(), 1);
        assert_eq!(room_badges[0].label, "Needs you");
        assert_eq!(room_badges[0].count, 1);
        assert_eq!(room_badges[0].tone, "warning");

        hooks
            .on_run_event(&RunLifecycleEvent {
                run_id: "run-42".to_owned(),
                room_id: RoomId::new(88),
                space_id: Some(SpaceId::new(2)),
                kind: RunLifecycleKind::Completed,
                summary: Some("Rollout complete".to_owned()),
                occurred_at: test_timestamp(1_798_761_605_000)?,
            })
            .await?;

        let Some(done_row) = store.get_by_room(88).await? else {
            return Err(PluginError::Storage("expected room 88 row".to_owned()));
        };
        assert_eq!(done_row.status, "done");
        assert_eq!(done_row.done_at, Some(1_798_761_605_000));
        assert_eq!(done_row.action, None);

        let links = store
            .handle()
            .query(
                "SELECT last_state, last_summary FROM plugin_tasks_room_links WHERE room_id = ?",
                vec![SqlParam::Integer(88)],
            )
            .await?;
        assert_eq!(links.len(), 1);
        assert_eq!(
            links[0].get("last_state").and_then(Value::as_str),
            Some("completed")
        );
        assert_eq!(
            links[0].get("last_summary").and_then(Value::as_str),
            Some("Rollout complete")
        );

        let published = events
            .published
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        assert_eq!(published.len(), 2);
        assert_eq!(published[0].topic, TOPIC_RUN_EVENT);
        assert_eq!(published[0].payload["kind"], "waiting");
        assert_eq!(published[1].payload["kind"], "completed");
        Ok(())
    }

    #[tokio::test]
    async fn before_turn_context_summarizes_task_plan_and_checks() -> Result<(), PluginError> {
        let store = test_store().await?;
        let hooks = TasksHooks::new();
        hooks.bind_store(store.clone());

        let work = store
            .create_thread_work(&NewThreadWork {
                room_id: 91,
                title: "Ship plugin hooks".to_owned(),
                status: "working".to_owned(),
                priority: 1,
                due: Some("2027-01-10".to_owned()),
                hard: true,
                ..NewThreadWork::default()
            })
            .await?;
        store
            .replace_plan(
                91,
                work.task_id,
                &[
                    NewPlanStep {
                        step: 1,
                        position: 0,
                        title: "Write store".to_owned(),
                        state: "done".to_owned(),
                        ..NewPlanStep::default()
                    },
                    NewPlanStep {
                        step: 2,
                        position: 1,
                        title: "Wire hooks".to_owned(),
                        state: "doing".to_owned(),
                        ..NewPlanStep::default()
                    },
                ],
                1000,
            )
            .await?;
        store
            .add_check(&NewWorkCheck {
                thread_id: 91,
                kind: "ci".to_owned(),
                label: "Clippy pedantic".to_owned(),
                required: true,
                status: "pending".to_owned(),
                created_at_ms: 1000,
                updated_at_ms: 1000,
                ..NewWorkCheck::default()
            })
            .await?;

        let input = TurnContextInput {
            room: RoomId::new(91),
            message_id: MessageId::new(1),
            prompt_preview: "status?".to_owned(),
            active_task_id: None,
            project: None,
            remaining_token_budget: 512,
            actor_agent_id: None,
            readable_scope: ReadableScope::Space {
                space: SpaceId::PERSONAL,
                room_cutoff: None,
            },
            has_guests_in_room: false,
        };

        let frames = hooks.before_turn_context(&input).await?;
        assert_eq!(frames.len(), 1);
        assert_eq!(frames[0].source_plugin, TASKS_PLUGIN_ID);
        assert!(frames[0].content.contains("Ship plugin hooks"));
        assert!(frames[0].content.contains("status: working"));
        assert!(frames[0].content.contains("priority: 1"));
        assert!(frames[0].content.contains("due: 2027-01-10 (hard)"));
        assert!(frames[0].content.contains("Wire hooks"));
        assert!(frames[0].content.contains("Clippy pedantic"));

        // Room without work row or plan steps emits no frames.
        let empty_input = TurnContextInput {
            room: RoomId::new(999),
            ..input
        };
        assert_eq!(hooks.before_turn_context(&empty_input).await?.len(), 0);
        Ok(())
    }

    #[tokio::test]
    async fn after_turn_updates_timestamp_and_unplanned_turn() -> Result<(), PluginError> {
        let store = test_store().await?;
        let hooks = TasksHooks::new();
        hooks.bind_store(store.clone());

        let work = store
            .create_thread_work(&NewThreadWork {
                room_id: 95,
                title: "Investigate latency".to_owned(),
                status: "working".to_owned(),
                updated: 100,
                ..NewThreadWork::default()
            })
            .await?;

        // First turn without a plan increments unplanned_turn to 1.
        hooks
            .after_turn(&TurnCompletedEvent {
                room: RoomId::new(95),
                prompt_message_id: MessageId::new(10),
                reply_message_id: Some(MessageId::new(11)),
                outcome: TurnOutcome::Replied,
                reply_preview: Some("Looked at traces".to_owned()),
                tool_count: 2,
                completed_at: test_timestamp(2_000)?,
                usage: None,
                author_is_guest: false,
            })
            .await?;

        let Some(after_first) = store.get_by_room(95).await? else {
            return Err(PluginError::Storage("expected room 95 row".to_owned()));
        };
        assert_eq!(after_first.updated, 2_000);
        assert_eq!(after_first.unplanned_turn, Some(1));

        // Once a plan exists, subsequent turns still advance `updated` without bumping `unplanned_turn`.
        store
            .replace_plan(
                95,
                work.task_id,
                &[NewPlanStep {
                    step: 1,
                    title: "Profile queries".to_owned(),
                    ..NewPlanStep::default()
                }],
                2_100,
            )
            .await?;

        hooks
            .after_turn(&TurnCompletedEvent {
                room: RoomId::new(95),
                prompt_message_id: MessageId::new(12),
                reply_message_id: Some(MessageId::new(13)),
                outcome: TurnOutcome::Replied,
                reply_preview: Some("Profiled".to_owned()),
                tool_count: 1,
                completed_at: test_timestamp(3_000)?,
                usage: None,
                author_is_guest: false,
            })
            .await?;

        let Some(after_second) = store.get_by_room(95).await? else {
            return Err(PluginError::Storage("expected room 95 row".to_owned()));
        };
        assert_eq!(after_second.updated, 3_000);
        assert_eq!(after_second.unplanned_turn, Some(1));
        Ok(())
    }
}
