import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, triggerHostHaptic, useTasksMobileHost, } from "../host.js";
import { dayAfter } from "./TasksScreen.js";
/** Mobile Goals Compass screen powered by `createGoalsAndProjectsEndpoints`: ranked goals, momentum, and drift nudges. */
export function GoalsScreen({ host: hostOverride }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, api } = host;
    const [compass, setCompass] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [refreshTick, setRefreshTick] = useState(0);
    const reload = useCallback(() => setRefreshTick((t) => t + 1), []);
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);
        api.goals
            .getGoalsCompass(controller.signal)
            .then((res) => setCompass(res))
            .catch((err) => {
            if (!controller.signal.aborted) {
                setError(err instanceof Error ? err.message : "Could not load Goals Compass");
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [api, refreshTick]);
    const fallbackGoals = state?.goals ?? [];
    const snoozeNudge = (goalId) => {
        api.goals
            .snoozeGoalNudge(goalId, { until: dayAfter(7) })
            .then(() => {
            triggerHostHaptic(host, "select");
            host.hostUi.notify({ title: "Nudge snoozed for 7 days", tone: "neutral" });
            reload();
        })
            .catch((err) => setError(err instanceof Error ? err.message : "Could not snooze nudge"));
    };
    const openGoal = (goalId, title) => {
        openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.goalDetail, { id: goalId, title });
    };
    const compassGoals = compass?.goals ?? [];
    const nudges = compass?.nudges ?? [];
    const goalTitleById = useMemo(() => {
        const map = new Map();
        for (const g of fallbackGoals)
            map.set(g.id, g.title);
        for (const g of compassGoals)
            map.set(g.id, g.title);
        return map;
    }, [fallbackGoals, compassGoals]);
    return (_jsx(ui.Screen, { testID: "mobile-goals-screen", scroll: true, refreshing: loading, onRefresh: reload, children: _jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [nudges.length > 0 ? (_jsxs(ui.Card, { testID: "mobile-goals-nudges", style: {
                        padding: theme.spacing.md,
                        borderRadius: theme.radius.lg,
                        borderWidth: 1,
                        borderColor: theme.warm.sunLine,
                        backgroundColor: theme.warm.sunFill,
                        gap: theme.spacing.sm,
                    }, children: [_jsx(ui.Text, { style: { fontSize: 13, fontWeight: "600", color: theme.warm.waitingInk }, children: "Drift nudges" }), nudges.map((nudge) => {
                            const title = goalTitleById.get(nudge.goalId) ?? `Goal #${nudge.goalId}`;
                            return (_jsxs(ui.View, { style: { gap: theme.spacing.xs }, children: [_jsx(ui.Text, { weight: "600", children: title }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", children: nudge.reason }), nudge.suggestedAction ? (_jsx(ui.Text, { variant: "caption", tone: "secondary", children: nudge.suggestedAction })) : null, _jsxs(ui.View, { style: { flexDirection: "row", gap: theme.spacing.xs }, children: [_jsx(ui.Button, { label: "Open goal", variant: "secondary", onPress: () => openGoal(nudge.goalId, title) }), nudge.canSnooze ? _jsx(ui.Button, { label: "Snooze 7d", variant: "plain", onPress: () => snoozeNudge(nudge.goalId) }) : null] })] }, nudge.goalId));
                        })] })) : null, compassGoals.length > 0 ? (_jsx(ui.Section, { title: "Goals Compass", count: compassGoals.length, children: compassGoals.map((goal) => (_jsx(ui.ListRow, { testID: `mobile-goal-row-${goal.id}`, icon: "compass-outline", title: `#${goal.rank} ${goal.title}`, subtitle: `${goal.openTasksCount} open tasks${goal.deadline ? ` · due ${goal.deadline}` : ""}`, trailing: _jsx(ui.Chip, { label: goal.momentum.health, tone: goal.momentum.health === "drifting" ? "warn" : goal.momentum.health === "moving" ? "success" : "neutral" }), onPress: () => openGoal(goal.id, goal.title) }, goal.id))) })) : fallbackGoals.length > 0 ? (_jsx(ui.Section, { title: "Goals", count: fallbackGoals.length, children: fallbackGoals.map((goal) => (_jsx(ui.ListRow, { testID: `mobile-goal-row-${goal.id}`, icon: "compass-outline", title: `#${goal.rank} ${goal.title}`, subtitle: goal.status ?? (goal.deadline ? `Due ${goal.deadline}` : "Active goal"), onPress: () => openGoal(goal.id, goal.title) }, goal.id))) })) : loading ? (_jsx(ui.Text, { tone: "secondary", children: "Loading goals\u2026" })) : (_jsx(ui.Text, { tone: "secondary", children: "No goals configured yet." })), error && compassGoals.length === 0 && fallbackGoals.length === 0 ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null] }) }));
}
/** Mobile Goal Detail screen showing linked projects, links, deadline/title editing, and drift snooze. */
export function GoalDetailScreen({ goalId, host: hostOverride }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, api } = host;
    const [links, setLinks] = useState(null);
    const [editOpen, setEditOpen] = useState(false);
    const [titleDraft, setTitleDraft] = useState("");
    const [deadlineDraft, setDeadlineDraft] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const goal = useMemo(() => (state?.goals ?? []).find((g) => g.id === goalId), [state?.goals, goalId]);
    const linkedProjects = useMemo(() => (state?.projects ?? []).filter((p) => p.goal === goalId), [state?.projects, goalId]);
    useEffect(() => {
        const controller = new AbortController();
        api.goals
            .getGoalLinks(goalId, controller.signal)
            .then((res) => setLinks(res))
            .catch(() => undefined);
        return () => controller.abort();
    }, [api, goalId]);
    const openEdit = () => {
        setTitleDraft(goal?.title ?? "");
        setDeadlineDraft(goal?.deadline ?? "");
        setEditOpen(true);
    };
    const saveEdit = () => {
        const cleanTitle = titleDraft.trim();
        if (!cleanTitle || saving)
            return;
        setSaving(true);
        setError(null);
        api.goals
            .patchGoal(goalId, {
            title: cleanTitle,
            deadline: deadlineDraft.trim() || null,
        })
            .then(() => {
            setEditOpen(false);
            triggerHostHaptic(host, "success");
            return host.refreshState?.();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not save goal");
        })
            .finally(() => setSaving(false));
    };
    return (_jsxs(ui.Screen, { testID: `mobile-goal-detail-${goalId}`, scroll: true, children: [_jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { gap: theme.spacing.xs }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }, children: [_jsx(ui.StageTag, { word: goal ? `Goal #${goal.rank}` : `Goal ${goalId}` }), _jsx(ui.Button, { label: "Edit", variant: "secondary", onPress: openEdit })] }), _jsx(ui.Text, { variant: "title", weight: "700", children: goal?.title ?? `Goal #${goalId}` }), goal?.status ? (_jsx(ui.Text, { variant: "body", tone: "secondary", children: goal.status })) : null, goal?.deadline ? (_jsx(ui.Text, { variant: "footnote", tone: "secondary", children: `Target deadline: ${goal.deadline}` })) : null] }), linkedProjects.length > 0 ? (_jsx(ui.Section, { title: "Linked projects", count: linkedProjects.length, children: linkedProjects.map((project) => (_jsx(ui.ListRow, { icon: "folder-outline", title: project.name, subtitle: `${project.doneWeek} done this week`, onPress: () => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.projectDetail, { id: project.id, name: project.name }) }, project.id))) })) : null, links && links.links.length > 0 ? (_jsx(ui.Section, { title: "Connected targets", count: links.links.length, children: links.links.map((link, idx) => (_jsx(ui.ListRow, { icon: "link-outline", title: link.name || `${link.targetKind} #${link.targetId}`, subtitle: link.targetKind }, `${link.targetKind}-${link.targetId}-${idx}`))) })) : null, error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null] }), _jsx(ui.Sheet, { visible: editOpen, title: "Edit goal", onClose: () => setEditOpen(false), children: _jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { value: titleDraft, onChangeText: setTitleDraft, placeholder: "Goal title", placeholderTextColor: theme.colors.textTertiary, style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsx(ui.TextInput, { value: deadlineDraft, onChangeText: setDeadlineDraft, placeholder: "Deadline (YYYY-MM-DD, optional)", placeholderTextColor: theme.colors.textTertiary, style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                borderRadius: theme.radius.md,
                                padding: 12,
                                fontSize: 15,
                                color: theme.colors.text,
                            } }), _jsx(ui.Button, { label: "Save goal", loading: saving, disabled: saving || titleDraft.trim() === "", onPress: saveEdit })] }) })] }));
}
export default GoalsScreen;
