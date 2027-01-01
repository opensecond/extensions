import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo } from "react";
import { countPendingNeeds } from "../../needs.js";
import { computePr5BoardCounts, projectIssuesBoard } from "../../work-items.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, useTasksMobileHost } from "../host.js";
import { agentWork, parseInstant } from "../liveWork/agentWork.js";
const SEVEN_DAYS_MS = 7 * 86_400_000;
/**
 * Mobile Weekly Report screen summarizing the past 7 days:
 * completed tasks/issues, live board stage counts, pending Needs You count, goal momentum,
 * and a one-tap copy-summary action via `HostUiBridge.copyText`.
 */
export function WeeklyReportScreen({ host: hostOverride, nowMs }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, gone } = host;
    const stats = useMemo(() => {
        const cutoff = (nowMs ?? Date.now()) - SEVEN_DAYS_MS;
        const issues = state?.issues ?? [];
        const completedThisWeek = issues.filter((issue) => {
            if (issue.status !== "done")
                return false;
            const at = parseInstant(issue.doneAt ?? issue.updated)?.getTime() ?? 0;
            return at >= cutoff;
        });
        const openTasks = issues.filter((issue) => issue.kind !== "finding" && !gone.has(issue.id) && issue.status !== "done" && issue.status !== "canceled");
        const pendingNeeds = countPendingNeeds({
            items: openTasks.filter((t) => t.status === "waiting").map((t) => ({ id: `task:${t.id}`, horizon: "today" })),
            approvals: state?.approvals ?? [],
        });
        const mirrorThreads = host.mirror ? host.mirror.listThreads(host.serverId ?? "default") : [];
        const boardCounts = computePr5BoardCounts(projectIssuesBoard(mirrorThreads));
        const liveWork = agentWork(state);
        const goals = state?.goals ?? [];
        const projects = (state?.projects ?? []).filter((p) => p.status === "active");
        return {
            completedThisWeek,
            openCount: openTasks.length,
            pendingNeeds,
            boardCounts,
            liveRunningCount: liveWork.filter((w) => w.state === "running" || w.state === "queued").length,
            goals,
            projects,
        };
    }, [state, gone, host.mirror, nowMs]);
    const copySummary = () => {
        const lines = [
            "Weekly Work Summary",
            `- Completed this week: ${stats.completedThisWeek.length}`,
            `- Open tasks & issues: ${stats.openCount}`,
            `- Waiting on you: ${stats.pendingNeeds}`,
            `- Active projects: ${stats.projects.length}`,
            `- Tracked goals: ${stats.goals.length}`,
        ];
        host.hostUi
            .copyText(lines.join("\n"))
            .then((ok) => {
            if (ok)
                host.hostUi.notify({ title: "Weekly summary copied", tone: "success" });
        })
            .catch(() => undefined);
    };
    return (_jsx(ui.Screen, { testID: "mobile-weekly-report-screen", scroll: true, children: _jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }, children: [_jsx(ui.Text, { variant: "title", weight: "700", children: "Weekly report" }), _jsx(ui.Button, { testID: "weekly-report-copy", label: "Copy", icon: "copy-outline", variant: "secondary", onPress: copySummary })] }), _jsxs(ui.Card, { style: {
                        padding: theme.spacing.md,
                        borderRadius: theme.radius.lg,
                        borderWidth: 1,
                        borderColor: theme.colors.borderDefault,
                        backgroundColor: theme.colors.surface,
                        gap: theme.spacing.sm,
                    }, children: [_jsx(ui.Text, { variant: "headline", children: "Last 7 days" }), _jsxs(ui.View, { style: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }, children: [_jsx(ui.Chip, { label: `${stats.completedThisWeek.length} completed`, tone: "success" }), _jsx(ui.Chip, { label: `${stats.openCount} open`, tone: "accent" }), _jsx(ui.Chip, { label: `${stats.pendingNeeds} needs you`, tone: stats.pendingNeeds > 0 ? "warn" : "neutral" }), stats.liveRunningCount > 0 ? _jsx(ui.Chip, { label: `${stats.liveRunningCount} running now`, tone: "running" }) : null] }), stats.boardCounts.openTotal > 0 ? (_jsx(ui.Text, { variant: "footnote", tone: "secondary", children: `Issues board: ${stats.boardCounts.todo} to do · ${stats.boardCounts.working} working · ${stats.boardCounts.inReview} in review · ${stats.boardCounts.done} done` })) : null] }), _jsx(ui.Section, { title: "Shipped & completed", count: stats.completedThisWeek.length, children: stats.completedThisWeek.length === 0 ? (_jsx(ui.ListRow, { icon: "time-outline", title: "No completed items yet this week" })) : (stats.completedThisWeek
                        .slice(0, 12)
                        .map((item) => (_jsx(ui.ListRow, { testID: `weekly-completed-${item.id}`, icon: "checkmark-circle", title: item.title, subtitle: item.key, onPress: () => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: item.id }) }, item.id)))) }), stats.projects.length > 0 ? (_jsx(ui.Section, { title: "Project velocity", count: stats.projects.length, children: stats.projects.map((p) => (_jsx(ui.ListRow, { icon: "folder-outline", title: p.name, subtitle: `${p.doneWeek} done this week${p.deadline ? ` · due ${p.deadline}` : ""}`, onPress: () => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.projectDetail, { id: p.id, name: p.name }) }, p.id))) })) : null, stats.goals.length > 0 ? (_jsx(ui.Section, { title: "Goals", count: stats.goals.length, children: stats.goals.map((g) => (_jsx(ui.ListRow, { icon: "compass-outline", title: `#${g.rank} ${g.title}`, subtitle: g.status ?? (g.deadline ? `Due ${g.deadline}` : "Active"), onPress: () => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.goalDetail, { id: g.id, title: g.title }) }, g.id))) })) : null] }) }));
}
export default WeeklyReportScreen;
