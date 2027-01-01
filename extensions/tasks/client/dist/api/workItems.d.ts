import type { AcceptWorkItemRequest, AcceptWorkItemResponse, AddWorkCheckRequest, AddWorkRelationRequest, IssuesBoardQuery, IssuesBoardResponse, LinkPrEvidenceRequest, LinkPrEvidenceResponse, RecordBuildProvenanceRequest, RecordBuildProvenanceResponse, RevertBeforeShipRequest, RevertBeforeShipResponse, ThreadDetail, TransitionWorkStageRequest, TransitionWorkStageResponse, UpdateWorkCheckRequest, UpsertWorkAssignmentRequest, WorkAssignmentResponse, WorkCheckResponse, WorkItemDetail, WorkRelationResponse } from "@opensecond/api-types";
import type { HostQueryValue } from "@opensecond/client-kernel";
import { type TasksHttpClient } from "./http.js";
/** Structural HTTP surface required by the work-item lifecycle client helpers. */
export type WorkItemsHttp = Pick<TasksHttpClient, "get" | "post" | "patch" | "delete">;
/** Optional per-request controls supported on work-item lifecycle endpoints. */
export interface WorkItemRequestOptions {
    readonly signal?: AbortSignal;
    readonly timeoutMs?: number;
    readonly headers?: Readonly<Record<string, string>>;
    /** Optional `x-opensecond-scope` room identifier header. */
    readonly callerScope?: number;
}
/** Route for fetching the Space issues board projection (`GET /api/issues/board`). */
export declare const ISSUES_BOARD_PATH = "/api/issues/board";
/** Route for recording repository- and commit-scoped release build provenance (`POST /api/builds/provenance`). */
export declare const BUILDS_PROVENANCE_PATH = "/api/builds/provenance";
/** Machine-readable refusal codes emitted by the server's work-item lifecycle routes. */
export declare const WORK_ITEM_ERROR_CODES: {
    readonly OWNER_REQUIRED: "owner_required";
    readonly LEAD_OR_OWNER_REQUIRED: "lead_or_owner_required";
    readonly ZERO_CHECKS_MANUAL_CLOSE_REQUIRED: "zero_checks_manual_close_required";
    readonly INVALID_TRANSITION: "invalid_transition";
    readonly UNMET_CHECKS: "unmet_checks";
    readonly ALL_REQUIRED_CHILDREN_CANCELED: "all_required_children_canceled";
    readonly CANNOT_REVERT_SHIPPED_ITEM: "cannot_revert_shipped_item";
    readonly INSUFFICIENT_EVIDENCE_TRUST: "insufficient_evidence_trust";
    readonly RELATION_CYCLE: "relation_cycle";
    readonly WORK_ITEM_REFUSED: "work_item_refused";
};
/** Union of machine-readable work-item refusal error codes. */
export type WorkItemErrorCode = (typeof WORK_ITEM_ERROR_CODES)[keyof typeof WORK_ITEM_ERROR_CODES];
/** Path helper for `GET /api/threads/{id}`. */
export declare function threadPath(threadRef: string | number): string;
/** Path helper for `POST /api/threads/{id}/work/stage`. */
export declare function threadWorkStagePath(threadRef: string | number): string;
/** Path helper for `POST /api/threads/{id}/work/accept`. */
export declare function threadWorkAcceptPath(threadRef: string | number): string;
/** Path helper for `POST /api/threads/{id}/work/checks`. */
export declare function threadWorkChecksPath(threadRef: string | number): string;
/** Path helper for `PATCH` / `DELETE /api/threads/{id}/work/checks/{check_id}`. */
export declare function threadWorkCheckPath(threadRef: string | number, checkId: number): string;
/** Path helper for `POST /api/threads/{id}/work/assignments`. */
export declare function threadWorkAssignmentsPath(threadRef: string | number): string;
/** Path helper for `DELETE /api/threads/{id}/work/assignments/{assignment_id}`. */
export declare function threadWorkAssignmentPath(threadRef: string | number, assignmentId: number): string;
/** Path helper for `POST /api/threads/{id}/work/relations`. */
export declare function threadWorkRelationsPath(threadRef: string | number): string;
/** Path helper for `DELETE /api/threads/{id}/work/relations/{relation_id}`. */
export declare function threadWorkRelationPath(threadRef: string | number, relationId: number): string;
/** Path helper for `POST /api/threads/{id}/work/revert-before-ship`. */
export declare function threadWorkRevertBeforeShipPath(threadRef: string | number): string;
/** Path helper for `POST /api/threads/{id}/work/evidence/link-pr`. */
export declare function threadWorkLinkPrPath(threadRef: string | number): string;
/** Returns `true` when `error` is a structured HTTP error carrying a work-item lifecycle refusal code (or `code` when specified). */
export declare function isWorkItemRefusalError(error: unknown, code?: WorkItemErrorCode): boolean;
/** Builds clean query parameters for `GET /api/issues/board`. */
export declare function buildIssuesBoardQuery(query?: IssuesBoardQuery): Record<string, HostQueryValue> | undefined;
/** Fetches the grouped Space issues board projection (`GET /api/issues/board`). */
export declare function getIssuesBoard(http: WorkItemsHttp, query?: IssuesBoardQuery, options?: WorkItemRequestOptions): Promise<IssuesBoardResponse>;
/** Fetches full canonical thread detail including `workItem` and `workItemDetail` (`GET /api/threads/{id}`). */
export declare function getWorkItemThread(http: WorkItemsHttp, threadRef: string | number, options?: WorkItemRequestOptions): Promise<ThreadDetail>;
/** Transitions a work item's canonical lifecycle stage (`POST /api/threads/{id}/work/stage`). */
export declare function transitionWorkStage(http: WorkItemsHttp, threadRef: string | number, request: TransitionWorkStageRequest, options?: WorkItemRequestOptions): Promise<TransitionWorkStageResponse>;
/** Records human-owner acceptance (`POST /api/threads/{id}/work/accept`). */
export declare function acceptWorkItem(http: WorkItemsHttp, threadRef: string | number, request?: AcceptWorkItemRequest, options?: WorkItemRequestOptions): Promise<AcceptWorkItemResponse>;
/** Adds a Definition-of-Done check (`POST /api/threads/{id}/work/checks`). */
export declare function addWorkCheck(http: WorkItemsHttp, threadRef: string | number, request: AddWorkCheckRequest, options?: WorkItemRequestOptions): Promise<WorkCheckResponse>;
/** Updates a Definition-of-Done check (`PATCH /api/threads/{id}/work/checks/{check_id}`). */
export declare function updateWorkCheck(http: WorkItemsHttp, threadRef: string | number, checkId: number, request: UpdateWorkCheckRequest, options?: WorkItemRequestOptions): Promise<WorkCheckResponse>;
/** Removes a Definition-of-Done check (`DELETE /api/threads/{id}/work/checks/{check_id}`). */
export declare function deleteWorkCheck(http: WorkItemsHttp, threadRef: string | number, checkId: number, options?: WorkItemRequestOptions): Promise<WorkItemDetail>;
/** Inserts or replaces a role assignment (`POST /api/threads/{id}/work/assignments`). */
export declare function upsertWorkAssignment(http: WorkItemsHttp, threadRef: string | number, request: UpsertWorkAssignmentRequest, options?: WorkItemRequestOptions): Promise<WorkAssignmentResponse>;
/** Removes a non-lead role assignment (`DELETE /api/threads/{id}/work/assignments/{assignment_id}`). */
export declare function removeWorkAssignment(http: WorkItemsHttp, threadRef: string | number, assignmentId: number, options?: WorkItemRequestOptions): Promise<WorkItemDetail>;
/** Adds a directed work-item relation edge (`POST /api/threads/{id}/work/relations`). */
export declare function addWorkRelation(http: WorkItemsHttp, threadRef: string | number, request: AddWorkRelationRequest, options?: WorkItemRequestOptions): Promise<WorkRelationResponse>;
/** Removes a directed work-item relation edge (`DELETE /api/threads/{id}/work/relations/{relation_id}`). */
export declare function removeWorkRelation(http: WorkItemsHttp, threadRef: string | number, relationId: number, options?: WorkItemRequestOptions): Promise<WorkItemDetail>;
/** Reverts an unshipped `done` work item back to `in_review` (`POST /api/threads/{id}/work/revert-before-ship`). */
export declare function revertWorkItemBeforeShip(http: WorkItemsHttp, threadRef: string | number, request?: RevertBeforeShipRequest, options?: WorkItemRequestOptions): Promise<RevertBeforeShipResponse>;
/** Binds a pull request as an unverified claim with pending `pr_merged` and `ci_green` checks (`POST /api/threads/{id}/work/evidence/link-pr`). */
export declare function linkWorkItemPr(http: WorkItemsHttp, threadRef: string | number, request: LinkPrEvidenceRequest, options?: WorkItemRequestOptions): Promise<LinkPrEvidenceResponse>;
/** Records repository- and commit-scoped release build provenance (`POST /api/builds/provenance`). */
export declare function recordBuildProvenance(http: WorkItemsHttp, request: RecordBuildProvenanceRequest, options?: WorkItemRequestOptions): Promise<RecordBuildProvenanceResponse>;
/** Creates a typed client facade bound to `http` covering all work-item lifecycle endpoints. */
export declare function createWorkItemsEndpoints(http: WorkItemsHttp): {
    getBoard: (query?: IssuesBoardQuery, options?: WorkItemRequestOptions) => Promise<{
        canceledCount: number;
        columns: import("@opensecond/api-types").components["schemas"]["IssuesBoardColumns"];
        doneWindowDays: number;
        needsYou: import("@opensecond/api-types").components["schemas"]["WorkItemSummary"][];
        olderDoneCount: number;
        spaceId: number;
        syncSeq: number;
    }>;
    getThread: (threadRef: string | number, options?: WorkItemRequestOptions) => Promise<ThreadDetail>;
    transitionStage: (threadRef: string | number, request: TransitionWorkStageRequest, options?: WorkItemRequestOptions) => Promise<{
        event?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    accept: (threadRef: string | number, request?: AcceptWorkItemRequest, options?: WorkItemRequestOptions) => Promise<{
        check: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
        event?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
        evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"];
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    addCheck: (threadRef: string | number, request: AddWorkCheckRequest, options?: WorkItemRequestOptions) => Promise<{
        check: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    updateCheck: (threadRef: string | number, checkId: number, request: UpdateWorkCheckRequest, options?: WorkItemRequestOptions) => Promise<{
        check: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    deleteCheck: (threadRef: string | number, checkId: number, options?: WorkItemRequestOptions) => Promise<{
        blocked: boolean;
        blockedReason?: string | null;
        blockedSince?: import("@opensecond/api-types").components["schemas"]["Timestamp"] | null;
        blocks?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        buildLabel?: string | null;
        buildTrackingEnabled: boolean;
        childRequired: boolean;
        closureKind?: import("@opensecond/api-types").components["schemas"]["ClosureKind"] | null;
        firstDoneAt?: import("@opensecond/api-types").components["schemas"]["Timestamp"] | null;
        helpers?: import("@opensecond/api-types").components["schemas"]["WorkAssignment"][];
        key: string;
        latestStatusEvent?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
        lead?: import("@opensecond/api-types").components["schemas"]["WorkAssignment"] | null;
        needsDecision: boolean;
        needsDecisionReason?: string | null;
        needsYou: boolean;
        proofSummary: import("@opensecond/api-types").components["schemas"]["ProofSummary"];
        regressionFound: boolean;
        regressionOf?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"] | null;
        regressions?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        shippedLabel?: string | null;
        stage: import("@opensecond/api-types").components["schemas"]["WorkStatus"];
        startsAfter?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        statusLine: string;
        threadId: import("@opensecond/api-types").components["schemas"]["RoomId"];
        workKind: import("@opensecond/api-types").components["schemas"]["WorkKind"];
    } & {
        children: import("@opensecond/api-types").components["schemas"]["WorkItemChildView"][];
        evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"][];
        proofChecks: import("@opensecond/api-types").components["schemas"]["ProofCheckView"][];
        regressionLinks: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        statusHistory: import("@opensecond/api-types").components["schemas"]["WorkEventView"][];
    }>;
    upsertAssignment: (threadRef: string | number, request: UpsertWorkAssignmentRequest, options?: WorkItemRequestOptions) => Promise<{
        assignment: import("@opensecond/api-types").components["schemas"]["WorkAssignment"];
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    removeAssignment: (threadRef: string | number, assignmentId: number, options?: WorkItemRequestOptions) => Promise<{
        blocked: boolean;
        blockedReason?: string | null;
        blockedSince?: import("@opensecond/api-types").components["schemas"]["Timestamp"] | null;
        blocks?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        buildLabel?: string | null;
        buildTrackingEnabled: boolean;
        childRequired: boolean;
        closureKind?: import("@opensecond/api-types").components["schemas"]["ClosureKind"] | null;
        firstDoneAt?: import("@opensecond/api-types").components["schemas"]["Timestamp"] | null;
        helpers?: import("@opensecond/api-types").components["schemas"]["WorkAssignment"][];
        key: string;
        latestStatusEvent?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
        lead?: import("@opensecond/api-types").components["schemas"]["WorkAssignment"] | null;
        needsDecision: boolean;
        needsDecisionReason?: string | null;
        needsYou: boolean;
        proofSummary: import("@opensecond/api-types").components["schemas"]["ProofSummary"];
        regressionFound: boolean;
        regressionOf?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"] | null;
        regressions?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        shippedLabel?: string | null;
        stage: import("@opensecond/api-types").components["schemas"]["WorkStatus"];
        startsAfter?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        statusLine: string;
        threadId: import("@opensecond/api-types").components["schemas"]["RoomId"];
        workKind: import("@opensecond/api-types").components["schemas"]["WorkKind"];
    } & {
        children: import("@opensecond/api-types").components["schemas"]["WorkItemChildView"][];
        evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"][];
        proofChecks: import("@opensecond/api-types").components["schemas"]["ProofCheckView"][];
        regressionLinks: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        statusHistory: import("@opensecond/api-types").components["schemas"]["WorkEventView"][];
    }>;
    addRelation: (threadRef: string | number, request: AddWorkRelationRequest, options?: WorkItemRequestOptions) => Promise<{
        relation: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"];
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    removeRelation: (threadRef: string | number, relationId: number, options?: WorkItemRequestOptions) => Promise<{
        blocked: boolean;
        blockedReason?: string | null;
        blockedSince?: import("@opensecond/api-types").components["schemas"]["Timestamp"] | null;
        blocks?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        buildLabel?: string | null;
        buildTrackingEnabled: boolean;
        childRequired: boolean;
        closureKind?: import("@opensecond/api-types").components["schemas"]["ClosureKind"] | null;
        firstDoneAt?: import("@opensecond/api-types").components["schemas"]["Timestamp"] | null;
        helpers?: import("@opensecond/api-types").components["schemas"]["WorkAssignment"][];
        key: string;
        latestStatusEvent?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
        lead?: import("@opensecond/api-types").components["schemas"]["WorkAssignment"] | null;
        needsDecision: boolean;
        needsDecisionReason?: string | null;
        needsYou: boolean;
        proofSummary: import("@opensecond/api-types").components["schemas"]["ProofSummary"];
        regressionFound: boolean;
        regressionOf?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"] | null;
        regressions?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        shippedLabel?: string | null;
        stage: import("@opensecond/api-types").components["schemas"]["WorkStatus"];
        startsAfter?: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        statusLine: string;
        threadId: import("@opensecond/api-types").components["schemas"]["RoomId"];
        workKind: import("@opensecond/api-types").components["schemas"]["WorkKind"];
    } & {
        children: import("@opensecond/api-types").components["schemas"]["WorkItemChildView"][];
        evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"][];
        proofChecks: import("@opensecond/api-types").components["schemas"]["ProofCheckView"][];
        regressionLinks: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"][];
        statusHistory: import("@opensecond/api-types").components["schemas"]["WorkEventView"][];
    }>;
    revertBeforeShip: (threadRef: string | number, request?: RevertBeforeShipRequest, options?: WorkItemRequestOptions) => Promise<{
        event?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
        revertedEvidenceId?: number | null;
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    linkPr: (threadRef: string | number, request: LinkPrEvidenceRequest, options?: WorkItemRequestOptions) => Promise<{
        ciGreenCheck: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
        evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"];
        prMergedCheck: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
        workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
    }>;
    recordBuildProvenance: (request: RecordBuildProvenanceRequest, options?: WorkItemRequestOptions) => Promise<{
        build: import("@opensecond/api-types").components["schemas"]["ReleaseBuildView"];
        created: boolean;
        linkedEvidenceCount: number;
        matchedThreadIds: import("@opensecond/api-types").components["schemas"]["RoomId"][];
    }>;
};
/** Alias for [`createWorkItemsEndpoints`] matching the legacy `@opensecond/client-api` factory name. */
export declare const createWorkItemsClient: typeof createWorkItemsEndpoints;
/** Typed work-item lifecycle endpoints client returned by [`createWorkItemsEndpoints`]. */
export type WorkItemsEndpoints = ReturnType<typeof createWorkItemsEndpoints>;
/** Typed work-item lifecycle client alias returned by [`createWorkItemsClient`]. */
export type WorkItemsClient = WorkItemsEndpoints;
