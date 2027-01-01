import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useMemo, useState } from "react";
import { SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { classifyNeedsRiskTier, compareNeedsHorizon, countPendingNeeds, inferDecisionGate, isPendingApprovalState, matchesDecisionWeightFilter, } from "../../needs.js";
import { useTasksDesktopHost } from "../host.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader, DesktopSegmentedControl, HoldToConfirmButton, UndoStrip, } from "../primitives.js";
import { DESKTOP_PAGE_STYLE, TASKS_TOKENS, formatRelativeTime, formatShortDay, todayIsoDay } from "../theme.js";
function horizonFor(decideBy, hard, today) {
    if (hard)
        return "blocking";
    if (!decideBy)
        return "blocking";
    const day = decideBy.slice(0, 10);
    if (day <= today)
        return "today";
    const diff = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
    if (diff <= 7)
        return "week";
    if (diff <= 30)
        return "month";
    return "later";
}
function optionsFromIssue(issue, row) {
    const decision = issue?.decision;
    if (decision?.choices && decision.choices.length > 0) {
        return decision.choices.map((c, idx) => ({
            label: c.title?.trim() || c.label,
            value: c.label,
            recommended: decision.recommend === idx,
        }));
    }
    const opts = decision?.options ?? row?.options ?? [];
    if (opts.length > 0) {
        return opts.map((o, idx) => ({
            label: o,
            value: o,
            recommended: decision?.recommend === idx || (decision?.recommend == null && idx === 0),
        }));
    }
    return [
        { label: "Approve", value: "Approve", recommended: true },
        { label: "Hold off", value: "Hold off", recommended: false },
    ];
}
/**
 * Needs You inbox powered by `classifyNeedsRiskTier`, `compareNeedsHorizon`, and `countPendingNeeds`:
 * inline decision/ask/approval cards with risk-tier badges, hold-to-confirm, and undo strip.
 */
export function NeedsYouPage({ agentId, host: hostProp }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const today = todayIsoDay();
    const [weightFilter, setWeightFilter] = useState("all");
    const [resolvedIds, setResolvedIds] = useState(() => new Set());
    const [submittingId, setSubmittingId] = useState(null);
    const [undoItem, setUndoItem] = useState(null);
    const items = useMemo(() => {
        const out = [];
        const seenTaskIds = new Set();
        const issueById = new Map((state.issues ?? []).map((i) => [i.id, i]));
        for (const row of state.working ?? []) {
            if (row.kind !== "task" || (row.state !== "needs_you" && row.state !== "waiting" && !row.need))
                continue;
            if (row.task != null)
                seenTaskIds.add(row.task);
            const issue = row.task != null ? issueById.get(row.task) : undefined;
            if (agentId && issue?.assigneeAgentId && issue.assigneeAgentId !== agentId)
                continue;
            const gate = inferDecisionGate({
                source: "task",
                needKind: row.need,
                decision: issue?.decision,
                title: row.title,
            });
            const risk = classifyNeedsRiskTier({
                source: "task",
                gate,
                decision: issue?.decision,
                title: row.title,
            });
            out.push({
                id: row.id || `work-${row.task ?? out.length}`,
                kind: "decision",
                title: row.title,
                question: row.ask ?? issue?.decision?.question ?? row.action ?? row.title,
                context: issue?.decision?.context ?? null,
                taskId: row.task ?? null,
                threadRoom: issue?.threadRoom ?? null,
                approvalId: null,
                projectId: row.pid ?? issue?.pid ?? null,
                horizon: horizonFor(row.decideBy ?? issue?.due, row.hardBy ?? issue?.hard, today),
                riskTier: risk.tier,
                riskReason: risk.reason,
                gate,
                options: optionsFromIssue(issue, row),
                askedAt: row.asked ?? issue?.updated ?? null,
                decideBy: row.decideBy ?? issue?.due ?? null,
                hardDeadline: Boolean(row.hardBy ?? issue?.hard),
            });
        }
        for (const iss of state.issues ?? []) {
            if (iss.status !== "waiting" || seenTaskIds.has(iss.id))
                continue;
            if (agentId && iss.assigneeAgentId && iss.assigneeAgentId !== agentId)
                continue;
            const gate = inferDecisionGate({
                source: "task",
                needKind: iss.decision?.kind,
                decision: iss.decision,
                title: iss.title,
            });
            const risk = classifyNeedsRiskTier({
                source: "task",
                gate,
                decision: iss.decision,
                title: iss.title,
            });
            out.push({
                id: `issue-${iss.id}`,
                kind: "decision",
                title: iss.title,
                question: iss.decision?.question ?? iss.action ?? iss.title,
                context: iss.decision?.context ?? null,
                taskId: iss.id,
                threadRoom: iss.threadRoom ?? null,
                approvalId: null,
                projectId: iss.pid ?? null,
                horizon: horizonFor(iss.decideBy ?? iss.due, iss.hardDeadline ?? iss.hard, today),
                riskTier: risk.tier,
                riskReason: risk.reason,
                gate,
                options: optionsFromIssue(iss),
                askedAt: iss.decision?.asked ?? iss.updated,
                decideBy: iss.decideBy ?? iss.due ?? null,
                hardDeadline: Boolean(iss.hardDeadline ?? iss.hard),
            });
        }
        for (const app of state.approvals ?? []) {
            if (!isPendingApprovalState(app.state))
                continue;
            if (agentId && app.agent && app.agent !== agentId)
                continue;
            const gate = inferDecisionGate({ source: "approval", approval: app, title: app.summary });
            const risk = classifyNeedsRiskTier({ source: "approval", gate, approval: app, title: app.summary });
            out.push({
                id: `approval-${app.id}`,
                kind: "approval",
                title: app.summary || `Approval #${app.id}`,
                question: app.summary || `Approve action #${app.id}?`,
                context: app.agentName ? `Requested by ${app.agentName}` : null,
                taskId: app.task ?? null,
                threadRoom: null,
                approvalId: app.id,
                projectId: null,
                horizon: "blocking",
                riskTier: risk.tier,
                riskReason: risk.reason,
                gate,
                options: [
                    { label: "Approve", value: "approve", recommended: true },
                    { label: "Deny", value: "deny", recommended: false },
                ],
                askedAt: app.createdAt ?? null,
                decideBy: null,
                hardDeadline: false,
                approval: app,
            });
        }
        return out.sort((a, b) => compareNeedsHorizon(a.horizon, b.horizon) || a.title.localeCompare(b.title));
    }, [agentId, state.approvals, state.issues, state.working, today]);
    const pendingCount = useMemo(() => countPendingNeeds({
        items: items.map((i) => ({ id: i.id })),
        resolvedIds,
    }), [items, resolvedIds]);
    const visibleItems = useMemo(() => items.filter((item) => !resolvedIds.has(item.id) && matchesDecisionWeightFilter({ tier: item.riskTier, gate: item.gate }, weightFilter)), [items, resolvedIds, weightFilter]);
    const resolveItem = useCallback(async (item, choiceValue, choiceLabel) => {
        if (submittingId !== null)
            return;
        setSubmittingId(item.id);
        try {
            if (!isPreview) {
                if (item.kind === "approval" && item.approvalId != null) {
                    const decision = choiceValue === "deny" || choiceValue === "reject" ? "deny" : "approve";
                    await actions.decideApproval?.(item.approvalId, decision);
                }
                else if (item.taskId != null && api) {
                    await api.tasks.message(item.taskId, { text: choiceValue, files: [] }, item.threadRoom);
                }
                await actions.refreshState?.();
            }
            setResolvedIds((prev) => new Set([...prev, item.id]));
            if (item.riskTier === 2) {
                setUndoItem({ id: item.id, label: `${choiceLabel} · ${item.title}` });
            }
            else {
                ui.notify({ title: `${choiceLabel}: ${item.title}`, tone: "success" });
            }
        }
        catch (err) {
            ui.notify({ title: "Could not save decision", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setSubmittingId(null);
        }
    }, [actions, api, isPreview, submittingId, ui]);
    return (_jsxs("div", { "data-testid": "needs-you-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: "Needs you", subtitle: pendingCount === 0 ? "All clear — nothing waiting on you" : `${pendingCount} waiting for your call`, icon: "alert-triangle", left: _jsx(DesktopSegmentedControl, { ariaLabel: "Decision filter", testId: "needs-weight-filter", value: weightFilter, onChange: setWeightFilter, options: [
                        { value: "all", label: `All (${pendingCount})` },
                        { value: "only-you", label: "High stakes" },
                        { value: "quick", label: "Quick calls" },
                        { value: "choices", label: "Choices" },
                    ] }), right: _jsx(DesktopButton, { variant: "secondary", icon: "list-checks", onClick: () => actions.navigate("tasks.list"), children: "Tasks" }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsx("div", { style: { margin: "0 auto", maxWidth: 860, display: "flex", flexDirection: "column", gap: SPACING.md }, children: visibleItems.length === 0 ? (_jsx(DesktopEmptyState, { icon: "check-circle", title: "Nothing waiting on you", description: "When a teammate asks a question, proposes a draft, or requests an approval, it lands here." })) : (visibleItems.map((item) => {
                        const isHard = item.riskTier === 3;
                        return (_jsxs(DesktopCard, { testId: `needs-card-${item.id}`, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 10,
                                borderColor: isHard ? TASKS_TOKENS.danger : TASKS_TOKENS.warn,
                                backgroundColor: isHard ? TASKS_TOKENS.cardBg : TASKS_TOKENS.sunSoft,
                            }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx(DesktopBadge, { tone: isHard ? "danger" : item.kind === "approval" ? "warn" : "accent", children: isHard ? "High stakes" : item.kind === "approval" ? "Approval" : item.gate }), _jsx(DesktopBadge, { tone: "neutral", children: item.horizon }), item.decideBy ? (_jsxs(DesktopBadge, { tone: item.hardDeadline ? "danger" : "neutral", children: ["By ", formatShortDay(item.decideBy)] })) : null] }), _jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: formatRelativeTime(item.askedAt) })] }), _jsxs("div", { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }, children: item.question }), _jsxs("div", { style: { marginTop: 2, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: [item.title, item.context ? ` — ${item.context}` : ""] }), item.riskReason ? (_jsx("div", { style: { marginTop: 4, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: item.riskReason })) : null] }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }, children: [_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 }, children: item.options.map((opt, idx) => {
                                                if (isHard && opt.recommended) {
                                                    return (_jsx(HoldToConfirmButton, { label: `Hold to ${opt.label.toLowerCase()}`, disabled: submittingId !== null, testId: `needs-hold-${item.id}`, onConfirm: () => {
                                                            resolveItem(item, opt.value, opt.label).catch(() => undefined);
                                                        } }, opt.value));
                                                }
                                                return (_jsx(DesktopButton, { variant: opt.recommended ? "sun" : "secondary", size: "md", disabled: submittingId !== null, testId: `needs-opt-${item.id}-${idx}`, onClick: () => {
                                                        resolveItem(item, opt.value, opt.label).catch(() => undefined);
                                                    }, children: opt.label }, opt.value));
                                            }) }), _jsxs("div", { style: { display: "flex", gap: 6 }, children: [item.approvalId != null && actions.openApproval ? (_jsx(DesktopButton, { variant: "link", onClick: () => actions.openApproval?.(item.approvalId), children: "Inspect approval" })) : null, item.taskId != null ? (_jsx(DesktopButton, { variant: "link", onClick: () => {
                                                        if (actions.openThread) {
                                                            actions.openThread({
                                                                kind: "task",
                                                                taskId: item.taskId,
                                                                ...(item.threadRoom != null ? { roomId: item.threadRoom } : {}),
                                                            });
                                                        }
                                                        else {
                                                            actions.navigate("tasks.detail", { taskId: item.taskId });
                                                        }
                                                    }, children: "Open thread \u2192" })) : null] })] })] }, item.id));
                    })) }) }), undoItem ? (_jsx(UndoStrip, { message: undoItem.label, onUndo: () => {
                    setResolvedIds((prev) => {
                        const next = new Set(prev);
                        next.delete(undoItem.id);
                        return next;
                    });
                    setUndoItem(null);
                }, onDismiss: () => setUndoItem(null) })) : null] }));
}
