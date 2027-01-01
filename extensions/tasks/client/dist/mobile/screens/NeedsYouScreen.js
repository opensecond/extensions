import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { classifyNeedsRiskTier, compareNeedsHorizon, formatDecisionFailureReason, inferDecisionGate, isPendingApprovalState, matchesDecisionWeightFilter, } from "../../needs.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, triggerHostHaptic, useTasksMobileHost, } from "../host.js";
import { threadRoomOf } from "../liveWork/agentWork.js";
const WEIGHT_FILTER_OPTIONS = [
    { value: "all", label: "All" },
    { value: "quick", label: "Quick" },
    { value: "choices", label: "Choices" },
    { value: "only-you", label: "Only you" },
];
const UNDO_MS = 5_000;
/**
 * Full Mobile Needs You triage screen powered by `../needs.js`:
 * - Uses injected `NeedsYouHeader`, `HoldToConfirmButton` (Tier 3 safety gate), and `MintUndoStrip` (5s undo)
 * - Supports Decision-Weight filters (`All`, `Quick`, `Choices`, `Only you`), project chips, and Deck/List modes
 * - Handles both pending `Approval` requests and `waiting` task decisions
 */
export function NeedsYouScreen({ host: hostOverride, initialProjectId = null }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, gone, api } = host;
    const [weightFilter, setWeightFilter] = useState("all");
    const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
    const [viewMode, setViewMode] = useState("deck");
    const [deckIndex, setDeckIndex] = useState(0);
    const [dismissedIds, setDismissedIds] = useState(() => new Set());
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState(null);
    const [pendingUndo, setPendingUndo] = useState(null);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const undoTimerRef = useRef(null);
    const projectNames = useMemo(() => new Map((state?.projects ?? []).map((p) => [p.id, p.name])), [state?.projects]);
    const agentNames = useMemo(() => new Map((state?.agents ?? []).map((a) => [a.id, a.name])), [state?.agents]);
    const allItems = useMemo(() => {
        const out = [];
        for (const appr of state?.approvals ?? []) {
            if (!isPendingApprovalState(appr.state) || appr.waitsOnOwner === false)
                continue;
            const gate = inferDecisionGate({ source: "approval", approval: appr });
            const risk = classifyNeedsRiskTier({ source: "approval", gate, approval: appr });
            const agentName = agentNames.get(appr.agent) ?? appr.agent;
            out.push({
                id: `approval:${appr.id}`,
                kind: "approval",
                title: appr.summary || appr.kind,
                question: appr.text?.trim() || appr.summary || "Approve this action?",
                context: appr.target ?? null,
                agentName,
                agentRole: appr.agent === "main" ? "lead" : "builder",
                askedAt: appr.createdAt ?? null,
                horizon: risk.tier === 3 ? "blocking" : "today",
                gate,
                tier: risk.tier,
                tierReason: risk.reason,
                projectId: null,
                projectName: null,
                options: ["Approve", "Reject"],
                approval: appr,
            });
        }
        for (const issue of state?.issues ?? []) {
            if (issue.kind === "finding" || gone.has(issue.id))
                continue;
            if (issue.status !== "waiting" && issue.live?.state !== "waiting")
                continue;
            const gate = inferDecisionGate({
                source: "task",
                decision: issue.decision ?? null,
                title: issue.title,
            });
            const risk = classifyNeedsRiskTier({
                source: "task",
                gate,
                title: issue.title,
                decision: issue.decision ?? null,
            });
            const options = issue.decision?.choices?.length
                ? issue.decision.choices.map((c) => c.label)
                : issue.decision?.options?.length
                    ? issue.decision.options
                    : ["Continue"];
            const agentName = (issue.assigneeAgentId ? agentNames.get(issue.assigneeAgentId) : undefined) ?? issue.agent ?? "Assistant";
            out.push({
                id: `task:${issue.id}`,
                kind: "task",
                title: issue.title,
                question: issue.decision?.question?.trim() || issue.action?.trim() || issue.title,
                context: issue.decision?.context?.trim() ?? (issue.pid != null ? (projectNames.get(issue.pid) ?? null) : null),
                agentName,
                agentRole: issue.assigneeAgentId === "main" ? "lead" : "builder",
                askedAt: issue.decision?.asked ?? issue.updated ?? null,
                horizon: issue.today ? "today" : "week",
                gate,
                tier: risk.tier,
                tierReason: risk.reason,
                projectId: issue.pid ?? null,
                projectName: issue.pid != null ? (projectNames.get(issue.pid) ?? issue.project ?? null) : null,
                options,
                task: issue,
            });
        }
        return out.sort((a, b) => compareNeedsHorizon(a.horizon, b.horizon) || b.tier - a.tier);
    }, [state?.approvals, state?.issues, gone, agentNames, projectNames]);
    const visibleItems = useMemo(() => allItems.filter((item) => {
        if (dismissedIds.has(item.id))
            return false;
        if (selectedProjectId !== null && item.projectId !== selectedProjectId)
            return false;
        return matchesDecisionWeightFilter(item, weightFilter);
    }), [allItems, dismissedIds, selectedProjectId, weightFilter]);
    const projectPills = useMemo(() => {
        const seen = new Map();
        for (const item of allItems) {
            if (item.projectId != null && item.projectName) {
                seen.set(item.projectId, item.projectName);
            }
        }
        return [...seen.entries()].map(([id, name]) => ({ id, name }));
    }, [allItems]);
    useEffect(() => {
        if (!pendingUndo)
            return undefined;
        const id = setInterval(() => setNowMs(Date.now()), 250);
        return () => clearInterval(id);
    }, [pendingUndo]);
    useEffect(() => () => {
        if (undoTimerRef.current !== null)
            clearTimeout(undoTimerRef.current);
    }, []);
    const executeApproval = async (approval, decision) => {
        if (host.onDecideApproval) {
            await host.onDecideApproval(approval.id, decision);
        }
        else {
            await host.http.post(`/api/approvals/${encodeURIComponent(String(approval.id))}/${decision}`, {});
        }
        await host.refreshState?.();
    };
    const executeTaskChoice = async (task, choice) => {
        const threadRoom = state ? threadRoomOf(task, state) : (task.threadRoom ?? null);
        if (host.onPickDecision) {
            await host.onPickDecision({
                question: task.decision?.question ?? task.title,
                options: task.decision?.options ?? [choice],
                taskId: task.id,
                threadId: threadRoom,
            }, choice);
        }
        else {
            await api.tasks.message(task.id, { text: choice }, threadRoom);
        }
        await host.refreshState?.();
    };
    const flushPendingUndo = () => {
        if (undoTimerRef.current !== null) {
            clearTimeout(undoTimerRef.current);
            undoTimerRef.current = null;
        }
        if (pendingUndo) {
            const entry = pendingUndo;
            setPendingUndo(null);
            entry.commit().catch((err) => {
                const info = formatDecisionFailureReason(err);
                setError(info.message);
                setDismissedIds((cur) => {
                    const next = new Set(cur);
                    next.delete(entry.itemId);
                    return next;
                });
            });
        }
    };
    const scheduleUndoableAction = (item, label, commit) => {
        flushPendingUndo();
        setError(null);
        triggerHostHaptic(host, "select");
        setDismissedIds((cur) => new Set([...cur, item.id]));
        const expiresAt = Date.now() + UNDO_MS;
        const entry = { itemId: item.id, label, expiresAt, commit };
        setPendingUndo(entry);
        setNowMs(Date.now());
        undoTimerRef.current = setTimeout(() => {
            undoTimerRef.current = null;
            setPendingUndo(null);
            commit().catch((err) => {
                const info = formatDecisionFailureReason(err);
                setError(info.message);
                setDismissedIds((cur) => {
                    const next = new Set(cur);
                    next.delete(item.id);
                    return next;
                });
            });
        }, UNDO_MS);
    };
    const handleUndo = () => {
        if (!pendingUndo)
            return;
        if (undoTimerRef.current !== null) {
            clearTimeout(undoTimerRef.current);
            undoTimerRef.current = null;
        }
        const itemId = pendingUndo.itemId;
        setPendingUndo(null);
        setDismissedIds((cur) => {
            const next = new Set(cur);
            next.delete(itemId);
            return next;
        });
    };
    const commitImmediately = (item, action) => {
        if (busyId)
            return;
        setBusyId(item.id);
        setError(null);
        triggerHostHaptic(host, "success");
        action()
            .then(() => {
            setDismissedIds((cur) => new Set([...cur, item.id]));
        })
            .catch((err) => {
            const info = formatDecisionFailureReason(err);
            setError(info.message);
        })
            .finally(() => setBusyId(null));
    };
    const renderCard = (item) => {
        const isBusy = busyId === item.id;
        return (_jsxs(ui.Card, { testID: `needs-card-${item.id}`, style: {
                padding: theme.spacing.md,
                borderRadius: theme.radius.lg,
                borderWidth: 1,
                borderColor: item.tier === 3 ? theme.warm.sunLine : theme.colors.borderDefault,
                backgroundColor: theme.colors.surface,
                gap: theme.spacing.sm,
            }, children: [_jsx(ui.NeedsYouHeader, { agentName: item.agentName, role: item.agentRole, context: item.context ?? item.projectName, askedAt: item.askedAt }), _jsx(ui.Text, { variant: "headline", weight: "600", children: item.question }), item.title !== item.question ? (_jsx(ui.Text, { variant: "footnote", tone: "secondary", children: item.title })) : null, item.tierReason ? _jsx(ui.Chip, { label: item.tierReason, tone: "warn" }) : null, item.kind === "approval" && item.approval ? (_jsxs(ui.View, { style: { gap: theme.spacing.sm, marginTop: theme.spacing.xs }, children: [item.tier === 3 ? (_jsx(ui.HoldToConfirmButton, { testID: `needs-hold-approve-${item.approval.id}`, label: "Hold to approve", loading: isBusy, disabled: isBusy, hint: item.tierReason ?? "Press and hold to confirm this high-stakes action", onConfirm: () => commitImmediately(item, () => executeApproval(item.approval, "approve")) })) : (_jsx(ui.Button, { testID: `needs-approve-${item.approval.id}`, label: "Approve", variant: "primary", block: true, disabled: isBusy, onPress: () => scheduleUndoableAction(item, `Approved · ${item.title}`, () => executeApproval(item.approval, "approve")) })), _jsx(ui.Button, { testID: `needs-reject-${item.approval.id}`, label: "Reject", variant: "secondary", block: true, disabled: isBusy, onPress: () => scheduleUndoableAction(item, `Rejected · ${item.title}`, () => executeApproval(item.approval, "reject")) })] })) : item.task ? (_jsxs(ui.View, { style: { gap: theme.spacing.xs, marginTop: theme.spacing.xs }, children: [item.tier === 3 && item.options[0] ? (_jsx(ui.HoldToConfirmButton, { testID: `needs-hold-task-${item.task.id}`, label: `Hold for "${item.options[0]}"`, loading: isBusy, disabled: isBusy, hint: item.tierReason ?? "Press and hold to confirm", onConfirm: () => commitImmediately(item, () => executeTaskChoice(item.task, item.options[0])) })) : (item.options.map((opt, idx) => (_jsx(ui.Button, { testID: `needs-choice-${item.task.id}-${idx}`, label: opt, variant: idx === 0 ? "primary" : "secondary", block: true, disabled: isBusy, onPress: () => scheduleUndoableAction(item, `Chose "${opt}"`, () => executeTaskChoice(item.task, opt)) }, `${opt}-${idx}`)))), _jsx(ui.Button, { label: "Open details", variant: "plain", onPress: () => {
                                const threadRoom = state ? threadRoomOf(item.task, state) : (item.task.threadRoom ?? null);
                                if (host.onOpenTask)
                                    host.onOpenTask(item.task.id, threadRoom);
                                else
                                    openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: item.task.id, threadRoom });
                            } })] })) : null] }, item.id));
    };
    const clampedDeckIndex = Math.min(deckIndex, Math.max(0, visibleItems.length - 1));
    const currentDeckItem = visibleItems[clampedDeckIndex];
    const remainingSec = pendingUndo ? Math.max(1, (pendingUndo.expiresAt - nowMs) / 1000) : 0;
    return (_jsx(ui.Screen, { testID: "mobile-needs-you-screen", scroll: true, children: _jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }, children: [_jsx(ui.Text, { variant: "headline", weight: "700", children: `Needs you · ${visibleItems.length}` }), _jsx(ui.Chip, { testID: "needs-mode-toggle", label: viewMode === "deck" ? "List view" : "Deck view", icon: viewMode === "deck" ? "list-outline" : "albums-outline", onPress: () => setViewMode((m) => (m === "deck" ? "list" : "deck")) })] }), _jsx(ui.Segmented, { options: WEIGHT_FILTER_OPTIONS, value: weightFilter, onChange: (next) => {
                        setWeightFilter(next);
                        setDeckIndex(0);
                    }, accessibilityLabel: "Needs filter" }), projectPills.length > 0 ? (_jsxs(ui.ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { flexDirection: "row", gap: theme.spacing.xs }, children: [_jsx(ui.Chip, { label: "All projects", selected: selectedProjectId === null, onPress: () => setSelectedProjectId(null) }), projectPills.map((p) => (_jsx(ui.Chip, { label: p.name, selected: selectedProjectId === p.id, onPress: () => setSelectedProjectId((cur) => (cur === p.id ? null : p.id)) }, p.id)))] })) : null, pendingUndo ? _jsx(ui.MintUndoStrip, { label: pendingUndo.label, remainingSec: remainingSec, onUndo: handleUndo }) : null, error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null, visibleItems.length === 0 ? (_jsxs(ui.Card, { testID: "needs-you-empty", style: {
                        padding: theme.spacing.lg,
                        borderRadius: theme.radius.lg,
                        borderWidth: 1,
                        borderColor: theme.colors.borderDefault,
                        backgroundColor: theme.colors.surface,
                        alignItems: "center",
                        gap: theme.spacing.xs,
                    }, children: [_jsx(ui.Icon, { name: "checkmark-circle-outline", size: 28, color: theme.colors.done }), _jsx(ui.Text, { variant: "headline", children: "Nothing waiting on you" }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", align: "center", children: "All approvals and agent questions are clear." })] })) : viewMode === "deck" && currentDeckItem ? (_jsxs(ui.View, { style: { gap: theme.spacing.sm }, children: [renderCard(currentDeckItem), visibleItems.length > 1 ? (_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, children: [_jsx(ui.Button, { label: "Previous", variant: "secondary", disabled: clampedDeckIndex <= 0, onPress: () => setDeckIndex((i) => Math.max(0, i - 1)) }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", children: `${clampedDeckIndex + 1} of ${visibleItems.length}` }), _jsx(ui.Button, { label: "Next", variant: "secondary", disabled: clampedDeckIndex >= visibleItems.length - 1, onPress: () => setDeckIndex((i) => Math.min(visibleItems.length - 1, i + 1)) })] })) : null] })) : (_jsx(ui.View, { style: { gap: theme.spacing.sm }, children: visibleItems.map(renderCard) }))] }) }));
}
export default NeedsYouScreen;
