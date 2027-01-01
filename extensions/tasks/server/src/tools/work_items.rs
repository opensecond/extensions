//! Work-item lifecycle `MCP` tools (`thread_link_pr`, `thread_add_check`, `thread_link_relation`,
//! `thread_assign_helper`) and shared `DoD`-gated completion helpers.

use std::collections::BTreeMap;

use futures_util::future::BoxFuture;
use opensecond_api::work_items::{
    ActorKind as ApiActorKind, AssignmentRole as ApiAssignmentRole, CheckKind as ApiCheckKind,
    RelationKind as ApiRelationKind,
};
use opensecond_core::agents::AgentId;
use opensecond_core::work_item::{
    ActorKind, AssignmentRole, CheckKind, CheckStatus, ChildWorkItem, ClosureKind, DoneResolution,
    EvidenceTrustLevel, PrincipalKind, RelationEdge, RelationKind, WorkActor, WorkAssignment,
    WorkCheck, WorkEventKind, WorkStatus, canonicalize_github_repo, format_pr_target_ref,
    validate_assignment, validate_relation_acyclic,
};
use opensecond_plugin_sdk::{
    PluginError, PluginTool, PluginToolContext, PluginToolOutput, PluginToolRegistrar, ToolScope,
};
use serde::Deserialize;
use serde_json::{Value, json};

use super::{TasksToolsContext, ThreadArg, resolve_thread_row, task_key};
use crate::domain::work_items::demote_agent_done_to_in_review;
use crate::store::tasks::{TaskLinkRow, ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow};
use crate::store::work_items::{
    NewWorkAssignment, NewWorkCheck, NewWorkEvent, NewWorkEvidence, NewWorkRelation, WorkCheckRow,
};
use crate::store::{TasksStore, row_i64, row_str};

const fn api_check_kind_to_core(kind: ApiCheckKind) -> CheckKind {
    match kind {
        ApiCheckKind::ChildrenDone => CheckKind::ChildrenDone,
        ApiCheckKind::PrMerged => CheckKind::PrMerged,
        ApiCheckKind::CiGreen => CheckKind::CiGreen,
        ApiCheckKind::OwnerAccepted => CheckKind::OwnerAccepted,
        ApiCheckKind::ArtifactAttached => CheckKind::ArtifactAttached,
        ApiCheckKind::Custom => CheckKind::Custom,
    }
}

const fn api_relation_kind_to_core(kind: ApiRelationKind) -> RelationKind {
    match kind {
        ApiRelationKind::Blocks => RelationKind::Blocks,
        ApiRelationKind::DependsOn => RelationKind::DependsOn,
        ApiRelationKind::RegressionOf => RelationKind::RegressionOf,
        ApiRelationKind::Duplicates => RelationKind::Duplicates,
        ApiRelationKind::RelatesTo => RelationKind::RelatesTo,
    }
}

const fn api_assignment_role_to_core(role: ApiAssignmentRole) -> AssignmentRole {
    match role {
        ApiAssignmentRole::Lead => AssignmentRole::Lead,
        ApiAssignmentRole::Contributor => AssignmentRole::Contributor,
        ApiAssignmentRole::Reviewer => AssignmentRole::Reviewer,
        ApiAssignmentRole::Approver => AssignmentRole::Approver,
    }
}

fn api_actor_to_principal(kind: ApiActorKind) -> Result<PrincipalKind, PluginError> {
    match kind {
        ApiActorKind::Human => Ok(PrincipalKind::Human),
        ApiActorKind::Agent => Ok(PrincipalKind::Agent),
        ApiActorKind::Plugin | ApiActorKind::System => Err(PluginError::ToolRefused(
            "principalKind must be \"human\" or \"agent\"".to_owned(),
        )),
    }
}

