import { createGoalsAndProjectsEndpoints } from "./api/goals.js";
import { cleanQueryParams } from "./api/http.js";
import { createIssuesEndpoints } from "./api/issues.js";
import { TASKS_SUMMARY_PATH, createTasksEndpoints, dismissProposal, roomProposalPath, settleProposal, startProposal, threadWorkPath, updateThreadWork, } from "./api/tasks.js";
import { createWorkItemsEndpoints } from "./api/workItems.js";
function buildGetOptions(query, signal) {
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
export function createTasksClient(http) {
    return {
        getSummary(signal) {
            return signal ? http.get(TASKS_SUMMARY_PATH, { signal }) : http.get(TASKS_SUMMARY_PATH);
        },
        listTasks(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options ? http.get("/api/tasks", options) : http.get("/api/tasks");
        },
        getTask(taskId, signal) {
            const path = `/api/tasks/${encodeURIComponent(String(taskId))}`;
            return signal ? http.get(path, { signal }) : http.get(path);
        },
        createTask(request) {
            return http.post("/api/tasks", request);
        },
        updateTask(taskId, request) {
            const path = `/api/tasks/${encodeURIComponent(String(taskId))}`;
            return http.patch(path, request);
        },
        listGoals(signal) {
            return signal ? http.get("/api/goals/compass", { signal }) : http.get("/api/goals/compass");
        },
        listIssuesBoard(signal) {
            return signal ? http.get("/api/issues/board", { signal }) : http.get("/api/issues/board");
        },
        actOnProposal(roomId, proposalId, action, body) {
            return http.post(roomProposalPath(roomId, proposalId, action), body ?? {});
        },
    };
}
/**
 * Creates the unified Tasks domain API client covering tasks, task views, issues tracker,
 * canonical work-item lifecycle, goals compass/links/snooze, room proposals, and thread work facets.
 */
export function createTasksDomainApi(http) {
    const tasks = createTasksEndpoints(http);
    const issues = createIssuesEndpoints(http);
    const workItems = createWorkItemsEndpoints(http);
    const goals = createGoalsAndProjectsEndpoints(http);
    return {
        /** GET /api/plugins/tasks/summary: aggregated Tasks extension summary counts. */
        getSummary(signal) {
            return signal ? http.get(TASKS_SUMMARY_PATH, { signal }) : http.get(TASKS_SUMMARY_PATH);
        },
        tasks,
        issues,
        workItems,
        goals,
        proposals: {
            path: roomProposalPath,
            settle: (roomId, proposalId, action) => settleProposal(http, roomId, proposalId, action),
            start: (roomId, proposalId) => startProposal(http, roomId, proposalId),
            dismiss: (roomId, proposalId) => dismissProposal(http, roomId, proposalId),
        },
        threadWork: {
            path: threadWorkPath,
            update: (id, patch) => updateThreadWork(http, id, patch),
        },
    };
}
export { ASSISTANT, CALLER_SCOPE_HEADER, OWNER, adaptClientHttpToTasksHttp, buildTasksHttpOptions, cleanQueryParams, errorCodeOf, fileForSend, isHttpStatusError, isUnsupportedThreadRoute, } from "./api/http.js";
export { CONTRACT_TASK_KEY_PREFIX, PLAN_HISTORY_OPENINGS, STEP_STATE, TASKS_PARSE_PATH, TASKS_PATH, TASKS_QUERY_PATH, TASKS_REQUEST_TIMEOUT_MS, TASKS_SUMMARY_PATH, TASK_PATH, TASK_VIEWS_PATH, artifactPath, artifactThumbPath, buildTasksQuery, createTasksEndpoints, dismissProposal, formatTaskKey, roomProposalPath, roomSteerPath, settleProposal, startProposal, steerTaskThread, taskKey, taskKeyPattern, taskKeyPrefixFrom, taskMessagePath, taskPath, taskViewPath, threadMessagesPath, threadWorkPath, updateThreadWork, } from "./api/tasks.js";
export { ISSUES_CHANNEL_PATH, ISSUES_CHECK_DUPLICATE_PATH, ISSUES_RESOLVE_DUPLICATE_PATH, ISSUES_TRACK_PATH, ISSUES_TRACK_TIMEOUT_MS, createIssuesClient, createIssuesEndpoints, } from "./api/issues.js";
export { BUILDS_PROVENANCE_PATH, ISSUES_BOARD_PATH, WORK_ITEM_ERROR_CODES, acceptWorkItem, addWorkCheck, addWorkRelation, buildIssuesBoardQuery, createWorkItemsClient, createWorkItemsEndpoints, deleteWorkCheck, getIssuesBoard, getWorkItemThread, isWorkItemRefusalError, linkWorkItemPr, recordBuildProvenance, removeWorkAssignment, removeWorkRelation, revertWorkItemBeforeShip, threadPath, threadWorkAcceptPath, threadWorkAssignmentPath, threadWorkAssignmentsPath, threadWorkCheckPath, threadWorkChecksPath, threadWorkLinkPrPath, threadWorkRelationPath, threadWorkRelationsPath, threadWorkRevertBeforeShipPath, threadWorkStagePath, transitionWorkStage, updateWorkCheck, upsertWorkAssignment, } from "./api/workItems.js";
export { GOALS_COMPASS_PATH, createGoalsAndProjectsEndpoints, createGoalsClient, goalLinksPath, goalNudgeSnoozePath, goalPath, } from "./api/goals.js";
