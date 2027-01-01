import type { TasksSummaryView } from "../api.js";
import { countOpenTasks, formatTasksSummaryBadge } from "../model.js";
import type { TasksMobileTheme, TasksMobileViewStyle, TasksSummaryCardUiKit } from "./host.js";

export type { TasksMobileTheme, TasksMobileViewStyle };

/** Props for the thin Mobile [`TasksSummaryCard`] adapter. */
export interface TasksSummaryCardProps {
  readonly ui: TasksSummaryCardUiKit;
  readonly summary: TasksSummaryView | null;
  readonly loading?: boolean;
  readonly error?: string | null;
  readonly onRefresh?: () => void;
  readonly onOpenTasks?: () => void;
}

/** Thin, DOM-free Mobile summary card rendered with an injected React Native UI kit. */
export function TasksSummaryCard({ ui, summary, loading = false, error = null, onRefresh, onOpenTasks }: TasksSummaryCardProps) {
  const badge = formatTasksSummaryBadge(summary);
  const openCount = summary ? countOpenTasks(summary) : null;
  const subtitle = summary
    ? `${summary.activeCount} active · ${summary.waitingCount} waiting · ${summary.doneCount} done`
    : loading
      ? "Loading tasks…"
      : "No task summary loaded yet.";

  const footer = summary
    ? `${openCount ?? 0} open · ${summary.goalsCount} goals · ${summary.issuesCount} issues · ${summary.openProposalsCount} proposals`
    : undefined;

  return (
    <ui.View testID="tasks-summary-card" style={{ gap: ui.theme.spacing.sm }}>
      <ui.Section title={badge ? `Tasks (${badge})` : "Tasks"} footer={footer}>
        <ui.ListRow title="Workspace tasks" subtitle={subtitle} onPress={onOpenTasks} />
      </ui.Section>
      {error ? (
        <ui.Text variant="footnote" tone="danger">
          {error}
        </ui.Text>
      ) : null}
      {onRefresh ? <ui.Button label="Refresh" loading={loading} disabled={loading} onPress={onRefresh} /> : null}
    </ui.View>
  );
}

export default TasksSummaryCard;