fn effective_work_status(row: &ThreadWorkRow) -> WorkStatus {
    if let Some(ws) = row.work_status.as_deref().and_then(WorkStatus::parse) {
        return ws;
    }
    match row.status.as_str() {
        "working" | "waiting" => WorkStatus::Working,
        "in_review" => WorkStatus::InReview,
        "done" => WorkStatus::Done,
        "canceled" | "cancelled" => WorkStatus::Canceled,
        "backlog" => WorkStatus::Backlog,
        _ => WorkStatus::Todo,
    }
}

fn convert_check_row(
    row: &WorkCheckRow,
    evidence_trust_by_id: &BTreeMap<i64, EvidenceTrustLevel>,
) -> WorkCheck {
    let kind = CheckKind::parse(&row.kind).unwrap_or(CheckKind::Custom);
    let status = CheckStatus::parse(&row.status).unwrap_or(CheckStatus::Pending);
    let satisfied_trust_level = row
        .satisfied_by_evidence_id
        .and_then(|eid| evidence_trust_by_id.get(&eid).copied());
    let satisfied_by_actor_kind = row
        .satisfied_by_actor_kind
        .as_deref()
        .and_then(ActorKind::parse);
    WorkCheck {
        id: row.id,
        kind,
        label: row.label.clone(),
        target_ref: row.target_ref.clone(),
        required: row.required,
        status,
        satisfied_by_evidence_id: row.satisfied_by_evidence_id,
        satisfied_trust_level,
        satisfied_by_actor_kind,
        waive_reason: row.waive_reason.clone(),
    }
}

fn actor_for_context(ctx: &PluginToolContext, row: &ThreadWorkRow, is_lead: bool) -> WorkActor {
    if let Some(agent_id) = ctx.actor_agent_id.as_ref() {
        let lead = is_lead || row.assignee_agent_id.as_deref() == Some(agent_id.as_str());
        WorkActor::agent(agent_id.as_str(), lead)
    } else if ctx.runner || ctx.worker.is_some() {
        let bound_to_task = ctx.worker.is_some_and(|tid| tid.get() == row.task_id)
            || ctx
                .session
                .as_deref()
                .is_some_and(|s| row.session.as_deref() == Some(s));
        WorkActor::agent("runner", is_lead || bound_to_task)
    } else {
        WorkActor::human_owner("owner")
    }
}

/// Evaluates `DoD` checks and required child items for `row`, closing the task as `done` or
/// demoting it to `in_review` with structured unmet-check details.
pub(super) async fn complete_task_with_dod(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    ctx: &PluginToolContext,
    row: &ThreadWorkRow,
    summary: &str,
    manual_close: bool,
    closed_text: String,
) -> Result<PluginToolOutput, PluginError> {
    let check_rows = store.list_checks(row.room_id).await?;
    let evidence_rows = store.list_evidence(row.room_id).await?;
    let evidence_trust: BTreeMap<i64, EvidenceTrustLevel> = evidence_rows
        .iter()
        .filter_map(|ev| EvidenceTrustLevel::parse(&ev.trust_level).map(|trust| (ev.id, trust)))
        .collect();
    let checks: Vec<WorkCheck> = check_rows
        .iter()
        .map(|c| convert_check_row(c, &evidence_trust))
        .collect();

    let all_rows = store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await?;
    let children: Vec<ChildWorkItem> = all_rows
        .iter()
        .filter(|child| child.parent_thread_id == Some(row.room_id) && child.work_kind != "finding")
        .map(|child| ChildWorkItem {
            thread_id: child.room_id,
            key: task_key(child.task_id),
            title: child.title.clone(),
            stage: effective_work_status(child),
            required: child.child_required,
            depends_on_child_ids: Vec::new(),
        })
        .collect();

    let assignments = store.list_assignments(row.room_id).await?;
    let actor_is_lead = ctx.actor_agent_id.as_ref().is_some_and(|aid| {
        assignments.iter().any(|a| {
            a.role == "lead"
                && a.principal_kind == "agent"
                && a.agent_id.as_deref() == Some(aid.as_str())
        })
    });
    let actor = actor_for_context(ctx, row, actor_is_lead);
    let from_stage = effective_work_status(row);

    let has_required_gate =
        checks.iter().any(|c| c.required) || children.iter().any(|c| c.required);
    let effective_manual_close = manual_close
        || (!has_required_gate && actor.can_manual_close() && !summary.trim().is_empty());

    let resolution = demote_agent_done_to_in_review(
        from_stage,
        &checks,
        &children,
        &actor,
        effective_manual_close,
        Some(summary),
    )
    .map_err(|refusal| PluginError::ToolRefused(refusal.to_string()))?;

    match resolution {
        DoneResolution::Closed {
            closure_kind,
            event_kind,
            ..
        } => {
            record_closed_done(
                store,
                tools_ctx,
                row,
                from_stage,
                &actor,
                summary,
                closure_kind,
                event_kind,
            )
            .await?;
            Ok(PluginToolOutput::text(closed_text))
        }
        DoneResolution::DemotedToInReview {
            already_in_review,
            pending_check_ids,
            failed_check_ids,
            open_child_ids,
            ..
        } => {
            record_demoted_in_review(
                store,
                tools_ctx,
                row,
                from_stage,
                &actor,
                summary,
                &check_rows,
                already_in_review,
                &pending_check_ids,
                &failed_check_ids,
                &open_child_ids,
            )
            .await
        }
    }
}

