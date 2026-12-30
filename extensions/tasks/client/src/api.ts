import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";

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

function buildGetOptions(
  query: Readonly<Record<string, HostQueryValue>> | undefined,
  signal: AbortSignal | undefined,
): HostHttpOptions | undefined {
  let cleanQuery: Record<string, HostQueryValue> | undefined;
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        if (!cleanQuery) {
          cleanQuery = {};
        }
        cleanQuery[key] = value;
      }
    }
  }
  if (!cleanQuery && !signal) {
    return undefined;
  }
  return {
    ...(cleanQuery ? { query: cleanQuery } : {}),
    ...(signal ? { signal } : {}),
  };
}

/** Creates a typed, zero-I/O Tasks API client backed by the host-injected HTTP port. */
export function createTasksClient(http: HostHttpClient) {
  return {
    getSummary(signal?: AbortSignal): Promise<TasksSummaryView> {
      return signal
        ? http.get<TasksSummaryView>("/api/plugins/tasks/summary", { signal })
        : http.get<TasksSummaryView>("/api/plugins/tasks/summary");
    },
    listTasks(query?: TaskListQuery, signal?: AbortSignal): Promise<readonly TaskItemView[]> {
      const options = buildGetOptions(query ? { ...query } : undefined, signal);
      return options ? http.get<readonly TaskItemView[]>("/api/tasks", options) : http.get<readonly TaskItemView[]>("/api/tasks");
    },
    getTask(taskId: number | string, signal?: AbortSignal): Promise<TaskItemView> {
      const path = `/api/tasks/${encodeURIComponent(String(taskId))}`;
      return signal ? http.get<TaskItemView>(path, { signal }) : http.get<TaskItemView>(path);
    },
    createTask(request: TaskCreateRequest): Promise<TaskItemView> {
      return http.post<TaskItemView>("/api/tasks", request);
    },
    updateTask(taskId: number | string, request: TaskUpdateRequest): Promise<TaskItemView> {
      const path = `/api/tasks/${encodeURIComponent(String(taskId))}`;
      return http.patch<TaskItemView>(path, request);
    },
    listGoals(signal?: AbortSignal): Promise<GoalCompassView> {
      return signal ? http.get<GoalCompassView>("/api/goals/compass", { signal }) : http.get<GoalCompassView>("/api/goals/compass");
    },
    listIssuesBoard(signal?: AbortSignal): Promise<IssuesBoardView> {
      return signal ? http.get<IssuesBoardView>("/api/issues/board", { signal }) : http.get<IssuesBoardView>("/api/issues/board");
    },
    actOnProposal(
      roomId: number | string,
      proposalId: number | string,
      action: ProposalAction,
      body?: Readonly<Record<string, unknown>>,
    ): Promise<ProposalActionResponse> {
      const room = encodeURIComponent(String(roomId));
      const proposal = encodeURIComponent(String(proposalId));
      const act = encodeURIComponent(action);
      return http.post<ProposalActionResponse>(`/api/rooms/${room}/proposals/${proposal}/${act}`, body ?? {});
    },
  };
}

/** Typed Tasks API client returned by [`createTasksClient`]. */
export type TasksClient = ReturnType<typeof createTasksClient>;
