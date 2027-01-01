import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { OWNER, taskKey } from "../../api.js";
import { formatTaskStatusLabel } from "../../model.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, triggerHostHaptic, useTasksMobileHost, } from "../host.js";
import { parseInstant, threadRoomOf } from "../liveWork/agentWork.js";
/** Segmented control options for personal task views. */
export const PERSONAL_VIEWS = [
    { value: "today", label: "Today" },
    { value: "upcoming", label: "Upcoming" },
    { value: "anytime", label: "Anytime" },
    { value: "done", label: "Done" },
];
/** Quick-add effort sizes for personal tasks. */
export const EFFORTS = ["S", "M", "L"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function parseDay(raw) {
    if (!raw)
        return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
    if (!match)
        return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const date = new Date(year, month, day);
    return Number.isNaN(date.getTime()) ? null : date;
}
function daysFromToday(date, now) {
    const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    return Math.round((startDate - startNow) / 86_400_000);
}
function formatShortDate(date) {
    return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ""}`.trim();
}
/** Returns `true` when `task` is owned personally by the human owner. */
export function isPersonalTask(task) {
    return task.owner === OWNER;
}
/** Resolves the effective calendar day of a personal task (`deadline`, else `due`, else `decideBy`). */
export function dayOfTask(task) {
    return task.deadline ?? task.due ?? task.decideBy ?? null;
}
/** Formats a date `days` offset from `now` as `YYYY-MM-DD` in local time. */
export function dayAfter(days, now = new Date()) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    const mm = String(at.getMonth() + 1).padStart(2, "0");
    const dd = String(at.getDate()).padStart(2, "0");
    return `${at.getFullYear()}-${mm}-${dd}`;
}
/** Formats today as `YYYY-MM-DD` in local time. */
export function todayDay(now = new Date()) {
    return dayAfter(0, now);
}
const isOpenStatus = (task) => task.status === "todo" || task.status === "working" || task.status === "waiting";
const byPriority = (a, b) => (a.priority || 9) - (b.priority || 9) || a.id - b.id;
/** Filters top-level open personal tasks, excluding optimistically dismissed ids in `gone`. */
export function openPersonalTasks(issues, gone = new Set()) {
    return (issues ?? []).filter((t) => isPersonalTask(t) && t.parent == null && isOpenStatus(t) && !gone.has(t.id));
}
/** Partitions open personal tasks into Today, Upcoming (grouped by day), and Anytime. */
export function personalLists(open, now = new Date()) {
    const today = [];
    const later = new Map();
    const anytime = [];
    for (const task of open) {
        const date = parseDay(dayOfTask(task));
        const days = date ? daysFromToday(date, now) : null;
        if (task.today || (days !== null && days <= 0)) {
            today.push({ task, days: days ?? 0 });
        }
        else if (days !== null) {
            const day = dayAfter(days, now);
            later.set(day, [...(later.get(day) ?? []), task]);
        }
        else {
            anytime.push(task);
        }
    }
    return {
        today: today.sort((a, b) => a.days - b.days || byPriority(a.task, b.task)).map((t) => t.task),
        upcoming: [...later.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([day, tasks]) => {
            const d = parseDay(day);
            const diff = d ? daysFromToday(d, now) : 0;
            const label = !d
                ? day
                : diff === 1
                    ? "Tomorrow"
                    : diff < 7
                        ? `${WEEKDAYS[d.getDay()] ?? ""} · ${formatShortDate(d)}`
                        : formatShortDate(d);
            return { day, label, tasks: tasks.sort(byPriority) };
        }),
        anytime: anytime.sort(byPriority),
    };
}
/** Filters finished personal tasks, newest first. */
export function donePersonalTasks(tasks) {
    const doneAt = (t) => parseInstant(t.doneAt ?? t.updated)?.getTime() ?? 0;
    return (tasks ?? []).filter((t) => isPersonalTask(t) && t.status === "done").sort((a, b) => doneAt(b) - doneAt(a));
}
/** Computes a compact deadline badge (`Today`, `2d late`, `Tomorrow`, `Fri`, `12 Jan`), or `null`. */
export function deadlinePill(task, now = new Date()) {
    if (task.status === "done")
        return null;
    const date = parseDay(dayOfTask(task));
    if (!date)
        return task.today ? { label: "Today", tone: "warm" } : null;
    const diff = daysFromToday(date, now);
    if (diff < 0)
        return { label: `${Math.abs(diff)}d late`, tone: "warm" };
    if (diff === 0)
        return { label: "Today", tone: "warm" };
    if (diff === 1)
        return { label: "Tomorrow", tone: "quiet" };
    if (diff < 7)
        return { label: WEEKDAYS[date.getDay()] ?? formatShortDate(date), tone: "quiet" };
    return { label: formatShortDate(date), tone: "quiet" };
}
/** Normalizes a task's effort badge to `S`, `M`, or `L` (`XL` maps to `L`). */
export function effortOf(task) {
    const size = task.size?.trim().toUpperCase();
    if (!size)
        return null;
    if (size === "XL")
        return "L";
    return EFFORTS.includes(size) ? size : null;
}
/**
 * Full Mobile Tasks list screen: Quick Add bar, Saved Views chips, Today / Upcoming / Anytime / Done segments,
 * search, tap-to-detail navigation, and complete / snooze / reschedule / archive actions.
 */
export function TasksScreen({ host: hostOverride, initialView = "today" }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, gone, api } = host;
    const [view, setView] = useState(initialView);
    const [selectedProject, setSelectedProject] = useState("all");
    const [savedViews, setSavedViews] = useState([]);
    const [activeSavedView, setActiveSavedView] = useState(null);
    const [savedViewTasks, setSavedViewTasks] = useState(null);
    const [savedViewLoading, setSavedViewLoading] = useState(false);
    const [query, setQuery] = useState("");
    const [quickTitle, setQuickTitle] = useState("");
    const [quickToday, setQuickToday] = useState(false);
    const [quickEffort, setQuickEffort] = useState(null);
    const [quickProject, setQuickProject] = useState(null);
    const [pickingProject, setPickingProject] = useState(false);
    const [creating, setCreating] = useState(false);
    const [actionError, setActionError] = useState(null);
    const [menuFor, setMenuFor] = useState(null);
    const [doneRemote, setDoneRemote] = useState([]);
    const [refreshing, setRefreshing] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        api.tasks
            .listViews(controller.signal)
            .then((views) => {
            setSavedViews(views.filter((v) => v.pinned || v.builtin).slice(0, 6));
        })
            .catch(() => undefined);
        return () => controller.abort();
    }, [api]);
    useEffect(() => {
        if (view !== "done")
            return undefined;
        const controller = new AbortController();
        api.tasks
            .list({ closed: true, owner: OWNER, limit: 100 }, controller.signal)
            .then((tasks) => setDoneRemote(tasks))
            .catch(() => undefined);
        return () => controller.abort();
    }, [api, view]);
    useEffect(() => {
        if (!activeSavedView) {
            setSavedViewTasks(null);
            return undefined;
        }
        const controller = new AbortController();
        setSavedViewLoading(true);
        api.tasks
            .query({ filter: activeSavedView.filter, limit: 80 }, controller.signal)
            .then((answer) => {
            setSavedViewTasks(answer.tasks);
        })
            .catch(() => {
            setSavedViewTasks([]);
        })
            .finally(() => {
            setSavedViewLoading(false);
        });
        return () => controller.abort();
    }, [api, activeSavedView]);
    const open = useMemo(() => openPersonalTasks(state?.issues, gone), [state?.issues, gone]);
    const lists = useMemo(() => personalLists(open), [open]);
    const doneList = useMemo(() => {
        const combined = [...doneRemote, ...(state?.issues ?? [])];
        const seen = new Set();
        const deduped = [];
        for (const item of combined) {
            if (seen.has(item.id))
                continue;
            seen.add(item.id);
            deduped.push(item);
        }
        return donePersonalTasks(deduped);
    }, [doneRemote, state?.issues]);
    const activeProjects = useMemo(() => (state?.projects ?? []).filter((p) => p.status === "active"), [state?.projects]);
    const projectNameById = useMemo(() => new Map((state?.projects ?? []).map((p) => [p.id, p.name])), [state?.projects]);
    const anytimeProjects = useMemo(() => {
        const used = new Set(lists.anytime.flatMap((t) => (t.pid != null ? [t.pid] : [])));
        return (state?.projects ?? []).filter((p) => used.has(p.id));
    }, [lists.anytime, state?.projects]);
    const filteredSearch = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (!needle)
            return null;
        return [...open, ...doneList].filter((t) => t.title.toLowerCase().includes(needle) || t.key.toLowerCase().includes(needle) || taskKey(t.id).toLowerCase().includes(needle));
    }, [query, open, doneList]);
    const handleRefresh = () => {
        if (!host.refreshState)
            return;
        setRefreshing(true);
        host
            .refreshState()
            .catch(() => undefined)
            .finally(() => setRefreshing(false));
    };
    const openDetail = (task) => {
        const threadRoom = state ? threadRoomOf(task, state) : (task.threadRoom ?? null);
        if (host.onOpenTask) {
            host.onOpenTask(task.id, threadRoom);
            return;
        }
        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: task.id, threadRoom });
    };
    const toggleDone = (task) => {
        triggerHostHaptic(host, "select");
        const nextDone = task.status !== "done";
        const run = async () => {
            if (host.onMarkTaskDone) {
                await host.onMarkTaskDone(task.id, nextDone);
            }
            else {
                const threadRef = task.threadRoom ?? `task:${task.id}`;
                await api.tasks.updateThreadWork(threadRef, { status: nextDone ? "done" : "todo" });
                await host.refreshState?.();
            }
        };
        run().catch((err) => {
            setActionError(err instanceof Error ? err.message : "Could not update task");
        });
    };
    const rescheduleTask = (task, deadline) => {
        const threadRef = task.threadRoom ?? `task:${task.id}`;
        api.tasks
            .updateThreadWork(threadRef, { deadline })
            .then(() => host.refreshState?.())
            .catch((err) => setActionError(err instanceof Error ? err.message : "Could not reschedule task"));
    };
    const snoozeTask = (task) => {
        const until = dayAfter(7);
        const run = async () => {
            if (host.onSnoozeTask) {
                await host.onSnoozeTask(task.id, until);
            }
            else {
                const threadRef = task.threadRoom ?? `task:${task.id}`;
                await api.tasks.updateThreadWork(threadRef, { deadline: until });
                await host.refreshState?.();
            }
        };
        run().catch((err) => setActionError(err instanceof Error ? err.message : "Could not snooze task"));
    };
    const archiveTask = (task) => {
        const run = async () => {
            if (host.onArchiveTask) {
                await host.onArchiveTask(task.id);
            }
            else {
                const threadRef = task.threadRoom ?? `task:${task.id}`;
                await api.tasks.updateThreadWork(threadRef, { status: "canceled" });
                await host.refreshState?.();
            }
        };
        run().catch((err) => setActionError(err instanceof Error ? err.message : "Could not archive task"));
    };
    const handleQuickAdd = () => {
        const clean = quickTitle.trim();
        if (!clean || creating)
            return;
        setActionError(null);
        if (host.queueMode && host.enqueueMutation) {
            Promise.resolve(host.enqueueMutation({
                kind: "task_create",
                text: clean,
                payload: {
                    ...(quickProject != null ? { project: quickProject } : {}),
                    ...(quickEffort ? { size: quickEffort } : {}),
                    ...(quickToday ? { deadline: todayDay() } : {}),
                },
            }))
                .then(() => {
                setQuickTitle("");
                setQuickToday(false);
                setQuickEffort(null);
                host.hostUi.notify({ title: "Task queued", body: `Will sync to ${host.homeName ?? "Home"}`, tone: "neutral" });
            })
                .catch(() => undefined);
            return;
        }
        setCreating(true);
        const runCreate = async () => {
            if (host.onCreatePersonalTask) {
                await host.onCreatePersonalTask({
                    title: clean,
                    projectId: quickProject,
                    size: quickEffort,
                    deadline: quickToday ? todayDay() : null,
                });
            }
            else {
                const created = await api.tasks.create({ title: clean });
                if (quickToday || quickEffort) {
                    await api.tasks.updateThreadWork(`task:${created.id}`, {
                        owner: OWNER,
                        ...(quickEffort ? { size: quickEffort } : {}),
                        ...(quickToday ? { deadline: todayDay() } : {}),
                    });
                }
            }
            await host.refreshState?.();
        };
        runCreate()
            .then(() => {
            setQuickTitle("");
            setQuickToday(false);
            setQuickEffort(null);
        })
            .catch((err) => {
            setActionError(err instanceof Error ? err.message : "Could not add task");
        })
            .finally(() => setCreating(false));
    };
    const renderTaskRow = (task) => {
        const pill = deadlinePill(task);
        const effort = effortOf(task);
        const proj = task.pid != null ? (projectNameById.get(task.pid) ?? task.project ?? null) : null;
        const subParts = [task.key];
        if (proj)
            subParts.push(proj);
        if (pill)
            subParts.push(pill.label);
        if (effort)
            subParts.push(effort);
        if (task.status !== "todo" && task.status !== "done")
            subParts.push(formatTaskStatusLabel(task.status));
        return (_jsx(ui.ListRow, { testID: `mobile-task-row-${task.id}`, icon: task.status === "done" ? "checkmark-circle" : "ellipse-outline", title: task.title, subtitle: subParts.join(" · "), onPress: () => openDetail(task), onLongPress: () => setMenuFor(task), trailing: _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: 6 }, children: [_jsx(ui.Pressable, { testID: `mobile-task-toggle-${task.id}`, onPress: () => toggleDone(task), hitSlop: 8, accessibilityRole: "button", accessibilityLabel: task.status === "done" ? `Reopen ${task.title}` : `Complete ${task.title}`, style: ({ pressed }) => ({ padding: 4, opacity: pressed ? 0.6 : 1 }), children: _jsx(ui.Icon, { name: task.status === "done" ? "checkmark-circle" : "checkmark-circle-outline", size: 20, color: task.status === "done" ? theme.colors.done : theme.colors.textSecondary }) }), _jsx(ui.Pressable, { testID: `mobile-task-menu-${task.id}`, onPress: () => setMenuFor(task), hitSlop: 8, accessibilityRole: "button", accessibilityLabel: `More actions for ${task.title}`, style: ({ pressed }) => ({ padding: 4, opacity: pressed ? 0.6 : 1 }), children: _jsx(ui.Icon, { name: "ellipsis-horizontal", size: 18, color: theme.colors.textTertiary }) })] }) }, task.id));
    };
    const menuActions = menuFor
        ? [
            {
                label: menuFor.status === "done" ? "Mark open" : "Mark done",
                icon: "checkmark-circle-outline",
                onPress: () => toggleDone(menuFor),
            },
            { label: "Do today", icon: "today-outline", onPress: () => rescheduleTask(menuFor, todayDay()) },
            { label: "Tomorrow", icon: "sunny-outline", onPress: () => rescheduleTask(menuFor, dayAfter(1)) },
            { label: "Snooze to next week", icon: "moon-outline", onPress: () => snoozeTask(menuFor) },
            ...(menuFor.deadline ? [{ label: "Clear date", icon: "remove-circle-outline", onPress: () => rescheduleTask(menuFor, null) }] : []),
            { label: "Archive", icon: "archive-outline", destructive: true, dividerBefore: true, onPress: () => archiveTask(menuFor) },
        ]
        : [];
    const projectPickerActions = [
        { label: "No project", icon: "remove-circle-outline", onPress: () => setQuickProject(null) },
        ...activeProjects.map((p) => ({ label: p.name, icon: "folder-outline", onPress: () => setQuickProject(p.id) })),
    ];
    const anytimeFiltered = selectedProject === "all" ? lists.anytime : lists.anytime.filter((t) => (t.pid ?? null) === selectedProject);
    return (_jsxs(ui.Screen, { testID: "mobile-tasks-screen", scroll: true, refreshing: refreshing, onRefresh: handleRefresh, children: [_jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.Card, { testID: "tasks-quick-add", style: {
                            gap: theme.spacing.sm,
                            padding: theme.spacing.md,
                            borderRadius: theme.radius.lg,
                            borderWidth: 1,
                            borderColor: theme.colors.borderDefault,
                            backgroundColor: theme.colors.surface,
                        }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { testID: "tasks-quick-add-input", value: quickTitle, onChangeText: setQuickTitle, placeholder: "Add a personal task\u2026", placeholderTextColor: theme.colors.textTertiary, accessibilityLabel: "Add a personal task", returnKeyType: "done", onSubmitEditing: handleQuickAdd, style: {
                                            flex: 1,
                                            fontSize: 15,
                                            paddingHorizontal: 12,
                                            paddingVertical: 10,
                                            borderRadius: theme.radius.md,
                                            borderWidth: 1,
                                            borderColor: theme.colors.borderDefault,
                                            backgroundColor: theme.colors.background,
                                            color: theme.colors.text,
                                        } }), _jsx(ui.Button, { testID: "tasks-quick-add-submit", label: "Add", loading: creating, disabled: creating || quickTitle.trim() === "", onPress: handleQuickAdd })] }), _jsxs(ui.View, { style: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: theme.spacing.xs }, children: [activeProjects.length > 0 ? (_jsx(ui.Chip, { label: quickProject != null ? (projectNameById.get(quickProject) ?? "Project") : "Project", icon: "folder-outline", selected: quickProject != null, onPress: () => setPickingProject(true) })) : null, _jsx(ui.Chip, { label: "Today", icon: "today-outline", selected: quickToday, onPress: () => setQuickToday((v) => !v) }), EFFORTS.map((e) => (_jsx(ui.Chip, { label: e, selected: quickEffort === e, onPress: () => setQuickEffort((cur) => (cur === e ? null : e)) }, e)))] })] }), _jsx(ui.TextInput, { testID: "tasks-search-input", value: query, onChangeText: setQuery, placeholder: `Search tasks (${taskKey(12)} or title)`, placeholderTextColor: theme.colors.textTertiary, accessibilityLabel: "Search tasks", returnKeyType: "search", autoCorrect: false, style: {
                            fontSize: 15,
                            paddingHorizontal: 14,
                            paddingVertical: 10,
                            borderRadius: theme.radius.pill,
                            borderWidth: 1,
                            borderColor: theme.colors.borderDefault,
                            backgroundColor: theme.colors.surfaceL2,
                            color: theme.colors.text,
                        } }), savedViews.length > 0 ? (_jsxs(ui.ScrollView, { horizontal: true, testID: "tasks-saved-views", showsHorizontalScrollIndicator: false, contentContainerStyle: { flexDirection: "row", gap: theme.spacing.xs }, children: [_jsx(ui.Chip, { label: "Personal", selected: activeSavedView === null, onPress: () => setActiveSavedView(null) }), savedViews.map((sv) => (_jsx(ui.Chip, { label: `${sv.name} (${sv.count})`, selected: activeSavedView?.id === sv.id, onPress: () => setActiveSavedView((cur) => (cur?.id === sv.id ? null : sv)) }, sv.id)))] })) : null, actionError ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: actionError })) : null, filteredSearch !== null ? (filteredSearch.length > 0 ? (_jsx(ui.Section, { title: "Search results", count: filteredSearch.length, children: filteredSearch.map(renderTaskRow) })) : (_jsx(ui.Text, { tone: "secondary", children: `No task matches "${query.trim()}".` }))) : activeSavedView !== null ? (savedViewLoading ? (_jsx(ui.Text, { tone: "secondary", children: "Loading saved view\u2026" })) : (savedViewTasks ?? []).length > 0 ? (_jsx(ui.Section, { title: activeSavedView.name, count: savedViewTasks?.length ?? 0, children: (savedViewTasks ?? []).map(renderTaskRow) })) : (_jsx(ui.Text, { tone: "secondary", children: `No tasks in ${activeSavedView.name}.` }))) : (_jsxs(_Fragment, { children: [_jsx(ui.Segmented, { options: PERSONAL_VIEWS, value: view, onChange: (next) => setView(next), accessibilityLabel: "Tasks view" }), view === "today" ? (lists.today.length > 0 ? (_jsx(ui.Section, { title: "Today", count: lists.today.length, children: lists.today.map(renderTaskRow) })) : (_jsx(ui.Text, { tone: "secondary", children: "Nothing for today. Pull something in from Anytime when ready." }))) : null, view === "upcoming" ? (lists.upcoming.length > 0 ? (lists.upcoming.map((bucket) => (_jsx(ui.Section, { title: bucket.label, count: bucket.tasks.length, children: bucket.tasks.map(renderTaskRow) }, bucket.day)))) : (_jsx(ui.Text, { tone: "secondary", children: "Nothing scheduled yet. Tasks with future dates gather here." }))) : null, view === "anytime" ? (_jsxs(_Fragment, { children: [anytimeProjects.length > 0 ? (_jsxs(ui.ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { flexDirection: "row", gap: theme.spacing.xs }, children: [_jsx(ui.Chip, { label: "All", selected: selectedProject === "all", onPress: () => setSelectedProject("all") }), anytimeProjects.map((p) => (_jsx(ui.Chip, { label: p.name, selected: selectedProject === p.id, onPress: () => setSelectedProject((cur) => (cur === p.id ? "all" : p.id)) }, p.id))), _jsx(ui.Chip, { label: "No project", selected: selectedProject === null, onPress: () => setSelectedProject((cur) => (cur === null ? "all" : null)) })] })) : null, anytimeFiltered.length > 0 ? (_jsx(ui.Section, { title: "Anytime", count: anytimeFiltered.length, children: anytimeFiltered.map(renderTaskRow) })) : (_jsx(ui.Text, { tone: "secondary", children: "Your list is clear. Add something above whenever it comes to mind." }))] })) : null, view === "done" ? (doneList.length > 0 ? (_jsx(ui.Section, { title: "Done", count: doneList.length, children: doneList.map(renderTaskRow) })) : (_jsx(ui.Text, { tone: "secondary", children: "Nothing finished yet." }))) : null] }))] }), _jsx(ui.ActionSheet, { visible: menuFor !== null, title: menuFor?.title, actions: menuActions, onClose: () => setMenuFor(null) }), _jsx(ui.ActionSheet, { visible: pickingProject, title: "Pick a project", actions: projectPickerActions, onClose: () => setPickingProject(false) })] }));
}
export default TasksScreen;