#[expect(
    clippy::too_many_arguments,
    reason = "records closed status, work event, and plugin notification cleanly"
)]
async fn record_closed_done(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    row: &ThreadWorkRow,
    from_stage: WorkStatus,
    actor: &WorkActor,
    summary: &str,
    closure_kind: ClosureKind,
    event_kind: WorkEventKind,
) -> Result<(), PluginError> {
    let now_ms = tools_ctx.now_ms();
    store
        .set_work_status(row.room_id, "done", Some(closure_kind.as_str()), now_ms)
        .await?;
    store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                status: Some("done".to_owned()),
                done_at: Some(Some(now_ms)),
                action: Some(None),
                decide_by: Some(None),
                last_note: Some(Some(summary.trim().to_owned())),
                updated: Some(now_ms),
                ..ThreadWorkPatch::default()
            },
        )
        .await?;
    store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: event_kind.as_str().to_owned(),
            from_status: Some(from_stage.as_str().to_owned()),
            to_status: Some("done".to_owned()),
            actor_kind: actor.kind.as_str().to_owned(),
            actor_id: actor.id.clone(),
            reason: Some(summary.trim().to_owned()),
            evidence_id: None,
            payload_json: json!({ "closureKind": closure_kind.as_str() }).to_string(),
            idempotency_key: None,
            at_ms: now_ms,
        })
        .await?;
    tools_ctx.emit(
        "tasks.completed",
        json!({
            "roomId": row.room_id,
            "taskId": row.task_id,
            "closureKind": closure_kind.as_str(),
        }),
    );
    Ok(())
}

