import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { TASKS_MESSAGE_BLOCK_KINDS, countOpenTasks, formatTasksSummaryBadge, isTasksMessageBlockKind, } from "../model.js";
/** Desktop-visible message block kinds handled by the Tasks extension. */
export const TASKS_DESKTOP_BLOCK_KINDS = TASKS_MESSAGE_BLOCK_KINDS;
/** Returns `true` when `kind` is a Desktop message block kind owned by the Tasks extension. */
export function isTasksDesktopBlockKind(kind) {
    return isTasksMessageBlockKind(kind);
}
/** Thin, CSS-free Desktop summary card rendered with an injected host UI kit. */
export function TasksSummaryCard({ ui, summary, loading = false, error = null, onRefresh, onOpenTasks }) {
    const badge = formatTasksSummaryBadge(summary);
    const openCount = summary ? countOpenTasks(summary) : null;
    return (_jsxs(ui.Card, { testId: "tasks-summary-card", children: [_jsxs(ui.Row, { children: [_jsx(ui.Title, { children: "Tasks" }), badge ? _jsx(ui.Badge, { label: `${badge} open`, tone: "accent" }) : null] }), error ? _jsx(ui.Badge, { label: error, tone: "danger" }) : null, _jsxs(ui.Row, { children: [_jsx(ui.Metric, { label: "Active", value: summary ? String(summary.activeCount) : "—", tone: "accent" }), _jsx(ui.Metric, { label: "Waiting", value: summary ? String(summary.waitingCount) : "—", tone: summary && summary.waitingCount > 0 ? "warn" : "neutral" }), _jsx(ui.Metric, { label: "Done", value: summary ? String(summary.doneCount) : "—", tone: summary && summary.doneCount > 0 ? "success" : "neutral" }), _jsx(ui.Metric, { label: "Proposals", value: summary ? String(summary.openProposalsCount) : "—", tone: summary && summary.openProposalsCount > 0 ? "warn" : "neutral" })] }), summary ? (_jsxs(ui.Row, { children: [_jsx(ui.Metric, { label: "Open", value: String(openCount ?? 0), tone: "neutral" }), _jsx(ui.Metric, { label: "Goals", value: String(summary.goalsCount), tone: "neutral" }), _jsx(ui.Metric, { label: "Issues", value: String(summary.issuesCount), tone: "neutral" })] })) : null, _jsxs(ui.Row, { children: [onRefresh ? _jsx(ui.Button, { label: loading ? "Refreshing…" : "Refresh", disabled: loading, onPress: onRefresh }) : null, onOpenTasks ? _jsx(ui.Button, { label: "Open tasks", onPress: onOpenTasks }) : null] })] }));
}
export default TasksSummaryCard;
