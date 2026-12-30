import type { TasksSummaryView } from "./api.js";
/** Message block kinds owned by the Tasks extension. */
export declare const TASKS_MESSAGE_BLOCK_KINDS: readonly ["issue_card", "issue_list", "issue_duplicate", "how_tasks_work"];
/** Union of message block kinds owned by the Tasks extension. */
export type TasksMessageBlockKind = (typeof TASKS_MESSAGE_BLOCK_KINDS)[number];
/** Semantic tone mapped from task statuses for badges and status indicators. */
export type TaskStatusTone = "neutral" | "accent" | "success" | "warn" | "danger";
/** Returns `true` when `kind` is one of the Tasks extension's message block kinds. */
export declare function isTasksMessageBlockKind(kind: string): kind is TasksMessageBlockKind;
/** Sums active and waiting tasks from a summary view. */
export declare function countOpenTasks(summary: Pick<TasksSummaryView, "activeCount" | "waitingCount">): number;
/** Formats a compact sidebar badge count for open tasks, or `null` when unavailable or zero. */
export declare function formatTasksSummaryBadge(summary: Pick<TasksSummaryView, "activeCount" | "waitingCount"> | null | undefined): string | null;
/** Formats a raw task status identifier into a human-readable label. */
export declare function formatTaskStatusLabel(status: string): string;
/** Maps a raw task status identifier to a semantic tone. */
export declare function getTaskStatusTone(status: string): TaskStatusTone;
