import type { TasksSummaryView } from "./api.js";

/** Message block kinds owned by the Tasks extension. */
export const TASKS_MESSAGE_BLOCK_KINDS = ["issue_card", "issue_list", "issue_duplicate", "how_tasks_work"] as const;

/** Union of message block kinds owned by the Tasks extension. */
export type TasksMessageBlockKind = (typeof TASKS_MESSAGE_BLOCK_KINDS)[number];

/** Semantic tone mapped from task statuses for badges and status indicators. */
export type TaskStatusTone = "neutral" | "accent" | "success" | "warn" | "danger";

const TASKS_BLOCK_KIND_SET: ReadonlySet<string> = new Set(TASKS_MESSAGE_BLOCK_KINDS);

const STATUS_LABELS: Readonly<Record<string, string>> = {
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

const STATUS_TONES: Readonly<Record<string, TaskStatusTone>> = {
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
export function isTasksMessageBlockKind(kind: string): kind is TasksMessageBlockKind {
  return TASKS_BLOCK_KIND_SET.has(kind);
}

/** Sums active and waiting tasks from a summary view. */
export function countOpenTasks(summary: Pick<TasksSummaryView, "activeCount" | "waitingCount">): number {
  return Math.max(0, summary.activeCount) + Math.max(0, summary.waitingCount);
}

/** Formats a compact sidebar badge count for open tasks, or `null` when unavailable or zero. */
export function formatTasksSummaryBadge(summary: Pick<TasksSummaryView, "activeCount" | "waitingCount"> | null | undefined): string | null {
  if (!summary) return null;
  const open = countOpenTasks(summary);
  if (open <= 0) return null;
  return String(open);
}

/** Formats a raw task status identifier into a human-readable label. */
export function formatTaskStatusLabel(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (normalized.length === 0) return "Unknown";
  const known = STATUS_LABELS[normalized];
  if (known) return known;
  const words = normalized.replaceAll("_", " ").replaceAll("-", " ").trim();
  if (words.length === 0) return "Unknown";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Maps a raw task status identifier to a semantic tone. */
export function getTaskStatusTone(status: string): TaskStatusTone {
  const normalized = status.trim().toLowerCase();
  return STATUS_TONES[normalized] ?? "neutral";
}
