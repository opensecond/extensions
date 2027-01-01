//! Canonical work-item lifecycle HTTP routes under `/api/threads/{id}/work*`:
//! - `PATCH /api/threads/{id}/work`
//! - `POST /api/threads/{id}/work/stage`
//! - `POST /api/threads/{id}/work/accept`
//! - `POST /api/threads/{id}/work/checks`
//! - `PATCH /api/threads/{id}/work/checks/{check_id}`
//! - `DELETE /api/threads/{id}/work/checks/{check_id}`
//! - `POST /api/threads/{id}/work/assignments`
//! - `DELETE /api/threads/{id}/work/assignments/{assignment_id}`
//! - `POST /api/threads/{id}/work/relations`
//! - `DELETE /api/threads/{id}/work/relations/{relation_id}`
//! - `POST /api/threads/{id}/work/revert-before-ship`
//! - `POST /api/threads/{id}/work/evidence/link-pr`

use std::collections::{BTreeMap, BTreeSet};

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use opensecond_api::canonical_threads::{
    ThreadAssigneeKind, ThreadDetail, ThreadSummary, ThreadWorkFacet, UpdateThreadWorkRequest,
};
use opensecond_api::error::ErrorBody;
use opensecond_api::execution::{
    AttentionSurface, ExecutionActivity, ThreadGroup, ThreadState, ThreadStatus,
};
use opensecond_api::ids::{
    ArtifactId, ConfiguredAgentId, GoalId, MachineId, ProjectId, RoomId, TaskId,
};
use opensecond_api::patch::Patch;
use opensecond_api::task_page::{LinkKind, Moment, TaskLink};
use opensecond_api::tasks::{Artifact, Decision, TaskStatus};
use opensecond_api::time::Day;
use opensecond_api::work_items::{
    AcceptWorkItemRequest, AcceptWorkItemResponse, ActorKind as ApiActorKind, AddWorkCheckRequest,
    AddWorkRelationRequest, AssignmentRole as ApiAssignmentRole, BuildEvidenceMeta,
    CheckKind as ApiCheckKind, CheckStatus as ApiCheckStatus, CiSuiteEvidenceMeta,
    ClosureKind as ApiClosureKind, EvidenceKind as ApiEvidenceKind,
    EvidenceState as ApiEvidenceState, EvidenceTrustLevel as ApiEvidenceTrustLevel,
    LinkPrEvidenceRequest, LinkPrEvidenceResponse, MergeState as ApiMergeState, PrEvidenceMeta,
    ProofCheckView, ProofSummary as ApiProofSummary, RelationKind as ApiRelationKind,
    RevertBeforeShipRequest, RevertBeforeShipResponse, TransitionWorkStageRequest,
    TransitionWorkStageResponse, UpdateWorkCheckRequest, UpsertWorkAssignmentRequest,
    WorkAssignment, WorkAssignmentResponse, WorkCheckResponse, WorkEventKind as ApiWorkEventKind,
    WorkEventView, WorkEvidenceView, WorkItemChildView, WorkItemDetail, WorkItemSummary,
    WorkKind as ApiWorkKind, WorkPrincipal, WorkRelationRef, WorkRelationResponse,
    WorkStatus as ApiWorkStatus,
};
use opensecond_core::task::Status as LegacyStatus;
use opensecond_core::work_item::{
    ActorKind as CoreActorKind, CheckKind as CoreCheckKind, CheckStatus as CoreCheckStatus,
    ChildWorkItem, ClosureKind as CoreClosureKind, DeriveFlagsInput, EvidenceDetail,
    EvidenceKind as CoreEvidenceKind, EvidenceState as CoreEvidenceState,
    EvidenceTrustLevel as CoreEvidenceTrustLevel, RelationDirection, RelationEdge,
    RelationKind as CoreRelationKind, RelationTarget, StatusLineInput, WorkActor, WorkCheck,
    WorkEvidence, WorkKind as CoreWorkKind, WorkRefusal, WorkStatus as CoreWorkStatus,
    canonicalize_github_repo, compose_status_line, derive_flags, evaluate_dod,
    format_pr_target_ref, summarize_proof, validate_check_waive, validate_relation_acyclic,
};
use opensecond_plugin_sdk::PluginError;
use serde_json::{Value, json};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::domain::work_items::{plan_revert_to_in_review, plan_stage_transition};
use crate::store::TasksStore;
use crate::store::tasks::{ThreadWorkFilter, ThreadWorkPatch, ThreadWorkRow};
use crate::store::work_items::{
    NewWorkAssignment, NewWorkCheck, NewWorkEvent, NewWorkEvidence, NewWorkRelation,
    WorkAssignmentRow, WorkCheckPatch, WorkCheckRow, WorkEventRow, WorkEvidenceRow,
    WorkRelationRow,
};

use super::{
    TasksRoutesContext, build_full_plan, build_plan_summary, ms_to_api_timestamp, now_ms,
    parse_json_body, refusal, refusal_code, resolve_thread_ref, storage_error, task_key,
};

const LABEL_MAX: usize = 240;
const TARGET_REF_MAX: usize = 500;
const REASON_MAX: usize = 4_000;
const URI_MAX: usize = 2_000;
const REPO_MAX: usize = 240;

pub(super) fn router(ctx: TasksRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(update_work))
        .routes(routes!(stage))
        .routes(routes!(accept))
        .routes(routes!(add_check))
        .routes(routes!(update_check, delete_check))
        .routes(routes!(upsert_assignment))
        .routes(routes!(remove_assignment))
        .routes(routes!(add_relation))
        .routes(routes!(remove_relation))
        .routes(routes!(revert_before_ship))
        .routes(routes!(link_pr))
        .with_state(ctx)
}

fn refusal_response(err: &WorkRefusal) -> Response {
    let (status, code) = match err {
        WorkRefusal::InvalidTransition { .. } => (StatusCode::CONFLICT, "invalid_transition"),
        WorkRefusal::UnmetChecks { .. } => (StatusCode::CONFLICT, "unmet_checks"),
        WorkRefusal::AllRequiredChildrenCanceled => {
            (StatusCode::CONFLICT, "all_required_children_canceled")
        }
        WorkRefusal::ZeroChecksManualCloseRequired => {
            (StatusCode::CONFLICT, "manual_close_required")
        }
        WorkRefusal::CannotRevertShippedItem => (StatusCode::CONFLICT, "already_shipped"),
        WorkRefusal::OpenRequiredChildren { .. } => {
            (StatusCode::CONFLICT, "open_required_children")
        }
        WorkRefusal::RelationCycle { .. } => (StatusCode::CONFLICT, "relation_cycle"),
        WorkRefusal::OwnerRequired => (StatusCode::FORBIDDEN, "owner_required"),
        WorkRefusal::LeadOrOwnerRequired => (StatusCode::FORBIDDEN, "lead_or_owner_required"),
        WorkRefusal::InsufficientEvidenceTrust(_, _) => {
            (StatusCode::CONFLICT, "insufficient_evidence_trust")
        }
        WorkRefusal::WaiveReasonRequired => (StatusCode::BAD_REQUEST, "waive_reason_required"),
        WorkRefusal::ManualCloseReasonRequired => {
            (StatusCode::BAD_REQUEST, "manual_close_reason_required")
        }
        WorkRefusal::SelfRelation { .. } => (StatusCode::BAD_REQUEST, "self_relation"),
        WorkRefusal::InvalidAssignment { .. } => (StatusCode::BAD_REQUEST, "invalid_assignment"),
        _ => (StatusCode::CONFLICT, "work_item_refused"),
    };
    refusal_code(status, err.to_string(), code)
}

fn core_status_from_api(status: ApiWorkStatus) -> CoreWorkStatus {
    match status {
        ApiWorkStatus::Backlog => CoreWorkStatus::Backlog,
        ApiWorkStatus::Todo => CoreWorkStatus::Todo,
        ApiWorkStatus::Working => CoreWorkStatus::Working,
        ApiWorkStatus::InReview => CoreWorkStatus::InReview,
        ApiWorkStatus::Done => CoreWorkStatus::Done,
        ApiWorkStatus::Canceled => CoreWorkStatus::Canceled,
    }
}

fn api_status_from_core(status: CoreWorkStatus) -> ApiWorkStatus {
    match status {
        CoreWorkStatus::Backlog => ApiWorkStatus::Backlog,
        CoreWorkStatus::Todo => ApiWorkStatus::Todo,
        CoreWorkStatus::Working => ApiWorkStatus::Working,
        CoreWorkStatus::InReview => ApiWorkStatus::InReview,
        CoreWorkStatus::Done => ApiWorkStatus::Done,
        CoreWorkStatus::Canceled => ApiWorkStatus::Canceled,
    }
}

fn api_work_kind_from_str(raw: &str) -> ApiWorkKind {
    match CoreWorkKind::parse(raw).unwrap_or(CoreWorkKind::Issue) {
        CoreWorkKind::Issue => ApiWorkKind::Issue,
        CoreWorkKind::Subtask => ApiWorkKind::Subtask,
        CoreWorkKind::PersonalTodo => ApiWorkKind::PersonalTodo,
        CoreWorkKind::Finding => ApiWorkKind::Finding,
        CoreWorkKind::SessionTask => ApiWorkKind::SessionTask,
    }
}

fn api_closure_from_str(raw: &str) -> Option<ApiClosureKind> {
    match CoreClosureKind::parse(raw)? {
        CoreClosureKind::Verified => Some(ApiClosureKind::Verified),
        CoreClosureKind::Manual => Some(ApiClosureKind::Manual),
    }
}

fn api_actor_kind_from_str(raw: &str) -> ApiActorKind {
    match CoreActorKind::parse(raw).unwrap_or(CoreActorKind::System) {
        CoreActorKind::Human => ApiActorKind::Human,
        CoreActorKind::Agent => ApiActorKind::Agent,
        CoreActorKind::Plugin => ApiActorKind::Plugin,
        CoreActorKind::System => ApiActorKind::System,
    }
}

fn actor_kind_str(kind: ApiActorKind) -> &'static str {
    match kind {
        ApiActorKind::Human => "human",
        ApiActorKind::Agent => "agent",
        ApiActorKind::Plugin => "plugin",
        ApiActorKind::System => "system",
    }
}

fn api_role_from_str(raw: &str) -> ApiAssignmentRole {
    match raw {
        "lead" | "owner" => ApiAssignmentRole::Lead,
        "reviewer" => ApiAssignmentRole::Reviewer,
        "approver" => ApiAssignmentRole::Approver,
        _ => ApiAssignmentRole::Contributor,
    }
}