#[expect(
    clippy::too_many_arguments,
    reason = "records in_review demotion state, audit event, and structured unmet checks response"
)]
async fn record_demoted_in_review(
    store: &TasksStore,
    tools_ctx: &TasksToolsContext,
    row: &ThreadWorkRow,
    from_stage: WorkStatus,
    actor: &WorkActor,
    summary: &str,
    check_rows: &[WorkCheckRow],
    already_in_review: bool,
    pending_check_ids: &[i64],
    failed_check_ids: &[i64],
    open_child_ids: &[i64],
) -> Result<PluginToolOutput, PluginError> {
    let now_ms = tools_ctx.now_ms();
    store
        .set_work_status(row.room_id, "in_review", None, now_ms)
        .await?;
    store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                status: Some("working".to_owned()),
                last_note: Some(Some(summary.trim().to_owned())),
                updated: Some(now_ms),
                ..ThreadWorkPatch::default()
            },
        )
        .await?;
    store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "status_changed".to_owned(),
            from_status: Some(from_stage.as_str().to_owned()),
            to_status: Some("in_review".to_owned()),
            actor_kind: actor.kind.as_str().to_owned(),
            actor_id: actor.id.clone(),
            reason: Some(summary.trim().to_owned()),
            evidence_id: None,
            payload_json: json!({
                "demoted": true,
                "pendingCheckIds": pending_check_ids,
                "failedCheckIds": failed_check_ids,
                "openChildIds": open_child_ids,
            })
            .to_string(),
            idempotency_key: None,
            at_ms: now_ms,
        })
        .await?;
    tools_ctx.emit(
        "tasks.demoted_to_in_review",
        json!({
            "roomId": row.room_id,
            "taskId": row.task_id,
        }),
    );

    let unmet_checks: Vec<Value> = check_rows
        .iter()
        .filter(|c| pending_check_ids.contains(&c.id) || failed_check_ids.contains(&c.id))
        .map(|c| {
            json!({
                "id": c.id,
                "kind": c.kind,
                "label": c.label,
                "status": c.status,
            })
        })
        .collect();

    PluginToolOutput::json(&json!({
        "status": "in_review",
        "threadId": row.room_id,
        "alreadyInReview": already_in_review,
        "unmetChecks": unmet_checks,
        "pendingCheckIds": pending_check_ids,
        "failedCheckIds": failed_check_ids,
        "openChildIds": open_child_ids,
    }))
}

/// Arguments for `thread_link_pr`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
#[serde(rename_all = "camelCase")]
struct ThreadLinkPrArgs {
    /// Target Thread (`thread-<id>`, id, or `T-<n>`); omit inside a worker or runner.
    #[serde(default)]
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Repository slug (`owner/repo`).
    #[garde(length(chars, min = 3, max = 240))]
    repo: String,
    /// Pull request number.
    #[garde(range(min = 1))]
    number: u64,
    /// Optional pull request URL.
    #[serde(default)]
    #[garde(length(chars, max = 2_000))]
    external_uri: Option<String>,
}

/// Binds a pull request as an unverified claim with pending `pr_merged` and `ci_green` checks.
#[derive(Clone, Debug)]
struct ThreadLinkPr {
    ctx: TasksToolsContext,
}

impl PluginTool for ThreadLinkPr {
    type Args = ThreadLinkPrArgs;

    fn name(&self) -> &'static str {
        "thread_link_pr"
    }

    fn description(&self) -> &'static str {
        "Bind a pull request to a Thread as pending pr_merged/ci_green checks (never marks merged)."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = resolve_thread_row(&store, ctx, args.thread.as_ref(), None, false).await?;
            let spec = parse_pr_link_spec(&args)?;
            let now_ms = self.ctx.now_ms();

            let evidence = store
                .upsert_evidence(&NewWorkEvidence {
                    thread_id: row.room_id,
                    kind: "pr".to_owned(),
                    external_uri: spec.external_uri.clone(),
                    external_id: Some(spec.target_ref.clone()),
                    commit_sha: None,
                    state: "open".to_owned(),
                    trust_level: EvidenceTrustLevel::UnverifiedClaim.as_str().to_owned(),
                    source_plugin: "tasks".to_owned(),
                    payload_json: json!({
                        "repo": spec.repo,
                        "number": spec.number,
                        "mergeState": "open",
                    })
                    .to_string(),
                    observed_at_ms: now_ms,
                    updated_at_ms: now_ms,
                })
                .await?;

            store
                .upsert_link(&TaskLinkRow {
                    thread_id: row.room_id,
                    issue: Some(row.task_id),
                    kind: "pr".to_owned(),
                    reference: spec.external_uri.clone(),
                    machine: None,
                })
                .await?;

            let existing_checks = store.list_checks(row.room_id).await?;
            let pr_merged_label = format!("PR #{} merged", spec.number);
            let ci_green_label = format!("CI green on PR #{}", spec.number);
            let pr_merged_check = ensure_pr_check(
                &store,
                &existing_checks,
                row.room_id,
                "pr_merged",
                &pr_merged_label,
                &spec.target_ref,
                now_ms,
            )
            .await?;
            let ci_green_check = ensure_pr_check(
                &store,
                &existing_checks,
                row.room_id,
                "ci_green",
                &ci_green_label,
                &spec.target_ref,
                now_ms,
            )
            .await?;

            record_pr_linked_event(&store, ctx, row.room_id, evidence.id, &spec, now_ms).await?;

            self.ctx.emit(
                "tasks.pr_linked",
                json!({
                    "threadId": row.room_id,
                    "evidenceId": evidence.id,
                    "targetRef": spec.target_ref,
                }),
            );

            PluginToolOutput::json(&json!({
                "threadId": row.room_id,
                "evidenceId": evidence.id,
                "trustLevel": evidence.trust_level,
                "prMergedCheckId": pr_merged_check.id,
                "ciGreenCheckId": ci_green_check.id,
            }))
        })
    }
}

