import type { Issue, NewTaskReply, NewTaskRequest, NewTaskView, ParsedFilter, ProposalReply, TaskMessageRequest, TaskMessageResult, TaskPage, TaskPatch, TaskQueryAnswer, TaskQueryRequest, TaskView, TaskViewPatch, TaskViews, TasksPage, TasksQuery, ThreadDetail, ThreadSteerReply, ThreadSteerRequest, UpdateThreadWorkRequest } from "@opensecond/api-types";
import type { HostQueryValue } from "@opensecond/client-kernel";
import { type TasksHttpClient } from "./http.js";
/** Structural HTTP surface required by Tasks, Task Views, Thread Work, Steering, and Proposals endpoints. */
export type TasksHttp = Pick<TasksHttpClient, "get" | "post" | "patch" | "delete">;
/** Canonical room proposal settlement action (`start` or `dismiss`). */
export type RoomProposalAction = "start" | "dismiss";
/** Route for listing or creating tasks (`GET` / `POST /api/tasks`). */
export declare const TASKS_PATH = "/api/tasks";
/** Prefix for one task's path (`/api/tasks/`). */
export declare const TASK_PATH = "/api/tasks/";
/** Route for running structured filtered task queries (`POST /api/tasks/query`). */
export declare const TASKS_QUERY_PATH = "/api/tasks/query";
/** Route for parsing natural-language text into a task filter (`POST /api/tasks/parse`). */
export declare const TASKS_PARSE_PATH = "/api/tasks/parse";
/** Route for listing or saving task views (`GET` / `POST /api/task-views`). */
export declare const TASK_VIEWS_PATH = "/api/task-views";
/** Route for reading the aggregated Tasks summary (`GET /api/plugins/tasks/summary`). */
export declare const TASKS_SUMMARY_PATH = "/api/plugins/tasks/summary";
/** Timeout used for task messaging, proposal settlement, thread steering, and non-quick filter parsing requests. */
export declare const TASKS_REQUEST_TIMEOUT_MS = 30000;
/** Canonical task key prefix (`T-`). */
export declare const CONTRACT_TASK_KEY_PREFIX = "T-";
/** Plan step states recognized by the client. */
export declare const STEP_STATE: {
    readonly todo: "todo";
    readonly doing: "doing";
    readonly done: "done";
    readonly blocked: "blocked";
    readonly skipped: "skipped";
};
/** Union of recognized task plan step states. */
export type StepState = (typeof STEP_STATE)[keyof typeof STEP_STATE];
/** Canonical prefixes for task history entries describing plan updates. */
export declare const PLAN_HISTORY_OPENINGS: readonly ["Ticked: ", "Started: ", "Skipped: ", "Reopened: ", "Blocked: ", "Added step: ", "Renamed step: ", "Updated step: ", "Note on ", "Plan set: ", "Plan estimate", "A turn ended with no plan"];
/** Validates and resolves a task-key prefix override; unset or blank defaults to [`CONTRACT_TASK_KEY_PREFIX`]. */
export declare function taskKeyPrefixFrom(value: string | undefined): string;
/** Formats a task key using the given prefix (defaults to [`CONTRACT_TASK_KEY_PREFIX`]). */
export declare function formatTaskKey(id: number | string, prefix?: string): string;
/** Returns a task's canonical contract key from its numeric or string id. */
export declare function taskKey(id: number | string): string;
/** Returns a regex pattern string matching a task key and capturing its numeric id. */
export declare function taskKeyPattern(prefix?: string): string;
/** Path helper for `GET` / `PATCH /api/tasks/{id}`. */
export declare function taskPath(id: number | string): string;
/** Path helper for `POST /api/tasks/{id}/message`. */
export declare function taskMessagePath(id: number | string): string;
/** Path helper for `PATCH` / `DELETE /api/task-views/{id}`. */
export declare function taskViewPath(id: number | string): string;
/** Path helper for `GET /api/artifacts/{id}`. */
export declare function artifactPath(id: number | string): string;
/** Path helper for `GET /api/artifacts/{id}/thumb`. */
export declare function artifactThumbPath(id: number | string): string;
/** Path helper for `POST /api/threads/{id}/messages`. */
export declare function threadMessagesPath(id: string | number): string;
/** Path helper for `PATCH /api/threads/{id}/work`. */
export declare function threadWorkPath(id: string | number): string;
/** Path helper for `POST /api/rooms/{id}/steer`. */
export declare function roomSteerPath(roomId: number | string): string;
/** Path helper for `POST /api/rooms/{id}/proposals/{proposal_id}/{action}`. */
export declare function roomProposalPath(roomId: number | string, proposalId: number | string, action: string): string;
/** Builds clean query parameters for `GET /api/tasks`. */
export declare function buildTasksQuery(query?: TasksQuery): Record<string, HostQueryValue> | undefined;
/** Updates a Thread's attached work facet (`PATCH /api/threads/{id}/work`). */
export declare function updateThreadWork(http: Pick<TasksHttpClient, "patch">, id: string | number, patch: UpdateThreadWorkRequest): Promise<ThreadDetail>;
/** Settles an assistant-proposed task in a room (`POST /api/rooms/{roomId}/proposals/{proposalId}/{action}`). */
export declare function settleProposal(http: Pick<TasksHttpClient, "post">, roomId: number, proposalId: number, action: RoomProposalAction): Promise<ProposalReply>;
/** Accepts and starts an assistant-proposed task in a room (`POST /api/rooms/{roomId}/proposals/{proposalId}/start`). */
export declare function startProposal(http: Pick<TasksHttpClient, "post">, roomId: number, proposalId: number): Promise<ProposalReply>;
/** Dismisses an assistant-proposed task in a room (`POST /api/rooms/{roomId}/proposals/{proposalId}/dismiss`). */
export declare function dismissProposal(http: Pick<TasksHttpClient, "post">, roomId: number, proposalId: number): Promise<ProposalReply>;
/** Sends a steering message from a task thread's composer (`POST /api/rooms/{roomId}/steer`). */
export declare function steerTaskThread(http: Pick<TasksHttpClient, "post">, roomId: number, request: ThreadSteerRequest): Promise<ThreadSteerReply>;
/**
 * Creates a typed client facade bound to `http` covering tasks, task views, thread-work facets,
 * task thread steering, and room proposal endpoints (excluding `/api/scheduled`, which lives in Core).
 */
