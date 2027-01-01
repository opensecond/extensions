import type {
  ActorKind,
  AssignmentRole,
  CheckKind,
  CheckStatus,
  ClosureKind,
  EvidenceKind,
  EvidenceState,
  EvidenceTrustLevel,
  ProofCheckView,
  RelationKind,
  ThreadSummary,
  WorkAssignment,
  WorkEventKind,
  WorkEventView,
  WorkEvidenceView,
  WorkItemDetail,
  WorkItemSummary,
  WorkKind,
  WorkRelationRef,
  WorkStatus,
} from "@opensecond/api-types";

/** Direction of a directed work-item relation edge relative to the owning thread. */
export type WorkItemRelationDirection = "outgoing" | "incoming";

/** Local mirror projection of a canonical Thread/Task summary row. */
export interface MirrorThreadRecord {
  serverId: string;
  id: number;
  roomId: number | null;
  spaceId: number | null;
  parentRoomId: number | null;
  taskId: number | null;
  title: string;
  status: string;
  phase: string | null;
  urgencyTier: string | null;
  assigneeAgentId: string | null;
  needsYou: boolean;
  workStage: WorkStatus | null;
  workKind: WorkKind | null;
  closureKind: ClosureKind | null;
  firstDoneAt: string | null;
  needsDecision: boolean;
  blocked: boolean;
  shippedLabel: string | null;
  regressionFound: boolean;
  leadKind: ActorKind | null;
  leadAgentId: string | null;
  summary: ThreadSummary;
  detailJson: string | null;
  etag: string | null;
  detailFetchedAt: string | null;
  updatedAt: string;
  deletedAt: string | null;
}

/** Local mirror record for one role assignment on a work item. */
export interface MirrorWorkItemAssignmentRecord {
  serverId: string;
  threadId: number;
  id: number;
  principalKind: ActorKind;
  agentId: string | null;
  displayName: string;
  role: AssignmentRole;
  assignedAt: string;
  data: WorkAssignment;
  updatedAt: string;
}

/** Local mirror record for one Definition-of-Done check on a work item. */
export interface MirrorWorkItemCheckRecord {
  serverId: string;
  threadId: number;
  id: number;
  kind: CheckKind;
  label: string;
  targetRef: string | null;
  required: boolean;
  status: CheckStatus;
  satisfiedByEvidenceId: number | null;
  satisfiedAt: string | null;
  waiveReason: string | null;
  data: ProofCheckView;
  updatedAt: string;
}

/** Local mirror record for one evidence item attached to a work item. */
export interface MirrorWorkItemEvidenceRecord {
  serverId: string;
  threadId: number;
  id: number;
  kind: EvidenceKind;
  externalUri: string;
  externalId: string | null;
  commitSha: string | null;
  state: EvidenceState;
  trustLevel: EvidenceTrustLevel;
  sourcePlugin: string;
  observedAt: string;
  updatedAt: string;
  data: WorkEvidenceView;
}

/** Local mirror record for one directed relation edge on a work item. */
export interface MirrorWorkItemRelationRecord {
  serverId: string;
  threadId: number;
  id: number;
  direction: WorkItemRelationDirection;
  kind: RelationKind;
  relatedThreadId: number;
  relatedKey: string;
  relatedTitle: string;
  relatedStage: WorkStatus;
  note: string | null;
  createdAt: string;
  data: WorkRelationRef;
  updatedAt: string;
}

/** Local mirror record for one lifecycle event in a work item's status history. */
export interface MirrorWorkItemEventRecord {
  serverId: string;
  threadId: number;
  id: number;
  kind: WorkEventKind;
  fromStatus: WorkStatus | null;
  toStatus: WorkStatus | null;
  actorKind: ActorKind;
  actorId: string | null;
  reason: string | null;
  evidenceId: number | null;
  at: string;
  data: WorkEventView;
  updatedAt: string;
}

/** Directed work-item relation paired with its direction relative to the owning thread. */
export interface DirectedWorkRelationEntry {
  direction: WorkItemRelationDirection;
  relation: WorkRelationRef;
}

/** Type guard verifying that an unknown value is a canonical [`WorkItemDetail`]. */
export function isWorkItemDetail(value: unknown): value is WorkItemDetail {
  if (typeof value !== "object" || value === null) return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.threadId === "number" &&
    typeof obj.stage === "string" &&
    typeof obj.workKind === "string" &&
    Array.isArray(obj.children) &&
    Array.isArray(obj.proofChecks) &&
    Array.isArray(obj.evidence) &&
    Array.isArray(obj.regressionLinks) &&
    Array.isArray(obj.statusHistory)
  );
}

