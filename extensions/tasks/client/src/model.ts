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

export {
  extractWorkItemDetailFromThreadDetail,
  extractWorkItemDetailRelations,
  extractWorkItemSummaryFromDetail,
  extractWorkItemSummaryRelations,
  isWorkItemDetail,
  type DirectedWorkRelationEntry,
  type MirrorThreadRecord,
  type MirrorWorkItemAssignmentRecord,
  type MirrorWorkItemCheckRecord,
  type MirrorWorkItemEventRecord,
  type MirrorWorkItemEvidenceRecord,
  type MirrorWorkItemRelationRecord,
  type WorkItemRelationDirection,
} from "./model/types.js";

export {
  ALL_REQUIRED_CHILDREN_CANCELED_REASON,
  DEFAULT_DONE_WINDOW_DAYS,
  extractWorkItemSummary,
  findWorkItems,
  finishLineStageRank,
  formatNextMissingProof,
  isTopLevelBoardIssue,
  listOlderDoneWorkItems,
  projectFinishLine,
  projectIssuesBoard,
  selectDodProgress,
  selectRealDoneState,
  selectWorkItemAssignees,
  type CompletionTickKind,
  type DerivedDodProgress,
  type DerivedDoneState,
  type DerivedWorkItemAssignees,
  type ProjectIssuesBoardOptions,
  type ProjectedFinishLine,
  type ProjectedFinishLineChild,
  type ProjectedIssuesBoard,
  type ThreadLike,
  type WorkItemSearchHit,
  type WorkItemSearchQuery,
} from "./model/workItemSelectors.js";

export {
  PR5_BOARD_STAGES,
  PR5_EMPTY_STAGE_COPY,
  PR5_STAGE_LABELS,
  buildWorkItemMetaIndex,
  computePr5BoardCounts,
  formatWorkItemDay,
  formatWorkItemDayAndTime,
  formatWorkItemTime,
  hasUnconfirmedCodeMerge,
  isExplicitManualClose,
  projectLegacyOlderIssuesFallback,
  projectPr5BoardCard,
  projectPr5IssueDetail,
  projectPr5OlderIssues,
  type BuildWorkItemMetaIndexInput,
  type Pr5AmberBoxButton,
  type Pr5AmberBoxView,
  type Pr5BoardCardView,
  type Pr5BoardCounts,
  type Pr5BoardStage,
  type Pr5BuildChipView,
  type Pr5FinishLinePartView,
  type Pr5GlyphKind,
  type Pr5IssueDetailView,
  type Pr5NeedsBannerItem,
  type Pr5OlderIssueRowView,
  type Pr5OwnerAcceptedRowView,
  type Pr5ProofRowView,
  type Pr5RegressionChipView,
  type ProjectLegacyOlderIssuesFallbackOptions,
  type WorkItemMetaEntry,
  type WorkItemMetaIndex,
} from "./model/workItemPresentation.js";

export {
  HORIZON_RANK,
  classifyNeedsRiskTier,
  compareNeedsHorizon,
  countPendingNeeds,
  formatDecisionFailureReason,
  inferDecisionGate,
  isPendingApprovalState,
  matchesDecisionWeightFilter,
  type ClassifyNeedsRiskTierInput,
  type DecisionFailureInfo,
  type DecisionGate,
  type DecisionWeightFilter,
  type DecisionWeightTarget,
  type InferDecisionGateInput,
  type NeedsApprovalLike,
  type NeedsDecisionLike,
  type NeedsHorizon,
  type NeedsRiskTierResult,
  type PendingNeedsCountInput,
  type PendingNeedsItemLike,
  type RiskTier,
} from "./model/needsViewModel.js";

export {
  TASKS_MIRROR_ENTITY_KINDS,
  buildMirrorThreadRecord,
  createMemoryTasksEntityCache,
  createTasksMirrorStore,
  type TasksEntityCacheAdapter,
  type TasksEntityCacheInput,
  type TasksEntityCacheRecord,
  type TasksMirrorEntityKind,
  type TasksMirrorStore,
  type TasksMirrorStoreOptions,
  type WorkItemListFilter,
} from "./mirror.js";
