import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { countOpenTasks, formatTasksSummaryBadge } from "../model.js";
/** Thin, DOM-free Mobile summary card rendered with an injected React Native UI kit. */
export function TasksSummaryCard({ ui, summary, loading = false, error = null, onRefresh, onOpenTasks }) {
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
    return (_jsxs(ui.View, { testID: "tasks-summary-card", style: { gap: ui.theme.spacing.sm }, children: [_jsx(ui.Section, { title: badge ? `Tasks (${badge})` : "Tasks", footer: footer, children: _jsx(ui.ListRow, { title: "Workspace tasks", subtitle: subtitle, onPress: onOpenTasks }) }), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null, onRefresh ? _jsx(ui.Button, { label: "Refresh", loading: loading, disabled: loading, onPress: onRefresh }) : null] }));
}
export default TasksSummaryCard;