fn role_str(role: ApiAssignmentRole) -> &'static str {
    match role {
        ApiAssignmentRole::Lead => "lead",
        ApiAssignmentRole::Contributor => "contributor",
        ApiAssignmentRole::Reviewer => "reviewer",
        ApiAssignmentRole::Approver => "approver",
    }
}

fn check_kind_str(kind: ApiCheckKind) -> &'static str {
    match kind {
        ApiCheckKind::ChildrenDone => "children_done",
        ApiCheckKind::PrMerged => "pr_merged",
        ApiCheckKind::CiGreen => "ci_green",
        ApiCheckKind::OwnerAccepted => "owner_accepted",
        ApiCheckKind::ArtifactAttached => "artifact_attached",
        ApiCheckKind::Custom => "custom",
    }
}

fn api_check_kind_from_core(kind: CoreCheckKind) -> ApiCheckKind {
    match kind {
        CoreCheckKind::ChildrenDone => ApiCheckKind::ChildrenDone,
        CoreCheckKind::PrMerged => ApiCheckKind::PrMerged,
        CoreCheckKind::CiGreen => ApiCheckKind::CiGreen,
        CoreCheckKind::OwnerAccepted => ApiCheckKind::OwnerAccepted,
        CoreCheckKind::ArtifactAttached => ApiCheckKind::ArtifactAttached,
        CoreCheckKind::Custom => ApiCheckKind::Custom,
    }
}

fn check_status_str(status: ApiCheckStatus) -> &'static str {
    match status {
        ApiCheckStatus::Pending => "pending",
        ApiCheckStatus::Passed => "passed",
        ApiCheckStatus::Failed => "failed",
        ApiCheckStatus::Waived => "waived",
    }
}

fn api_check_status_from_core(status: CoreCheckStatus) -> ApiCheckStatus {
    match status {
        CoreCheckStatus::Pending => ApiCheckStatus::Pending,
        CoreCheckStatus::Passed => ApiCheckStatus::Passed,
        CoreCheckStatus::Failed => ApiCheckStatus::Failed,
        CoreCheckStatus::Waived => ApiCheckStatus::Waived,
    }
}

fn core_relation_from_api(kind: ApiRelationKind) -> CoreRelationKind {
    match kind {
        ApiRelationKind::Blocks => CoreRelationKind::Blocks,
        ApiRelationKind::DependsOn => CoreRelationKind::DependsOn,
        ApiRelationKind::RegressionOf => CoreRelationKind::RegressionOf,
        ApiRelationKind::Duplicates => CoreRelationKind::Duplicates,
        ApiRelationKind::RelatesTo => CoreRelationKind::RelatesTo,
    }
}

fn api_relation_from_core(kind: CoreRelationKind) -> ApiRelationKind {
    match kind {
        CoreRelationKind::Blocks => ApiRelationKind::Blocks,
        CoreRelationKind::DependsOn => ApiRelationKind::DependsOn,
        CoreRelationKind::RegressionOf => ApiRelationKind::RegressionOf,
        CoreRelationKind::Duplicates => ApiRelationKind::Duplicates,
        CoreRelationKind::RelatesTo => ApiRelationKind::RelatesTo,
    }
}

fn api_evidence_kind_from_core(kind: CoreEvidenceKind) -> ApiEvidenceKind {
    match kind {
        CoreEvidenceKind::Pr => ApiEvidenceKind::Pr,
        CoreEvidenceKind::CiSuite => ApiEvidenceKind::CiSuite,
        CoreEvidenceKind::Commit => ApiEvidenceKind::Commit,
        CoreEvidenceKind::InBuild => ApiEvidenceKind::InBuild,
        CoreEvidenceKind::Deployed => ApiEvidenceKind::Deployed,
        CoreEvidenceKind::Approval => ApiEvidenceKind::Approval,
        CoreEvidenceKind::Artifact => ApiEvidenceKind::Artifact,
    }
}

fn api_evidence_state_from_core(state: CoreEvidenceState) -> ApiEvidenceState {
    match state {
        CoreEvidenceState::Open => ApiEvidenceState::Open,
        CoreEvidenceState::Pending => ApiEvidenceState::Pending,
        CoreEvidenceState::Passed => ApiEvidenceState::Passed,
        CoreEvidenceState::Failed => ApiEvidenceState::Failed,
        CoreEvidenceState::Merged => ApiEvidenceState::Merged,
        CoreEvidenceState::Closed => ApiEvidenceState::Closed,
        CoreEvidenceState::Reverted => ApiEvidenceState::Reverted,
    }
}

fn api_trust_from_core(trust: CoreEvidenceTrustLevel) -> ApiEvidenceTrustLevel {
    match trust {
        CoreEvidenceTrustLevel::VerifiedExternal => ApiEvidenceTrustLevel::VerifiedExternal,
        CoreEvidenceTrustLevel::VerifiedHuman => ApiEvidenceTrustLevel::VerifiedHuman,
        CoreEvidenceTrustLevel::KernelObserved => ApiEvidenceTrustLevel::KernelObserved,
        CoreEvidenceTrustLevel::UnverifiedClaim => ApiEvidenceTrustLevel::UnverifiedClaim,
    }
}

fn api_event_kind_from_str(raw: &str) -> ApiWorkEventKind {
    match raw {
        "created" => ApiWorkEventKind::Created,
        "manual_close" => ApiWorkEventKind::ManualClose,
        "reverted_before_ship" => ApiWorkEventKind::RevertedBeforeShip,
        "regression_linked" => ApiWorkEventKind::RegressionLinked,
        "assignee_changed" => ApiWorkEventKind::AssigneeChanged,
        "check_updated" => ApiWorkEventKind::CheckUpdated,
        "check_waived" => ApiWorkEventKind::CheckWaived,
        "owner_accepted" => ApiWorkEventKind::OwnerAccepted,
        "evidence_recorded" => ApiWorkEventKind::EvidenceRecorded,
        _ => ApiWorkEventKind::StatusChanged,
    }
}

fn effective_stage(row: &ThreadWorkRow, checks: &[WorkCheckRow]) -> CoreWorkStatus {
    if let Some(ws) = row.work_status.as_deref().and_then(CoreWorkStatus::parse) {
        return ws;
    }
    let legacy = LegacyStatus::parse(&row.status).unwrap_or(LegacyStatus::Todo);
    let has_pending_owner = checks
        .iter()
        .any(|c| c.kind == "owner_accepted" && c.status == "pending");
    CoreWorkStatus::from_legacy_status(legacy, has_pending_owner)
}

fn evidence_row_to_view(row: &WorkEvidenceRow) -> WorkEvidenceView {
    let kind = CoreEvidenceKind::parse(&row.kind).unwrap_or(CoreEvidenceKind::Artifact);
    let state = CoreEvidenceState::parse(&row.state).unwrap_or(CoreEvidenceState::Pending);
    let trust = CoreEvidenceTrustLevel::parse(&row.trust_level)
        .unwrap_or(CoreEvidenceTrustLevel::UnverifiedClaim);
    let payload: Value = serde_json::from_str(&row.payload_json).unwrap_or(Value::Null);
    let pr = (kind == CoreEvidenceKind::Pr)
        .then(|| serde_json::from_value::<PrEvidenceMeta>(payload.clone()).ok())
        .flatten();
    let ci = (kind == CoreEvidenceKind::CiSuite)
        .then(|| serde_json::from_value::<CiSuiteEvidenceMeta>(payload.clone()).ok())
        .flatten();
    let build = matches!(kind, CoreEvidenceKind::InBuild | CoreEvidenceKind::Deployed)
        .then(|| serde_json::from_value::<BuildEvidenceMeta>(payload).ok())
        .flatten();
    WorkEvidenceView {
        id: row.id,
        kind: api_evidence_kind_from_core(kind),
        external_uri: row.external_uri.clone(),
        external_id: row.external_id.clone(),
        commit_sha: row.commit_sha.clone(),
        state: api_evidence_state_from_core(state),
        trust_level: api_trust_from_core(trust),
        source_plugin: row.source_plugin.clone(),
        observed_at: ms_to_api_timestamp(row.observed_at_ms),
        updated_at: ms_to_api_timestamp(row.updated_at_ms),
        pr,
        ci,
        build,
    }
}

fn evidence_row_to_core(row: &WorkEvidenceRow) -> WorkEvidence {
    WorkEvidence {
        id: row.id,
        thread_id: row.thread_id,
        kind: CoreEvidenceKind::parse(&row.kind).unwrap_or(CoreEvidenceKind::Artifact),
        external_uri: row.external_uri.clone(),
        external_id: row.external_id.clone(),
        commit_sha: row.commit_sha.clone(),
        state: CoreEvidenceState::parse(&row.state).unwrap_or(CoreEvidenceState::Pending),
        trust_level: CoreEvidenceTrustLevel::parse(&row.trust_level)
            .unwrap_or(CoreEvidenceTrustLevel::UnverifiedClaim),
        source_plugin: row.source_plugin.clone(),
        observed_at_ms: row.observed_at_ms,
        detail: EvidenceDetail::None,
    }
}

fn check_row_to_core(
    row: &WorkCheckRow,
    evidence_by_id: &BTreeMap<i64, &WorkEvidenceRow>,
) -> WorkCheck {
    let trust = row
        .satisfied_by_evidence_id
        .and_then(|eid| evidence_by_id.get(&eid))
        .and_then(|ev| CoreEvidenceTrustLevel::parse(&ev.trust_level));
    WorkCheck {
        id: row.id,
        kind: CoreCheckKind::parse(&row.kind).unwrap_or(CoreCheckKind::Custom),
        label: row.label.clone(),
        target_ref: row.target_ref.clone(),
        required: row.required,
        status: CoreCheckStatus::parse(&row.status).unwrap_or(CoreCheckStatus::Pending),
        satisfied_by_evidence_id: row.satisfied_by_evidence_id,
        satisfied_trust_level: trust,
        satisfied_by_actor_kind: row
            .satisfied_by_actor_kind
            .as_deref()
            .and_then(CoreActorKind::parse),
        waive_reason: row.waive_reason.clone(),
    }
}

