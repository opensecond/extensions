import { CALLER_SCOPE_HEADER, buildTasksHttpOptions, errorCodeOf } from "./http.js";
/** Route for fetching the Space issues board projection (`GET /api/issues/board`). */
export const ISSUES_BOARD_PATH = "/api/issues/board";
/** Route for recording repository- and commit-scoped release build provenance (`POST /api/builds/provenance`). */
export const BUILDS_PROVENANCE_PATH = "/api/builds/provenance";
/** Machine-readable refusal codes emitted by the server's work-item lifecycle routes. */
export const WORK_ITEM_ERROR_CODES = {
    OWNER_REQUIRED: "owner_required",
    LEAD_OR_OWNER_REQUIRED: "lead_or_owner_required",
    ZERO_CHECKS_MANUAL_CLOSE_REQUIRED: "zero_checks_manual_close_required",
    INVALID_TRANSITION: "invalid_transition",
    UNMET_CHECKS: "unmet_checks",
    ALL_REQUIRED_CHILDREN_CANCELED: "all_required_children_canceled",
    CANNOT_REVERT_SHIPPED_ITEM: "cannot_revert_shipped_item",
    INSUFFICIENT_EVIDENCE_TRUST: "insufficient_evidence_trust",
    RELATION_CYCLE: "relation_cycle",
    WORK_ITEM_REFUSED: "work_item_refused",
};
const WORK_ITEM_ERROR_CODE_SET = new Set(Object.values(WORK_ITEM_ERROR_CODES));
function assertPositiveId(id, label) {
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new RangeError(`${label} must be a positive safe integer, got ${String(id)}`);
    }
    return id;
}
function encodeThreadRef(threadRef) {
    if (typeof threadRef === "number") {
        return String(assertPositiveId(threadRef, "threadRef"));
    }
    const trimmed = threadRef.trim();
    if (trimmed === "") {
        throw new RangeError("threadRef must be a non-empty string or positive safe integer");
    }
    return encodeURIComponent(trimmed);
}
function buildWorkItemHttpOptions(query, options) {
    let headers;
    if (options?.headers || options?.callerScope !== undefined) {
        headers = { ...options?.headers };
        if (options.callerScope !== undefined) {
            headers[CALLER_SCOPE_HEADER] = String(assertPositiveId(options.callerScope, "callerScope"));
        }
    }
    return buildTasksHttpOptions({
        query,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
        headers,
    });
}
/** Path helper for `GET /api/threads/{id}`. */
export function threadPath(threadRef) {
    return `/api/threads/${encodeThreadRef(threadRef)}`;
}
/** Path helper for `POST /api/threads/{id}/work/stage`. */
export function threadWorkStagePath(threadRef) {
    return `${threadPath(threadRef)}/work/stage`;
}
/** Path helper for `POST /api/threads/{id}/work/accept`. */
export function threadWorkAcceptPath(threadRef) {
    return `${threadPath(threadRef)}/work/accept`;
}
/** Path helper for `POST /api/threads/{id}/work/checks`. */
export function threadWorkChecksPath(threadRef) {
    return `${threadPath(threadRef)}/work/checks`;
}
/** Path helper for `PATCH` / `DELETE /api/threads/{id}/work/checks/{check_id}`. */
export function threadWorkCheckPath(threadRef, checkId) {
    return `${threadWorkChecksPath(threadRef)}/${assertPositiveId(checkId, "checkId")}`;
}
/** Path helper for `POST /api/threads/{id}/work/assignments`. */
export function threadWorkAssignmentsPath(threadRef) {
    return `${threadPath(threadRef)}/work/assignments`;
}
/** Path helper for `DELETE /api/threads/{id}/work/assignments/{assignment_id}`. */
export function threadWorkAssignmentPath(threadRef, assignmentId) {
    return `${threadWorkAssignmentsPath(threadRef)}/${assertPositiveId(assignmentId, "assignmentId")}`;
}
/** Path helper for `POST /api/threads/{id}/work/relations`. */
export function threadWorkRelationsPath(threadRef) {
    return `${threadPath(threadRef)}/work/relations`;
}
/** Path helper for `DELETE /api/threads/{id}/work/relations/{relation_id}`. */
export function threadWorkRelationPath(threadRef, relationId) {
    return `${threadWorkRelationsPath(threadRef)}/${assertPositiveId(relationId, "relationId")}`;
}
/** Path helper for `POST /api/threads/{id}/work/revert-before-ship`. */
export function threadWorkRevertBeforeShipPath(threadRef) {
    return `${threadPath(threadRef)}/work/revert-before-ship`;
}
/** Path helper for `POST /api/threads/{id}/work/evidence/link-pr`. */
export function threadWorkLinkPrPath(threadRef) {
    return `${threadPath(threadRef)}/work/evidence/link-pr`;
}
/** Returns `true` when `error` is a structured HTTP error carrying a work-item lifecycle refusal code (or `code` when specified). */
export function isWorkItemRefusalError(error, code) {
    const errCode = errorCodeOf(error);
    if (errCode === undefined)
        return false;
    return code !== undefined ? errCode === code : WORK_ITEM_ERROR_CODE_SET.has(errCode);
}
/** Builds clean query parameters for `GET /api/issues/board`. */
export function buildIssuesBoardQuery(query = {}) {
    const params = {};
    if (query.spaceId !== undefined)
        params.spaceId = query.spaceId;
    if (query.includeBacklog !== undefined)
        params.includeBacklog = query.includeBacklog;
    if (query.doneWindowDays !== undefined)
        params.doneWindowDays = query.doneWindowDays;
    return Object.keys(params).length > 0 ? params : undefined;
}
/** Fetches the grouped Space issues board projection (`GET /api/issues/board`). */
export function getIssuesBoard(http, query = {}, options) {
    const reqOpts = buildWorkItemHttpOptions(buildIssuesBoardQuery(query), options);
    return reqOpts !== undefined
        ? http.get(ISSUES_BOARD_PATH, reqOpts)
        : http.get(ISSUES_BOARD_PATH);
}
/** Fetches full canonical thread detail including `workItem` and `workItemDetail` (`GET /api/threads/{id}`). */
export function getWorkItemThread(http, threadRef, options) {
    const path = threadPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.get(path, reqOpts) : http.get(path);
}
/** Transitions a work item's canonical lifecycle stage (`POST /api/threads/{id}/work/stage`). */
export function transitionWorkStage(http, threadRef, request, options) {
    const path = threadWorkStagePath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined
        ? http.post(path, request, reqOpts)
        : http.post(path, request);
}
/** Records human-owner acceptance (`POST /api/threads/{id}/work/accept`). */
export function acceptWorkItem(http, threadRef, request = {}, options) {
    const path = threadWorkAcceptPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined
        ? http.post(path, request, reqOpts)
        : http.post(path, request);
}
/** Adds a Definition-of-Done check (`POST /api/threads/{id}/work/checks`). */
export function addWorkCheck(http, threadRef, request, options) {
    const path = threadWorkChecksPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.post(path, request, reqOpts) : http.post(path, request);
}
/** Updates a Definition-of-Done check (`PATCH /api/threads/{id}/work/checks/{check_id}`). */
export function updateWorkCheck(http, threadRef, checkId, request, options) {
    const path = threadWorkCheckPath(threadRef, checkId);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.patch(path, request, reqOpts) : http.patch(path, request);
}
/** Removes a Definition-of-Done check (`DELETE /api/threads/{id}/work/checks/{check_id}`). */
export function deleteWorkCheck(http, threadRef, checkId, options) {
    const path = threadWorkCheckPath(threadRef, checkId);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.delete(path, reqOpts) : http.delete(path);
}
/** Inserts or replaces a role assignment (`POST /api/threads/{id}/work/assignments`). */
export function upsertWorkAssignment(http, threadRef, request, options) {
    const path = threadWorkAssignmentsPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined
        ? http.post(path, request, reqOpts)
        : http.post(path, request);
}
/** Removes a non-lead role assignment (`DELETE /api/threads/{id}/work/assignments/{assignment_id}`). */
export function removeWorkAssignment(http, threadRef, assignmentId, options) {
    const path = threadWorkAssignmentPath(threadRef, assignmentId);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.delete(path, reqOpts) : http.delete(path);
}
/** Adds a directed work-item relation edge (`POST /api/threads/{id}/work/relations`). */
export function addWorkRelation(http, threadRef, request, options) {
    const path = threadWorkRelationsPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.post(path, request, reqOpts) : http.post(path, request);
}
/** Removes a directed work-item relation edge (`DELETE /api/threads/{id}/work/relations/{relation_id}`). */
export function removeWorkRelation(http, threadRef, relationId, options) {
    const path = threadWorkRelationPath(threadRef, relationId);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined ? http.delete(path, reqOpts) : http.delete(path);
}
/** Reverts an unshipped `done` work item back to `in_review` (`POST /api/threads/{id}/work/revert-before-ship`). */
export function revertWorkItemBeforeShip(http, threadRef, request = {}, options) {
    const path = threadWorkRevertBeforeShipPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined
        ? http.post(path, request, reqOpts)
        : http.post(path, request);
}
/** Binds a pull request as an unverified claim with pending `pr_merged` and `ci_green` checks (`POST /api/threads/{id}/work/evidence/link-pr`). */
export function linkWorkItemPr(http, threadRef, request, options) {
    const path = threadWorkLinkPrPath(threadRef);
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined
        ? http.post(path, request, reqOpts)
        : http.post(path, request);
}
/** Records repository- and commit-scoped release build provenance (`POST /api/builds/provenance`). */
export function recordBuildProvenance(http, request, options) {
    const reqOpts = buildWorkItemHttpOptions(undefined, options);
    return reqOpts !== undefined
        ? http.post(BUILDS_PROVENANCE_PATH, request, reqOpts)
        : http.post(BUILDS_PROVENANCE_PATH, request);
}
/** Creates a typed client facade bound to `http` covering all work-item lifecycle endpoints. */
export function createWorkItemsEndpoints(http) {
    return {
        getBoard: (query, options) => getIssuesBoard(http, query, options),
        getThread: (threadRef, options) => getWorkItemThread(http, threadRef, options),
        transitionStage: (threadRef, request, options) => transitionWorkStage(http, threadRef, request, options),
        accept: (threadRef, request, options) => acceptWorkItem(http, threadRef, request, options),
        addCheck: (threadRef, request, options) => addWorkCheck(http, threadRef, request, options),
        updateCheck: (threadRef, checkId, request, options) => updateWorkCheck(http, threadRef, checkId, request, options),
        deleteCheck: (threadRef, checkId, options) => deleteWorkCheck(http, threadRef, checkId, options),
        upsertAssignment: (threadRef, request, options) => upsertWorkAssignment(http, threadRef, request, options),
        removeAssignment: (threadRef, assignmentId, options) => removeWorkAssignment(http, threadRef, assignmentId, options),
        addRelation: (threadRef, request, options) => addWorkRelation(http, threadRef, request, options),
        removeRelation: (threadRef, relationId, options) => removeWorkRelation(http, threadRef, relationId, options),
        revertBeforeShip: (threadRef, request, options) => revertWorkItemBeforeShip(http, threadRef, request, options),
        linkPr: (threadRef, request, options) => linkWorkItemPr(http, threadRef, request, options),
        recordBuildProvenance: (request, options) => recordBuildProvenance(http, request, options),
    };
}
/** Alias for [`createWorkItemsEndpoints`] matching the legacy `@opensecond/client-api` factory name. */
export const createWorkItemsClient = createWorkItemsEndpoints;
