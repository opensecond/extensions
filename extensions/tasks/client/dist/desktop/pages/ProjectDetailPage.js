import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { formatTaskStatusLabel, getTaskStatusTone } from "../../model.js";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopModal, DesktopPageHeader, DesktopProgressBar, DesktopSegmentedControl, } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, formatShortDay } from "../theme.js";
const BOARD_STAGES = [
    { key: "needs_you", label: "Needs you" },
    { key: "not_started", label: "Not started" },
    { key: "working", label: "Working" },
    { key: "scheduled", label: "Scheduled" },
    { key: "done", label: "Done" },
];
function flattenNodes(nodes, depth = 0) {
    const out = [];
    for (const node of nodes) {
        out.push({ node, depth });
        if (node.kids && node.kids.length > 0) {
            out.push(...flattenNodes(node.kids, depth + 1));
        }
    }
    return out;
}
/** Project detail page with areas tree, linked rooms, milestones, active tasks, and pause/resume/archive controls. */
export function ProjectDetailPage({ projectId, host: hostProp, onBack }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [layout, setLayout] = useState("list");
    const [doneIssues, setDoneIssues] = useState([]);
    const [addAreaOpen, setAddAreaOpen] = useState(false);
    const [newAreaName, setNewAreaName] = useState("");
    const [newAreaAbout, setNewAreaAbout] = useState("");
    const [collapsedAreas, setCollapsedAreas] = useState(() => new Set());
    useEffect(() => {
        if (isPreview || !api)
            return;
        api.tasks
            .list({ project: projectId, closed: true, limit: 200 })
            .then(setDoneIssues)
            .catch(() => undefined);
    }, [api, isPreview, projectId]);
    const project = useMemo(() => (state.projects ?? []).find((p) => p.id === projectId) ?? null, [projectId, state.projects]);
    const allAreas = useMemo(() => (state.areas ?? []).filter((a) => a.pid === projectId), [projectId, state.areas]);
    const activeAreas = useMemo(() => allAreas.filter((a) => a.status === "active"), [allAreas]);
    const goal = useMemo(() => (state.goals ?? []).find((g) => g.id === project?.goal) ?? null, [project?.goal, state.goals]);
    const linkedRooms = useMemo(() => (state.rooms ?? []).filter((r) => r.project === projectId), [projectId, state.rooms]);
    const projectNeeds = useMemo(() => (state.working ?? []).filter((w) => w.pid === projectId && (w.state === "waiting" || w.state === "needs_you")), [projectId, state.working]);
    const projectTasks = useMemo(() => {
        const merged = new Map();
        for (const i of [...(state.issues ?? []), ...doneIssues]) {
            if (i.pid === projectId && !i.parent && i.kind !== "finding") {
                merged.set(i.id, i);
            }
        }
        return [...merged.values()];
    }, [doneIssues, projectId, state.issues]);
    if (!project) {
        return (_jsxs("div", { "data-testid": "project-detail-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: "Project", left: _jsx(DesktopButton, { variant: "ghost", icon: "arrow-left", onClick: () => (onBack ? onBack() : actions.navigate("tasks.projects")), children: "Projects" }) }), _jsx("div", { style: { padding: SPACING.xl }, children: _jsx(DesktopEmptyState, { icon: "folder", title: "Project not found", description: "This project is no longer present in workspace state.", action: _jsx(DesktopButton, { variant: "secondary", onClick: () => (onBack ? onBack() : actions.navigate("tasks.projects")), children: "Back to Projects" }) }) })] }));
    }
    const doneCount = activeAreas.reduce((sum, a) => sum + (a.counts?.done ?? 0), 0) + project.doneWeek;
    const openCount = project.open +
        activeAreas.reduce((sum, a) => sum + (a.counts?.working ?? 0) + (a.counts?.needsYou ?? 0) + (a.counts?.notStarted ?? 0), 0);
    const totalCount = doneCount + openCount;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    const updateProject = async (patch, label) => {
        if (isPreview || !actions.applySettings) {
            actions.patchLocalState?.((prev) => ({
                projects: (prev.projects ?? []).map((p) => p.id === patch.id
                    ? {
                        ...p,
                        ...(patch.priority !== undefined ? { priority: patch.priority ?? p.priority } : {}),
                        ...(patch.deadline !== undefined ? { deadline: patch.deadline } : {}),
                        ...(patch.status !== undefined ? { status: patch.status } : {}),
                        ...(patch.pausedUntil !== undefined ? { pausedUntil: patch.pausedUntil } : {}),
                    }
                    : p),
            }));
            ui.notify({ title: label, tone: "success" });
            return;
        }
        try {
            await actions.applySettings({ projectSet: patch });
            await actions.refreshState?.();
            ui.notify({ title: label, tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not update project", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
    };
    const handleAddArea = async () => {
        const name = newAreaName.trim();
        if (!name)
            return;
        if (isPreview || !actions.sendMessage) {
            const created = {
                id: Date.now(),
                pid: projectId,
                name,
                about: newAreaAbout.trim() || undefined,
                status: "active",
                state: "not_started",
                counts: { done: 0, working: 0, needsYou: 0, notStarted: 0, total: 0 },
                questions: [],
                findings: { total: 0, landed: 0, partly: 0, notLanded: 0, superseded: 0, unchecked: 0, open: 0, unlanded: [] },
                tree: [],
            };
            actions.patchLocalState?.((prev) => ({ areas: [...(prev.areas ?? []), created] }));
            ui.notify({ title: `Added area "${name}"`, tone: "success" });
        }
        else {
            await actions.sendMessage(linkedRooms[0]?.id ?? 1, `Add a new area named "${name}" to project "${project.name}"${newAreaAbout.trim() ? ` (${newAreaAbout.trim()})` : ""}.`);
            await actions.refreshState?.();
            ui.notify({ title: "Sent area creation to assistant", tone: "success" });
        }
        setAddAreaOpen(false);
        setNewAreaName("");
        setNewAreaAbout("");
    };
    return (_jsxs("div", { "data-testid": "project-detail-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: project.name, subtitle: `${openCount} open · ${doneCount} done · ${pct}% complete`, left: _jsx(DesktopButton, { variant: "ghost", icon: "arrow-left", onClick: () => (onBack ? onBack() : actions.navigate("tasks.projects")), children: "Projects" }), right: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "secondary", icon: "plus", onClick: () => setAddAreaOpen(true), children: "Add area" }), project.status === "active" ? (_jsx(DesktopButton, { variant: "secondary", icon: "pause", onClick: () => {
                                updateProject({ id: project.id, status: "paused" }, "Project paused").catch(() => undefined);
                            }, children: "Pause" })) : (_jsx(DesktopButton, { variant: "primary", icon: "play", onClick: () => {
                                updateProject({ id: project.id, status: "active", pausedUntil: null }, "Project resumed").catch(() => undefined);
                            }, children: "Resume" })), project.status !== "archived" ? (_jsx(DesktopButton, { variant: "ghost", icon: "archive", onClick: () => {
                                updateProject({ id: project.id, status: "archived" }, "Project archived").catch(() => undefined);
                            }, children: "Archive" })) : null] }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsxs("div", { style: { margin: "0 auto", maxWidth: 1080, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs(DesktopCard, { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }, children: [_jsx(DesktopBadge, { tone: project.status === "active" ? "success" : project.status === "paused" ? "warn" : "neutral", children: project.status }), project.health ? (_jsx(DesktopBadge, { tone: project.health === "late" ? "danger" : project.health === "at_risk" ? "warn" : "success", dot: true, children: project.health === "late" ? "Late" : project.health === "at_risk" ? "At risk" : "On track" })) : null, _jsx("div", { style: { width: 160 }, children: _jsx(DesktopProgressBar, { value: pct, tone: project.health === "late" ? "danger" : "success" }) }), goal ? (_jsx(DesktopButton, { variant: "ghost", icon: "target", onClick: () => actions.navigate("tasks.goal-detail", { goalId: goal.id }), children: goal.title })) : null, linkedRooms.map((r) => (_jsx(DesktopButton, { variant: "ghost", icon: "hash", onClick: () => actions.openRoom(r.id), children: r.name }, r.id)))] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsxs("select", { "aria-label": "Project priority", value: String(project.priority), onChange: (e) => {
                                                updateProject({ id: project.id, priority: Number.parseInt(e.target.value, 10) }, "Updated priority").catch(() => undefined);
                                            }, style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "1", children: "Urgent" }), _jsx("option", { value: "2", children: "High" }), _jsx("option", { value: "3", children: "Medium" }), _jsx("option", { value: "4", children: "Low" }), _jsx("option", { value: "0", children: "None" })] }), project.deadline ? (_jsxs(DesktopBadge, { tone: project.hard ? "warn" : "neutral", children: ["Due ", formatShortDay(project.deadline)] })) : null, _jsx(DesktopSegmentedControl, { ariaLabel: "Areas view", value: layout, onChange: setLayout, options: [
                                                { value: "list", label: "Tree" },
                                                { value: "board", label: "Stages" },
                                            ] })] })] }), projectNeeds.length > 0 ? (_jsxs(DesktopCard, { style: {
                                borderColor: TASKS_TOKENS.warn,
                                backgroundColor: TASKS_TOKENS.sunSoft,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                            }, children: [_jsxs("div", { children: [_jsxs("b", { style: { color: TASKS_TOKENS.sunText }, children: [projectNeeds.length, " waiting on you in this project"] }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: projectNeeds[0]?.title })] }), _jsx(DesktopButton, { variant: "sun", onClick: () => actions.navigate("tasks.needs-you"), children: "Review needs" })] })) : null, layout === "list" ? (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [_jsxs("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: ["Areas (", activeAreas.length, ")"] }), activeAreas.length === 0 ? (_jsx(DesktopEmptyState, { icon: "folder", title: "No areas yet", description: "Split a project into areas to track milestones and verification findings.", action: _jsx(DesktopButton, { variant: "secondary", icon: "plus", onClick: () => setAddAreaOpen(true), children: "Add area" }) })) : (activeAreas.map((area) => {
                                    const collapsed = collapsedAreas.has(area.id);
                                    const flatNodes = flattenNodes(area.tree ?? []);
                                    const openFindings = (area.findings?.notLanded ?? 0) + (area.findings?.partly ?? 0) + (area.findings?.unchecked ?? 0);
                                    return (_jsxs(DesktopCard, { testId: `project-area-${area.id}`, children: [_jsxs("button", { type: "button", onClick: () => setCollapsedAreas((prev) => {
                                                    const next = new Set(prev);
                                                    if (next.has(area.id))
                                                        next.delete(area.id);
                                                    else
                                                        next.add(area.id);
                                                    return next;
                                                }), style: {
                                                    display: "flex",
                                                    width: "100%",
                                                    alignItems: "center",
                                                    justifyContent: "space-between",
                                                    border: "none",
                                                    background: "transparent",
                                                    padding: 0,
                                                    cursor: "pointer",
                                                    textAlign: "left",
                                                }, children: [_jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 8 }, children: [_jsx(TasksDesktopIcon, { name: collapsed ? "chevron-right" : "chevron-down", size: 15, color: TASKS_TOKENS.textMuted }), _jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }, children: area.name }), area.about ? (_jsxs("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: ["\u2014 ", area.about] })) : null] }), _jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 }, children: [openFindings > 0 ? _jsxs(DesktopBadge, { tone: "warn", children: [openFindings, " findings"] }) : null, _jsxs(DesktopBadge, { tone: "neutral", children: [area.counts?.done ?? 0, "/", area.counts?.total ?? flatNodes.length] })] })] }), !collapsed && flatNodes.length > 0 ? (_jsx("div", { style: { marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }, children: flatNodes.map(({ node, depth }) => (_jsxs("button", { type: "button", onClick: () => actions.navigate("tasks.detail", { taskId: node.id }), style: {
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "space-between",
                                                        gap: 8,
                                                        padding: "6px 10px",
                                                        marginLeft: depth * 18,
                                                        borderRadius: RADII.sm,
                                                        border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                        backgroundColor: TASKS_TOKENS.bgSecondary,
                                                        textAlign: "left",
                                                        cursor: "pointer",
                                                    }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 500, color: TASKS_TOKENS.text }, children: node.title }), _jsx(DesktopBadge, { tone: node.state === "done" ? "success" : node.state === "needs_you" ? "warn" : "neutral", children: node.state.replace("_", " ") })] }, node.id))) })) : null] }, area.id));
                                }))] })) : (_jsx("div", { style: { display: "grid", gridTemplateColumns: "repeat(5, minmax(180px, 1fr))", gap: 10 }, children: BOARD_STAGES.map((stage) => {
                                const nodes = activeAreas
                                    .flatMap((a) => flattenNodes(a.tree ?? []).map((x) => x.node))
                                    .filter((n) => n.state === stage.key);
                                return (_jsxs(DesktopCard, { style: { backgroundColor: TASKS_TOKENS.bgSecondary, padding: 10 }, children: [_jsxs("div", { style: {
                                                display: "flex",
                                                justifyContent: "space-between",
                                                fontSize: TYPOGRAPHY.caption.fontSize,
                                                fontWeight: 700,
                                                marginBottom: 8,
                                            }, children: [_jsx("span", { children: stage.label }), _jsx("span", { style: { color: TASKS_TOKENS.textFaint }, children: nodes.length })] }), _jsx("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: nodes.map((n) => (_jsx("button", { type: "button", onClick: () => actions.navigate("tasks.detail", { taskId: n.id }), style: {
                                                    padding: 8,
                                                    borderRadius: RADII.sm,
                                                    border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                    backgroundColor: TASKS_TOKENS.cardBg,
                                                    textAlign: "left",
                                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                                    color: TASKS_TOKENS.text,
                                                    cursor: "pointer",
                                                }, children: n.title }, n.id))) })] }, stage.key));
                            }) })), _jsxs(DesktopCard, { children: [_jsx("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }, children: _jsxs("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: ["Project tasks (", projectTasks.length, ")"] }) }), projectTasks.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "No standalone tasks linked directly to this project." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: projectTasks.map((task) => (_jsxs("button", { type: "button", onClick: () => actions.navigate("tasks.detail", { taskId: task.id }), style: {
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
                                        }, children: [_jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }, children: [_jsx("span", { style: { fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: task.key }), _jsx("span", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: task.title })] }), _jsx(DesktopBadge, { tone: getTaskStatusTone(task.status), children: formatTaskStatusLabel(task.status) })] }, task.id))) }))] })] }) }), _jsx(DesktopModal, { open: addAreaOpen, onClose: () => setAddAreaOpen(false), title: "Add area", footer: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setAddAreaOpen(false), children: "Cancel" }), _jsx(DesktopButton, { variant: "primary", disabled: !newAreaName.trim(), onClick: () => {
                                handleAddArea().catch(() => undefined);
                            }, children: "Add area" })] }), children: _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [_jsx("input", { type: "text", value: newAreaName, onChange: (e) => setNewAreaName(e.target.value), placeholder: "Area name", style: DESKTOP_INPUT_STYLE }), _jsx("input", { type: "text", value: newAreaAbout, onChange: (e) => setNewAreaAbout(e.target.value), placeholder: "Short description (optional)", style: DESKTOP_INPUT_STYLE })] }) })] }));
}