fn check_row_to_view(
    row: &WorkCheckRow,
    evidence_views: &BTreeMap<i64, WorkEvidenceView>,
) -> ProofCheckView {
    let kind = CoreCheckKind::parse(&row.kind).unwrap_or(CoreCheckKind::Custom);
    let status = CoreCheckStatus::parse(&row.status).unwrap_or(CoreCheckStatus::Pending);
    let satisfied_by = row
        .satisfied_by_actor_kind
        .as_deref()
        .map(|ak| WorkPrincipal {
            kind: api_actor_kind_from_str(ak),
            id: row.satisfied_by_actor_id.clone(),
            display_name: row
                .satisfied_by_actor_id
                .clone()
                .unwrap_or_else(|| ak.to_owned()),
        });
    ProofCheckView {
        id: row.id,
        kind: api_check_kind_from_core(kind),
        label: row.label.clone(),
        target_ref: row.target_ref.clone(),
        required: row.required,
        status: api_check_status_from_core(status),
        satisfied_by_evidence_id: row.satisfied_by_evidence_id,
        satisfied_by,
        satisfied_at: row.satisfied_at_ms.map(ms_to_api_timestamp),
        waive_reason: row.waive_reason.clone(),
        evidence: row
            .satisfied_by_evidence_id
            .and_then(|eid| evidence_views.get(&eid).cloned()),
    }
}

fn assignment_row_to_api(row: &WorkAssignmentRow) -> WorkAssignment {
    let principal_kind = api_actor_kind_from_str(&row.principal_kind);
    let display_name = row
        .agent_id
        .clone()
        .unwrap_or_else(|| match principal_kind {
            ApiActorKind::Human => "Owner".to_owned(),
            _ => row.principal_kind.clone(),
        });
    WorkAssignment {
        id: row.id,
        principal_kind,
        agent_id: row.agent_id.clone().map(ConfiguredAgentId::new),
        display_name,
        role: api_role_from_str(&row.role),
        assigned_at: ms_to_api_timestamp(row.assigned_at_ms),
    }
}

fn event_row_to_view(row: &WorkEventRow) -> WorkEventView {
    WorkEventView {
        id: row.id,
        kind: api_event_kind_from_str(&row.kind),
        from_status: row
            .from_status
            .as_deref()
            .and_then(CoreWorkStatus::parse)
            .map(api_status_from_core),
        to_status: row
            .to_status
            .as_deref()
            .and_then(CoreWorkStatus::parse)
            .map(api_status_from_core),
        actor: WorkPrincipal {
            kind: api_actor_kind_from_str(&row.actor_kind),
            id: row.actor_id.clone(),
            display_name: row
                .actor_id
                .clone()
                .unwrap_or_else(|| row.actor_kind.clone()),
        },
        reason: row.reason.clone(),
        evidence_id: row.evidence_id,
        at: ms_to_api_timestamp(row.at_ms),
    }
}

struct RelationProjections {
    targets: Vec<RelationTarget>,
    starts_after: Vec<WorkRelationRef>,
    blocks: Vec<WorkRelationRef>,
    regressions: Vec<WorkRelationRef>,
    regression_of: Option<WorkRelationRef>,
    regression_links: Vec<WorkRelationRef>,
}

fn build_relation_projections(
    subject_room_id: i64,
    relations: &[WorkRelationRow],
    by_room: &BTreeMap<i64, &ThreadWorkRow>,
) -> RelationProjections {
    let mut targets = Vec::new();
    let mut starts_after = Vec::new();
    let mut blocks = Vec::new();
    let mut regressions = Vec::new();
    let mut regression_of = None;
    let mut regression_links = Vec::new();

    for rel in relations {
        let kind = CoreRelationKind::parse(&rel.kind).unwrap_or(CoreRelationKind::RelatesTo);
        let (direction, other_id) = if rel.from_thread_id == subject_room_id {
            (RelationDirection::Outgoing, rel.to_thread_id)
        } else {
            (RelationDirection::Incoming, rel.from_thread_id)
        };
        let other = by_room.get(&other_id).copied();
        let other_stage = other
            .and_then(|r| r.work_status.as_deref().and_then(CoreWorkStatus::parse))
            .unwrap_or(CoreWorkStatus::Todo);
        let other_key = other.map_or_else(|| format!("T-{other_id}"), |r| task_key(r.task_id));
        let other_title = other.map_or_else(|| format!("Thread {other_id}"), |r| r.title.clone());

        targets.push(RelationTarget {
            kind,
            direction,
            thread_id: other_id,
            key: other_key.clone(),
            stage: other_stage,
            note: rel.note.clone(),
            created_at_ms: rel.created_at_ms,
        });

        let api_ref = WorkRelationRef {
            id: rel.id,
            kind: api_relation_from_core(kind),
            thread_id: RoomId::new(other_id),
            key: other_key,
            title: other_title,
            stage: api_status_from_core(other_stage),
            note: rel.note.clone(),
            created_at: ms_to_api_timestamp(rel.created_at_ms),
        };

        match (kind, direction) {
            (CoreRelationKind::DependsOn, RelationDirection::Outgoing)
            | (CoreRelationKind::Blocks, RelationDirection::Incoming) => {
                starts_after.push(api_ref);
            }
            (CoreRelationKind::Blocks, RelationDirection::Outgoing)
            | (CoreRelationKind::DependsOn, RelationDirection::Incoming) => {
                blocks.push(api_ref);
            }
            (CoreRelationKind::RegressionOf, RelationDirection::Incoming) => {
                regression_links.push(api_ref.clone());
                regressions.push(api_ref);
            }
            (CoreRelationKind::RegressionOf, RelationDirection::Outgoing) => {
                regression_links.push(api_ref.clone());
                if regression_of.is_none() {
                    regression_of = Some(api_ref);
                }
            }
            _ => {}
        }
    }

    RelationProjections {
        targets,
        starts_after,
        blocks,
        regressions,
        regression_of,
        regression_links,
    }
}

async fn load_child_projections(
    store: &TasksStore,
    parent_room_id: i64,
    all_rows: &[ThreadWorkRow],
) -> Result<(Vec<ChildWorkItem>, Vec<WorkItemChildView>), PluginError> {
    let mut core_children = Vec::new();
    let mut child_views = Vec::new();
    for child in all_rows
        .iter()
        .filter(|r| r.parent_thread_id == Some(parent_room_id))
    {
        let child_checks = store.list_checks(child.room_id).await?;
        let child_ev = store.list_evidence(child.room_id).await?;
        let child_ev_views: Vec<WorkEvidenceView> =
            child_ev.iter().map(evidence_row_to_view).collect();
        let child_ev_map: BTreeMap<i64, WorkEvidenceView> =
            child_ev_views.iter().cloned().map(|v| (v.id, v)).collect();
        let child_check_views: Vec<ProofCheckView> = child_checks
            .iter()
            .map(|c| check_row_to_view(c, &child_ev_map))
            .collect();
        let child_stage = effective_stage(child, &child_checks);
        let child_assign = store.list_assignments(child.room_id).await?;
        let child_lead = child_assign
            .iter()
            .map(assignment_row_to_api)
            .find(|a| a.role == ApiAssignmentRole::Lead);
        let child_plan_rows = store.list_plan_steps(child.room_id).await?;
        let child_plan = (!child_plan_rows.is_empty()).then(|| {
            build_plan_summary(
                &child_plan_rows,
                child.eta.as_deref(),
                child.plan_updated,
                child.unplanned_turn.map(i64::from),
            )
        });

        core_children.push(ChildWorkItem {
            thread_id: child.room_id,
            key: task_key(child.task_id),
            title: child.title.clone(),
            stage: child_stage,
            required: child.child_required,
            depends_on_child_ids: Vec::new(),
        });
        child_views.push(WorkItemChildView {
            thread_id: RoomId::new(child.room_id),
            key: task_key(child.task_id),
            title: child.title.clone(),
            stage: api_status_from_core(child_stage),
            child_required: child.child_required,
            lead: child_lead,
            plan: child_plan,
            handoff_note: None,
            depends_on_child_ids: Vec::new(),
            proof_checks: child_check_views,
            evidence: child_ev_views,
        });
    }
    Ok((core_children, child_views))
}

/// Projects a compact [`WorkItemSummary`] for `row` using `all_rows` for child and relation lookup.
pub(super) async fn project_work_item_summary(
    store: &TasksStore,
    row: &ThreadWorkRow,
    all_rows: &[ThreadWorkRow],
) -> Result<WorkItemSummary, PluginError> {
    let detail = project_work_item_detail(store, row, all_rows).await?;
    Ok(detail.summary)
}