/** Extracts a [`WorkItemDetail`] from a canonical `ThreadDetail`-shaped payload, or `null` when absent. */
export function extractWorkItemDetailFromThreadDetail(detail: unknown): WorkItemDetail | null {
  if (typeof detail !== "object" || detail === null || !("workItemDetail" in detail)) return null;
  const candidate = (detail as { workItemDetail?: unknown }).workItemDetail;
  return isWorkItemDetail(candidate) ? candidate : null;
}

/** Projects a [`WorkItemSummary`] down from a full [`WorkItemDetail`]. */
export function extractWorkItemSummaryFromDetail(detail: WorkItemDetail): WorkItemSummary {
  const summary: WorkItemSummary = {
    threadId: detail.threadId,
    key: detail.key,
    workKind: detail.workKind,
    stage: detail.stage,
    childRequired: detail.childRequired,
    needsYou: detail.needsYou,
    needsDecision: detail.needsDecision,
    blocked: detail.blocked,
    buildTrackingEnabled: detail.buildTrackingEnabled,
    regressionFound: detail.regressionFound,
    proofSummary: detail.proofSummary,
    statusLine: detail.statusLine,
  };
  if (detail.closureKind !== undefined) summary.closureKind = detail.closureKind;
  if (detail.firstDoneAt !== undefined) summary.firstDoneAt = detail.firstDoneAt;
  if (detail.needsDecisionReason !== undefined) summary.needsDecisionReason = detail.needsDecisionReason;
  if (detail.blockedReason !== undefined) summary.blockedReason = detail.blockedReason;
  if (detail.blockedSince !== undefined) summary.blockedSince = detail.blockedSince;
  if (detail.buildLabel !== undefined) summary.buildLabel = detail.buildLabel;
  if (detail.shippedLabel !== undefined) summary.shippedLabel = detail.shippedLabel;
  if (detail.regressions !== undefined) summary.regressions = detail.regressions;
  if (detail.regressionOf !== undefined) summary.regressionOf = detail.regressionOf;
  if (detail.lead !== undefined) summary.lead = detail.lead;
  if (detail.helpers !== undefined) summary.helpers = detail.helpers;
  if (detail.startsAfter !== undefined) summary.startsAfter = detail.startsAfter;
  if (detail.blocks !== undefined) summary.blocks = detail.blocks;
  if (detail.latestStatusEvent !== undefined) summary.latestStatusEvent = detail.latestStatusEvent;
  return summary;
}

/** Extracts deduplicated directed relation edges from a [`WorkItemSummary`]. */
export function extractWorkItemSummaryRelations(summary: WorkItemSummary): DirectedWorkRelationEntry[] {
  const byId = new Map<number, DirectedWorkRelationEntry>();
  const add = (direction: WorkItemRelationDirection, relation: WorkRelationRef | null | undefined) => {
    if (!relation || byId.has(relation.id)) return;
    byId.set(relation.id, { direction, relation });
  };
  for (const rel of summary.startsAfter ?? []) {
    add(rel.kind === "depends_on" ? "outgoing" : "incoming", rel);
  }
  for (const rel of summary.blocks ?? []) {
    add(rel.kind === "blocks" ? "outgoing" : "incoming", rel);
  }
  for (const rel of summary.regressions ?? []) {
    add("incoming", rel);
  }
  add("outgoing", summary.regressionOf);
  return [...byId.values()];
}

/** Extracts deduplicated directed relation edges from a full [`WorkItemDetail`]. */
export function extractWorkItemDetailRelations(detail: WorkItemDetail): DirectedWorkRelationEntry[] {
  const byId = new Map<number, DirectedWorkRelationEntry>();
  for (const entry of extractWorkItemSummaryRelations(detail)) {
    byId.set(entry.relation.id, entry);
  }
  for (const rel of detail.regressionLinks ?? []) {
    if (byId.has(rel.id)) continue;
    const direction: WorkItemRelationDirection = detail.regressionOf?.id === rel.id ? "outgoing" : "incoming";
    byId.set(rel.id, { direction, relation: rel });
  }
  return [...byId.values()];
}