struct PrLinkSpec {
    repo: String,
    number: u64,
    target_ref: String,
    external_uri: String,
}

fn parse_pr_link_spec(args: &ThreadLinkPrArgs) -> Result<PrLinkSpec, PluginError> {
    let repo = canonicalize_github_repo(&args.repo).ok_or_else(|| {
        PluginError::ToolRefused(format!(
            "repo must be a valid GitHub \"owner/repo\" slug, got \"{}\"",
            args.repo
        ))
    })?;
    let target_ref = format_pr_target_ref(&repo, args.number).ok_or_else(|| {
        PluginError::ToolRefused(format!(
            "invalid pull request reference {repo}#{}",
            args.number
        ))
    })?;
    let external_uri = args
        .external_uri
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map_or_else(
            || format!("https://github.com/{repo}/pull/{}", args.number),
            ToOwned::to_owned,
        );
    Ok(PrLinkSpec {
        repo,
        number: args.number,
        target_ref,
        external_uri,
    })
}

async fn record_pr_linked_event(
    store: &TasksStore,
    ctx: &PluginToolContext,
    thread_id: i64,
    evidence_id: i64,
    spec: &PrLinkSpec,
    now_ms: i64,
) -> Result<(), PluginError> {
    store
        .append_event(&NewWorkEvent {
            thread_id,
            kind: "evidence_recorded".to_owned(),
            from_status: None,
            to_status: None,
            actor_kind: if ctx.actor_agent_id.is_some() {
                "agent".to_owned()
            } else {
                "human".to_owned()
            },
            actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
            reason: Some(format!("Linked PR {}", spec.target_ref)),
            evidence_id: Some(evidence_id),
            payload_json: json!({
                "repo": spec.repo,
                "number": spec.number,
            })
            .to_string(),
            idempotency_key: None,
            at_ms: now_ms,
        })
        .await?;
    Ok(())
}

async fn ensure_pr_check(
    store: &TasksStore,
    existing: &[WorkCheckRow],
    thread_id: i64,
    kind: &str,
    label: &str,
    target_ref: &str,
    now_ms: i64,
) -> Result<WorkCheckRow, PluginError> {
    if let Some(found) = existing
        .iter()
        .find(|c| c.kind == kind && c.target_ref.as_deref() == Some(target_ref))
    {
        return Ok(found.clone());
    }
    store
        .add_check(&NewWorkCheck {
            thread_id,
            kind: kind.to_owned(),
            label: label.to_owned(),
            target_ref: Some(target_ref.to_owned()),
            required: true,
            status: "pending".to_owned(),
            created_at_ms: now_ms,
            updated_at_ms: now_ms,
        })
        .await
}