/// Projects a full [`WorkItemDetail`] for `row`.
#[expect(
    clippy::too_many_lines,
    reason = "hydrates checks, evidence, assignments, children, relations, flags, and history"
)]
pub(super) async fn project_work_item_detail(
    store: &TasksStore,
    row: &ThreadWorkRow,
    all_rows: &[ThreadWorkRow],
) -> Result<WorkItemDetail, PluginError> {
    let checks_rows = store.list_checks(row.room_id).await?;
    let evidence_rows = store.list_evidence(row.room_id).await?;
    let assignment_rows = store.list_assignments(row.room_id).await?;
    let relation_rows = store.list_relations(row.room_id).await?;
    let event_rows = store.list_events(row.room_id, Some(200)).await?;
    let plan_rows = store.list_plan_steps(row.room_id).await?;

    let by_room: BTreeMap<i64, &ThreadWorkRow> = all_rows.iter().map(|r| (r.room_id, r)).collect();
    let evidence_by_id: BTreeMap<i64, &WorkEvidenceRow> =
        evidence_rows.iter().map(|e| (e.id, e)).collect();
    let evidence_views_list: Vec<WorkEvidenceView> =
        evidence_rows.iter().map(evidence_row_to_view).collect();
    let evidence_views_map: BTreeMap<i64, WorkEvidenceView> = evidence_views_list
        .iter()
        .cloned()
        .map(|v| (v.id, v))
        .collect();
    let core_evidence: Vec<WorkEvidence> = evidence_rows.iter().map(evidence_row_to_core).collect();

    let core_checks: Vec<WorkCheck> = checks_rows
        .iter()
        .map(|c| check_row_to_core(c, &evidence_by_id))
        .collect();
    let check_views: Vec<ProofCheckView> = checks_rows
        .iter()
        .map(|c| check_row_to_view(c, &evidence_views_map))
        .collect();

    let mut lead = None;
    let mut helpers = Vec::new();
    for a in &assignment_rows {
        let view = assignment_row_to_api(a);
        if view.role == ApiAssignmentRole::Lead && lead.is_none() {
            lead = Some(view);
        } else {
            helpers.push(view);
        }
    }

    let (core_children, child_views) = load_child_projections(store, row.room_id, all_rows).await?;
    let rels = build_relation_projections(row.room_id, &relation_rows, &by_room);

    let stage = effective_stage(row, &checks_rows);
    let closure_core = row.closure_kind.as_deref().and_then(CoreClosureKind::parse);
    let blocked_step = plan_rows.iter().find(|s| s.state == "blocked");
    let lead_is_human = lead
        .as_ref()
        .is_none_or(|a| a.principal_kind == ApiActorKind::Human);

    let flags = derive_flags(&DeriveFlagsInput {
        stage,
        has_open_decision_or_action: row.action.is_some() || row.decision.is_some(),
        has_pending_approval_request: false,
        has_blocked_plan_step: blocked_step.is_some(),
        blocked_plan_step_reason: blocked_step
            .and_then(|s| s.blocked_reason.as_deref().or(s.note.as_deref())),
        blocked_plan_step_since_ms: blocked_step.map(|s| s.updated),
        has_open_connection_outage: false,
        connection_outage_reason: None,
        connection_outage_since_ms: None,
        build_tracking_enabled: false,
        lead_is_human_or_unavailable: lead_is_human,
        checks: &core_checks,
        children: &core_children,
        evidence: &core_evidence,
        relations: &rels.targets,
    });
    let proof_core = summarize_proof(&core_checks, &core_children, &core_evidence);
    let status_line = compose_status_line(&StatusLineInput {
        stage,
        closure_kind: closure_core,
        flags: &flags,
        proof: &proof_core,
        checks: &core_checks,
        children: &core_children,
        evidence: &core_evidence,
    });

    let proof_summary = ApiProofSummary {
        required_total: proof_core.required_total,
        required_passed: proof_core.required_passed,
        required_failed: proof_core.required_failed,
        required_waived: proof_core.required_waived,
        children_required_total: proof_core.children_required_total,
        children_done: proof_core.children_done,
        children_canceled: proof_core.children_canceled,
        next_missing_proof: proof_core.next_missing_proof,
    };

    let status_history: Vec<WorkEventView> =
        event_rows.iter().rev().map(event_row_to_view).collect();
    let latest_status_event = event_rows
        .iter()
        .find(|e| e.to_status.is_some())
        .map(event_row_to_view);

    let summary = WorkItemSummary {
        thread_id: RoomId::new(row.room_id),
        key: task_key(row.task_id),
        work_kind: api_work_kind_from_str(&row.work_kind),
        stage: api_status_from_core(stage),
        child_required: row.child_required,
        closure_kind: row.closure_kind.as_deref().and_then(api_closure_from_str),
        first_done_at: row.first_done_at.map(ms_to_api_timestamp),
        needs_you: flags.needs_you,
        needs_decision: flags.needs_decision,
        needs_decision_reason: flags.needs_decision_reason,
        blocked: flags.blocked,
        blocked_reason: flags.blocked_reason,
        blocked_since: flags.blocked_since_ms.map(ms_to_api_timestamp),
        build_tracking_enabled: false,
        build_label: flags.build_label,
        shipped_label: flags.shipped_label,
        regression_found: flags.regression_found,
        regressions: rels.regressions,
        regression_of: rels.regression_of,
        lead,
        helpers,
        proof_summary,
        starts_after: rels.starts_after,
        blocks: rels.blocks,
        latest_status_event,
        status_line,
    };

    Ok(WorkItemDetail {
        summary,
        children: child_views,
        proof_checks: check_views,
        evidence: evidence_views_list,
        regression_links: rels.regression_links,
        status_history,
    })
}

#[expect(
    clippy::too_many_lines,
    reason = "assembles full canonical ThreadDetail payload from work-item projections"
)]
async fn build_thread_detail(
    store: &TasksStore,
    row: &ThreadWorkRow,
    all_rows: &[ThreadWorkRow],
) -> Result<ThreadDetail, PluginError> {
    let work_detail = project_work_item_detail(store, row, all_rows).await?;
    let plan_rows = store.list_plan_steps(row.room_id).await?;
    let artifact_rows = store.list_artifacts_for_room(row.room_id).await?;
    let link_rows = store.list_links_for_room(row.room_id).await?;

    let plan_summary = (!plan_rows.is_empty()).then(|| {
        build_plan_summary(
            &plan_rows,
            row.eta.as_deref(),
            row.plan_updated,
            row.unplanned_turn.map(i64::from),
        )
    });
    let full_plan = build_full_plan(
        &plan_rows,
        row.eta.as_deref(),
        row.plan_updated,
        row.unplanned_turn.map(i64::from),
    );

    let stage = work_detail.summary.stage;
    let thread_status = match stage {
        ApiWorkStatus::Done => ThreadStatus::Done,
        ApiWorkStatus::Canceled => ThreadStatus::Archived,
        _ if row.parked_until.is_some() => ThreadStatus::Parked,
        _ if work_detail.summary.needs_you => ThreadStatus::NeedsYou,
        _ => ThreadStatus::Active,
    };
    let (thread_group, thread_state, activity) = match stage {
        ApiWorkStatus::Done | ApiWorkStatus::Canceled => (
            ThreadGroup::Resolved,
            ThreadState::Done,
            ExecutionActivity::Idle,
        ),
        _ if work_detail.summary.needs_you => (
            ThreadGroup::Waiting,
            ThreadState::Waiting,
            ExecutionActivity::WaitingInput,
        ),
        ApiWorkStatus::Working => (
            ThreadGroup::Working,
            ThreadState::Running,
            ExecutionActivity::Thinking,
        ),
        _ => (
            ThreadGroup::Idle,
            ThreadState::Ready,
            ExecutionActivity::Idle,
        ),
    };

    let decision = row
        .decision
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Decision>(raw).ok());
    let work_facet = ThreadWorkFacet {
        task_id: TaskId::new(row.task_id),
        key: task_key(row.task_id),
        brief: row.body.clone(),
        owner: row.owner.clone(),
        priority: row.priority,
        size: row.size.clone(),
        due: row.due.clone().map(Day::new),
        hard: row.hard,
        deadline: row.due.clone().map(Day::new),
        goal: row.goal.map(GoalId::new),
        project: row.pid.map(ProjectId::new),
        today: row.today,
        parked_until: row.parked_until.clone(),
        eta: row.eta.clone(),
        model: row.model.clone(),
        tracked: row.tracked,
        ultra: row.ultra,
        progress: row.progress.and_then(|v| u32::try_from(v).ok()),
        total: row.total.and_then(|v| u32::try_from(v).ok()),
        unit: row.count_unit.clone().or_else(|| row.unit.clone()),
        task_status: TaskStatus::from(row.status.as_str()),
        action: row.action.clone(),
        decision,
        plan: plan_summary,
    };

    let assignee_kind = if row.assignee_kind == "human" {
        Some(ThreadAssigneeKind::Human)
    } else {
        Some(ThreadAssigneeKind::Agent)
    };
    let summary = ThreadSummary {
        id: RoomId::new(row.room_id),
        handle: format!("thread-{}", row.room_id),
        title: row.title.clone(),
        space_id: row.space_id,
        channel_id: RoomId::new(row.origin_room.unwrap_or(row.room_id)),
        parent_thread_id: row.parent_thread_id.map(RoomId::new),
        anchor_message_id: None,
        anchor_preview: None,
        status: thread_status,
        activity,
        work_state: None,
        thread_group,
        thread_state,
        surface: if work_detail.summary.needs_you {
            AttentionSurface::NeedsYou
        } else {
            AttentionSurface::HomeDirect
        },
        drawer_lead: None,
        status_label: stage_label(stage).to_owned(),
        status_summary: work_detail.summary.status_line.clone(),
        phase: None,
        agent_id: row.assignee_agent_id.clone(),
        assignee_kind,
        assignee_agent_id: row.assignee_agent_id.clone().map(ConfiguredAgentId::new),
        fence_token: u64::try_from(row.fence_token).ok(),
        pinned: row.today,
        unread: 0,
        replies: 0,
        last_message: row.last_note.clone(),
        last_at: Some(ms_to_api_timestamp(row.updated)),
        created_at: ms_to_api_timestamp(row.created),
        updated_at: ms_to_api_timestamp(row.updated),
        work: Some(work_facet),
        execution: None,
        work_item: Some(work_detail.summary.clone()),
    };

    let artifacts: Vec<Artifact> = artifact_rows
        .iter()
        .map(|a| Artifact {
            id: ArtifactId::new(a.id),
            kind: a.kind.clone(),
            caption: a.caption.clone(),
            at: ms_to_api_timestamp(a.at),
            name: a.reference.clone(),
            url: format!("/api/artifacts/{}", a.id),
            thumb: matches!(a.kind.as_str(), "image" | "video")
                .then(|| format!("/api/artifacts/{}/thumb", a.id)),
            x: None,
            round: a.round.map(i64::from),
            round_label: a.round_label.clone(),
            position: Some(a.position),
        })
        .collect();
    let links: Vec<TaskLink> = link_rows
        .iter()
        .map(|l| TaskLink {
            kind: LinkKind::from(l.kind.as_str()),
            reference: l.reference.clone(),
            machine: l.machine.clone().map(MachineId::new),
            title: l.reference.clone(),
            status: None,
            at: None,
            line: None,
        })
        .collect();
    let history: Vec<Moment> = work_detail
        .status_history
        .iter()
        .map(|ev| Moment {
            at: ev.at.clone(),
            who: ev.actor.display_name.clone(),
            text: ev.reason.clone().unwrap_or_else(|| "work event".to_owned()),
            kind: Some("trace".to_owned()),
            round: None,
        })
        .collect();

    Ok(ThreadDetail {
        summary,
        messages: Vec::new(),
        earlier: false,
        live: None,
        plan: full_plan,
        approvals: Vec::new(),
        artifacts,
        links,
        runs: Vec::new(),
        sub_threads: Vec::new(),
        history,
        can_report: false,
        work_item_detail: Some(work_detail),
        anchor_message: None,
    })
}

const fn stage_label(stage: ApiWorkStatus) -> &'static str {
    match stage {
        ApiWorkStatus::Backlog => "Backlog",
        ApiWorkStatus::Todo => "To do",
        ApiWorkStatus::Working => "Working",
        ApiWorkStatus::InReview => "In review",
        ApiWorkStatus::Done => "Done",
        ApiWorkStatus::Canceled => "Canceled",
    }
}

