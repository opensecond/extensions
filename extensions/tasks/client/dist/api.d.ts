import type { ProposalReply, ThreadDetail, UpdateThreadWorkRequest } from "@opensecond/api-types";
import { type TasksHttpClient } from "./api/http.js";
import { roomProposalPath, threadWorkPath, type RoomProposalAction } from "./api/tasks.js";
/** Aggregated counts returned by `/api/plugins/tasks/summary`. */
export interface TasksSummaryView {
    readonly activeCount: number;
    readonly waitingCount: number;
    readonly doneCount: number;
    readonly goalsCount: number;
    readonly issuesCount: number;
    readonly openProposalsCount: number;
}
/** Minimal task record shape returned by `/api/tasks` endpoints. */
export interface TaskItemView {
    readonly id: number | string;
    readonly title: string;
    readonly status: string;
    readonly summary?: string | null;
    readonly roomId?: number | null;
    readonly assigneeId?: string | null;
    readonly dueAt?: string | null;
    readonly updatedAt?: string | number | null;
}
/** Filter parameters accepted by `listTasks`. */
export interface TaskListQuery {
    readonly status?: string;
    readonly roomId?: number;
    readonly limit?: number;
}
/** Payload accepted by `createTask`. */
export interface TaskCreateRequest {
    readonly title: string;
    readonly status?: string;
    readonly summary?: string;
    readonly roomId?: number;
    readonly dueAt?: string;
}
/** Payload accepted by `updateTask`. */
export interface TaskUpdateRequest {
    readonly title?: string;
    readonly status?: string;
    readonly summary?: string | null;
    readonly dueAt?: string | null;
}
/** Goal item returned by `/api/goals/compass`. */
export interface GoalCompassItemView {
    readonly id: number | string;
    readonly title: string;
    readonly status: string;
    readonly progress?: number;
}
/** Response returned by `/api/goals/compass`. */
export interface GoalCompassView {
    readonly goals: readonly GoalCompassItemView[];
}
/** Issue item returned by `/api/issues/board`. */
export interface IssueBoardItemView {
    readonly id: number | string;
    readonly title: string;
    readonly status: string;
    readonly priority?: string | null;
}
/** Response returned by `/api/issues/board`. */
export interface IssuesBoardView {
    readonly issues: readonly IssueBoardItemView[];
}
/** Supported actions on a room proposal endpoint. */
export type ProposalAction = "start" | "dismiss" | "approve" | "reject" | "apply" | (string & {});
/** Response returned by `/api/rooms/{roomId}/proposals/{proposalId}/{action}`. */
export interface ProposalActionResponse {
    readonly ok: boolean;
    readonly status?: string;
}
/** Creates a typed, zero-I/O Tasks API client backed by the host-injected HTTP port. */
export declare function createTasksClient(http: TasksHttpClient): {
    getSummary(signal?: AbortSignal): Promise<TasksSummaryView>;
    listTasks(query?: TaskListQuery, signal?: AbortSignal): Promise<readonly TaskItemView[]>;
    getTask(taskId: number | string, signal?: AbortSignal): Promise<TaskItemView>;
    createTask(request: TaskCreateRequest): Promise<TaskItemView>;
    updateTask(taskId: number | string, request: TaskUpdateRequest): Promise<TaskItemView>;
    listGoals(signal?: AbortSignal): Promise<GoalCompassView>;
    listIssuesBoard(signal?: AbortSignal): Promise<IssuesBoardView>;
    actOnProposal(roomId: number | string, proposalId: number | string, action: ProposalAction, body?: Readonly<Record<string, unknown>>): Promise<ProposalActionResponse>;
};
/** Typed Tasks API client returned by [`createTasksClient`]. */
export type TasksClient = ReturnType<typeof createTasksClient>;
/**
 * Creates the unified Tasks domain API client covering tasks, task views, issues tracker,
 * canonical work-item lifecycle, goals compass/links/snooze, room proposals, and thread work facets.
 */
