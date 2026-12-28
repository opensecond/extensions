import { jsx as _jsx } from "react/jsx-runtime";
import { FocusBadge, useFocusSummaryState } from "./primitives.js";
/** Computes the Focus badge tone and label for `taskId`, or `null` when unlinked. */
export function deriveFocusTaskBadge(taskId, summary) {
    if (taskId === null || !summary)
        return null;
    const frontier = summary.taskFrontiers.find((item) => item.taskId === taskId);
    if (!frontier)
        return null;
    const pct = Math.round(frontier.progress * 100);
    const tone = frontier.isActiveOnStack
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
/** Desktop `task.badge` pill rendering Focus stack status and weighted DAG progress for linked tasks. */
export function FocusTaskBadge({ taskId = null, summary: summaryProp, summaryStore, client = null, events }) {
    const { summary } = useFocusSummaryState({ summaryStore, summary: summaryProp, client, events });
    const badge = deriveFocusTaskBadge(typeof taskId === "number" ? taskId : null, summary);
    if (!badge)
        return null;
    return (_jsx(FocusBadge, { "data-testid": badge.testId, tone: badge.tone, variant: "soft", children: badge.label }));
}
export default FocusTaskBadge;