async fn require_work_row(store: &TasksStore, id_ref: &str) -> Result<ThreadWorkRow, Response> {
    match resolve_thread_ref(store, id_ref).await {
        Ok(Some(row)) => Ok(row),
        Ok(None) => Err(refusal(StatusCode::NOT_FOUND, "work item thread not found")),
        Err(err) => Err(storage_error("resolve work item thread", &err)),
    }
}

async fn load_all_rows(store: &TasksStore) -> Result<Vec<ThreadWorkRow>, Response> {
    store
        .list_thread_work(&ThreadWorkFilter {
            include_done: true,
            ..ThreadWorkFilter::default()
        })
        .await
        .map_err(|err| storage_error("list thread work", &err))
}

async fn load_dod_context(
    store: &TasksStore,
    row: &ThreadWorkRow,
    all_rows: &[ThreadWorkRow],
) -> Result<(CoreWorkStatus, bool, Vec<WorkCheck>, Vec<ChildWorkItem>), Response> {
    let check_rows = store
        .list_checks(row.room_id)
        .await
        .map_err(|err| storage_error("list checks", &err))?;
    let evidence_rows = store
        .list_evidence(row.room_id)
        .await
        .map_err(|err| storage_error("list evidence", &err))?;
    let evidence_by_id: BTreeMap<i64, &WorkEvidenceRow> =
        evidence_rows.iter().map(|e| (e.id, e)).collect();

    let is_shipped = evidence_rows.iter().any(|ev| {
        let kind = CoreEvidenceKind::parse(&ev.kind);
        let trust = CoreEvidenceTrustLevel::parse(&ev.trust_level);
        matches!(
            kind,
            Some(CoreEvidenceKind::InBuild | CoreEvidenceKind::Deployed)
        ) && matches!(
            trust,
            Some(CoreEvidenceTrustLevel::VerifiedExternal | CoreEvidenceTrustLevel::KernelObserved)
        )
    });

    let core_checks: Vec<WorkCheck> = check_rows
        .iter()
        .map(|c| check_row_to_core(c, &evidence_by_id))
        .collect();

    let mut core_children = Vec::new();
    for child in all_rows
        .iter()
        .filter(|r| r.parent_thread_id == Some(row.room_id))
    {
        let c_checks = store
            .list_checks(child.room_id)
            .await
            .map_err(|err| storage_error("list child checks", &err))?;
        core_children.push(ChildWorkItem {
            thread_id: child.room_id,
            key: task_key(child.task_id),
            title: child.title.clone(),
            stage: effective_stage(child, &c_checks),
            required: child.child_required,
            depends_on_child_ids: Vec::new(),
        });
    }

    let current = effective_stage(row, &check_rows);
    Ok((current, is_shipped, core_checks, core_children))
}

/// Updates a unified Thread's attached Work facet (priority, deadline, goal, status, size, parkedUntil).
#[utoipa::path(
    patch,
    path = "/api/threads/{id}/work",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = UpdateThreadWorkRequest,
    responses(
        (status = 200, description = "Updated unified thread detail with updated work facet", body = ThreadDetail),
        (status = 400, description = "Invalid work facet patch or thread has no work facet", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 403, description = "Access denied by scope containment", body = ErrorBody),
        (status = 404, description = "Thread not found", body = ErrorBody),
        (status = 409, description = "Unmet required checks or shipped item cannot revert", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "applies optional work-facet patch fields and validates stage transitions"
)]
async fn update_work(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: UpdateThreadWorkRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if let Some(p) = req.priority
        && !(0..=4).contains(&p)
    {
        return refusal(StatusCode::BAD_REQUEST, "priority must be between 0 and 4");
    }
    if req.owner.as_deref().is_some_and(|o| o.chars().count() > 64) {
        return refusal(StatusCode::BAD_REQUEST, "owner is at most 64 characters");
    }
    if let Some(choice) = &req.decide_choice
        && (choice.trim().is_empty() || choice.chars().count() > 500)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            "decideChoice must be 1 to 500 characters",
        );
    }

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };

    let now = now_ms();
    let mut work_patch = ThreadWorkPatch {
        priority: req.priority,
        hard: req.hard,
        today: req.today,
        owner: req.owner,
        tracked: req.tracked,
        ultra: req.ultra,
        progress: req.progress.map(|v| i32::try_from(v).ok()),
        total: req.total.map(|v| i32::try_from(v).ok()),
        count_unit: req.unit.map(Some),
        updated: Some(now),
        ..ThreadWorkPatch::default()
    };

    match req.brief {
        Patch::Keep => {}
        Patch::Clear => work_patch.body = Some(None),
        Patch::Set(v) => work_patch.body = Some(Some(v)),
    }
    match req.deadline {
        Patch::Keep => {}
        Patch::Clear => work_patch.due = Some(None),
        Patch::Set(d) => work_patch.due = Some(Some(d.as_str().to_owned())),
    }
    match req.goal {
        Patch::Keep => {}
        Patch::Clear => work_patch.goal = Some(None),
        Patch::Set(g) => work_patch.goal = Some(Some(g.get())),
    }
    match req.size {
        Patch::Keep => {}
        Patch::Clear => work_patch.size = Some(None),
        Patch::Set(s) => work_patch.size = Some(Some(s)),
    }
    match req.parked_until {
        Patch::Keep => {}
        Patch::Clear => work_patch.parked_until = Some(None),
        Patch::Set(p) => work_patch.parked_until = Some(Some(p)),
    }
    match req.eta {
        Patch::Keep => {}
        Patch::Clear => work_patch.eta = Some(None),
        Patch::Set(e) => work_patch.eta = Some(Some(e)),
    }
    match req.model {
        Patch::Keep => {}
        Patch::Clear => work_patch.model = Some(None),
        Patch::Set(m) => work_patch.model = Some(Some(m)),
    }
    match req.action {
        Patch::Keep => {}
        Patch::Clear => work_patch.action = Some(None),
        Patch::Set(a) => work_patch.action = Some(Some(a)),
    }
    if let Some(choice) = req.decide_choice {
        work_patch.decision = Some(Some(choice));
        work_patch.action = Some(None);
    }

    let requested_stage = req
        .task_status
        .as_ref()
        .map(|ts| match ts {
            TaskStatus::Todo => CoreWorkStatus::Todo,
            TaskStatus::Waiting => CoreWorkStatus::InReview,
            TaskStatus::Done => CoreWorkStatus::Done,
            TaskStatus::Canceled => CoreWorkStatus::Canceled,
            TaskStatus::Other(word) => {
                CoreWorkStatus::parse(word).unwrap_or(CoreWorkStatus::Working)
            }
            _ => CoreWorkStatus::Working,
        })
        .or_else(|| {
            req.status.as_ref().map(|st| match st {
                ThreadStatus::Done => CoreWorkStatus::Done,
                ThreadStatus::Archived => CoreWorkStatus::Canceled,
                ThreadStatus::NeedsYou => CoreWorkStatus::InReview,
                _ => CoreWorkStatus::Working,
            })
        });

    if let Some(target_stage) = requested_stage {
        let (current, is_shipped, core_checks, core_children) =
            match load_dod_context(store, &row, &all_rows).await {
                Ok(ctx) => ctx,
                Err(resp) => return resp,
            };
        if current != target_stage {
            let actor = WorkActor::human_owner("owner");
            let dod = evaluate_dod(&core_checks, &core_children, &actor, true);
            let plan = match plan_stage_transition(
                current,
                target_stage,
                is_shipped,
                &dod,
                &actor,
                true,
            ) {
                Ok(plan) => plan,
                Err(err) => return refusal_response(&err),
            };
            work_patch.work_status = Some(Some(plan.to.as_str().to_owned()));
            work_patch.closure_kind = Some(plan.closure_kind.map(|c| c.as_str().to_owned()));
            let legacy = plan.to.legacy_status_for_dual_write(
                false,
                row.action.is_some() || row.decision.is_some(),
            );
            work_patch.status = Some(legacy.as_str().to_owned());
            if plan.to == CoreWorkStatus::Done {
                work_patch.done_at = Some(Some(now));
                if row.first_done_at.is_none() {
                    work_patch.first_done_at = Some(Some(now));
                }
            }
        }
    }

    let updated = match store.update_thread_work(row.room_id, &work_patch).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "work item thread not found"),
        Err(err) => return storage_error("update thread work facet", &err),
    };
    let refreshed_all = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };

    ctx.emit_event(
        "tasks.work_updated",
        json!({ "threadId": updated.room_id, "taskId": updated.task_id }),
    );
    match build_thread_detail(store, &updated, &refreshed_all).await {
        Ok(detail) => Json(detail).into_response(),
        Err(err) => storage_error("build thread detail", &err),
    }
}

/// Transitions a work item's canonical lifecycle stage.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/stage",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = TransitionWorkStageRequest,
    responses(
        (status = 200, description = "Updated work item detail and audit event", body = TransitionWorkStageResponse),
        (status = 400, description = "Invalid thread id or request body", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Work item thread not found", body = ErrorBody),
        (status = 409, description = "Illegal transition, unmet checks, or manual close required", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "evaluates DoD transition, dual-writes legacy status, appends audit event, and re-projects"
)]
async fn stage(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: TransitionWorkStageRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req
        .reason
        .as_deref()
        .is_some_and(|r| r.chars().count() > REASON_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("reason is at most {REASON_MAX} characters"),
        );
    }

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let (current, is_shipped, core_checks, core_children) =
        match load_dod_context(store, &row, &all_rows).await {
            Ok(data) => data,
            Err(resp) => return resp,
        };

    let target = core_status_from_api(req.stage);
    if current == target {
        return match project_work_item_detail(store, &row, &all_rows).await {
            Ok(work_item) => Json(TransitionWorkStageResponse {
                work_item,
                event: None,
            })
            .into_response(),
            Err(err) => storage_error("project unchanged work item", &err),
        };
    }

    let actor = WorkActor::human_owner("owner");
    let dod = evaluate_dod(&core_checks, &core_children, &actor, req.manual_close);
    let plan =
        match plan_stage_transition(current, target, is_shipped, &dod, &actor, req.manual_close) {
            Ok(plan) => plan,
            Err(err) => return refusal_response(&err),
        };

    let now = now_ms();
    if let Err(err) = store
        .set_work_status(
            row.room_id,
            plan.to.as_str(),
            plan.closure_kind.map(CoreClosureKind::as_str),
            now,
        )
        .await
    {
        return storage_error("set work status", &err);
    }

    let legacy = plan
        .to
        .legacy_status_for_dual_write(false, row.action.is_some() || row.decision.is_some());
    let done_at = (plan.to == CoreWorkStatus::Done).then_some(Some(now));
    if let Err(err) = store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                status: Some(legacy.as_str().to_owned()),
                done_at,
                updated: Some(now),
                ..ThreadWorkPatch::default()
            },
        )
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to sync legacy task status");
    }

    let event_row = match store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: plan.event_kind.as_str().to_owned(),
            from_status: Some(plan.from.as_str().to_owned()),
            to_status: Some(plan.to.as_str().to_owned()),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            reason: req.reason,
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        Ok(ev) => ev,
        Err(err) => return storage_error("append stage transition event", &err),
    };

    let updated = match require_work_row(store, &row.room_id.to_string()).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let refreshed_all = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &updated, &refreshed_all).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after stage", &err),
    };

    ctx.emit_event(
        "tasks.work_stage",
        json!({
            "threadId": row.room_id,
            "from": plan.from.as_str(),
            "to": plan.to.as_str(),
        }),
    );
    Json(TransitionWorkStageResponse {
        work_item,
        event: Some(event_row_to_view(&event_row)),
    })
    .into_response()
}

