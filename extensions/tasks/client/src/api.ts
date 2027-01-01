import type { ProposalReply, ThreadDetail, UpdateThreadWorkRequest } from "@opensecond/api-types";
import type { HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";
import { createGoalsAndProjectsEndpoints } from "./api/goals.js";
import { cleanQueryParams, type TasksHttpClient } from "./api/http.js";
import { createIssuesEndpoints } from "./api/issues.js";
import {
  TASKS_SUMMARY_PATH,
  createTasksEndpoints,
  dismissProposal,
  roomProposalPath,
  settleProposal,
  startProposal,
  threadWorkPath,
  updateThreadWork,
  type RoomProposalAction,
} from "./api/tasks.js";
import { createWorkItemsEndpoints } from "./api/workItems.js";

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

function buildGetOptions(
  query: Readonly<Record<string, HostQueryValue>> | undefined,
  signal: AbortSignal | undefined,
): HostHttpOptions | undefined {
  const cleanQuery = cleanQueryParams(query);
  if (!cleanQuery && !signal) {
    return undefined;
  }
  return {
    ...(cleanQuery ? { query: cleanQuery } : {}),
    ...(signal ? { signal } : {}),
  };
}

/** Creates a typed, zero-I/O Tasks API client backed by the host-injected HTTP port. */
export function createTasksClient(http: TasksHttpClient) {
  return {
    getSummary(signal?: AbortSignal): Promise<TasksSummaryView> {
      return signal ? http.get<TasksSummaryView>(TASKS_SUMMARY_PATH, { signal }) : http.get<TasksSummaryView>(TASKS_SUMMARY_PATH);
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
      return http.post<ProposalActionResponse>(roomProposalPath(roomId, proposalId, action), body ?? {});
    },
  };
}

/** Typed Tasks API client returned by [`createTasksClient`]. */
export type TasksClient = ReturnType<typeof createTasksClient>;

/**
 * Creates the unified Tasks domain API client covering tasks, task views, issues tracker,
 * canonical work-item lifecycle, goals compass/links/snooze, room proposals, and thread work facets.
 */
export function createTasksDomainApi(http: TasksHttpClient) {
  const tasks = createTasksEndpoints(http);
  const issues = createIssuesEndpoints(http);
  const workItems = createWorkItemsEndpoints(http);
  const goals = createGoalsAndProjectsEndpoints(http);

  return {
    /** GET /api/plugins/tasks/summary: aggregated Tasks extension summary counts. */
    getSummary(signal?: AbortSignal): Promise<TasksSummaryView> {
      return signal ? http.get<TasksSummaryView>(TASKS_SUMMARY_PATH, { signal }) : http.get<TasksSummaryView>(TASKS_SUMMARY_PATH);
    },
    tasks,
    issues,
    workItems,
    goals,
    proposals: {
      path: roomProposalPath,
      settle: (roomId: number, proposalId: number, action: RoomProposalAction): Promise<ProposalReply> =>
        settleProposal(http, roomId, proposalId, action),
      start: (roomId: number, proposalId: number): Promise<ProposalReply> => startProposal(http, roomId, proposalId),
      dismiss: (roomId: number, proposalId: number): Promise<ProposalReply> => dismissProposal(http, roomId, proposalId),
    },
    threadWork: {
      path: threadWorkPath,
      update: (id: string | number, patch: UpdateThreadWorkRequest): Promise<ThreadDetail> => updateThreadWork(http, id, patch),
    },
  };
}

/** Unified Tasks domain API client returned by [`createTasksDomainApi`]. */
export type TasksDomainApi = ReturnType<typeof createTasksDomainApi>;

export {
  ASSISTANT,
  CALLER_SCOPE_HEADER,
  OWNER,
  adaptClientHttpToTasksHttp,
  buildTasksHttpOptions,
  cleanQueryParams,
  errorCodeOf,
  fileForSend,
  isHttpStatusError,
  isUnsupportedThreadRoute,
  type Author,
  type LegacyClientHttp,
  type LegacyClientHttpOptions,
  type SendChatFile,
  type TasksHostHttpClient,
  type TasksHttpClient,
  type TasksHttpOptions,
} from "./api/http.js";

export {
  CONTRACT_TASK_KEY_PREFIX,
  PLAN_HISTORY_OPENINGS,
  STEP_STATE,
  TASKS_PARSE_PATH,
  TASKS_PATH,
  TASKS_QUERY_PATH,
  TASKS_REQUEST_TIMEOUT_MS,
  TASKS_SUMMARY_PATH,
  TASK_PATH,
  TASK_VIEWS_PATH,
  artifactPath,
  artifactThumbPath,
  buildTasksQuery,
  createTasksEndpoints,
  dismissProposal,
  formatTaskKey,
  roomProposalPath,
  roomSteerPath,
  settleProposal,
  startProposal,
  steerTaskThread,
  taskKey,
  taskKeyPattern,
  taskKeyPrefixFrom,
  taskMessagePath,
  taskPath,
  taskViewPath,
  threadMessagesPath,
  threadWorkPath,
  updateThreadWork,
  type RoomProposalAction,
  type StepState,
  type TasksEndpoints,
  type TasksHttp,
} from "./api/tasks.js";

export {
  ISSUES_CHANNEL_PATH,
  ISSUES_CHECK_DUPLICATE_PATH,
  ISSUES_RESOLVE_DUPLICATE_PATH,
  ISSUES_TRACK_PATH,
  ISSUES_TRACK_TIMEOUT_MS,
  createIssuesClient,
  createIssuesEndpoints,
  type IssuesClient,
  type IssuesEndpoints,
  type IssuesHttp,
} from "./api/issues.js";

export {
  BUILDS_PROVENANCE_PATH,
  ISSUES_BOARD_PATH,
  WORK_ITEM_ERROR_CODES,
  acceptWorkItem,
  addWorkCheck,
  addWorkRelation,
  buildIssuesBoardQuery,
  createWorkItemsClient,
  createWorkItemsEndpoints,
  deleteWorkCheck,
  getIssuesBoard,
  getWorkItemThread,
  isWorkItemRefusalError,
  linkWorkItemPr,
  recordBuildProvenance,
  removeWorkAssignment,
  removeWorkRelation,
  revertWorkItemBeforeShip,
  threadPath,
  threadWorkAcceptPath,
  threadWorkAssignmentPath,
  threadWorkAssignmentsPath,
  threadWorkCheckPath,
  threadWorkChecksPath,
  threadWorkLinkPrPath,
  threadWorkRelationPath,
  threadWorkRelationsPath,
  threadWorkRevertBeforeShipPath,
  threadWorkStagePath,
  transitionWorkStage,
  updateWorkCheck,
  upsertWorkAssignment,
  type WorkItemErrorCode,
  type WorkItemRequestOptions,
  type WorkItemsClient,
  type WorkItemsEndpoints,
  type WorkItemsHttp,
} from "./api/workItems.js";

export {
  GOALS_COMPASS_PATH,
  createGoalsAndProjectsEndpoints,
  createGoalsClient,
  goalLinksPath,
  goalNudgeSnoozePath,
  goalPath,
  type GoalsAndProjectsEndpoints,
  type GoalsClient,
  type GoalsHttp,
} from "./api/goals.js";