export declare function createTasksEndpoints(http: TasksHttp): {
    /** GET /api/tasks: returns the raw `TasksPage` envelope. */
    listPage: (query?: TasksQuery, signal?: AbortSignal) => Promise<TasksPage>;
    /** GET /api/tasks: lists tasks matching `query`. */
    list: (query?: TasksQuery, signal?: AbortSignal) => Promise<Issue[]>;
    /** POST /api/tasks: creates a task (program-key gated on the server). */
    create: (request: NewTaskRequest) => Promise<NewTaskReply>;
    /** GET /api/tasks/{id}: reads one task page with history, subtasks, findings, links, and runs. */
    get: (id: number, signal?: AbortSignal) => Promise<TaskPage>;
    /** PATCH /api/tasks/{id}: updates a task's title, Space, or Channel. */
    patch: (id: number, patch: TaskPatch) => Promise<Issue>;
    /** Renames a task via canonical `PATCH /api/threads/{ref}`, falling back to `PATCH /api/tasks/{id}` on older servers. */
    rename: (id: number, title: string, roomId?: number | null) => Promise<Issue>;
    /** POST /api/tasks/{id}/message: sends a reply directly to the legacy task message endpoint. */
    sendMessage: (id: number, request: TaskMessageRequest) => Promise<TaskMessageResult>;
    /** Sends a task reply via canonical `POST /api/threads/{ref}/messages`, falling back to `POST /api/tasks/{id}/message` on older servers. */
    message: (id: number, request: TaskMessageRequest, roomId?: number | null) => Promise<TaskMessageResult>;
    /** POST /api/tasks/query: runs a structured task filter query with facet counts. */
    query: (request: TaskQueryRequest, signal?: AbortSignal) => Promise<TaskQueryAnswer>;
    /** POST /api/tasks/parse: parses plain text into a suggested task filter. */
    parse: (text: string, quick: boolean, signal?: AbortSignal) => Promise<ParsedFilter>;
    /** GET /api/task-views: returns the raw `TaskViews` envelope. */
    listViewsPage: (signal?: AbortSignal) => Promise<TaskViews>;
    /** GET /api/task-views: lists built-in and saved task views. */
    listViews: (signal?: AbortSignal) => Promise<TaskView[]>;
    /** POST /api/task-views: saves a new task view. */
    createView: (view: NewTaskView) => Promise<TaskView>;
    /** PATCH /api/task-views/{id}: updates a saved task view. */
    updateView: (id: number | string, patch: TaskViewPatch) => Promise<TaskView>;
    /** DELETE /api/task-views/{id}: deletes a saved task view. */
    deleteView: (id: number | string) => Promise<void>;
    /** PATCH /api/threads/{id}/work: updates a Thread's attached work facet. */
    updateThreadWork: (id: string | number, patch: UpdateThreadWorkRequest) => Promise<ThreadDetail>;
    /** POST /api/rooms/{id}/steer: sends a steering message from a task thread's composer. */
    steerThread: (roomId: number, request: ThreadSteerRequest) => Promise<ThreadSteerReply>;
    /** POST /api/rooms/{id}/proposals/{proposal_id}/{action}: settles an assistant-proposed task. */
    settleProposal: (roomId: number, proposalId: number, action: RoomProposalAction) => Promise<ProposalReply>;
    /** POST /api/rooms/{id}/proposals/{proposal_id}/start: starts an assistant-proposed task. */
    startProposal: (roomId: number, proposalId: number) => Promise<ProposalReply>;
    /** POST /api/rooms/{id}/proposals/{proposal_id}/dismiss: dismisses an assistant-proposed task. */
    dismissProposal: (roomId: number, proposalId: number) => Promise<ProposalReply>;
};
/** Typed Tasks endpoints client returned by [`createTasksEndpoints`]. */
export type TasksEndpoints = ReturnType<typeof createTasksEndpoints>;
