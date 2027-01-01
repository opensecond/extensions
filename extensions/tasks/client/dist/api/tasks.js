import { ASSISTANT, buildTasksHttpOptions, fileForSend, isUnsupportedThreadRoute } from "./http.js";
import { threadPath } from "./workItems.js";
/** Route for listing or creating tasks (`GET` / `POST /api/tasks`). */
export const TASKS_PATH = "/api/tasks";
/** Prefix for one task's path (`/api/tasks/`). */
export const TASK_PATH = "/api/tasks/";
/** Route for running structured filtered task queries (`POST /api/tasks/query`). */
export const TASKS_QUERY_PATH = "/api/tasks/query";
/** Route for parsing natural-language text into a task filter (`POST /api/tasks/parse`). */
export const TASKS_PARSE_PATH = "/api/tasks/parse";
/** Route for listing or saving task views (`GET` / `POST /api/task-views`). */
export const TASK_VIEWS_PATH = "/api/task-views";
/** Route for reading the aggregated Tasks summary (`GET /api/plugins/tasks/summary`). */
export const TASKS_SUMMARY_PATH = "/api/plugins/tasks/summary";
/** Timeout used for task messaging, proposal settlement, thread steering, and non-quick filter parsing requests. */
export const TASKS_REQUEST_TIMEOUT_MS = 30_000;
/** Canonical task key prefix (`T-`). */
export const CONTRACT_TASK_KEY_PREFIX = "T-";
const KEY_PREFIX_RE = /^[A-Za-z][A-Za-z0-9]*-$/;
/** Plan step states recognized by the client. */
export const STEP_STATE = { todo: "todo", doing: "doing", done: "done", blocked: "blocked", skipped: "skipped" };
/** Canonical prefixes for task history entries describing plan updates. */
export const PLAN_HISTORY_OPENINGS = [
    "Ticked: ",
    "Started: ",
    "Skipped: ",
    "Reopened: ",
    "Blocked: ",
    "Added step: ",
    "Renamed step: ",
    "Updated step: ",
    "Note on ",
    "Plan set: ",
    "Plan estimate",
    "A turn ended with no plan",
];
/** Validates and resolves a task-key prefix override; unset or blank defaults to [`CONTRACT_TASK_KEY_PREFIX`]. */
export function taskKeyPrefixFrom(value) {
    const given = value?.trim() ?? "";
    if (given === "")
        return CONTRACT_TASK_KEY_PREFIX;
    if (!KEY_PREFIX_RE.test(given)) {
        throw new Error(`The task-key prefix "${given}" isn't letters and digits ending in a dash`);
    }
    return given;
}
/** Formats a task key using the given prefix (defaults to [`CONTRACT_TASK_KEY_PREFIX`]). */
export function formatTaskKey(id, prefix = CONTRACT_TASK_KEY_PREFIX) {
    return `${prefix}${id}`;
}
/** Returns a task's canonical contract key from its numeric or string id. */
export function taskKey(id) {
    return formatTaskKey(id, CONTRACT_TASK_KEY_PREFIX);
}
/** Returns a regex pattern string matching a task key and capturing its numeric id. */
export function taskKeyPattern(prefix = CONTRACT_TASK_KEY_PREFIX) {
    return `${prefix}(\\d+)`;
}
/** Path helper for `GET` / `PATCH /api/tasks/{id}`. */
export function taskPath(id) {
    return `${TASKS_PATH}/${encodeURIComponent(String(id))}`;
}
/** Path helper for `POST /api/tasks/{id}/message`. */
export function taskMessagePath(id) {
    return `${taskPath(id)}/message`;
}
/** Path helper for `PATCH` / `DELETE /api/task-views/{id}`. */
export function taskViewPath(id) {
    return `${TASK_VIEWS_PATH}/${encodeURIComponent(String(id))}`;
}
/** Path helper for `GET /api/artifacts/{id}`. */
export function artifactPath(id) {
    return `/api/artifacts/${encodeURIComponent(String(id))}`;
}
/** Path helper for `GET /api/artifacts/{id}/thumb`. */
export function artifactThumbPath(id) {
    return `${artifactPath(id)}/thumb`;
}
/** Path helper for `POST /api/threads/{id}/messages`. */
export function threadMessagesPath(id) {
    return `${threadPath(id)}/messages`;
}
/** Path helper for `PATCH /api/threads/{id}/work`. */
export function threadWorkPath(id) {
    return `${threadPath(id)}/work`;
}
/** Path helper for `POST /api/rooms/{id}/steer`. */
export function roomSteerPath(roomId) {
    return `/api/rooms/${encodeURIComponent(String(roomId))}/steer`;
}
/** Path helper for `POST /api/rooms/{id}/proposals/{proposal_id}/{action}`. */
export function roomProposalPath(roomId, proposalId, action) {
    return `/api/rooms/${encodeURIComponent(String(roomId))}/proposals/${encodeURIComponent(String(proposalId))}/${encodeURIComponent(action)}`;
}
/** Builds clean query parameters for `GET /api/tasks`. */
export function buildTasksQuery(query = {}) {
    const params = {};
    if (query.q !== undefined)
        params.q = query.q;
    if (query.limit !== undefined)
        params.limit = query.limit;
    if (query.project !== undefined)
        params.project = query.project;
    if (query.closed)
        params.closed = 1;
    if (query.archived)
        params.archived = 1;
    if (query.area !== undefined)
        params.area = query.area;
    if (query.status !== undefined && query.status.length > 0)
        params.status = query.status.join(",");
    if (query.owner !== undefined)
        params.owner = query.owner;
    if (query.spaceId !== undefined)
        params.spaceId = query.spaceId;
    if (query.channelId !== undefined)
        params.channelId = query.channelId;
    return Object.keys(params).length > 0 ? params : undefined;
}
function threadDetailToIssue(detail, fallbackTaskId) {
    const work = detail.work;
    return {
        id: work?.taskId ?? fallbackTaskId,
        key: work?.key ?? detail.handle,
        title: detail.title,
        body: work?.brief ?? null,
        owner: work?.owner ?? ASSISTANT,
        status: work?.taskStatus ??
            (detail.status === "done"
                ? "done"
                : detail.status === "needs_you"
                    ? "waiting"
                    : detail.status === "archived"
                        ? "canceled"
                        : "working"),
        priority: work?.priority ?? 0,
        size: work?.size ?? null,
        due: work?.due ?? null,
        hard: work?.hard ?? false,
        deadline: work?.deadline ?? null,
        goal: work?.goal ?? null,
        pid: work?.project ?? null,
        today: work?.today ?? false,
        parkedUntil: work?.parkedUntil ?? null,
        eta: work?.eta ?? null,
        model: work?.model ?? null,
        tracked: work?.tracked ?? false,
        ultra: work?.ultra ?? false,
        progress: work?.progress ?? null,
        total: work?.total ?? null,
        unit: work?.unit ?? null,
        action: work?.action ?? null,
        decision: work?.decision ?? null,
        plan: work?.plan ?? detail.plan?.summary ?? null,
        updated: detail.updatedAt,
        spaceId: detail.spaceId,
        channelId: detail.channelId,
        threadRoom: detail.id,
        artifacts: detail.artifacts ?? [],
    };
}
function threadMessageReplyToTaskMessageResult(reply) {
    const to = reply.delivery === "worker" ? "worker" : reply.delivery === "runner_session" ? "session" : ASSISTANT;
    return {
        ok: reply.ok,
        to,
        ...(reply.sessionId != null ? { session: reply.sessionId } : {}),
        ...(reply.queued ? { queued: true } : {}),
    };
}
/** Updates a Thread's attached work facet (`PATCH /api/threads/{id}/work`). */
export function updateThreadWork(http, id, patch) {
    return http.patch(threadWorkPath(id), patch);
}
/** Settles an assistant-proposed task in a room (`POST /api/rooms/{roomId}/proposals/{proposalId}/{action}`). */
export function settleProposal(http, roomId, proposalId, action) {
    return http.post(roomProposalPath(roomId, proposalId, action), {}, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });
}
/** Accepts and starts an assistant-proposed task in a room (`POST /api/rooms/{roomId}/proposals/{proposalId}/start`). */
export function startProposal(http, roomId, proposalId) {
    return settleProposal(http, roomId, proposalId, "start");
}
/** Dismisses an assistant-proposed task in a room (`POST /api/rooms/{roomId}/proposals/{proposalId}/dismiss`). */
export function dismissProposal(http, roomId, proposalId) {
    return settleProposal(http, roomId, proposalId, "dismiss");
}
/** Sends a steering message from a task thread's composer (`POST /api/rooms/{roomId}/steer`). */
export function steerTaskThread(http, roomId, request) {
    return http.post(roomSteerPath(roomId), { ...request, files: (request.files ?? []).map(fileForSend) }, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });
}
/**
 * Creates a typed client facade bound to `http` covering tasks, task views, thread-work facets,
 * task thread steering, and room proposal endpoints (excluding `/api/scheduled`, which lives in Core).
 */