/// Records verified human-owner acceptance (`verified_human` evidence + `owner_accepted` check).
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/accept",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = AcceptWorkItemRequest,
    responses(
        (status = 200, description = "Recorded human acceptance and updated work item detail", body = AcceptWorkItemResponse),
        (status = 400, description = "Invalid thread id or request body", body = ErrorBody),
        (status = 401, description = "Human device session required", body = ErrorBody),
        (status = 403, description = "Execution tokens and cross-Space callers are forbidden", body = ErrorBody),
        (status = 404, description = "Work item thread not found", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "upserts verified_human evidence, satisfies owner_accepted check, and records event"
)]
async fn accept(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: AcceptWorkItemRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req
        .note
        .as_deref()
        .is_some_and(|n| n.chars().count() > REASON_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("note is at most {REASON_MAX} characters"),
        );
    }

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };

    let now = now_ms();
    let payload_json = json!({ "note": req.note }).to_string();
    let evidence_row = match store
        .upsert_evidence(&NewWorkEvidence {
            thread_id: row.room_id,
            kind: "approval".to_owned(),
            external_uri: format!("human:accept:thread:{}", row.room_id),
            state: "passed".to_owned(),
            trust_level: "verified_human".to_owned(),
            source_plugin: "tasks".to_owned(),
            payload_json,
            observed_at_ms: now,
            updated_at_ms: now,
            ..NewWorkEvidence::default()
        })
        .await
    {
        Ok(ev) => ev,
        Err(err) => return storage_error("upsert acceptance evidence", &err),
    };

    let existing_checks = match store.list_checks(row.room_id).await {
        Ok(list) => list,
        Err(err) => return storage_error("list checks for accept", &err),
    };
    let target_check = match existing_checks
        .into_iter()
        .find(|c| c.kind == "owner_accepted")
    {
        Some(existing) => existing,
        None => match store
            .add_check(&NewWorkCheck {
                thread_id: row.room_id,
                kind: "owner_accepted".to_owned(),
                label: "Owner accepted".to_owned(),
                required: true,
                status: "pending".to_owned(),
                created_at_ms: now,
                updated_at_ms: now,
                ..NewWorkCheck::default()
            })
            .await
        {
            Ok(created) => created,
            Err(err) => return storage_error("create owner_accepted check", &err),
        },
    };

    let updated_check = match store
        .update_check(
            target_check.id,
            &WorkCheckPatch {
                status: Some("passed".to_owned()),
                satisfied_by_evidence_id: Some(Some(evidence_row.id)),
                satisfied_by_actor_kind: Some(Some("human".to_owned())),
                satisfied_by_actor_id: Some(Some("owner".to_owned())),
                satisfied_at_ms: Some(Some(now)),
                updated_at_ms: now,
                ..WorkCheckPatch::default()
            },
        )
        .await
    {
        Ok(Some(c)) => c,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "owner_accepted check not found"),
        Err(err) => return storage_error("satisfy owner_accepted check", &err),
    };

    let event_row = match store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "owner_accepted".to_owned(),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            reason: req.note,
            evidence_id: Some(evidence_row.id),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        Ok(ev) => ev,
        Err(err) => return storage_error("append owner_accepted event", &err),
    };

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after accept", &err),
    };

    let evidence_view = evidence_row_to_view(&evidence_row);
    let ev_map = BTreeMap::from([(evidence_view.id, evidence_view.clone())]);
    let check_view = check_row_to_view(&updated_check, &ev_map);

    ctx.emit_event(
        "tasks.work_accepted",
        json!({ "threadId": row.room_id, "evidenceId": evidence_row.id }),
    );
    Json(AcceptWorkItemResponse {
        evidence: evidence_view,
        check: check_view,
        work_item,
        event: Some(event_row_to_view(&event_row)),
    })
    .into_response()
}

/// Adds a Definition-of-Done check row to a work item.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/checks",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = AddWorkCheckRequest,
    responses(
        (status = 200, description = "Created check and updated work item detail", body = WorkCheckResponse),
        (status = 400, description = "Invalid thread id or check payload", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Work item thread not found", body = ErrorBody),
    )
)]
async fn add_check(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: AddWorkCheckRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    let label = req.label.trim().to_owned();
    if label.is_empty() || label.chars().count() > LABEL_MAX {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("label must be 1 to {LABEL_MAX} characters"),
        );
    }
    if req
        .target_ref
        .as_deref()
        .is_some_and(|t| t.chars().count() > TARGET_REF_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("targetRef is at most {TARGET_REF_MAX} characters"),
        );
    }

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let now = now_ms();
    let created = match store
        .add_check(&NewWorkCheck {
            thread_id: row.room_id,
            kind: check_kind_str(req.kind).to_owned(),
            label,
            target_ref: req.target_ref,
            required: req.required.unwrap_or(true),
            status: "pending".to_owned(),
            created_at_ms: now,
            updated_at_ms: now,
        })
        .await
    {
        Ok(check) => check,
        Err(err) => return storage_error("add work check", &err),
    };

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "check_updated".to_owned(),
            actor_kind: "human".to_owned(),
            reason: Some(format!("added check: {}", created.label)),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to append add_check event");
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after add_check", &err),
    };
    let check_view = check_row_to_view(&created, &BTreeMap::new());
    Json(WorkCheckResponse {
        check: check_view,
        work_item,
    })
    .into_response()
}

/// Updates a Definition-of-Done check row (waivers and `owner_accepted` require the human owner).
#[utoipa::path(
    patch,
    path = "/api/threads/{id}/work/checks/{check_id}",
    tag = "threads",
    security(("bearer" = [])),
    params(
        ("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref"),
        ("check_id" = i64, Path, description = "Check row identifier"),
    ),
    request_body = UpdateWorkCheckRequest,
    responses(
        (status = 200, description = "Updated check and work item detail", body = WorkCheckResponse),
        (status = 400, description = "Invalid parameter or missing waive reason", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Owner or lead authorization required", body = ErrorBody),
        (status = 404, description = "Work item or check not found", body = ErrorBody),
        (status = 409, description = "Check cannot be satisfied without verified evidence", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates check status transitions, waivers, and trust rules before updating"
)]
async fn update_check(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<(String, i64)>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path((id_ref, check_id))) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread or check id");
    };
    let req: UpdateWorkCheckRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req
        .waive_reason
        .as_deref()
        .is_some_and(|w| w.chars().count() > REASON_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("waiveReason is at most {REASON_MAX} characters"),
        );
    }

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let existing = match store.list_checks(row.room_id).await {
        Ok(list) => list.into_iter().find(|c| c.id == check_id),
        Err(err) => return storage_error("list checks for update", &err),
    };
    let Some(existing) = existing else {
        return refusal(StatusCode::NOT_FOUND, "check not found");
    };

    let now = now_ms();
    let actor = WorkActor::human_owner("owner");
    let mut check_patch = WorkCheckPatch {
        required: req.required,
        updated_at_ms: now,
        ..WorkCheckPatch::default()
    };
    let mut event_kind = "check_updated";
    let mut event_reason = None;

    if let Some(new_status) = req.status {
        match new_status {
            ApiCheckStatus::Waived => {
                match validate_check_waive(&actor, req.waive_reason.as_deref()) {
                    Ok(reason) => {
                        check_patch.status = Some("waived".to_owned());
                        check_patch.waive_reason = Some(Some(reason.clone()));
                        check_patch.satisfied_by_actor_kind = Some(Some("human".to_owned()));
                        check_patch.satisfied_by_actor_id = Some(Some("owner".to_owned()));
                        check_patch.satisfied_at_ms = Some(Some(now));
                        event_kind = "check_waived";
                        event_reason = Some(reason);
                    }
                    Err(err) => return refusal_response(&err),
                }
            }
            ApiCheckStatus::Passed => {
                if matches!(existing.kind.as_str(), "pr_merged" | "ci_green") {
                    return refusal_code(
                        StatusCode::CONFLICT,
                        "pr_merged and ci_green checks require verified external evidence",
                        "verified_evidence_required",
                    );
                }
                check_patch.status = Some("passed".to_owned());
                check_patch.satisfied_by_actor_kind = Some(Some("human".to_owned()));
                check_patch.satisfied_by_actor_id = Some(Some("owner".to_owned()));
                check_patch.satisfied_at_ms = Some(Some(now));
            }
            other => {
                check_patch.status = Some(check_status_str(other).to_owned());
            }
        }
    }

    let updated = match store.update_check(check_id, &check_patch).await {
        Ok(Some(c)) => c,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "check not found"),
        Err(err) => return storage_error("update work check", &err),
    };
    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: event_kind.to_owned(),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            reason: event_reason,
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to append check update event");
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after update_check", &err),
    };
    let check_view = work_item
        .proof_checks
        .iter()
        .find(|c| c.id == updated.id)
        .cloned()
        .unwrap_or_else(|| check_row_to_view(&updated, &BTreeMap::new()));

    Json(WorkCheckResponse {
        check: check_view,
        work_item,
    })
    .into_response()
}

