/** Message block kinds owned by the Tasks extension. */
export const TASKS_MESSAGE_BLOCK_KINDS = ["issue_card", "issue_list", "issue_duplicate", "how_tasks_work"];
const TASKS_BLOCK_KIND_SET = new Set(TASKS_MESSAGE_BLOCK_KINDS);
const STATUS_LABELS = {
    active: "Active",
    in_progress: "In progress",
    open: "Open",
    todo: "To do",
    waiting: "Waiting",
    waiting_on_user: "Needs you",
    pending: "Pending",
    review: "In review",
    blocked: "Blocked",
    done: "Done",
    completed: "Completed",
    cancelled: "Cancelled",
    canceled: "Cancelled",
    failed: "Failed",
};
const STATUS_TONES = {
    active: "accent",
    in_progress: "accent",
    open: "neutral",
    todo: "neutral",
    waiting: "warn",
    waiting_on_user: "warn",
    pending: "warn",
    review: "warn",
    blocked: "danger",
    failed: "danger",
    cancelled: "danger",
    canceled: "danger",
    done: "success",
    completed: "success",
};
/** Returns `true` when `kind` is one of the Tasks extension's message block kinds. */
export function isTasksMessageBlockKind(kind) {
    return TASKS_BLOCK_KIND_SET.has(kind);
}
/** Sums active and waiting tasks from a summary view. */
export function countOpenTasks(summary) {
    return Math.max(0, summary.activeCount) + Math.max(0, summary.waitingCount);
}
/** Formats a compact sidebar badge count for open tasks, or `null` when unavailable or zero. */
export function formatTasksSummaryBadge(summary) {
    if (!summary)
        return null;
    const open = countOpenTasks(summary);
    if (open <= 0)
        return null;
    return String(open);
}
/** Formats a raw task status identifier into a human-readable label. */
export function formatTaskStatusLabel(status) {
    const normalized = status.trim().toLowerCase();
    if (normalized.length === 0)
        return "Unknown";
    const known = STATUS_LABELS[normalized];
    if (known)
        return known;
    const words = normalized.replaceAll("_", " ").replaceAll("-", " ").trim();
    if (words.length === 0)
        return "Unknown";
    return words.charAt(0).toUpperCase() + words.slice(1);
}
/** Maps a raw task status identifier to a semantic tone. */
export function getTaskStatusTone(status) {
    const normalized = status.trim().toLowerCase();
    return STATUS_TONES[normalized] ?? "neutral";
}
export { extractWorkItemDetailFromThreadDetail, extractWorkItemDetailRelations, extractWorkItemSummaryFromDetail, extractWorkItemSummaryRelations, isWorkItemDetail, } from "./model/types.js";
export { ALL_REQUIRED_CHILDREN_CANCELED_REASON, DEFAULT_DONE_WINDOW_DAYS, extractWorkItemSummary, findWorkItems, finishLineStageRank, formatNextMissingProof, isTopLevelBoardIssue, listOlderDoneWorkItems, projectFinishLine, projectIssuesBoard, selectDodProgress, selectRealDoneState, selectWorkItemAssignees, } from "./model/workItemSelectors.js";
export { PR5_BOARD_STAGES, PR5_EMPTY_STAGE_COPY, PR5_STAGE_LABELS, buildWorkItemMetaIndex, computePr5BoardCounts, formatWorkItemDay, formatWorkItemDayAndTime, formatWorkItemTime, hasUnconfirmedCodeMerge, isExplicitManualClose, projectLegacyOlderIssuesFallback, projectPr5BoardCard, projectPr5IssueDetail, projectPr5OlderIssues, } from "./model/workItemPresentation.js";
export { HORIZON_RANK, classifyNeedsRiskTier, compareNeedsHorizon, countPendingNeeds, formatDecisionFailureReason, inferDecisionGate, isPendingApprovalState, matchesDecisionWeightFilter, } from "./model/needsViewModel.js";
export { TASKS_MIRROR_ENTITY_KINDS, buildMirrorThreadRecord, createMemoryTasksEntityCache, createTasksMirrorStore, } from "./mirror.js";
