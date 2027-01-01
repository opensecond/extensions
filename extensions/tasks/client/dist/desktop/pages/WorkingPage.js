import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { AvatarBadge, TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader, DesktopProgressBar, DesktopSegmentedControl, } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, TASKS_TOKENS, formatRelativeTime } from "../theme.js";
/** Live execution / Working page: active agent work, running tasks with live progress, device sessions, and background jobs. */
export function WorkingPage({ initialTab = "running", embedded = false, host: hostProp }) {
    const { ui, state, actions, isPreview, customRenderers } = useTasksDesktopHost(hostProp);
    const [activeTab, setActiveTab] = useState(initialTab);
    const [jobsPage, setJobsPage] = useState(null);
    const [query, setQuery] = useState("");
    const [actingId, setActingId] = useState(null);
    const loadJobs = useCallback(async (fresh = false) => {
        if (isPreview || !actions.listJobs)
            return;
        try {
            const res = await actions.listJobs({ fresh });
            setJobsPage(res);
        }
        catch {
            // Keep last snapshot.
        }
    }, [actions, isPreview]);
    useEffect(() => {
        loadJobs().catch(() => undefined);
    }, [loadJobs]);
    const activeIssues = useMemo(() => (state.issues ?? []).filter((i) => i.status === "working" || i.live?.state === "running"), [state.issues]);
    const activeWorkers = useMemo(() => (state.working ?? []).filter((w) => w.state === "working" || w.state === "running"), [state.working]);
    const sessions = useMemo(() => state.sessions ?? [], [state.sessions]);
    const q = query.trim().toLowerCase();
    const filteredJobs = useMemo(() => {
        const list = jobsPage?.jobs ?? [];
        return list.filter((j) => {
            const isService = j.kind === "service" || j.kind === "server";
            if (activeTab === "services" && !isService)
                return false;
            if (activeTab === "running" && isService && j.state !== "failed")
                return false;
            if (!q)
                return true;
            return `${j.title ?? ""} ${j.name ?? ""} ${j.command ?? ""} ${j.place}`.toLowerCase().includes(q);
        });
    }, [activeTab, jobsPage?.jobs, q]);
    const filteredSessions = useMemo(() => sessions.filter((s) => (!q ? true : `${s.title} ${s.place} ${s.machine} ${s.project} ${s.doing ?? ""}`.toLowerCase().includes(q))), [q, sessions]);
    const handleJobAction = async (job, action) => {
        setActingId(job.id);
        try {
            if (action === "stop")
                await actions.stopJob?.(job.id);
            else
                await actions.clearJob?.(job.id);
            await loadJobs(true);
            ui.notify({ title: action === "stop" ? `Stopped ${job.name ?? job.id}` : `Cleared ${job.name ?? job.id}`, tone: "neutral" });
        }
        catch (err) {
            ui.notify({ title: `Could not ${action} job`, body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setActingId(null);
        }
    };
    return (_jsxs("div", { "data-testid": "working-page", style: embedded ? { display: "flex", flexDirection: "column", gap: SPACING.md } : DESKTOP_PAGE_STYLE, children: [!embedded ? (_jsx(DesktopPageHeader, { title: "Working", subtitle: "Live teammate runs, device sessions, and background services", icon: "terminal", right: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "secondary", icon: "refresh", onClick: () => {
                                loadJobs(true).catch(() => undefined);
                            }, children: "Refresh" }), _jsx(DesktopButton, { variant: "primary", icon: "play", onClick: () => actions.openTaskLauncher?.({ mode: "run" }), children: "Run on device" })] }) })) : null, _jsx("div", { style: {
                    flex: 1,
                    minHeight: 0,
                    overflowY: embedded ? undefined : "auto",
                    padding: embedded ? 0 : `${SPACING.md}px ${SPACING.lg}px`,
                }, children: _jsxs("div", { style: { margin: "0 auto", maxWidth: 1000, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }, children: [_jsx(DesktopSegmentedControl, { ariaLabel: "Working tab", testId: "working-tabs", value: activeTab, onChange: setActiveTab, options: [
                                        { value: "running", label: `Running (${activeIssues.length + activeWorkers.length})` },
                                        { value: "sessions", label: `Sessions (${sessions.length})` },
                                        { value: "services", label: "Services" },
                                        { value: "scheduled", label: "Scheduled" },
                                    ] }), _jsx("input", { type: "search", value: query, onChange: (e) => setQuery(e.target.value), placeholder: "Filter activity\u2026", "aria-label": "Filter working activity", style: { ...DESKTOP_INPUT_STYLE, width: 220, height: 30 } })] }), activeTab === "running" ? (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [activeIssues.map((iss) => {
                                    const progress = iss.total && iss.total > 0 && iss.progress != null
                                        ? Math.round((iss.progress / iss.total) * 100)
                                        : iss.plan && iss.plan.total > 0
                                            ? Math.round((iss.plan.done / iss.plan.total) * 100)
                                            : null;
                                    return (_jsxs(DesktopCard, { testId: `working-issue-${iss.id}`, style: { display: "flex", flexDirection: "column", gap: 8 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10, minWidth: 0 }, children: [_jsx(AvatarBadge, { name: iss.agent || "Teammate", seed: iss.assigneeAgentId ?? iss.agent ?? "main", size: 28 }), _jsxs("div", { style: { minWidth: 0 }, children: [_jsx("div", { style: { fontWeight: 700, color: TASKS_TOKENS.text }, children: iss.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: iss.live?.doing ?? iss.plan?.current?.title ?? iss.live?.statusSummary ?? "In progress" })] })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx(DesktopBadge, { tone: "info", dot: true, children: "Running" }), _jsx(DesktopButton, { variant: "secondary", onClick: () => actions.navigate("tasks.detail", { taskId: iss.id }), children: "Open" })] })] }), progress !== null ? _jsx(DesktopProgressBar, { value: progress, tone: "accent" }) : null] }, `issue-${iss.id}`));
                                }), filteredJobs.map((job) => (_jsxs(DesktopCard, { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("div", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: job.title || job.name || job.id }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: [job.place, job.kind, job.state].filter(Boolean).join(" · ") })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 6 }, children: [_jsx(DesktopBadge, { tone: job.state === "failed" ? "danger" : job.state === "running" ? "info" : "neutral", children: job.state }), job.stop && actions.stopJob ? (_jsx(DesktopButton, { variant: "danger", disabled: actingId === job.id, onClick: () => {
                                                        handleJobAction(job, "stop").catch(() => undefined);
                                                    }, children: "Stop" })) : null] })] }, job.id))), activeIssues.length === 0 && filteredJobs.length === 0 ? (_jsx(DesktopEmptyState, { icon: "sparkles", title: "Nothing running right now", description: "Active teammate tasks and live background jobs appear here with real-time progress." })) : null] })) : activeTab === "sessions" ? (filteredSessions.length === 0 ? (_jsx(DesktopEmptyState, { icon: "terminal", title: "No device sessions", description: "Start a device run from any task to inspect live terminal/runner sessions here." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: filteredSessions.map((sess) => (_jsxs(DesktopCard, { testId: `working-session-${sess.id}`, style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx(TasksDesktopIcon, { name: "terminal", size: 15, color: TASKS_TOKENS.textMuted }), _jsx("b", { style: { color: TASKS_TOKENS.text }, children: sess.title || sess.id }), _jsx(DesktopBadge, { tone: sess.status === "running" ? "info" : sess.status === "failed" ? "danger" : "neutral", children: sess.status })] }), _jsx("div", { style: { marginTop: 3, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: [sess.machine, sess.place, sess.doing ?? sess.statusLine].filter(Boolean).join(" · ") })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: formatRelativeTime(sess.updatedAt) }), _jsx(DesktopButton, { variant: "secondary", onClick: () => actions.navigate("tasks.session", { sessionId: sess.id }), children: "Inspect" })] })] }, sess.id))) }))) : activeTab === "services" ? (filteredJobs.length === 0 ? (_jsx(DesktopEmptyState, { icon: "sliders", title: "No background services", description: "Long-running services and servers appear here." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: filteredJobs.map((job) => (_jsxs("div", { style: {
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    padding: "10px 12px",
                                    borderRadius: RADII.md,
                                    border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                    backgroundColor: TASKS_TOKENS.cardBg,
                                }, children: [_jsxs("div", { children: [_jsx("b", { style: { color: TASKS_TOKENS.text }, children: job.title || job.name || job.id }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: job.place })] }), _jsx(DesktopBadge, { tone: job.state === "running" ? "success" : "neutral", children: job.state })] }, job.id))) }))) : customRenderers?.renderScheduledTab ? (customRenderers.renderScheduledTab()) : (_jsx(DesktopEmptyState, { icon: "calendar", title: "Scheduled routines", description: "Scheduled jobs and recurring routines are managed by the host schedule view." }))] }) })] }));
}