/// Removes a Definition-of-Done check row.
#[utoipa::path(
    delete,
    path = "/api/threads/{id}/work/checks/{check_id}",
    tag = "threads",
    security(("bearer" = [])),
    params(
        ("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref"),
        ("check_id" = i64, Path, description = "Check row identifier"),
    ),
    responses(
        (status = 200, description = "Updated work item detail after check removal", body = WorkItemDetail),
        (status = 400, description = "Invalid thread or check id", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Owner or lead authorization required", body = ErrorBody),
        (status = 404, description = "Work item or check not found", body = ErrorBody),
    )
)]
async fn delete_check(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<(String, i64)>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path((id_ref, check_id))) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread or check id");
    };
    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let belongs = match store.list_checks(row.room_id).await {
        Ok(list) => list.iter().any(|c| c.id == check_id),
        Err(err) => return storage_error("list checks for delete", &err),
    };
    if !belongs {
        return refusal(StatusCode::NOT_FOUND, "check not found");
    }
    if let Err(err) = store.delete_check(check_id).await {
        return storage_error("delete work check", &err);
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => Json(detail).into_response(),
        Err(err) => storage_error("project work item after delete_check", &err),
    }
}

/// Inserts or replaces a role assignment on a work item.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/assignments",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = UpsertWorkAssignmentRequest,
    responses(
        (status = 200, description = "Created or updated assignment and work item detail", body = WorkAssignmentResponse),
        (status = 400, description = "Invalid thread id or assignment payload", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, disabled agent, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Work item or target agent not found", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates principal bijection, enforces single-lead invariant, and upserts assignment"
)]
async fn upsert_assignment(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: UpsertWorkAssignmentRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };

    let agent_id = match req.principal_kind {
        ApiActorKind::Human => {
            if req.agent_id.is_some() {
                return refusal(
                    StatusCode::BAD_REQUEST,
                    "human assignment must not specify agentId",
                );
            }
            None
        }
        ApiActorKind::Agent => {
            let Some(aid) = req
                .agent_id
                .as_ref()
                .map(|a| a.as_str().trim())
                .filter(|s| !s.is_empty())
            else {
                return refusal(StatusCode::BAD_REQUEST, "agent assignment requires agentId");
            };
            Some(aid.to_owned())
        }
        _ => {
            return refusal(
                StatusCode::BAD_REQUEST,
                "principalKind must be human or agent",
            );
        }
    };

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let now = now_ms();
    let role_name = role_str(req.role);

    if req.role == ApiAssignmentRole::Lead {
        if let Ok(existing) = store.list_assignments(row.room_id).await {
            for prior in existing {
                if prior.role == "lead"
                    && (prior.principal_kind != actor_kind_str(req.principal_kind)
                        || prior.agent_id != agent_id)
                    && let Err(err) = store
                        .remove_assignment(
                            row.room_id,
                            &prior.role,
                            &prior.principal_kind,
                            prior.agent_id.as_deref(),
                        )
                        .await
                {
                    tracing::warn!(error = %err, room_id = row.room_id, "failed to clear prior lead assignment");
                }
            }
        }
        if let Err(err) = store
            .assign_room(
                row.room_id,
                actor_kind_str(req.principal_kind),
                agent_id.as_deref(),
                None,
                now,
            )
            .await
        {
            tracing::warn!(error = %err, room_id = row.room_id, "failed to sync room assignee");
        }
    }

    let created = match store
        .upsert_assignment(&NewWorkAssignment {
            thread_id: row.room_id,
            principal_kind: actor_kind_str(req.principal_kind).to_owned(),
            agent_id,
            role: role_name.to_owned(),
            assigned_by: Some("owner".to_owned()),
            assigned_at_ms: now,
        })
        .await
    {
        Ok(a) => a,
        Err(err) => return storage_error("upsert work assignment", &err),
    };

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "assignee_changed".to_owned(),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to append assignee_changed event");
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after assignment", &err),
    };
    Json(WorkAssignmentResponse {
        assignment: assignment_row_to_api(&created),
        work_item,
    })
    .into_response()
}

/// Removes a non-lead role assignment from a work item.
#[utoipa::path(
    delete,
    path = "/api/threads/{id}/work/assignments/{assignment_id}",
    tag = "threads",
    security(("bearer" = [])),
    params(
        ("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref"),
        ("assignment_id" = i64, Path, description = "Assignment row identifier"),
    ),
    responses(
        (status = 200, description = "Updated work item detail after assignment removal", body = WorkItemDetail),
        (status = 400, description = "Invalid thread or assignment id", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Work item or assignment not found", body = ErrorBody),
        (status = 409, description = "Cannot remove current lead without replacement", body = ErrorBody),
    )
)]
async fn remove_assignment(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<(String, i64)>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path((id_ref, assignment_id))) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread or assignment id");
    };
    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let list = match store.list_assignments(row.room_id).await {
        Ok(list) => list,
        Err(err) => return storage_error("list assignments for removal", &err),
    };
    let Some(target) = list.into_iter().find(|a| a.id == assignment_id) else {
        return refusal(StatusCode::NOT_FOUND, "assignment not found");
    };
    if target.role == "lead" {
        return refusal_code(
            StatusCode::CONFLICT,
            "cannot remove current lead without replacement",
            "cannot_remove_lead",
        );
    }

    if let Err(err) = store
        .remove_assignment(
            row.room_id,
            &target.role,
            &target.principal_kind,
            target.agent_id.as_deref(),
        )
        .await
    {
        return storage_error("remove work assignment", &err);
    }
    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "assignee_changed".to_owned(),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            at_ms: now_ms(),
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to append assignment removal event");
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => Json(detail).into_response(),
        Err(err) => storage_error("project work item after remove_assignment", &err),
    }
}

/// Adds a directed relation edge between same-Space work items.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/relations",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical source thread id, handle, or legacy task ref")),
    request_body = AddWorkRelationRequest,
    responses(
        (status = 200, description = "Created relation and updated source work item detail", body = WorkRelationResponse),
        (status = 400, description = "Invalid thread id, self-link, or request body", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Source or target work item not found", body = ErrorBody),
        (status = 409, description = "Relation cycle detected", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "validates same-Space containment, checks relation acyclicity, and inserts edge"
)]
async fn add_relation(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: AddWorkRelationRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req
        .note
        .as_deref()
        .is_some_and(|n| n.chars().count() > REASON_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("note is at most {REASON_MAX} characters"),
        );
    }

    let source = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let target = match store.get_by_room(req.to_thread_id.get()).await {
        Ok(Some(row)) => row,
        Ok(None) => return refusal(StatusCode::NOT_FOUND, "target work item not found"),
        Err(err) => return storage_error("lookup relation target", &err),
    };
    if source.space_id != target.space_id {
        return refusal_code(
            StatusCode::FORBIDDEN,
            "cannot link work items across different Spaces",
            "cross_space_denied",
        );
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let mut existing_edges = Vec::new();
    let mut seen_ids = BTreeSet::new();
    for item in all_rows.iter().filter(|r| r.space_id == source.space_id) {
        if let Ok(rels) = store.list_relations(item.room_id).await {
            for rel in rels {
                if seen_ids.insert(rel.id)
                    && let Some(kind) = CoreRelationKind::parse(&rel.kind)
                {
                    existing_edges.push(RelationEdge {
                        from_thread_id: rel.from_thread_id,
                        to_thread_id: rel.to_thread_id,
                        kind,
                    });
                }
            }
        }
    }

    let core_kind = core_relation_from_api(req.kind);
    if let Err(err) =
        validate_relation_acyclic(&existing_edges, source.room_id, target.room_id, core_kind)
    {
        return refusal_response(&err);
    }

    let now = now_ms();
    let created = match store
        .add_relation(&NewWorkRelation {
            from_thread_id: source.room_id,
            to_thread_id: target.room_id,
            kind: core_kind.as_str().to_owned(),
            note: req.note.clone(),
            created_by: "owner".to_owned(),
            created_at_ms: now,
        })
        .await
    {
        Ok(rel) => rel,
        Err(err) => return storage_error("add work relation", &err),
    };

    if req.kind == ApiRelationKind::RegressionOf
        && let Err(err) = store
            .append_event(&NewWorkEvent {
                thread_id: source.room_id,
                kind: "regression_linked".to_owned(),
                actor_kind: "human".to_owned(),
                actor_id: Some("owner".to_owned()),
                reason: req.note,
                at_ms: now,
                ..NewWorkEvent::default()
            })
            .await
    {
        tracing::warn!(error = %err, room_id = source.room_id, "failed to append regression_linked event");
    }

    let work_item = match project_work_item_detail(store, &source, &all_rows).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after add_relation", &err),
    };
    let target_stage = target
        .work_status
        .as_deref()
        .and_then(CoreWorkStatus::parse)
        .map_or(ApiWorkStatus::Todo, api_status_from_core);
    let relation = WorkRelationRef {
        id: created.id,
        kind: req.kind,
        thread_id: RoomId::new(target.room_id),
        key: task_key(target.task_id),
        title: target.title,
        stage: target_stage,
        note: created.note,
        created_at: ms_to_api_timestamp(created.created_at_ms),
    };

    Json(WorkRelationResponse {
        relation,
        work_item,
    })
    .into_response()
}

/// Removes a directed relation edge touching the thread.
#[utoipa::path(
    delete,
    path = "/api/threads/{id}/work/relations/{relation_id}",
    tag = "threads",
    security(("bearer" = [])),
    params(
        ("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref"),
        ("relation_id" = i64, Path, description = "Relation row identifier"),
    ),
    responses(
        (status = 200, description = "Updated work item detail after relation removal", body = WorkItemDetail),
        (status = 400, description = "Invalid thread or relation id", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Work item or relation not found", body = ErrorBody),
    )
)]
async fn remove_relation(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<(String, i64)>, PathRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path((id_ref, relation_id))) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread or relation id");
    };
    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let rels = match store.list_relations(row.room_id).await {
        Ok(list) => list,
        Err(err) => return storage_error("list relations for removal", &err),
    };
    let Some(rel) = rels.into_iter().find(|r| r.id == relation_id) else {
        return refusal(StatusCode::NOT_FOUND, "relation not found");
    };
    if let Err(err) = store
        .remove_relation(rel.from_thread_id, rel.to_thread_id, &rel.kind)
        .await
    {
        return storage_error("remove work relation", &err);
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => Json(detail).into_response(),
        Err(err) => storage_error("project work item after remove_relation", &err),
    }
}

