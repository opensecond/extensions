import type { ClosureKind, IssuesBoardColumns, ProofSummary, ThreadSummary, WorkAssignment, WorkItemChildView, WorkItemDetail, WorkItemSummary, WorkKind, WorkStatus } from "@opensecond/api-types";
import type { MirrorThreadRecord } from "./types.js";
/** Default trailing window (days) shown in the board `Done` column. */
export declare const DEFAULT_DONE_WINDOW_DAYS = 14;
/** Canonical machine-readable reason when every required child item was canceled. */
export declare const ALL_REQUIRED_CHILDREN_CANCELED_REASON = "all_required_children_canceled";
export type ThreadLike = MirrorThreadRecord | ThreadSummary;
export interface ProjectIssuesBoardOptions {
    spaceId?: number;
    includeBacklog?: boolean;
    doneWindowDays?: number;
    nowMs?: number;
}
export interface ProjectedIssuesBoard {
    spaceId: number | null;
    doneWindowDays: number;
    needsYou: WorkItemSummary[];
    columns: IssuesBoardColumns;
    olderDone: WorkItemSummary[];
    olderDoneCount: number;
    canceled: WorkItemSummary[];
    canceledCount: number;
}
export interface WorkItemSearchQuery {
    spaceId?: number;
    query?: string;
    stages?: readonly WorkStatus[];
    workKinds?: readonly WorkKind[];
    topLevelOnly?: boolean;
    assigneeAgentId?: string;
    includeCanceled?: boolean;
    includeOlderDone?: boolean;
    olderDoneOnly?: boolean;
    doneWindowDays?: number;
    nowMs?: number;
}
export interface WorkItemSearchHit {
    threadId: number;
    spaceId: number | null;
    title: string;
    updatedAt: string;
    workItem: WorkItemSummary;
    isOlderDone: boolean;
}
export interface DerivedDodProgress {
    requiredTotal: number;
    requiredPassed: number;
    requiredWaived: number;
    requiredSatisfied: number;
    requiredFailed: number;
    requiredPending: number;
    childrenRequiredTotal: number;
    childrenDone: number;
    childrenCanceled: number;
    childrenOpen: number;
    hasAnyRequiredGate: boolean;
    allRequiredChildrenCanceled: boolean;
    isVerifiedSatisfied: boolean;
    requiresManualClose: boolean;
    completionFraction: number;
    nextMissingProof: string | null;
}
export interface ProjectedFinishLineChild {
    child: WorkItemChildView;
    startsAfterKeys: string[];
    handoffNote: string | null;
    isCanceled: boolean;
    isOptional: boolean;
    isDone: boolean;
    dodProgress: DerivedDodProgress;
}
export interface ProjectedFinishLine {
    children: ProjectedFinishLineChild[];
    requiredTotal: number;
    requiredDone: number;
    requiredCanceled: number;
    optionalTotal: number;
    allRequiredCanceled: boolean;
}
export interface DerivedWorkItemAssignees {
    lead: WorkAssignment | null;
    helpers: WorkAssignment[];
    contributors: WorkAssignment[];
    reviewers: WorkAssignment[];
    approvers: WorkAssignment[];
    all: WorkAssignment[];
    leadAgentId: string | null;
    isHumanLead: boolean;
    hasAgentLead: boolean;
    participantAgentIds: string[];
}
export type CompletionTickKind = "green" | "grey" | "none";
export interface DerivedDoneState {
    isDone: boolean;
    closureKind: ClosureKind | null;
    tickKind: CompletionTickKind;
    isVerifiedDone: boolean;
    isManualDone: boolean;
    firstDoneAt: string | null;
    isShipped: boolean;
    canRevertBeforeShip: boolean;
    buildChipLabel: string | null;
    shippedLabel: string | null;
    hasRegression: boolean;
    isOlderDone: boolean;
    hasVerifiedExternalPr: boolean;
    mergeQueueLabel: string | null;
}
/** Deterministic tie-break rank for finish-line rows: `done -> in_review -> working -> todo -> backlog -> canceled`. */
export declare function finishLineStageRank(stage: WorkStatus): number;
/** Extracts a `WorkItemSummary` from a `MirrorThreadRecord`, `ThreadSummary`, or `WorkItemSummary`. */
export declare function extractWorkItemSummary(input: ThreadLike | WorkItemSummary): WorkItemSummary | null;
/**
 * Returns `true` iff `input` is a top-level board issue (`workKind === "issue"` and `parentThreadId == null`).
 * Always inspects `ThreadSummary.parentThreadId` rather than `MirrorThreadRecord.parentRoomId`, because
 * `parent_room_id` falls back to `channelId` for top-level issues hosted inside `# issues`.
 */
export declare function isTopLevelBoardIssue(input: ThreadLike): boolean;
/** Projects top-level board issues into `needsYou`, active columns, bounded `done`, `olderDone`, and `canceled`. */
export declare function projectIssuesBoard(threads: readonly ThreadLike[], options?: ProjectIssuesBoardOptions): ProjectedIssuesBoard;
/** Lists top-level `done` issues older than `doneWindowDays` (newest first). */
export declare function listOlderDoneWorkItems(threads: readonly ThreadLike[], options?: ProjectIssuesBoardOptions): WorkItemSummary[];
/**
 * Searches work items across mirrored threads with older `done` (> 14 days) and `canceled` items
 * included by default so historical work remains discoverable offline.
 */
export declare function findWorkItems(threads: readonly ThreadLike[], query?: WorkItemSearchQuery): WorkItemSearchHit[];
/** Formats the next missing proof string for a work item summary or proof rollup. */
export declare function formatNextMissingProof(input: WorkItemSummary | ProofSummary): string | null;
/** Derives Definition-of-Done progress counts, completion fraction, and gating flags. */
export declare function selectDodProgress(input: WorkItemSummary | WorkItemDetail | ProofSummary): DerivedDodProgress;
/**
 * Topologically sorts finish-line child rows over explicit `dependsOnChildIds` edges using Kahn's
 * algorithm, breaking ties deterministically by `(finishLineStageRank(stage), threadId)`.
 * Canceled children stay visible; cycle-corrupted inputs fall back deterministically without hanging.
 */
export declare function projectFinishLine(detail: WorkItemDetail): ProjectedFinishLine;
/** Derives single lead, sorted helpers, and unique participant agent IDs for a work item. */
export declare function selectWorkItemAssignees(input: WorkItemSummary | WorkItemDetail | ThreadLike): DerivedWorkItemAssignees;
/**
 * Derives truthful completion state, tick kind (`green` verified vs `grey` manual), build chip
 * visibility (strictly gated on `buildTrackingEnabled`), regression state, and merge-queue label
 * (rendering queue position ONLY when reported by verified external PR evidence).
 */
export declare function selectRealDoneState(item: WorkItemSummary | WorkItemDetail, options?: {
    doneWindowDays?: number;
    nowMs?: number;
}): DerivedDoneState;
