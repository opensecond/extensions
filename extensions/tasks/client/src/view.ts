import type { HostHttpClient } from "@opensecond/client-kernel";
import type {
  DeclarativeViewProvider,
  ExtensionViewActionEvent,
  ExtensionViewDocument,
  ExtensionViewMetricRowNode,
  ExtensionViewNode,
} from "@opensecond/client-kernel/ui";
import { countOpenTasks, formatTasksSummaryBadge } from "./model.js";
import type { TasksSummarySnapshot, TasksSummaryStore } from "./store.js";

/** Canonical action IDs emitted by Tasks declarative views. */
export const TASKS_VIEW_ACTIONS = {
  refresh: "refresh",
  openTasks: "open_tasks",
  openGoals: "open_goals",
  openIssues: "open_issues",
  openProposals: "open_proposals",
} as const;

/** Union of action IDs emitted by Tasks declarative views. */
export type TasksViewActionId = (typeof TASKS_VIEW_ACTIONS)[keyof typeof TASKS_VIEW_ACTIONS];

/** Pure snapshot input accepted by Tasks declarative view builders. */
export interface TasksViewState extends TasksSummarySnapshot {
  readonly disabled?: boolean;
}

/** Options wiring a [`TasksSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface TasksDeclarativeViewProviderOptions {
  readonly store: TasksSummaryStore;
  readonly disabled?: boolean;
  readonly getHttp?: () => HostHttpClient | undefined;
  readonly onRefresh?: () => void | Promise<void>;
  readonly onOpenTasks?: () => void | Promise<void>;
  readonly onOpenGoals?: () => void | Promise<void>;
  readonly onOpenIssues?: () => void | Promise<void>;
  readonly onOpenProposals?: () => void | Promise<void>;
}

/** Builds a pure JSON-serializable declarative overview document for the Tasks extension. */
export function buildTasksOverviewView(state: TasksViewState): ExtensionViewDocument {
  const { summary, loading, error } = state;
  const openTasks = summary ? countOpenTasks(summary) : null;
  const badge = formatTasksSummaryBadge(summary);
  const actionsDisabled = Boolean(state.disabled);
  const nodes: ExtensionViewNode[] = [];

  if (error) {
    nodes.push({
      kind: "notice",
      id: "tasks-error",
      tone: "danger",
      title: "Could not load Tasks summary",
      body: error,
      action: { id: TASKS_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
    });
  } else if (!summary && loading) {
    nodes.push({
      kind: "notice",
      id: "tasks-loading",
      tone: "neutral",
      title: "Loading Tasks summary…",
    });
  }

  nodes.push({
    kind: "section",
    id: "tasks-overview",
    title: "Tasks",
    subtitle: "Active work, waiting items, goals compass, issues board, and room proposals.",
    ...(badge ? { badge } : {}),
    action: { id: TASKS_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
    children: [
      {
        kind: "kpi_grid",
        id: "tasks-kpis",
        items: [
          {
            id: "tasks-active",
            label: "Active",
            value: summary ? String(summary.activeCount) : "—",
            tone: "neutral",
          },
          {
            id: "tasks-waiting",
            label: "Waiting",
            value: summary ? String(summary.waitingCount) : "—",
            tone: summary && summary.waitingCount > 0 ? "warn" : "neutral",
          },
          {
            id: "tasks-done",
            label: "Done",
            value: summary ? String(summary.doneCount) : "—",
            tone: summary && summary.doneCount > 0 ? "success" : "neutral",
          },
          {
            id: "tasks-open-proposals",
            label: "Open Proposals",
            value: summary ? String(summary.openProposalsCount) : "—",
            tone: summary && summary.openProposalsCount > 0 ? "warn" : "neutral",
          },
        ],
      },
      {
        kind: "action_row",
        id: "tasks-actions",
        actions: [
          { id: TASKS_VIEW_ACTIONS.openTasks, label: "Open tasks", variant: "secondary", disabled: actionsDisabled },
          { id: TASKS_VIEW_ACTIONS.openGoals, label: "Goals", variant: "ghost", disabled: actionsDisabled },
          { id: TASKS_VIEW_ACTIONS.openIssues, label: "Issues", variant: "ghost", disabled: actionsDisabled },
          { id: TASKS_VIEW_ACTIONS.openProposals, label: "Proposals", variant: "ghost", disabled: actionsDisabled },
        ],
      },
    ],
  });

  if (summary) {
    const breakdownRows: ExtensionViewMetricRowNode[] = [
      {
        kind: "metric_row",
        id: "tasks-open-total",
        label: "Open tasks",
        value: String(openTasks ?? 0),
        detail: `${summary.activeCount} active · ${summary.waitingCount} waiting`,
        tone: "neutral",
      },
      {
        kind: "metric_row",
        id: "tasks-goals-count",
        label: "Goals",
        value: String(summary.goalsCount),
        tone: "neutral",
      },
      {
        kind: "metric_row",
        id: "tasks-issues-count",
        label: "Issues",
        value: String(summary.issuesCount),
        tone: "neutral",
      },
    ];

    nodes.push({
      kind: "section",
      id: "tasks-breakdown",
      title: "Workspace Breakdown",
      children: breakdownRows,
    });
  }

  return {
    id: "tasks.overview",
    title: "Tasks",
    nodes,
  };
}

/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`TasksSummaryStore`]. */
export function createTasksDeclarativeViewProvider(options: TasksDeclarativeViewProviderOptions): DeclarativeViewProvider {
  const { store, disabled = false, getHttp, onRefresh, onOpenTasks, onOpenGoals, onOpenIssues, onOpenProposals } = options;
  let cachedSnapshot: TasksSummarySnapshot | null = null;
  let cachedViewDoc: ExtensionViewDocument | null = null;

  const getDocument = (): ExtensionViewDocument => {
    const snap = store.getSnapshot();
    if (cachedSnapshot === snap && cachedViewDoc !== null) {
      return cachedViewDoc;
    }
    const nextDoc = buildTasksOverviewView({
      ...snap,
      ...(disabled ? { disabled: true } : {}),
    });
    cachedSnapshot = snap;
    cachedViewDoc = nextDoc;
    return nextDoc;
  };

  const onAction = (event: ExtensionViewActionEvent): void | Promise<void> => {
    switch (event.actionId) {
      case TASKS_VIEW_ACTIONS.refresh: {
        if (onRefresh) return onRefresh();
        const http = getHttp?.();
        return http ? store.refresh(http) : undefined;
      }
      case TASKS_VIEW_ACTIONS.openTasks:
        return onOpenTasks?.();
      case TASKS_VIEW_ACTIONS.openGoals:
        return onOpenGoals?.();
      case TASKS_VIEW_ACTIONS.openIssues:
        return onOpenIssues?.();
      case TASKS_VIEW_ACTIONS.openProposals:
        return onOpenProposals?.();
      default:
        return;
    }
  };

  return {
    subscribe(listener) {
      return store.subscribe(listener);
    },
    getDocument,
    onAction,
  };
}