/// Reverts an unshipped `done` work item back to `in_review`, preserving `firstDoneAt`.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/revert-before-ship",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = RevertBeforeShipRequest,
    responses(
        (status = 200, description = "Reverted work item detail and audit event", body = RevertBeforeShipResponse),
        (status = 400, description = "Invalid thread id or request body", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or non-lead access denied", body = ErrorBody),
        (status = 404, description = "Work item thread not found", body = ErrorBody),
        (status = 409, description = "Item is not done or has already shipped in a build/deploy", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "plans pre-ship revert, updates status and reverted PR evidence, and records audit event"
)]
async fn revert_before_ship(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: RevertBeforeShipRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req
        .reason
        .as_deref()
        .is_some_and(|r| r.chars().count() > REASON_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("reason is at most {REASON_MAX} characters"),
        );
    }
    if req
        .reverted_pr_uri
        .as_deref()
        .is_some_and(|u| u.chars().count() > URI_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("revertedPrUri is at most {URI_MAX} characters"),
        );
    }

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let (current, is_shipped, _, _) = match load_dod_context(store, &row, &all_rows).await {
        Ok(data) => data,
        Err(resp) => return resp,
    };

    let actor = WorkActor::human_owner("owner");
    let plan = match plan_revert_to_in_review(current, is_shipped, &actor, req.reason.as_deref()) {
        Ok(plan) => plan,
        Err(err) => return refusal_response(&err),
    };

    let now = now_ms();
    if let Err(err) = store
        .set_work_status(row.room_id, plan.to.as_str(), None, now)
        .await
    {
        return storage_error("revert work status", &err);
    }
    if let Err(err) = store
        .update_thread_work(
            row.room_id,
            &ThreadWorkPatch {
                status: Some("working".to_owned()),
                updated: Some(now),
                ..ThreadWorkPatch::default()
            },
        )
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to sync legacy status on revert");
    }

    let mut reverted_evidence_id = None;
    if let Some(pr_uri) = req
        .reverted_pr_uri
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        && let Ok(ev_list) = store.list_evidence(row.room_id).await
        && let Some(matched) = ev_list.into_iter().find(|e| e.external_uri == pr_uri)
    {
        if let Ok(updated_ev) = store
            .upsert_evidence(&NewWorkEvidence {
                thread_id: row.room_id,
                kind: matched.kind,
                external_uri: matched.external_uri,
                external_id: matched.external_id.clone(),
                commit_sha: matched.commit_sha,
                state: "reverted".to_owned(),
                trust_level: matched.trust_level,
                source_plugin: matched.source_plugin,
                payload_json: matched.payload_json,
                observed_at_ms: matched.observed_at_ms,
                updated_at_ms: now,
            })
            .await
        {
            reverted_evidence_id = Some(updated_ev.id);
        }
        if let Ok(checks) = store.list_checks(row.room_id).await {
            for check in checks {
                if check.kind == "pr_merged"
                    && (check.target_ref == matched.external_id || matched.external_id.is_none())
                    && let Err(err) = store
                        .update_check(
                            check.id,
                            &WorkCheckPatch {
                                status: Some("failed".to_owned()),
                                updated_at_ms: now,
                                ..WorkCheckPatch::default()
                            },
                        )
                        .await
                {
                    tracing::warn!(error = %err, check_id = check.id, "failed to mark pr_merged check failed");
                }
            }
        }
    }

    let event_row = match store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: plan.event_kind.as_str().to_owned(),
            from_status: Some(plan.from.as_str().to_owned()),
            to_status: Some(plan.to.as_str().to_owned()),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            reason: plan.reason,
            evidence_id: reverted_evidence_id,
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        Ok(ev) => ev,
        Err(err) => return storage_error("append revert event", &err),
    };

    let updated = match require_work_row(store, &row.room_id.to_string()).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };
    let refreshed_all = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &updated, &refreshed_all).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after revert", &err),
    };

    Json(RevertBeforeShipResponse {
        work_item,
        event: Some(event_row_to_view(&event_row)),
        reverted_evidence_id,
    })
    .into_response()
}

/// Binds a pull request as an unverified claim plus pending `pr_merged` and `ci_green` checks.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/work/evidence/link-pr",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical thread id, handle, or legacy task ref")),
    request_body = LinkPrEvidenceRequest,
    responses(
        (status = 200, description = "Placeholder PR binding and pending checks", body = LinkPrEvidenceResponse),
        (status = 400, description = "Invalid thread id or repo/number payload", body = ErrorBody),
        (status = 401, description = "No valid device session or execution token", body = ErrorBody),
        (status = 403, description = "Cross-Space, guest, or unassigned agent denied", body = ErrorBody),
        (status = 404, description = "Work item thread not found", body = ErrorBody),
    )
)]
#[expect(
    clippy::too_many_lines,
    reason = "canonicalizes repo ref, upserts PR claim evidence, and ensures pr_merged and ci_green checks"
)]
async fn link_pr(
    State(ctx): State<TasksRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    body: Result<Bytes, BytesRejection>,
) -> Response {
    let store = match ctx.require_store() {
        Ok(store) => store,
        Err(resp) => return resp,
    };
    let Ok(Path(id_ref)) = path else {
        return refusal(StatusCode::BAD_REQUEST, "invalid thread id");
    };
    let req: LinkPrEvidenceRequest = match parse_json_body(body) {
        Ok(req) => req,
        Err(resp) => return resp,
    };
    if req.repo.chars().count() > REPO_MAX || req.number == 0 {
        return refusal(
            StatusCode::BAD_REQUEST,
            "invalid repo or pull request number",
        );
    }
    if req
        .external_uri
        .as_deref()
        .is_some_and(|u| u.chars().count() > URI_MAX)
    {
        return refusal(
            StatusCode::BAD_REQUEST,
            format!("externalUri is at most {URI_MAX} characters"),
        );
    }
    let Some(canonical_repo) = canonicalize_github_repo(&req.repo) else {
        return refusal(
            StatusCode::BAD_REQUEST,
            "repo must be formatted as owner/repo",
        );
    };
    let Some(target_ref) = format_pr_target_ref(&canonical_repo, req.number) else {
        return refusal(StatusCode::BAD_REQUEST, "invalid pull request number");
    };

    let row = match require_work_row(store, &id_ref).await {
        Ok(row) => row,
        Err(resp) => return resp,
    };

    let now = now_ms();
    let external_uri = req
        .external_uri
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map_or_else(
            || format!("https://github.com/{canonical_repo}/pull/{}", req.number),
            ToOwned::to_owned,
        );

    let existing_evidence = store.list_evidence(row.room_id).await.unwrap_or_default();
    let evidence_row = if let Some(verified) = existing_evidence
        .into_iter()
        .find(|e| e.external_uri == external_uri && e.trust_level == "verified_external")
    {
        verified
    } else {
        let meta = PrEvidenceMeta {
            repo: canonical_repo.clone(),
            number: req.number,
            head_sha: None,
            merge_commit_sha: None,
            merge_state: ApiMergeState::Open,
            merge_queue_position: None,
            merged_at: None,
            confirmed_by: "unverified_claim".to_owned(),
        };
        let payload_json = serde_json::to_string(&meta).unwrap_or_else(|_| "{}".to_owned());
        match store
            .upsert_evidence(&NewWorkEvidence {
                thread_id: row.room_id,
                kind: "pr".to_owned(),
                external_uri,
                external_id: Some(target_ref.clone()),
                commit_sha: None,
                state: "open".to_owned(),
                trust_level: "unverified_claim".to_owned(),
                source_plugin: "tasks".to_owned(),
                payload_json,
                observed_at_ms: now,
                updated_at_ms: now,
            })
            .await
        {
            Ok(ev) => ev,
            Err(err) => return storage_error("upsert PR evidence", &err),
        }
    };

    let existing_checks = store.list_checks(row.room_id).await.unwrap_or_default();
    let pr_merged_row = match existing_checks
        .iter()
        .find(|c| c.kind == "pr_merged" && c.target_ref.as_deref() == Some(target_ref.as_str()))
        .cloned()
    {
        Some(existing) => existing,
        None => match store
            .add_check(&NewWorkCheck {
                thread_id: row.room_id,
                kind: "pr_merged".to_owned(),
                label: format!("PR #{num} merged ({canonical_repo})", num = req.number),
                target_ref: Some(target_ref.clone()),
                required: true,
                status: "pending".to_owned(),
                created_at_ms: now,
                updated_at_ms: now,
            })
            .await
        {
            Ok(created) => created,
            Err(err) => return storage_error("create pr_merged check", &err),
        },
    };

    let ci_green_row = match existing_checks
        .iter()
        .find(|c| c.kind == "ci_green" && c.target_ref.as_deref() == Some(target_ref.as_str()))
        .cloned()
    {
        Some(existing) => existing,
        None => match store
            .add_check(&NewWorkCheck {
                thread_id: row.room_id,
                kind: "ci_green".to_owned(),
                label: format!(
                    "CI green for PR #{num} ({canonical_repo})",
                    num = req.number
                ),
                target_ref: Some(target_ref),
                required: true,
                status: "pending".to_owned(),
                created_at_ms: now,
                updated_at_ms: now,
            })
            .await
        {
            Ok(created) => created,
            Err(err) => return storage_error("create ci_green check", &err),
        },
    };

    if let Err(err) = store
        .append_event(&NewWorkEvent {
            thread_id: row.room_id,
            kind: "evidence_recorded".to_owned(),
            actor_kind: "human".to_owned(),
            actor_id: Some("owner".to_owned()),
            evidence_id: Some(evidence_row.id),
            at_ms: now,
            ..NewWorkEvent::default()
        })
        .await
    {
        tracing::warn!(error = %err, room_id = row.room_id, "failed to append evidence_recorded event");
    }

    let all_rows = match load_all_rows(store).await {
        Ok(rows) => rows,
        Err(resp) => return resp,
    };
    let work_item = match project_work_item_detail(store, &row, &all_rows).await {
        Ok(detail) => detail,
        Err(err) => return storage_error("project work item after link_pr", &err),
    };
    let evidence_view = evidence_row_to_view(&evidence_row);
    let ev_map = BTreeMap::from([(evidence_view.id, evidence_view.clone())]);

    Json(LinkPrEvidenceResponse {
        evidence: evidence_view,
        pr_merged_check: check_row_to_view(&pr_merged_row, &ev_map),
        ci_green_check: check_row_to_view(&ci_green_row, &ev_map),
        work_item,
    })
    .into_response()
}