/// Arguments for `thread_add_check`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
#[serde(rename_all = "camelCase")]
struct ThreadAddCheckArgs {
    /// Target Thread.
    #[serde(default)]
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Check kind.
    #[garde(skip)]
    kind: ApiCheckKind,
    /// Check label.
    #[garde(length(chars, min = 1, max = 240))]
    label: String,
    /// Optional target reference.
    #[serde(default)]
    #[garde(length(chars, max = 500))]
    target_ref: Option<String>,
    /// Required gate (default `true`).
    #[serde(default)]
    #[garde(skip)]
    required: Option<bool>,
}

/// Adds a Definition-of-Done check row to a Thread.
#[derive(Clone, Debug)]
struct ThreadAddCheck {
    ctx: TasksToolsContext,
}

impl PluginTool for ThreadAddCheck {
    type Args = ThreadAddCheckArgs;

    fn name(&self) -> &'static str {
        "thread_add_check"
    }

    fn description(&self) -> &'static str {
        "Add a DoD check to a Thread (lead only)."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = resolve_thread_row(&store, ctx, args.thread.as_ref(), None, false).await?;
            let now_ms = self.ctx.now_ms();
            let core_kind = api_check_kind_to_core(args.kind);
            let label = args.label.trim().to_owned();
            if label.is_empty() {
                return Err(PluginError::ToolRefused(
                    "check label cannot be empty".to_owned(),
                ));
            }
            let target_ref = args
                .target_ref
                .map(|t| t.trim().to_owned())
                .filter(|t| !t.is_empty());

            let check = store
                .add_check(&NewWorkCheck {
                    thread_id: row.room_id,
                    kind: core_kind.as_str().to_owned(),
                    label: label.clone(),
                    target_ref,
                    required: args.required.unwrap_or(true),
                    status: "pending".to_owned(),
                    created_at_ms: now_ms,
                    updated_at_ms: now_ms,
                })
                .await?;

            store
                .append_event(&NewWorkEvent {
                    thread_id: row.room_id,
                    kind: "check_updated".to_owned(),
                    from_status: None,
                    to_status: None,
                    actor_kind: if ctx.actor_agent_id.is_some() {
                        "agent".to_owned()
                    } else {
                        "human".to_owned()
                    },
                    actor_id: ctx.actor_agent_id.as_ref().map(|a| a.as_str().to_owned()),
                    reason: Some(format!("Added check: {label}")),
                    evidence_id: None,
                    payload_json: json!({
                        "checkId": check.id,
                        "kind": check.kind,
                        "required": check.required,
                    })
                    .to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            self.ctx.emit(
                "tasks.check_added",
                json!({
                    "threadId": row.room_id,
                    "checkId": check.id,
                    "kind": check.kind,
                }),
            );

            PluginToolOutput::json(&check)
        })
    }
}

/// Arguments for `thread_link_relation`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
#[serde(rename_all = "camelCase")]
struct ThreadLinkRelationArgs {
    /// Source Thread.
    #[serde(default)]
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Target Thread.
    #[garde(skip)]
    to_thread: ThreadArg,
    /// Relation kind.
    #[garde(skip)]
    kind: ApiRelationKind,
    /// Optional handoff note.
    #[serde(default)]
    #[garde(length(chars, max = 4_000))]
    note: Option<String>,
}

/// Adds a cycle-checked directed relation between same-Space Threads.
#[derive(Clone, Debug)]
struct ThreadLinkRelation {
    ctx: TasksToolsContext,
}

impl PluginTool for ThreadLinkRelation {
    type Args = ThreadLinkRelationArgs;

