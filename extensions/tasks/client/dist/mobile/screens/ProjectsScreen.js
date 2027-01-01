import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { formatTaskStatusLabel } from "../../model.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, useTasksMobileHost } from "../host.js";
import { threadRoomOf } from "../liveWork/agentWork.js";
/** Mobile Projects list screen showing active and paused projects with open task counts and weekly velocity. */
export function ProjectsScreen({ host: hostOverride }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, gone } = host;
    const [filter, setFilter] = useState("active");
    const projects = useMemo(() => {
        const list = state?.projects ?? [];
        return filter === "active" ? list.filter((p) => p.status === "active") : [...list];
    }, [state?.projects, filter]);
    const openCountByProject = useMemo(() => {
        const map = new Map();
        for (const issue of state?.issues ?? []) {
            if (issue.pid == null || issue.kind === "finding" || gone.has(issue.id))
                continue;
            if (issue.status === "done" || issue.status === "canceled")
                continue;
            map.set(issue.pid, (map.get(issue.pid) ?? 0) + 1);
        }
        return map;
    }, [state?.issues, gone]);
    const goalTitleById = useMemo(() => new Map((state?.goals ?? []).map((g) => [g.id, g.title])), [state?.goals]);
    const openProject = (project) => {
        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.projectDetail, { id: project.id, name: project.name });
    };
    return (_jsx(ui.Screen, { testID: "mobile-projects-screen", scroll: true, children: _jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsx(ui.Segmented, { options: [
                        { value: "active", label: "Active" },
                        { value: "all", label: "All projects" },
                    ], value: filter, onChange: (next) => setFilter(next), accessibilityLabel: "Project filter" }), projects.length === 0 ? (_jsx(ui.Text, { tone: "secondary", children: "No projects found." })) : (_jsx(ui.Section, { title: "Projects", count: projects.length, children: projects.map((project) => {
                        const openCount = openCountByProject.get(project.id) ?? 0;
                        const goalTitle = project.goal != null ? goalTitleById.get(project.goal) : null;
                        const subtitleParts = [`${openCount} open`, `${project.doneWeek} done this week`];
                        if (goalTitle)
                            subtitleParts.push(goalTitle);
                        return (_jsx(ui.ListRow, { testID: `mobile-project-row-${project.id}`, icon: "folder-outline", title: project.name, subtitle: subtitleParts.join(" · "), trailing: project.deadline ? _jsx(ui.StageTag, { word: project.deadline }) : undefined, onPress: () => openProject(project) }, project.id));
                    }) }))] }) }));
}
/** Mobile Project Detail screen showing areas, open tasks, findings, and quick task creation into the project. */
export function ProjectDetailScreen({ projectId, areaId = null, host: hostOverride }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, gone, api } = host;
    const [selectedAreaId, setSelectedAreaId] = useState(areaId);
    const [newTaskTitle, setNewTaskTitle] = useState("");
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState(null);
    const project = useMemo(() => (state?.projects ?? []).find((p) => p.id === projectId), [state?.projects, projectId]);
    const areas = useMemo(() => (state?.areas ?? []).filter((a) => a.pid === projectId), [state?.areas, projectId]);
    const tasks = useMemo(() => {
        return (state?.issues ?? []).filter((issue) => {
            if (issue.pid !== projectId || gone.has(issue.id))
                return false;
            if (selectedAreaId != null && issue.area !== selectedAreaId)
                return false;
            return issue.status !== "canceled";
        });
    }, [state?.issues, projectId, selectedAreaId, gone]);
    const openTasks = useMemo(() => tasks.filter((t) => t.status !== "done"), [tasks]);
    const doneTasks = useMemo(() => tasks.filter((t) => t.status === "done"), [tasks]);
    const addTask = () => {
        const clean = newTaskTitle.trim();
        if (!clean || creating)
            return;
        setCreating(true);
        setError(null);
        const runCreate = async () => {
            if (host.onCreatePersonalTask) {
                await host.onCreatePersonalTask({ title: clean, projectId });
            }
            else {
                await api.tasks.create({ title: clean });
            }
            await host.refreshState?.();
        };
        runCreate()
            .then(() => {
            setNewTaskTitle("");
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not add task");
        })
            .finally(() => setCreating(false));
    };
    const openTask = (task) => {
        const threadRoom = state ? threadRoomOf(task, state) : (task.threadRoom ?? null);
        if (host.onOpenTask) {
            host.onOpenTask(task.id, threadRoom);
            return;
        }
        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: task.id, threadRoom });
    };
    return (_jsx(ui.Screen, { testID: `mobile-project-detail-${projectId}`, scroll: true, children: _jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { gap: theme.spacing.xs }, children: [_jsx(ui.Text, { variant: "title", weight: "700", children: project?.name ?? `Project #${projectId}` }), project ? (_jsx(ui.Text, { variant: "footnote", tone: "secondary", children: `${openTasks.length} open · ${project.doneWeek} done this week${project.deadline ? ` · due ${project.deadline}` : ""}` })) : null] }), areas.length > 0 ? (_jsxs(ui.ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { flexDirection: "row", gap: theme.spacing.xs }, children: [_jsx(ui.Chip, { label: "All areas", selected: selectedAreaId === null, onPress: () => setSelectedAreaId(null) }), areas.map((a) => (_jsx(ui.Chip, { label: a.name, selected: selectedAreaId === a.id, onPress: () => setSelectedAreaId((cur) => (cur === a.id ? null : a.id)) }, a.id)))] })) : null, _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { testID: "project-detail-add-task", value: newTaskTitle, onChangeText: setNewTaskTitle, placeholder: "Add task to project\u2026", placeholderTextColor: theme.colors.textTertiary, returnKeyType: "done", onSubmitEditing: addTask, style: {
                                flex: 1,
                                fontSize: 15,
                                paddingHorizontal: 12,
                                paddingVertical: 10,
                                borderRadius: theme.radius.md,
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                backgroundColor: theme.colors.surface,
                                color: theme.colors.text,
                            } }), _jsx(ui.Button, { label: "Add", loading: creating, disabled: creating || newTaskTitle.trim() === "", onPress: addTask })] }), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null, openTasks.length > 0 ? (_jsx(ui.Section, { title: "Open work", count: openTasks.length, children: openTasks.map((task) => (_jsx(ui.ListRow, { testID: `project-task-row-${task.id}`, icon: task.status === "waiting" ? "alert-circle-outline" : "ellipse-outline", title: task.title, subtitle: `${task.key} · ${formatTaskStatusLabel(task.status)}`, onPress: () => openTask(task) }, task.id))) })) : (_jsx(ui.Text, { tone: "secondary", children: "No open tasks in this project." })), doneTasks.length > 0 ? (_jsx(ui.Section, { title: "Recently done", count: doneTasks.length, children: doneTasks.slice(0, 10).map((task) => (_jsx(ui.ListRow, { icon: "checkmark-circle", title: task.title, subtitle: task.key, onPress: () => openTask(task) }, task.id))) })) : null] }) }));
}
export default ProjectsScreen;
