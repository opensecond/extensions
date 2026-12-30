import type { ComponentType, ReactNode } from "react";
import type { TasksSummaryView } from "../api.js";
import {
  TASKS_MESSAGE_BLOCK_KINDS,
  countOpenTasks,
  formatTasksSummaryBadge,
  isTasksMessageBlockKind,
  type TaskStatusTone,
  type TasksMessageBlockKind,
} from "../model.js";

/** Desktop-visible message block kinds handled by the Tasks extension. */
export const TASKS_DESKTOP_BLOCK_KINDS = TASKS_MESSAGE_BLOCK_KINDS;

/** Returns `true` when `kind` is a Desktop message block kind owned by the Tasks extension. */
export function isTasksDesktopBlockKind(kind: string): kind is TasksMessageBlockKind {
  return isTasksMessageBlockKind(kind);
}

/** Injected Desktop host UI primitives used by [`TasksSummaryCard`]. */
export interface TasksDesktopUiKit {
  readonly Card: ComponentType<{
    readonly testId?: string;
    readonly children?: ReactNode;
  }>;
  readonly Title: ComponentType<{
    readonly children?: ReactNode;
  }>;
  readonly Row: ComponentType<{
    readonly children?: ReactNode;
  }>;
  readonly Metric: ComponentType<{
    readonly label: string;
    readonly value: string;
    readonly tone?: TaskStatusTone;
  }>;
  readonly Badge: ComponentType<{
    readonly label: string;
    readonly tone?: TaskStatusTone;
  }>;
  readonly Button: ComponentType<{
    readonly label: string;
    readonly disabled?: boolean;
    readonly onPress: () => void;
  }>;
}

/** Props for the thin Desktop [`TasksSummaryCard`] adapter. */
export interface TasksSummaryCardProps {
  readonly ui: TasksDesktopUiKit;
  readonly summary: TasksSummaryView | null;
  readonly loading?: boolean;
  readonly error?: string | null;
  readonly onRefresh?: () => void;
  readonly onOpenTasks?: () => void;
}

/** Thin, CSS-free Desktop summary card rendered with an injected host UI kit. */
export function TasksSummaryCard({ ui, summary, loading = false, error = null, onRefresh, onOpenTasks }: TasksSummaryCardProps) {
  const badge = formatTasksSummaryBadge(summary);
  const openCount = summary ? countOpenTasks(summary) : null;

  return (
    <ui.Card testId="tasks-summary-card">
      <ui.Row>
        <ui.Title>Tasks</ui.Title>
        {badge ? <ui.Badge label={`${badge} open`} tone="accent" /> : null}
      </ui.Row>
      {error ? <ui.Badge label={error} tone="danger" /> : null}
      <ui.Row>
        <ui.Metric label="Active" value={summary ? String(summary.activeCount) : "—"} tone="accent" />
        <ui.Metric
          label="Waiting"
          value={summary ? String(summary.waitingCount) : "—"}
          tone={summary && summary.waitingCount > 0 ? "warn" : "neutral"}
        />
        <ui.Metric
          label="Done"
          value={summary ? String(summary.doneCount) : "—"}
          tone={summary && summary.doneCount > 0 ? "success" : "neutral"}
        />
        <ui.Metric
          label="Proposals"
          value={summary ? String(summary.openProposalsCount) : "—"}
          tone={summary && summary.openProposalsCount > 0 ? "warn" : "neutral"}
        />
      </ui.Row>
      {summary ? (
        <ui.Row>
          <ui.Metric label="Open" value={String(openCount ?? 0)} tone="neutral" />
          <ui.Metric label="Goals" value={String(summary.goalsCount)} tone="neutral" />
          <ui.Metric label="Issues" value={String(summary.issuesCount)} tone="neutral" />
        </ui.Row>
      ) : null}
      <ui.Row>
        {onRefresh ? <ui.Button label={loading ? "Refreshing…" : "Refresh"} disabled={loading} onPress={onRefresh} /> : null}
        {onOpenTasks ? <ui.Button label="Open tasks" onPress={onOpenTasks} /> : null}
      </ui.Row>
    </ui.Card>
  );
}

export default TasksSummaryCard;