    fn name(&self) -> &'static str {
        "thread_link_relation"
    }

    fn description(&self) -> &'static str {
        "Link two same-Space Threads (blocks, depends_on, regression_of, duplicates, relates_to)."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let from_row =
                resolve_thread_row(&store, ctx, args.thread.as_ref(), None, false).await?;
            let to_row =
                resolve_thread_row(&store, ctx, Some(&args.to_thread), None, false).await?;
            if from_row.space_id != to_row.space_id {
                return Err(PluginError::ToolRefused(
                    "cannot link threads across different Spaces".to_owned(),
                ));
            }

            let core_kind = api_relation_kind_to_core(args.kind);
            let existing_edges = load_all_relation_edges(&store).await?;
            validate_relation_acyclic(&existing_edges, from_row.room_id, to_row.room_id, core_kind)
                .map_err(|refusal| PluginError::ToolRefused(refusal.to_string()))?;

            let now_ms = self.ctx.now_ms();
            let created_by = ctx
                .actor_agent_id
                .as_ref()
                .map_or_else(|| "owner".to_owned(), |a| a.as_str().to_owned());
            let note = args
                .note
                .map(|n| n.trim().to_owned())
                .filter(|n| !n.is_empty());

            let relation = store
                .add_relation(&NewWorkRelation {
                    from_thread_id: from_row.room_id,
                    to_thread_id: to_row.room_id,
                    kind: core_kind.as_str().to_owned(),
                    note: note.clone(),
                    created_by: created_by.clone(),
                    created_at_ms: now_ms,
                })
                .await?;

            let event_kind = if core_kind == RelationKind::RegressionOf {
                "regression_linked"
            } else {
                "status_changed"
            };
            store
                .append_event(&NewWorkEvent {
                    thread_id: from_row.room_id,
                    kind: event_kind.to_owned(),
                    from_status: None,
                    to_status: None,
                    actor_kind: if ctx.actor_agent_id.is_some() {
                        "agent".to_owned()
                    } else {
                        "human".to_owned()
                    },
                    actor_id: Some(created_by),
                    reason: note,
                    evidence_id: None,
                    payload_json: json!({
                        "relationId": relation.id,
                        "toThreadId": to_row.room_id,
                        "kind": relation.kind,
                    })
                    .to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            self.ctx.emit(
                "tasks.relation_linked",
                json!({
                    "relationId": relation.id,
                    "fromThreadId": from_row.room_id,
                    "toThreadId": to_row.room_id,
                    "kind": relation.kind,
                }),
            );

            PluginToolOutput::json(&relation)
        })
    }
}

async fn load_all_relation_edges(store: &TasksStore) -> Result<Vec<RelationEdge>, PluginError> {
    let rows = store
        .handle()
        .query(
            "SELECT from_thread_id, to_thread_id, kind FROM plugin_tasks_work_relations",
            Vec::new(),
        )
        .await?;
    let mut edges = Vec::with_capacity(rows.len());
    for row in &rows {
        let from_thread_id = row_i64(row, "from_thread_id")?;
        let to_thread_id = row_i64(row, "to_thread_id")?;
        let kind_str = row_str(row, "kind")?;
        if let Some(kind) = RelationKind::parse(&kind_str) {
            edges.push(RelationEdge {
                from_thread_id,
                to_thread_id,
                kind,
            });
        }
    }
    Ok(edges)
}

/// Arguments for `thread_assign_helper`.
#[derive(Clone, Debug, Deserialize, utoipa::ToSchema, garde::Validate)]
#[serde(rename_all = "camelCase")]
struct ThreadAssignHelperArgs {
    /// Target Thread.
    #[serde(default)]
    #[garde(skip)]
    thread: Option<ThreadArg>,
    /// Principal kind (`human` or `agent`).
    #[garde(skip)]
    principal_kind: ApiActorKind,
    /// Agent id (required for `agent`).
    #[serde(default)]
    #[garde(skip)]
    agent_id: Option<String>,
    /// Assignment role.
    #[garde(skip)]
    role: ApiAssignmentRole,
}

/// Adds or replaces a helper or lead role assignment on a Thread.
#[derive(Clone, Debug)]
struct ThreadAssignHelper {
    ctx: TasksToolsContext,
}

impl PluginTool for ThreadAssignHelper {
    type Args = ThreadAssignHelperArgs;

