import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader, MomentumSparkline, ProgressRing, } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, goalColorVar } from "../theme.js";
/** Goal detail page with momentum ring, 8-week sparkline, drift nudge snooze, goal links editor, and weekly todos. */
export function GoalDetailPage({ goalId, host: hostProp, onBack }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [compassGoal, setCompassGoal] = useState(null);
    const [nudge, setNudge] = useState(null);
    const [links, setLinks] = useState([]);
    const [linkKind, setLinkKind] = useState("space");
    const [linkTargetId, setLinkTargetId] = useState("");
    const [savingLink, setSavingLink] = useState(false);
    const [snoozing, setSnoozing] = useState(false);
    const [completedTodoIds, setCompletedTodoIds] = useState(() => new Set());
    const loadLive = useCallback(async (signal) => {
        if (isPreview || !api)
            return;
        const [compassRes, linksRes] = await Promise.allSettled([api.goals.getGoalsCompass(signal), api.goals.getGoalLinks(goalId, signal)]);
        if (signal?.aborted)
            return;
        if (compassRes.status === "fulfilled") {
            setCompassGoal(compassRes.value.goals.find((g) => g.id === goalId) ?? null);
            setNudge(compassRes.value.nudges.find((n) => n.goalId === goalId) ?? null);
        }
        if (linksRes.status === "fulfilled" && Array.isArray(linksRes.value?.links)) {
            setLinks(linksRes.value.links);
        }
    }, [api, goalId, isPreview]);
    useEffect(() => {
        if (isPreview || !api)
            return undefined;
        const ctrl = new AbortController();
        loadLive(ctrl.signal).catch(() => undefined);
        return () => ctrl.abort();
    }, [api, isPreview, loadLive, state.goalsVersion]);
    const goal = useMemo(() => (state.goals ?? []).find((g) => g.id === goalId) ?? null, [goalId, state.goals]);
    const goalTodos = useMemo(() => (state.todos ?? []).filter((t) => t.goal === goalId), [goalId, state.todos]);
    const targetOptions = useMemo(() => {
        if (linkKind === "space") {
            return (state.spaces ?? []).map((sp) => ({ value: String(sp.id), label: sp.name }));
        }
        if (linkKind === "channel") {
            return (state.rooms ?? []).filter((r) => !r.task && r.status !== "archived").map((r) => ({ value: String(r.id), label: r.name }));
        }
        return (state.issues ?? []).map((iss) => ({ value: String(iss.id), label: `${iss.key} · ${iss.title}` }));
    }, [linkKind, state.issues, state.rooms, state.spaces]);
    if (!goal && !compassGoal) {
        return (_jsxs("div", { "data-testid": "goal-detail-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: "Goal", left: _jsx(DesktopButton, { variant: "ghost", icon: "arrow-left", onClick: () => (onBack ? onBack() : actions.navigate("tasks.goals")), children: "Goals" }) }), _jsx("div", { style: { padding: SPACING.xl }, children: _jsx(DesktopEmptyState, { icon: "target", title: "Goal not found", description: "This goal is no longer present in workspace state.", action: _jsx(DesktopButton, { variant: "secondary", onClick: () => (onBack ? onBack() : actions.navigate("tasks.goals")), children: "Back to Goals" }) }) })] }));
    }
    const displayTitle = compassGoal?.title ?? goal.title;
    const displayWhy = compassGoal?.why ?? goal.why;
    const displayRank = compassGoal?.rank ?? goal.rank;
    const displayDeadline = compassGoal?.deadline ?? goal?.deadline ?? "";
    const doneCount = compassGoal?.momentum.doneThisWeek ?? goalTodos.filter((t) => Boolean(t.done)).length;
    const totalCount = compassGoal ? doneCount + compassGoal.openTasksCount : goalTodos.length;
    const health = compassGoal?.momentum.health ?? (doneCount > 0 ? "moving" : "quiet");
    const trend = compassGoal?.momentum.weeklyTrend ?? [0, 0, 0, 0, 0, 0, 0, doneCount];
    const weekStarts = compassGoal?.momentum.weekStarts ?? [];
    const effectiveLinks = links.length > 0 ? links : (compassGoal?.links ?? []);
    const handleDeadlineChange = async (value) => {
        const nextDeadline = value.trim() || null;
        if (!isPreview && api) {
            try {
                await api.goals.patchGoal(goalId, { deadline: nextDeadline });
                await loadLive();
                ui.notify({ title: "Deadline updated", tone: "success" });
            }
            catch (err) {
                ui.notify({ title: "Could not update deadline", body: err instanceof Error ? err.message : undefined, tone: "danger" });
            }
        }
        else {
            actions.patchLocalState?.((prev) => ({
                goals: (prev.goals ?? []).map((g) => (g.id === goalId ? { ...g, deadline: nextDeadline } : g)),
            }));
        }
    };
    const handleSnooze = async () => {
        setSnoozing(true);
        try {
            if (!isPreview && api) {
                await api.goals.snoozeGoalNudge(goalId, {});
                await loadLive();
            }
            else {
                setNudge(null);
            }
            ui.notify({ title: "Drift nudge snoozed for 1 week", tone: "neutral" });
        }
        catch (err) {
            ui.notify({ title: "Could not snooze nudge", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setSnoozing(false);
        }
    };
    const handleAddLink = async () => {
        const chosenId = linkTargetId || targetOptions[0]?.value;
        if (!chosenId)
            return;
        setSavingLink(true);
        try {
            if (!isPreview && api) {
                const res = await api.goals.addGoalLink(goalId, { targetKind: linkKind, targetId: chosenId });
                setLinks(res.links);
                await loadLive();
            }
            else {
                const opt = targetOptions.find((o) => o.value === chosenId);
                setLinks((prev) => [
                    ...prev.filter((l) => !(l.targetKind === linkKind && l.targetId === chosenId)),
                    { targetKind: linkKind, targetId: chosenId, name: opt?.label ?? chosenId },
                ]);
            }
            setLinkTargetId("");
            ui.notify({ title: "Link added", tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not add link", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setSavingLink(false);
        }
    };
    const handleRemoveLink = async (link) => {
        try {
            if (!isPreview && api) {
                const res = await api.goals.deleteGoalLink(goalId, { targetKind: link.targetKind, targetId: link.targetId });
                setLinks(res.links);
                await loadLive();
            }
            else {
                setLinks((prev) => prev.filter((l) => !(l.targetKind === link.targetKind && l.targetId === link.targetId)));
            }
            ui.notify({ title: "Link removed", tone: "neutral" });
        }
        catch (err) {
            ui.notify({ title: "Could not remove link", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
    };
    return (_jsxs("div", { "data-testid": "goal-detail-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: `#${displayRank} · ${displayTitle}`, subtitle: displayWhy, left: _jsx(DesktopButton, { variant: "ghost", icon: "arrow-left", onClick: () => (onBack ? onBack() : actions.navigate("tasks.goals")), children: "Goals" }), right: _jsx(DesktopBadge, { tone: health === "moving" ? "success" : health === "drifting" ? "warn" : "neutral", children: health }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsxs("div", { style: { margin: "0 auto", maxWidth: 920, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs(DesktopCard, { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 14 }, children: [_jsx(ProgressRing, { value: doneCount, max: Math.max(1, totalCount), size: 54, strokeWidth: 5, color: goalColorVar(displayRank), health: health }), _jsxs("div", { children: [_jsxs("div", { style: { fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: [doneCount, " done this week"] }), _jsxs("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: [Math.max(0, totalCount - doneCount), " open tasks linked"] })] })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 14 }, children: [_jsx(MomentumSparkline, { trend: trend, weekStarts: weekStarts }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 3 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Target date" }), _jsx("input", { type: "date", value: displayDeadline ?? "", onChange: (e) => {
                                                        handleDeadlineChange(e.target.value).catch(() => undefined);
                                                    }, style: { ...DESKTOP_INPUT_STYLE, width: 150, height: 30 } })] })] })] }), nudge ? (_jsxs(DesktopCard, { style: {
                                borderColor: TASKS_TOKENS.warn,
                                backgroundColor: TASKS_TOKENS.sunSoft,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                            }, children: [_jsxs("div", { children: [_jsx("b", { style: { color: TASKS_TOKENS.sunText }, children: "Drift nudge" }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: nudge.reason })] }), _jsx(DesktopButton, { variant: "secondary", disabled: snoozing, onClick: () => {
                                        handleSnooze().catch(() => undefined);
                                    }, children: "Snooze 1 week" })] })) : null, _jsxs(DesktopCard, { testId: "goal-links-editor", children: [_jsxs("b", { style: { display: "block", marginBottom: 10, fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: ["Linked Spaces, Channels & Tasks (", effectiveLinks.length, ")"] }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }, children: [_jsxs("select", { value: linkKind, onChange: (e) => {
                                                setLinkKind(e.target.value);
                                                setLinkTargetId("");
                                            }, "aria-label": "Link kind", style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "space", children: "Space" }), _jsx("option", { value: "channel", children: "Channel" }), _jsx("option", { value: "task", children: "Task" })] }), _jsxs("select", { value: linkTargetId || targetOptions[0]?.value || "", onChange: (e) => setLinkTargetId(e.target.value), "aria-label": "Link target", style: { ...DESKTOP_SELECT_STYLE, flex: "1 1 200px" }, children: [targetOptions.length === 0 ? _jsx("option", { value: "", children: "No targets available" }) : null, targetOptions.map((opt) => (_jsx("option", { value: opt.value, children: opt.label }, opt.value)))] }), _jsx(DesktopButton, { variant: "primary", disabled: savingLink || targetOptions.length === 0, onClick: () => {
                                                handleAddLink().catch(() => undefined);
                                            }, children: "Add link" })] }), effectiveLinks.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "No Spaces, Channels, or Tasks linked yet." })) : (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 }, children: effectiveLinks.map((link) => (_jsxs("div", { style: {
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 6,
                                            padding: "4px 10px",
                                            borderRadius: RADII.full,
                                            border: `1px solid ${TASKS_TOKENS.border}`,
                                            backgroundColor: TASKS_TOKENS.bgSecondary,
                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                        }, children: [_jsx(TasksDesktopIcon, { name: link.targetKind === "channel" ? "hash" : "folder", size: 12 }), _jsx("span", { children: link.name }), _jsx("button", { type: "button", "aria-label": `Remove link ${link.name}`, onClick: () => {
                                                    handleRemoveLink(link).catch(() => undefined);
                                                }, style: { border: "none", background: "transparent", cursor: "pointer", color: TASKS_TOKENS.textFaint, padding: 0 }, children: _jsx(TasksDesktopIcon, { name: "x", size: 12 }) })] }, `${link.targetKind}:${link.targetId}`))) }))] }), _jsxs(DesktopCard, { testId: "goal-todos-list", children: [_jsxs("b", { style: { display: "block", marginBottom: 10, fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: ["This week's items (", goalTodos.length, ")"] }), goalTodos.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "No items scheduled against this goal yet." })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: goalTodos.map((todo) => {
                                        const checked = Boolean(todo.done) || completedTodoIds.has(todo.id);
                                        return (_jsxs("label", { style: {
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 8,
                                                padding: "6px 8px",
                                                borderRadius: RADII.sm,
                                                backgroundColor: TASKS_TOKENS.bgSecondary,
                                                cursor: "pointer",
                                            }, children: [_jsx("input", { type: "checkbox", checked: checked, onChange: (e) => {
                                                        setCompletedTodoIds((prev) => {
                                                            const next = new Set(prev);
                                                            if (e.target.checked)
                                                                next.add(todo.id);
                                                            else
                                                                next.delete(todo.id);
                                                            return next;
                                                        });
                                                    } }), _jsx("span", { style: {
                                                        flex: 1,
                                                        textDecoration: checked ? "line-through" : "none",
                                                        color: checked ? TASKS_TOKENS.textFaint : TASKS_TOKENS.text,
                                                    }, children: todo.text })] }, todo.id));
                                    }) }))] })] }) })] }));
}
