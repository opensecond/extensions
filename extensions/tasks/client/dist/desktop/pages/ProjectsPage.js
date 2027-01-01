import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopModal, DesktopPageHeader, DesktopSegmentedControl, ProgressRing, } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, formatShortDay } from "../theme.js";
const PRIORITY_META = {
    1: { label: "Urgent", tone: "danger" },
    2: { label: "High", tone: "warn" },
    3: { label: "Medium", tone: "info" },
    4: { label: "Low", tone: "neutral" },
    0: { label: "None", tone: "neutral" },
};
const HEALTH_META = {
    on_track: { label: "On track", tone: "success" },
    at_risk: { label: "At risk", tone: "warn" },
    late: { label: "Late", tone: "danger" },
};
function openFindingsForProject(areas, projectId) {
    return areas
        .filter((a) => a.pid === projectId)
        .reduce((sum, a) => sum + (a.findings?.notLanded ?? 0) + (a.findings?.partly ?? 0) + (a.findings?.unchecked ?? 0), 0);
}
/** Projects directory with Active/Paused/Archived filters, health, deadlines, areas preview, and pause/resume/archive controls. */
export function ProjectsPage({ host: hostProp, onSelectProject }) {
    const { ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [layout, setLayout] = useState("grid");
    const [statusFilter, setStatusFilter] = useState("active");
    const [query, setQuery] = useState("");
    const [createOpen, setCreateOpen] = useState(false);
    const [newName, setNewName] = useState("");
    const [newKind, setNewKind] = useState("deliverable");
    const [newPriority, setNewPriority] = useState("2");
    const [newDeadline, setNewDeadline] = useState("");
    const [newHard, setNewHard] = useState(false);
    const [newAreaName, setNewAreaName] = useState("");
    const projects = useMemo(() => state.projects ?? [], [state.projects]);
    const areas = useMemo(() => state.areas ?? [], [state.areas]);
    const goals = useMemo(() => state.goals ?? [], [state.goals]);
    const filteredProjects = useMemo(() => {
        const q = query.trim().toLowerCase();
        return projects
            .filter((p) => (statusFilter === "all" ? true : p.status === statusFilter))
            .filter((p) => !q || p.name.toLowerCase().includes(q))
            .sort((a, b) => (a.priority || 99) - (b.priority || 99) || a.id - b.id);
    }, [projects, query, statusFilter]);
    const openProject = (projectId) => {
        if (onSelectProject)
            onSelectProject(projectId);
        else
            actions.navigate("tasks.project-detail", { projectId });
    };
    const applyProjectChange = async (change, toastTitle) => {
        if (isPreview || !actions.applySettings) {
            actions.patchLocalState?.((prev) => ({
                projects: (prev.projects ?? []).map((p) => p.id === change.id
                    ? {
                        ...p,
                        ...(change.status !== undefined ? { status: change.status } : {}),
                        ...(change.pausedUntil !== undefined ? { pausedUntil: change.pausedUntil } : {}),
                        ...(change.priority !== undefined ? { priority: change.priority ?? p.priority } : {}),
                        ...(change.deadline !== undefined ? { deadline: change.deadline } : {}),
                    }
                    : p),
            }));
            ui.notify({ title: toastTitle, tone: "success" });
            return;
        }
        try {
            await actions.applySettings({ projectSet: change });
            await actions.refreshState?.();
            ui.notify({ title: toastTitle, tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not update project", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
    };
    const handleCreateProject = async () => {
        const cleanName = newName.trim();
        if (!cleanName)
            return;
        const priorityNum = Number.parseInt(newPriority, 10) || 2;
        if (isPreview || !actions.sendMessage) {
            const nextId = Math.max(20, ...projects.map((p) => p.id)) + 1;
            const created = {
                id: nextId,
                name: cleanName,
                goal: goals[0]?.id ?? null,
                priority: priorityNum,
                kind: newKind,
                deadline: newKind === "deliverable" && newDeadline ? newDeadline : null,
                hard: newKind === "deliverable" && newDeadline ? newHard : false,
                status: "active",
                open: 0,
                doneWeek: 0,
                health: "on_track",
                hoursLeft: 4,
            };
            const nextArea = newAreaName.trim()
                ? {
                    id: Date.now(),
                    pid: nextId,
                    name: newAreaName.trim(),
                    status: "active",
                    state: "not_started",
                    counts: { done: 0, working: 0, needsYou: 0, notStarted: 0, total: 0 },
                    questions: [],
                    findings: { total: 0, landed: 0, partly: 0, notLanded: 0, superseded: 0, unchecked: 0, open: 0, unlanded: [] },
                    tree: [],
                }
                : null;
            actions.patchLocalState?.((prev) => ({
                projects: [...(prev.projects ?? []), created],
                ...(nextArea ? { areas: [...(prev.areas ?? []), nextArea] } : {}),
            }));
            ui.notify({ title: `Created project "${cleanName}"`, tone: "success" });
        }
        else {
            const deadlineClause = newKind === "deliverable" && newDeadline ? ` with ${newHard ? "hard" : "soft"} deadline ${newDeadline}` : "";
            const areaClause = newAreaName.trim() ? ` and initial area "${newAreaName.trim()}"` : "";
            await actions.sendMessage(1, `Create a ${newKind} project named "${cleanName}" (priority ${priorityNum})${deadlineClause}${areaClause}.`);
            await actions.refreshState?.();
            ui.notify({ title: "Sent project creation to assistant", tone: "success" });
        }
        setCreateOpen(false);
        setNewName("");
        setNewAreaName("");
        setNewDeadline("");
        setNewHard(false);
    };
    return (_jsxs("div", { "data-testid": "projects-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: "Projects", subtitle: "Track project health, priorities, deadlines, areas, and active milestones", icon: "folder", right: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "secondary", icon: "target", testId: "projects-goals", onClick: () => actions.navigate("tasks.goals"), children: "Goals" }), _jsx(DesktopButton, { variant: "primary", icon: "plus", testId: "projects-create-btn", onClick: () => setCreateOpen(true), children: "New Project" })] }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsxs("div", { style: { margin: "0 auto", maxWidth: 1040, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }, children: [_jsx(DesktopSegmentedControl, { ariaLabel: "Filter project status", testId: "projects-status-filter", value: statusFilter, onChange: setStatusFilter, options: [
                                                { value: "active", label: `Active (${projects.filter((p) => p.status === "active").length})` },
                                                { value: "paused", label: `Paused (${projects.filter((p) => p.status === "paused").length})` },
                                                { value: "archived", label: `Archived (${projects.filter((p) => p.status === "archived").length})` },
                                                { value: "all", label: "All" },
                                            ] }), _jsx("input", { type: "search", value: query, onChange: (e) => setQuery(e.target.value), placeholder: "Filter projects\u2026", "aria-label": "Filter projects", style: { ...DESKTOP_INPUT_STYLE, width: 210, height: 30 } })] }), _jsx(DesktopSegmentedControl, { ariaLabel: "Project layout", value: layout, onChange: setLayout, options: [
                                        { value: "grid", label: "Grid" },
                                        { value: "list", label: "List" },
                                    ] })] }), filteredProjects.length === 0 ? (_jsx(DesktopEmptyState, { icon: "folder", title: query.trim() ? "No matching projects" : `No ${statusFilter === "all" ? "" : `${statusFilter} `}projects`, description: "Create a project to group areas, milestones, linked rooms, and tasks.", action: _jsx(DesktopButton, { variant: "primary", icon: "plus", onClick: () => setCreateOpen(true), children: "New Project" }) })) : (_jsx("div", { style: {
                                display: "grid",
                                gridTemplateColumns: layout === "grid" ? "repeat(auto-fill, minmax(300px, 1fr))" : "1fr",
                                gap: SPACING.md,
                            }, children: filteredProjects.map((project) => {
                                const projAreas = areas.filter((a) => a.pid === project.id && a.status === "active");
                                const findings = openFindingsForProject(areas, project.id);
                                const done = projAreas.reduce((s, a) => s + (a.counts?.done ?? 0), 0) + project.doneWeek;
                                const open = project.open +
                                    projAreas.reduce((s, a) => s + (a.counts?.working ?? 0) + (a.counts?.needsYou ?? 0) + (a.counts?.notStarted ?? 0), 0);
                                const total = Math.max(1, done + open);
                                const priority = PRIORITY_META[project.priority] ?? PRIORITY_META[0];
                                const health = project.health && project.health in HEALTH_META ? HEALTH_META[project.health] : null;
                                return (_jsxs(DesktopCard, { testId: `project-card-${project.id}`, style: { display: "flex", flexDirection: "column", gap: 12 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }, children: [_jsxs("button", { type: "button", onClick: () => openProject(project.id), style: {
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: 12,
                                                        minWidth: 0,
                                                        flex: 1,
                                                        border: "none",
                                                        background: "transparent",
                                                        padding: 0,
                                                        textAlign: "left",
                                                        cursor: "pointer",
                                                    }, children: [_jsx(ProgressRing, { value: done, max: total, size: 40, strokeWidth: 4, label: `${project.name} progress` }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { style: { fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }, children: project.name }), _jsxs("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: [open, " open \u00B7 ", done, " done \u00B7 ", projAreas.length, " ", projAreas.length === 1 ? "area" : "areas"] })] })] }), health ? (_jsx(DesktopBadge, { tone: health.tone, dot: true, children: health.label })) : null] }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: [_jsx(DesktopBadge, { tone: priority.tone, children: priority.label }), _jsx(DesktopBadge, { tone: "neutral", children: project.kind }), project.deadline ? (_jsxs(DesktopBadge, { tone: project.hard ? "warn" : "neutral", children: [project.hard ? "Hard " : "", formatShortDay(project.deadline)] })) : null, findings > 0 ? _jsxs(DesktopBadge, { tone: "warn", children: [findings, " findings"] }) : null] }), projAreas.length > 0 ? (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: projAreas.slice(0, 4).map((a) => (_jsx("span", { style: {
                                                    padding: "2px 8px",
                                                    borderRadius: RADII.sm,
                                                    backgroundColor: TASKS_TOKENS.bgSecondary,
                                                    fontSize: TYPOGRAPHY.micro.fontSize,
                                                    color: TASKS_TOKENS.textMuted,
                                                }, children: a.name }, a.id))) })) : null, _jsxs("div", { style: {
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                paddingTop: 10,
                                            }, children: [_jsx(DesktopButton, { variant: "link", onClick: () => openProject(project.id), children: "Open project \u2192" }), _jsxs("div", { style: { display: "flex", gap: 6 }, children: [project.status === "active" ? (_jsx(DesktopButton, { variant: "ghost", icon: "pause", onClick: () => {
                                                                applyProjectChange({ id: project.id, status: "paused" }, `Paused "${project.name}"`).catch(() => undefined);
                                                            }, children: "Pause" })) : (_jsx(DesktopButton, { variant: "ghost", icon: "play", onClick: () => {
                                                                applyProjectChange({ id: project.id, status: "active", pausedUntil: null }, `Resumed "${project.name}"`).catch(() => undefined);
                                                            }, children: "Resume" })), project.status !== "archived" ? (_jsx(DesktopButton, { variant: "ghost", icon: "archive", onClick: () => {
                                                                applyProjectChange({ id: project.id, status: "archived" }, `Archived "${project.name}"`).catch(() => undefined);
                                                            }, children: "Archive" })) : null] })] })] }, project.id));
                            }) }))] }) }), _jsx(DesktopModal, { open: createOpen, onClose: () => setCreateOpen(false), testId: "create-project-modal", title: _jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 8 }, children: [_jsx(TasksDesktopIcon, { name: "folder", size: 16 }), _jsx("span", { children: "New project" })] }), footer: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setCreateOpen(false), children: "Cancel" }), _jsx(DesktopButton, { variant: "primary", disabled: !newName.trim(), onClick: () => {
                                handleCreateProject().catch(() => undefined);
                            }, children: "Create project" })] }), children: _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [_jsx("input", { type: "text", value: newName, onChange: (e) => setNewName(e.target.value), placeholder: "Project name", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [_jsxs("select", { value: newKind, onChange: (e) => setNewKind(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "deliverable", children: "Deliverable" }), _jsx("option", { value: "ongoing", children: "Ongoing" })] }), _jsxs("select", { value: newPriority, onChange: (e) => setNewPriority(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "1", children: "Urgent" }), _jsx("option", { value: "2", children: "High" }), _jsx("option", { value: "3", children: "Medium" }), _jsx("option", { value: "4", children: "Low" })] })] }), newKind === "deliverable" ? (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [_jsx("input", { type: "date", value: newDeadline, onChange: (e) => setNewDeadline(e.target.value), style: { ...DESKTOP_SELECT_STYLE, flex: 1 } }), _jsxs("label", { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("input", { type: "checkbox", checked: newHard, onChange: (e) => setNewHard(e.target.checked) }), "Hard deadline"] })] })) : null, _jsx("input", { type: "text", value: newAreaName, onChange: (e) => setNewAreaName(e.target.value), placeholder: "Initial area name (optional)", style: DESKTOP_INPUT_STYLE })] }) })] }));
}