    fn name(&self) -> &'static str {
        "thread_assign_helper"
    }

    fn description(&self) -> &'static str {
        "Assign a contributor, reviewer, approver, or lead role on a Thread (lead only)."
    }

    fn call<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let store = self.ctx.require_store()?;
            let row = resolve_thread_row(&store, ctx, args.thread.as_ref(), None, false).await?;
            let principal_kind = api_actor_to_principal(args.principal_kind)?;
            let role = api_assignment_role_to_core(args.role);
            let agent_id = args
                .agent_id
                .map(|a| a.trim().to_owned())
                .filter(|a| !a.is_empty());

            validate_assignment(&WorkAssignment {
                thread_id: row.room_id,
                principal_kind,
                agent_id: agent_id.clone(),
                role,
                display_name: None,
            })
            .map_err(|refusal| PluginError::ToolRefused(refusal.to_string()))?;

            let now_ms = self.ctx.now_ms();
            let assigned_by = ctx
                .actor_agent_id
                .as_ref()
                .map_or_else(|| "owner".to_owned(), |a| a.as_str().to_owned());

            if role == AssignmentRole::Lead {
                let existing = store.list_assignments(row.room_id).await?;
                for prior in existing.into_iter().filter(|a| a.role == "lead") {
                    if prior.principal_kind != principal_kind.as_str() || prior.agent_id != agent_id
                    {
                        store
                            .remove_assignment(
                                row.room_id,
                                "lead",
                                &prior.principal_kind,
                                prior.agent_id.as_deref(),
                            )
                            .await?;
                    }
                }
                store
                    .assign_room(
                        row.room_id,
                        principal_kind.as_str(),
                        agent_id.as_deref(),
                        ctx.actor_agent_id.as_ref().map(AgentId::as_str),
                        now_ms,
                    )
                    .await?;
                store.bump_fence(row.room_id, now_ms).await?;
            }

            let assignment = store
                .upsert_assignment(&NewWorkAssignment {
                    thread_id: row.room_id,
                    principal_kind: principal_kind.as_str().to_owned(),
                    agent_id: agent_id.clone(),
                    role: role.as_str().to_owned(),
                    assigned_by: Some(assigned_by.clone()),
                    assigned_at_ms: now_ms,
                })
                .await?;

            store
                .append_event(&NewWorkEvent {
                    thread_id: row.room_id,
                    kind: "assignee_changed".to_owned(),
                    from_status: None,
                    to_status: None,
                    actor_kind: if ctx.actor_agent_id.is_some() {
                        "agent".to_owned()
                    } else {
                        "human".to_owned()
                    },
                    actor_id: Some(assigned_by),
                    reason: None,
                    evidence_id: None,
                    payload_json: json!({
                        "principalKind": assignment.principal_kind,
                        "agentId": assignment.agent_id,
                        "role": assignment.role,
                    })
                    .to_string(),
                    idempotency_key: None,
                    at_ms: now_ms,
                })
                .await?;

            self.ctx.emit(
                "tasks.assignment_updated",
                json!({
                    "threadId": row.room_id,
                    "assignmentId": assignment.id,
                    "role": assignment.role,
                }),
            );

            PluginToolOutput::json(&assignment)
        })
    }
}

/// Registers `thread_link_pr`, `thread_add_check`, `thread_link_relation`, and
/// `thread_assign_helper`.
pub(super) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    ctx: &TasksToolsContext,
) -> Result<(), PluginError> {
    registry.register(
        &[ToolScope::Room, ToolScope::Runner, ToolScope::Agent],
        ThreadLinkPr { ctx: ctx.clone() },
    )?;
    registry.register(
        &[ToolScope::Room, ToolScope::Agent],
        ThreadAddCheck { ctx: ctx.clone() },
    )?;
    registry.register(
        &[ToolScope::Room, ToolScope::Agent],
        ThreadLinkRelation { ctx: ctx.clone() },
    )?;
    registry.register(
        &[ToolScope::Room, ToolScope::Agent],
        ThreadAssignHelper { ctx: ctx.clone() },
    )?;
    Ok(())
}
