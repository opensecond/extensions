import type { ActorKind, AssignmentRole, CheckKind, CheckStatus, ClosureKind, EvidenceKind, EvidenceState, EvidenceTrustLevel, ProofCheckView, RelationKind, ThreadSummary, WorkAssignment, WorkEventKind, WorkEventView, WorkEvidenceView, WorkItemDetail, WorkItemSummary, WorkKind, WorkRelationRef, WorkStatus } from "@opensecond/api-types";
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
export declare function isWorkItemDetail(value: unknown): value is WorkItemDetail;
/** Extracts a [`WorkItemDetail`] from a canonical `ThreadDetail`-shaped payload, or `null` when absent. */
export declare function extractWorkItemDetailFromThreadDetail(detail: unknown): WorkItemDetail | null;
/** Projects a [`WorkItemSummary`] down from a full [`WorkItemDetail`]. */
export declare function extractWorkItemSummaryFromDetail(detail: WorkItemDetail): WorkItemSummary;
/** Extracts deduplicated directed relation edges from a [`WorkItemSummary`]. */
export declare function extractWorkItemSummaryRelations(summary: WorkItemSummary): DirectedWorkRelationEntry[];
/** Extracts deduplicated directed relation edges from a full [`WorkItemDetail`]. */
export declare function extractWorkItemDetailRelations(detail: WorkItemDetail): DirectedWorkRelationEntry[];