export function createTasksEndpoints(http) {
    const listPage = (query = {}, signal) => {
        const options = buildTasksHttpOptions({ query: buildTasksQuery(query), signal });
        return options !== undefined ? http.get(TASKS_PATH, options) : http.get(TASKS_PATH);
    };
    const sendMessage = (id, request) => http.post(taskMessagePath(id), { text: request.text, files: (request.files ?? []).map(fileForSend) }, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });
    const listViewsPage = (signal) => signal !== undefined ? http.get(TASK_VIEWS_PATH, { signal }) : http.get(TASK_VIEWS_PATH);
    return {
        /** GET /api/tasks: returns the raw `TasksPage` envelope. */
        listPage,
        /** GET /api/tasks: lists tasks matching `query`. */
        list: async (query = {}, signal) => (await listPage(query, signal)).tasks,
        /** POST /api/tasks: creates a task (program-key gated on the server). */
        create: (request) => http.post(TASKS_PATH, request),
        /** GET /api/tasks/{id}: reads one task page with history, subtasks, findings, links, and runs. */
        get: (id, signal) => signal !== undefined ? http.get(taskPath(id), { signal }) : http.get(taskPath(id)),
        /** PATCH /api/tasks/{id}: updates a task's title, Space, or Channel. */
        patch: (id, patch) => http.patch(taskPath(id), patch),
        /** Renames a task via canonical `PATCH /api/threads/{ref}`, falling back to `PATCH /api/tasks/{id}` on older servers. */
        rename: async (id, title, roomId) => {
            const ref = roomId != null ? String(roomId) : `task:${id}`;
            try {
                const detail = await http.patch(threadPath(ref), { title });
                return threadDetailToIssue(detail, id);
            }
            catch (err) {
                if (!isUnsupportedThreadRoute(err))
                    throw err;
                return http.patch(taskPath(id), { title });
            }
        },
        /** POST /api/tasks/{id}/message: sends a reply directly to the legacy task message endpoint. */
        sendMessage,
        /** Sends a task reply via canonical `POST /api/threads/{ref}/messages`, falling back to `POST /api/tasks/{id}/message` on older servers. */
        message: async (id, request, roomId) => {
            const ref = roomId != null ? String(roomId) : `task:${id}`;
            const body = { text: request.text, files: (request.files ?? []).map(fileForSend) };
            try {
                const reply = await http.post(threadMessagesPath(ref), body, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });
                return threadMessageReplyToTaskMessageResult(reply);
            }
            catch (err) {
                if (!isUnsupportedThreadRoute(err))
                    throw err;
                return sendMessage(id, request);
            }
        },
        /** POST /api/tasks/query: runs a structured task filter query with facet counts. */
        query: (request, signal) => signal !== undefined
            ? http.post(TASKS_QUERY_PATH, request, { signal })
            : http.post(TASKS_QUERY_PATH, request),
        /** POST /api/tasks/parse: parses plain text into a suggested task filter. */
        parse: (text, quick, signal) => {
            const options = buildTasksHttpOptions({
                signal,
                timeoutMs: quick ? undefined : TASKS_REQUEST_TIMEOUT_MS,
            });
            return options !== undefined
                ? http.post(TASKS_PARSE_PATH, { text, quick }, options)
                : http.post(TASKS_PARSE_PATH, { text, quick });
        },
        /** GET /api/task-views: returns the raw `TaskViews` envelope. */
        listViewsPage,
        /** GET /api/task-views: lists built-in and saved task views. */
        listViews: async (signal) => (await listViewsPage(signal)).views,
        /** POST /api/task-views: saves a new task view. */
        createView: (view) => http.post(TASK_VIEWS_PATH, view),
        /** PATCH /api/task-views/{id}: updates a saved task view. */
        updateView: (id, patch) => http.patch(taskViewPath(id), patch),
        /** DELETE /api/task-views/{id}: deletes a saved task view. */
        deleteView: async (id) => {
            await http.delete(taskViewPath(id));
        },
        /** PATCH /api/threads/{id}/work: updates a Thread's attached work facet. */
        updateThreadWork: (id, patch) => updateThreadWork(http, id, patch),
        /** POST /api/rooms/{id}/steer: sends a steering message from a task thread's composer. */
        steerThread: (roomId, request) => steerTaskThread(http, roomId, request),
        /** POST /api/rooms/{id}/proposals/{proposal_id}/{action}: settles an assistant-proposed task. */
        settleProposal: (roomId, proposalId, action) => settleProposal(http, roomId, proposalId, action),
        /** POST /api/rooms/{id}/proposals/{proposal_id}/start: starts an assistant-proposed task. */
        startProposal: (roomId, proposalId) => startProposal(http, roomId, proposalId),
        /** POST /api/rooms/{id}/proposals/{proposal_id}/dismiss: dismisses an assistant-proposed task. */
        dismissProposal: (roomId, proposalId) => dismissProposal(http, roomId, proposalId),
    };
}