export declare function createTasksDomainApi(http: TasksHttpClient): {
    /** GET /api/plugins/tasks/summary: aggregated Tasks extension summary counts. */
    getSummary(signal?: AbortSignal): Promise<TasksSummaryView>;
    tasks: {
        listPage: (query?: import("@opensecond/api-types").TasksQuery, signal?: AbortSignal) => Promise<import("@opensecond/api-types").TasksPage>;
        list: (query?: import("@opensecond/api-types").TasksQuery, signal?: AbortSignal) => Promise<import("@opensecond/api-types").Issue[]>;
        create: (request: import("@opensecond/api-types").NewTaskRequest) => Promise<import("@opensecond/api-types").NewTaskReply>;
        get: (id: number, signal?: AbortSignal) => Promise<import("@opensecond/api-types").TaskPage>;
        patch: (id: number, patch: import("@opensecond/api-types").TaskPatch) => Promise<import("@opensecond/api-types").Issue>;
        rename: (id: number, title: string, roomId?: number | null) => Promise<import("@opensecond/api-types").Issue>;
        sendMessage: (id: number, request: import("@opensecond/api-types").TaskMessageRequest) => Promise<import("@opensecond/api-types").TaskMessageResult>;
        message: (id: number, request: import("@opensecond/api-types").TaskMessageRequest, roomId?: number | null) => Promise<import("@opensecond/api-types").TaskMessageResult>;
        query: (request: import("@opensecond/api-types").TaskQueryRequest, signal?: AbortSignal) => Promise<import("@opensecond/api-types").TaskQueryAnswer>;
        parse: (text: string, quick: boolean, signal?: AbortSignal) => Promise<import("@opensecond/api-types").ParsedFilter>;
        listViewsPage: (signal?: AbortSignal) => Promise<import("@opensecond/api-types").TaskViews>;
        listViews: (signal?: AbortSignal) => Promise<import("@opensecond/api-types").TaskView[]>;
        createView: (view: import("@opensecond/api-types").NewTaskView) => Promise<import("@opensecond/api-types").TaskView>;
        updateView: (id: number | string, patch: import("@opensecond/api-types").TaskViewPatch) => Promise<import("@opensecond/api-types").TaskView>;
        deleteView: (id: number | string) => Promise<void>;
        updateThreadWork: (id: string | number, patch: UpdateThreadWorkRequest) => Promise<ThreadDetail>;
        steerThread: (roomId: number, request: import("@opensecond/api-types").ThreadSteerRequest) => Promise<import("@opensecond/api-types").ThreadSteerReply>;
        settleProposal: (roomId: number, proposalId: number, action: RoomProposalAction) => Promise<ProposalReply>;
        startProposal: (roomId: number, proposalId: number) => Promise<ProposalReply>;
        dismissProposal: (roomId: number, proposalId: number) => Promise<ProposalReply>;
    };
    issues: {
        ensureChannel: (request?: import("@opensecond/api-types").EnsureIssuesChannelRequest) => Promise<import("@opensecond/api-types").EnsureIssuesChannelResponse>;
        checkDuplicate: (request: import("@opensecond/api-types").CheckDuplicateRequest, signal?: AbortSignal) => Promise<import("@opensecond/api-types").CheckDuplicateResponse>;
        track: (request: import("@opensecond/api-types").TrackIssueRequest) => Promise<import("@opensecond/api-types").TrackIssueReply>;
        resolveDuplicate: (request: import("@opensecond/api-types").ResolveDuplicateRequest) => Promise<import("@opensecond/api-types").TrackIssueReply>;
        getBoard: (query?: import("@opensecond/api-types").IssuesBoardQuery, options?: import("./api.js").WorkItemRequestOptions) => Promise<import("@opensecond/api-types").IssuesBoardResponse>;
    };
    workItems: {
        getBoard: (query?: import("@opensecond/api-types").IssuesBoardQuery, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            canceledCount: number;
            columns: import("@opensecond/api-types").components["schemas"]["IssuesBoardColumns"];
            doneWindowDays: number;
            needsYou: import("@opensecond/api-types").components["schemas"]["WorkItemSummary"][];
            olderDoneCount: number;
            spaceId: number;
            syncSeq: number;
        }>;
        getThread: (threadRef: string | number, options?: import("./api.js").WorkItemRequestOptions) => Promise<ThreadDetail>;
        transitionStage: (threadRef: string | number, request: import("@opensecond/api-types").TransitionWorkStageRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            event?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        accept: (threadRef: string | number, request?: import("@opensecond/api-types").AcceptWorkItemRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            check: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
            event?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
            evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"];
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        addCheck: (threadRef: string | number, request: import("@opensecond/api-types").AddWorkCheckRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            check: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        updateCheck: (threadRef: string | number, checkId: number, request: import("@opensecond/api-types").UpdateWorkCheckRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            check: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        deleteCheck: (threadRef: string | number, checkId: number, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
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
        upsertAssignment: (threadRef: string | number, request: import("@opensecond/api-types").UpsertWorkAssignmentRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            assignment: import("@opensecond/api-types").components["schemas"]["WorkAssignment"];
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        removeAssignment: (threadRef: string | number, assignmentId: number, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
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
        addRelation: (threadRef: string | number, request: import("@opensecond/api-types").AddWorkRelationRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            relation: import("@opensecond/api-types").components["schemas"]["WorkRelationRef"];
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        removeRelation: (threadRef: string | number, relationId: number, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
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
        revertBeforeShip: (threadRef: string | number, request?: import("@opensecond/api-types").RevertBeforeShipRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            event?: import("@opensecond/api-types").components["schemas"]["WorkEventView"] | null;
            revertedEvidenceId?: number | null;
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        linkPr: (threadRef: string | number, request: import("@opensecond/api-types").LinkPrEvidenceRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            ciGreenCheck: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
            evidence: import("@opensecond/api-types").components["schemas"]["WorkEvidenceView"];
            prMergedCheck: import("@opensecond/api-types").components["schemas"]["ProofCheckView"];
            workItem: import("@opensecond/api-types").components["schemas"]["WorkItemDetail"];
        }>;
        recordBuildProvenance: (request: import("@opensecond/api-types").RecordBuildProvenanceRequest, options?: import("./api.js").WorkItemRequestOptions) => Promise<{
            build: import("@opensecond/api-types").components["schemas"]["ReleaseBuildView"];
            created: boolean;
            linkedEvidenceCount: number;
            matchedThreadIds: import("@opensecond/api-types").components["schemas"]["RoomId"][];
        }>;
    };
    goals: {
        getGoalsCompass: (signal?: AbortSignal) => Promise<import("@opensecond/api-types").GoalCompass>;
        patchGoal: (id: number, patch: import("@opensecond/api-types").GoalPatch) => Promise<import("@opensecond/api-types").Goal>;
        getGoalLinks: (id: number, signal?: AbortSignal) => Promise<import("@opensecond/api-types").GoalLinks>;
        putGoalLinks: (id: number, links: import("@opensecond/api-types").GoalLinkWrite[]) => Promise<import("@opensecond/api-types").GoalLinks>;
        addGoalLink: (id: number, link: import("@opensecond/api-types").GoalLinkWrite) => Promise<import("@opensecond/api-types").GoalLinks>;
        deleteGoalLink: (id: number, link: import("@opensecond/api-types").GoalLinkWrite) => Promise<import("@opensecond/api-types").GoalLinks>;
        snoozeGoalNudge: (id: number, body?: import("@opensecond/api-types").SnoozeNudge) => Promise<import("@opensecond/api-types").Goal>;
    };
    proposals: {
        path: typeof roomProposalPath;
        settle: (roomId: number, proposalId: number, action: RoomProposalAction) => Promise<ProposalReply>;
        start: (roomId: number, proposalId: number) => Promise<ProposalReply>;
        dismiss: (roomId: number, proposalId: number) => Promise<ProposalReply>;
    };
    threadWork: {
        path: typeof threadWorkPath;
        update: (id: string | number, patch: UpdateThreadWorkRequest) => Promise<ThreadDetail>;
    };
};
/** Unified Tasks domain API client returned by [`createTasksDomainApi`]. */
export type TasksDomainApi = ReturnType<typeof createTasksDomainApi>;
export { ASSISTANT, CALLER_SCOPE_HEADER, OWNER, adaptClientHttpToTasksHttp, buildTasksHttpOptions, cleanQueryParams, errorCodeOf, fileForSend, isHttpStatusError, isUnsupportedThreadRoute, type Author, type LegacyClientHttp, type LegacyClientHttpOptions, type SendChatFile, type TasksHostHttpClient, type TasksHttpClient, type TasksHttpOptions, } from "./api/http.js";
export { CONTRACT_TASK_KEY_PREFIX, PLAN_HISTORY_OPENINGS, STEP_STATE, TASKS_PARSE_PATH, TASKS_PATH, TASKS_QUERY_PATH, TASKS_REQUEST_TIMEOUT_MS, TASKS_SUMMARY_PATH, TASK_PATH, TASK_VIEWS_PATH, artifactPath, artifactThumbPath, buildTasksQuery, createTasksEndpoints, dismissProposal, formatTaskKey, roomProposalPath, roomSteerPath, settleProposal, startProposal, steerTaskThread, taskKey, taskKeyPattern, taskKeyPrefixFrom, taskMessagePath, taskPath, taskViewPath, threadMessagesPath, threadWorkPath, updateThreadWork, type RoomProposalAction, type StepState, type TasksEndpoints, type TasksHttp, } from "./api/tasks.js";
export { ISSUES_CHANNEL_PATH, ISSUES_CHECK_DUPLICATE_PATH, ISSUES_RESOLVE_DUPLICATE_PATH, ISSUES_TRACK_PATH, ISSUES_TRACK_TIMEOUT_MS, createIssuesClient, createIssuesEndpoints, type IssuesClient, type IssuesEndpoints, type IssuesHttp, } from "./api/issues.js";
export { BUILDS_PROVENANCE_PATH, ISSUES_BOARD_PATH, WORK_ITEM_ERROR_CODES, acceptWorkItem, addWorkCheck, addWorkRelation, buildIssuesBoardQuery, createWorkItemsClient, createWorkItemsEndpoints, deleteWorkCheck, getIssuesBoard, getWorkItemThread, isWorkItemRefusalError, linkWorkItemPr, recordBuildProvenance, removeWorkAssignment, removeWorkRelation, revertWorkItemBeforeShip, threadPath, threadWorkAcceptPath, threadWorkAssignmentPath, threadWorkAssignmentsPath, threadWorkCheckPath, threadWorkChecksPath, threadWorkLinkPrPath, threadWorkRelationPath, threadWorkRelationsPath, threadWorkRevertBeforeShipPath, threadWorkStagePath, transitionWorkStage, updateWorkCheck, upsertWorkAssignment, type WorkItemErrorCode, type WorkItemRequestOptions, type WorkItemsClient, type WorkItemsEndpoints, type WorkItemsHttp, } from "./api/workItems.js";
export { GOALS_COMPASS_PATH, createGoalsAndProjectsEndpoints, createGoalsClient, goalLinksPath, goalNudgeSnoozePath, goalPath, type GoalsAndProjectsEndpoints, type GoalsClient, type GoalsHttp, } from "./api/goals.js";
