import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopModal, DesktopPageHeader, MomentumSparkline, ProgressRing, } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS, formatShortDay, goalColorVar } from "../theme.js";
/**
 * Goals Compass: ultimate concern, ranked goals, 8-week momentum rings & sparklines,
 * drift nudges with inline 1-week snooze, and goal creation/editing.
 */
export function GoalsPage({ host: hostProp, onSelectGoal }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [compass, setCompass] = useState(null);
    const [snoozingId, setSnoozingId] = useState(null);
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingGoal, setEditingGoal] = useState(null);
    const [titleInput, setTitleInput] = useState("");
    const [whyInput, setWhyInput] = useState("");
    const [deadlineInput, setDeadlineInput] = useState("");
    const loadCompass = useCallback(async (signal) => {
        if (isPreview || !api)
            return;
        try {
            const next = await api.goals.getGoalsCompass(signal);
            if (!signal?.aborted)
                setCompass(next);
        }
        catch {
            // Fallback to state.goals.
        }
    }, [api, isPreview]);
    useEffect(() => {
        if (isPreview || !api)
            return undefined;
        const ctrl = new AbortController();
        loadCompass(ctrl.signal).catch(() => undefined);
        return () => ctrl.abort();
    }, [api, isPreview, loadCompass, state.goalsVersion]);
    const goals = useMemo(() => [...(state.goals ?? [])].sort((a, b) => a.rank - b.rank), [state.goals]);
    const todos = useMemo(() => state.todos ?? [], [state.todos]);
    const effectiveCompass = useMemo(() => {
        if (compass)
            return compass;
        const fallbackGoals = goals.map((g) => {
            const gTodos = todos.filter((t) => t.goal === g.id);
            const done = gTodos.filter((t) => Boolean(t.done)).length;
            const open = gTodos.filter((t) => !t.done).length;
            return {
                id: g.id,
                rank: g.rank,
                title: g.title,
                short: g.short ?? null,
                why: g.why,
                status: g.status ?? null,
                deadline: g.deadline ?? null,
                nudgeSnoozedUntil: g.nudgeSnoozedUntil ?? null,
                links: [],
                momentum: {
                    doneThisWeek: done,
                    doneLastWeek: 0,
                    weeklyTrend: [0, 0, 0, 0, 0, 0, 0, done],
                    weekStarts: [],
                    health: done > 0 ? "moving" : "quiet",
                },
                openTasksCount: open,
                nextDeadline: g.deadline ?? null,
            };
        });
        return {
            ultimateConcern: state.report?.concern ?? null,
            goals: fallbackGoals,
            nudges: [],
            weekStart: "",
        };
    }, [compass, goals, state.report?.concern, todos]);
    const compassGoals = useMemo(() => [...effectiveCompass.goals].sort((a, b) => a.rank - b.rank), [effectiveCompass.goals]);
    const concern = effectiveCompass.ultimateConcern ?? state.report?.concern ?? null;
    const openGoal = (goalId) => {
        if (onSelectGoal)
            onSelectGoal(goalId);
        else
            actions.navigate("tasks.goal-detail", { goalId });
    };
    const openCreate = () => {
        setEditingGoal(null);
        setTitleInput("");
        setWhyInput("");
        setDeadlineInput("");
        setEditorOpen(true);
    };
    const openEdit = (cg) => {
        const raw = goals.find((g) => g.id === cg.id);
        setEditingGoal(raw ?? {
            id: cg.id,
            rank: cg.rank,
            title: cg.title,
            why: cg.why,
            status: cg.status ?? null,
            short: cg.short ?? null,
            deadline: cg.deadline ?? null,
            nudgeSnoozedUntil: cg.nudgeSnoozedUntil ?? null,
            week: { owner: cg.momentum.doneThisWeek, assistant: 0 },
        });
        setTitleInput(cg.title);
        setWhyInput(cg.why);
        setDeadlineInput(cg.deadline ?? "");
        setEditorOpen(true);
    };
    const saveGoal = async () => {
        const cleanTitle = titleInput.trim();
        if (!cleanTitle)
            return;
        if (isPreview || !api) {
            if (editingGoal) {
                actions.patchLocalState?.((prev) => ({
                    goals: (prev.goals ?? []).map((g) => g.id === editingGoal.id
                        ? { ...g, title: cleanTitle, why: whyInput.trim() || g.why, deadline: deadlineInput.trim() || null }
                        : g),
                }));
            }
            else {
                const created = {
                    id: Math.max(10, ...goals.map((g) => g.id)) + 1,
                    title: cleanTitle,
                    why: whyInput.trim() || "Focused outcome",
                    rank: goals.length + 1,
                    status: null,
                    short: cleanTitle.split(/\s+/).slice(0, 2).join(" "),
                    deadline: deadlineInput.trim() || null,
                    week: { owner: 0, assistant: 0 },
                };
                actions.patchLocalState?.((prev) => ({ goals: [...(prev.goals ?? []), created] }));
            }
            ui.notify({ title: editingGoal ? `Updated "${cleanTitle}"` : `Added "${cleanTitle}"`, tone: "success" });
        }
        else if (editingGoal) {
            await api.goals.patchGoal(editingGoal.id, {
                title: cleanTitle,
                why: whyInput.trim() || editingGoal.why,
                deadline: deadlineInput.trim() || null,
            });
            await loadCompass();
            await actions.refreshState?.();
            ui.notify({ title: `Updated "${cleanTitle}"`, tone: "success" });
        }
        else if (actions.sendMessage) {
            await actions.sendMessage(1, `Create a new ranked goal: title "${cleanTitle}", why "${whyInput.trim()}".`);
            await actions.refreshState?.();
            ui.notify({ title: "Sent goal to assistant", tone: "success" });
        }
        setEditorOpen(false);
    };
    const handleSnoozeNudge = async (goalId) => {
        setSnoozingId(goalId);
        try {
            if (!isPreview && api) {
                await api.goals.snoozeGoalNudge(goalId, {});
                await loadCompass();
            }
            else {
                setCompass((prev) => (prev ? { ...prev, nudges: prev.nudges.filter((n) => n.goalId !== goalId) } : prev));
            }
            ui.notify({ title: "Drift nudge snoozed for 1 week", tone: "neutral" });
        }
        catch (err) {
            ui.notify({ title: "Could not snooze nudge", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setSnoozingId(null);
        }
    };
    const openLink = (link) => {
        if (link.targetKind === "channel") {
            const roomId = Number.parseInt(link.targetId, 10);
            if (Number.isFinite(roomId))
                actions.openRoom(roomId);
        }
        else if (link.targetKind === "task") {
            const taskId = Number.parseInt(link.targetId, 10);
            if (Number.isFinite(taskId))
                actions.navigate("tasks.detail", { taskId });
        }
    };
    return (_jsxs("div", { "data-testid": "goals-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: "Goals Compass", subtitle: "Ranked priorities, 8-week momentum rings, and drift nudges", icon: "target", right: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "secondary", icon: "calendar", onClick: () => actions.navigate("tasks.weekly"), children: "Weekly review" }), _jsx(DesktopButton, { variant: "primary", icon: "plus", testId: "goals-create-btn", onClick: openCreate, children: "Add goal" })] }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsxs("div", { style: { margin: "0 auto", maxWidth: 960, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [concern ? (_jsxs(DesktopCard, { testId: "goals-ultimate-concern", style: { backgroundColor: TASKS_TOKENS.bgSecondary, borderColor: TASKS_TOKENS.border }, children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 700, textTransform: "uppercase", color: TASKS_TOKENS.textFaint }, children: "Ultimate concern" }), _jsx("p", { style: { margin: "6px 0 0", fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }, children: concern.title }), concern.why ? (_jsx("p", { style: { margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: concern.why })) : null] })) : null, effectiveCompass.nudges.length > 0 ? (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: effectiveCompass.nudges.map((nudge) => (_jsxs(DesktopCard, { testId: `goal-nudge-${nudge.goalId}`, style: {
                                    borderColor: TASKS_TOKENS.warn,
                                    backgroundColor: TASKS_TOKENS.sunSoft,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 12,
                                }, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("b", { style: { color: TASKS_TOKENS.sunText }, children: compassGoals.find((g) => g.id === nudge.goalId)?.title ?? `Goal #${nudge.goalId}` }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.text }, children: nudge.reason })] }), _jsxs("div", { style: { display: "flex", gap: 6 }, children: [_jsx(DesktopButton, { variant: "secondary", onClick: () => openGoal(nudge.goalId), children: "Open" }), _jsx(DesktopButton, { variant: "ghost", disabled: snoozingId === nudge.goalId, testId: `goal-nudge-snooze-${nudge.goalId}`, onClick: () => {
                                                    handleSnoozeNudge(nudge.goalId).catch(() => undefined);
                                                }, children: "Snooze 1w" })] })] }, nudge.goalId))) })) : null, compassGoals.length === 0 ? (_jsx(DesktopEmptyState, { icon: "target", title: "No goals yet", description: "Define your ranked goals so weekly work stays anchored to what matters most.", action: _jsx(DesktopButton, { variant: "primary", icon: "plus", onClick: openCreate, children: "Add your first goal" }) })) : (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: compassGoals.map((cg) => {
                                const color = goalColorVar(cg.rank);
                                const done = cg.momentum.doneThisWeek;
                                const total = Math.max(1, done + cg.openTasksCount);
                                return (_jsxs(DesktopCard, { testId: `goal-card-${cg.id}`, style: { display: "flex", flexDirection: "column", gap: 10 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 14 }, children: [_jsx(ProgressRing, { value: done, max: total, size: 46, strokeWidth: 5, color: color, health: cg.momentum.health, label: `${cg.title} momentum` }), _jsxs("button", { type: "button", onClick: () => openGoal(cg.id), style: {
                                                        flex: 1,
                                                        minWidth: 0,
                                                        border: "none",
                                                        background: "transparent",
                                                        padding: 0,
                                                        textAlign: "left",
                                                        cursor: "pointer",
                                                    }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsxs(DesktopBadge, { tone: "neutral", children: ["#", cg.rank] }), _jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }, children: cg.title }), _jsx(DesktopBadge, { tone: cg.momentum.health === "moving" ? "success" : cg.momentum.health === "drifting" ? "warn" : "neutral", children: cg.momentum.health })] }), _jsx("div", { style: { marginTop: 3, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: cg.why })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }, children: [_jsx(MomentumSparkline, { trend: cg.momentum.weeklyTrend, weekStarts: cg.momentum.weekStarts }), _jsx(DesktopButton, { variant: "ghost", icon: "edit", onClick: () => openEdit(cg), children: "Edit" })] })] }), _jsxs("div", { style: {
                                                display: "flex",
                                                flexWrap: "wrap",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                gap: 8,
                                                borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                paddingTop: 8,
                                                fontSize: TYPOGRAPHY.micro.fontSize,
                                                color: TASKS_TOKENS.textMuted,
                                            }, children: [_jsxs("span", { children: [done, " done this week \u00B7 ", cg.openTasksCount, " open", cg.deadline ? ` · Target ${formatShortDay(cg.deadline)}` : ""] }), (cg.links ?? []).length > 0 ? (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: (cg.links ?? []).map((link) => (_jsxs("button", { type: "button", onClick: () => openLink(link), style: {
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 4,
                                                            padding: "2px 8px",
                                                            borderRadius: RADII.full,
                                                            border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                            backgroundColor: TASKS_TOKENS.bgSecondary,
                                                            color: TASKS_TOKENS.textMuted,
                                                            fontSize: TYPOGRAPHY.micro.fontSize,
                                                            cursor: "pointer",
                                                        }, children: [_jsx(TasksDesktopIcon, { name: link.targetKind === "channel" ? "hash" : "folder", size: 11 }), link.name] }, `${link.targetKind}:${link.targetId}`))) })) : null] })] }, cg.id));
                            }) }))] }) }), _jsx(DesktopModal, { open: editorOpen, onClose: () => setEditorOpen(false), title: editingGoal ? "Edit goal" : "Add goal", footer: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditorOpen(false), children: "Cancel" }), _jsx(DesktopButton, { variant: "primary", disabled: !titleInput.trim(), onClick: () => {
                                saveGoal().catch(() => undefined);
                            }, children: editingGoal ? "Save goal" : "Add goal" })] }), children: _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [_jsx("input", { type: "text", value: titleInput, onChange: (e) => setTitleInput(e.target.value), placeholder: "Goal title", style: DESKTOP_INPUT_STYLE }), _jsx("textarea", { value: whyInput, onChange: (e) => setWhyInput(e.target.value), rows: 3, placeholder: "Why this goal matters", style: DESKTOP_TEXTAREA_STYLE }), _jsx("input", { type: "date", value: deadlineInput, onChange: (e) => setDeadlineInput(e.target.value), style: DESKTOP_INPUT_STYLE })] }) })] }));
}
