import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader, DesktopSegmentedControl, ProgressRing, } from "../primitives.js";
import { DESKTOP_PAGE_STYLE, TASKS_TOKENS, formatShortDay, goalColorVar } from "../theme.js";
function formatWeekLabel(dayIso, isLast) {
    if (isLast)
        return "This wk";
    if (!dayIso)
        return "";
    const [y, m, day] = dayIso.split("-").map((p) => Number.parseInt(p, 10));
    if (y === undefined || m === undefined || day === undefined || !Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(day)) {
        return dayIso;
    }
    const d = new Date(y, m - 1, day);
    return d.toLocaleDateString("en-US", { day: "numeric", month: "short" });
}
/** Crisp SVG 8-week throughput visualization using semantic theme tokens. */
export function WeeklyTrendChart({ weeks, weekStarts, since }) {
    const entries = useMemo(() => {
        const out = [];
        const total = weeks.length;
        for (let i = 0; i < total; i += 1) {
            const start = weekStarts?.[i];
            if (since && start) {
                const startDate = new Date(`${start}T00:00:00`);
                startDate.setDate(startDate.getDate() + 7);
                const sinceDate = new Date(`${since}T00:00:00`);
                if (startDate <= sinceDate)
                    continue;
            }
            out.push({
                count: weeks[i] ?? 0,
                label: formatWeekLabel(start, i === total - 1),
                isLast: i === total - 1,
            });
        }
        return out;
    }, [since, weekStarts, weeks]);
    if (entries.length === 0)
        return null;
    const width = 620;
    const height = 160;
    const padX = 28;
    const padTop = 20;
    const padBottom = 32;
    const chartH = height - padTop - padBottom;
    const maxVal = Math.max(1, ...entries.map((e) => e.count));
    const slotW = (width - padX * 2) / entries.length;
    const barW = Math.min(36, Math.max(16, slotW * 0.56));
    const points = entries.map((e, idx) => {
        const cx = padX + idx * slotW + slotW / 2;
        const barH = Math.max(4, (e.count / maxVal) * chartH);
        const y = padTop + (chartH - barH);
        return { ...e, cx, y, barH };
    });
    const polylinePoints = points.map((p) => `${p.cx.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    return (_jsx("div", { style: { width: "100%" }, children: _jsxs("svg", { viewBox: `0 0 ${width} ${height}`, style: { height: 172, width: "100%", overflow: "visible" }, role: "img", "aria-label": "8-week completion trend chart", children: [[0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = padTop + chartH * (1 - frac);
                    return (_jsx("line", { x1: padX, x2: width - padX, y1: y, y2: y, stroke: TASKS_TOKENS.borderLight, strokeDasharray: "3 4", strokeWidth: 1 }, frac));
                }), points.map((p, idx) => (_jsxs("g", { children: [_jsx("rect", { x: p.cx - barW / 2, y: p.y, width: barW, height: p.barH, rx: 5, fill: p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.selected, stroke: p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.border, strokeWidth: 1, children: _jsx("title", { children: `${p.label}: ${p.count} finished` }) }), _jsx("text", { x: p.cx, y: p.y - 6, textAnchor: "middle", fontSize: 10.5, fontWeight: p.isLast ? 700 : 500, fill: p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.textMuted, children: p.count }), _jsx("text", { x: p.cx, y: height - 10, textAnchor: "middle", fontSize: 10.5, fontWeight: p.isLast ? 600 : 400, fill: p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.textFaint, children: p.label })] }, `${p.label}-${idx}`))), points.length > 1 ? (_jsx("polyline", { fill: "none", stroke: TASKS_TOKENS.info, strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", points: polylinePoints })) : null] }) }));
}
/** Weekly Report / Review page with 8-week throughput chart, goal rollups, and finished work list. */
export function WeeklyReportPage({ host: hostProp }) {
    const { state, actions } = useTasksDesktopHost(hostProp);
    const [tab, setTab] = useState("week");
    const report = state.report ?? null;
    const goals = useMemo(() => [...(state.goals ?? [])].sort((a, b) => a.rank - b.rank), [state.goals]);
    const finishedIssues = useMemo(() => (state.issues ?? []).filter((i) => i.status === "done").slice(0, 20), [state.issues]);
    const reportDone = report?.done ?? [];
    const ownerDoneCount = reportDone.filter((d) => d.owner === "owner").length;
    const assistantDoneCount = reportDone.filter((d) => d.owner !== "owner").length;
    const trendWeeks = report?.weeks ?? [0, 0, 0, 0, 0, 0, 0, finishedIssues.length];
    const weekDoneTotal = report ? reportDone.length : finishedIssues.length;
    const latestWeekStart = report?.weekStarts && report.weekStarts.length > 0 ? report.weekStarts[report.weekStarts.length - 1] : null;
    return (_jsxs("div", { "data-testid": "weekly-report-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: "Weekly Review", subtitle: "8-week throughput, goal rollups, and finished work", icon: "calendar", left: _jsx(DesktopSegmentedControl, { ariaLabel: "Review window", testId: "review-tab", value: tab, onChange: setTab, options: [
                        { value: "week", label: "This week" },
                        { value: "today", label: "Today" },
                    ] }), right: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "secondary", icon: "target", onClick: () => actions.navigate("tasks.goals"), children: "Goals" }), actions.openQuickNote ? (_jsx(DesktopButton, { variant: "primary", icon: "plus", onClick: () => actions.openQuickNote?.(), children: "Quick note" })) : null] }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsxs("div", { style: { margin: "0 auto", maxWidth: 960, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: SPACING.sm }, children: [_jsxs(DesktopCard, { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Finished this week" }), _jsx("div", { style: { fontSize: 26, fontWeight: 700, marginTop: 4 }, children: weekDoneTotal })] }), _jsxs(DesktopCard, { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Completed by you" }), _jsx("div", { style: { fontSize: 26, fontWeight: 700, marginTop: 4 }, children: ownerDoneCount })] }), _jsxs(DesktopCard, { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Completed by teammates" }), _jsx("div", { style: { fontSize: 26, fontWeight: 700, marginTop: 4 }, children: assistantDoneCount })] }), _jsxs(DesktopCard, { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Active goals" }), _jsx("div", { style: { fontSize: 26, fontWeight: 700, marginTop: 4 }, children: goals.length })] })] }), _jsxs(DesktopCard, { testId: "weekly-trend-card", children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: "8-week throughput" }), latestWeekStart ? (_jsxs("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: ["Week of ", formatShortDay(latestWeekStart)] })) : null] }), _jsx(WeeklyTrendChart, { weeks: trendWeeks, weekStarts: report?.weekStarts, since: report?.since })] }), _jsxs(DesktopCard, { testId: "weekly-goal-rollups", children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: "Goal rollups" }), _jsx(DesktopButton, { variant: "link", onClick: () => actions.navigate("tasks.goals"), children: "Open compass \u2192" })] }), goals.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "No goals tracked yet." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: goals.map((g) => {
                                        const weekDone = (g.week?.owner ?? 0) + (g.week?.assistant ?? 0);
                                        return (_jsxs("button", { type: "button", onClick: () => actions.navigate("tasks.goal-detail", { goalId: g.id }), style: {
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 12,
                                                padding: "8px 10px",
                                                borderRadius: RADII.md,
                                                border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                backgroundColor: TASKS_TOKENS.bg,
                                                textAlign: "left",
                                                cursor: "pointer",
                                            }, children: [_jsx(ProgressRing, { value: weekDone, max: Math.max(1, weekDone + 2), size: 34, strokeWidth: 4, color: goalColorVar(g.rank) }), _jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [_jsxs("div", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: ["#", g.rank, " ", g.title] }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: g.why })] }), _jsxs(DesktopBadge, { tone: weekDone > 0 ? "success" : "neutral", children: [weekDone, " finished"] })] }, g.id));
                                    }) }))] }), _jsxs(DesktopCard, { testId: "weekly-finished-work", children: [_jsxs("b", { style: { display: "block", marginBottom: 10, fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: [tab === "today" ? "Finished recently" : "Finished work", " (", finishedIssues.length, ")"] }), finishedIssues.length === 0 ? (_jsx(DesktopEmptyState, { icon: "check-circle", title: "Nothing finished yet", description: "Completed tasks and issues will appear here." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: finishedIssues.map((iss) => (_jsxs("button", { type: "button", onClick: () => actions.navigate("tasks.detail", { taskId: iss.id }), style: {
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            gap: 10,
                                            padding: "8px 10px",
                                            borderRadius: RADII.sm,
                                            border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                            backgroundColor: TASKS_TOKENS.bg,
                                            textAlign: "left",
                                            cursor: "pointer",
                                        }, children: [_jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 8 }, children: [_jsx("span", { style: { fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: iss.key }), _jsx("span", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: iss.title })] }), _jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: iss.agent || (iss.owner === "owner" ? "You" : "Teammate") })] }, iss.id))) }))] })] }) })] }));
}
