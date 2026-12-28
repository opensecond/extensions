import type { FocusSummaryResponse } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel/host";
import { FocusBadge, useFocusSummaryState, type FocusBadgeTone, type FocusClientLike, type FocusSummaryStore } from "./primitives.js";

/** Derived badge view model for a task linked to a Focus frontier. */
export interface FocusTaskBadgeModel {
  readonly testId: string;
  readonly tone: FocusBadgeTone;
  readonly label: string;
}

/** Computes the Focus badge tone and label for `taskId`, or `null` when unlinked. */
export function deriveFocusTaskBadge(taskId: number | null, summary: FocusSummaryResponse | null): FocusTaskBadgeModel | null {
  if (taskId === null || !summary) return null;
  const frontier = summary.taskFrontiers.find((item) => item.taskId === taskId);
  if (!frontier) return null;

  const pct = Math.round(frontier.progress * 100);
  const tone: FocusBadgeTone = frontier.isActiveOnStack
    ? "accent"
    : frontier.blockedStepCount > 0
      ? "warn"
      : frontier.status === "completed"
        ? "success"
        : "neutral";

  const label = frontier.isActiveOnStack
    ? `Active Focus · ${pct}%`
    : frontier.blockedStepCount > 0
      ? `Focus Blocked (${frontier.blockedStepCount})`
      : `Focus · ${pct}%`;

  return {
    testId: `focus-task-badge-${taskId}`,
    tone,
    label,
  };
}

/** Props for the Desktop `task.badge` Focus pill. */
export interface FocusTaskBadgeProps {
  readonly taskId?: number | null;
  readonly summary?: FocusSummaryResponse | null;
  readonly summaryStore?: FocusSummaryStore;
  readonly client?: FocusClientLike | null;
  readonly events?: readonly ClientLiveEvent[];
}

/** Desktop `task.badge` pill rendering Focus stack status and weighted DAG progress for linked tasks. */
export function FocusTaskBadge({ taskId = null, summary: summaryProp, summaryStore, client = null, events }: FocusTaskBadgeProps) {
  const { summary } = useFocusSummaryState({ summaryStore, summary: summaryProp, client, events });
  const badge = deriveFocusTaskBadge(typeof taskId === "number" ? taskId : null, summary);
  if (!badge) return null;

  return (
    <FocusBadge data-testid={badge.testId} tone={badge.tone} variant="soft">
      {badge.label}
    </FocusBadge>
  );
}

export default FocusTaskBadge;
