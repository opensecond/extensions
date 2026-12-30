import type { HostHttpClient } from "@opensecond/client-kernel";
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
export type ProposalAction = "approve" | "reject" | "dismiss" | "apply" | (string & {});
/** Response returned by `/api/rooms/{roomId}/proposals/{proposalId}/{action}`. */
export interface ProposalActionResponse {
    readonly ok: boolean;
    readonly status?: string;
}
/** Creates a typed, zero-I/O Tasks API client backed by the host-injected HTTP port. */
export declare function createTasksClient(http: HostHttpClient): {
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
