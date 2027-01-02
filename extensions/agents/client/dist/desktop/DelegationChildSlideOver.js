import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { castRoleFor } from "./cast.js";
import { CastTile } from "./TeammateAvatar.js";
import { isDelegationTerminal, useAgentsDesktopHost, useAgentsDesktopUiKit, } from "./types.js";
const STATE_LABEL = {
    queued: "Queued",
    running: "Running",
    waiting_approval: "Needs approval",
    waiting_children: "Waiting",
    blocked: "Blocked",
    completed: "Done",
    failed: "Failed",
    canceled: "Canceled",
};
const STATE_TONE = {
    queued: "neutral",
    running: "info",
    waiting_approval: "warn",
    waiting_children: "neutral",
    blocked: "warn",
    completed: "success",
    failed: "danger",
    canceled: "neutral",
};
const fmtUsd = (cents) => `$${(cents / 100).toFixed(2)}`;
/** Slide-over drawer inspecting one delegated child Thread without leaving the parent Thread. */
export function DelegationChildSlideOver({ child, roomId, onClose, onCanceled, host: hostOverride, ui: uiOverride, }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Badge, Button, Drawer, Icon } = useAgentsDesktopUiKit(uiOverride);
    const agents = host.agents ?? host.state?.agents;
    const [detail, setDetail] = useState(null);
    const [loading, setLoading] = useState(false);
    const [canceling, setCanceling] = useState(false);
    useEffect(() => {
        if (!child) {
            setDetail(null);
            return undefined;
        }
        if (host.preview || !host.getThread)
            return undefined;
        let active = true;
        const ctrl = new AbortController();
        setLoading(true);
        host
            .getThread(child.threadId, ctrl.signal)
            .then((res) => {
            if (active)
                setDetail(res);
        })
            .catch(() => undefined)
            .finally(() => {
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
            ctrl.abort();
        };
    }, [child, host]);
    if (!child)
        return null;
    const agent = child.assigneeAgentId ? agents?.find((a) => a.id === child.assigneeAgentId) : undefined;
    const agentName = agent?.name ?? child.assigneeAgentId ?? "Unassigned";
    const role = castRoleFor(agent ?? { id: child.assigneeAgentId ?? "main", name: agentName });
    const state = detail?.delegationState ?? child.state;
    const terminal = isDelegationTerminal(state);
    const hasCap = child.budgetAllocatedCents != null && child.budgetAllocatedCents > 0;
    const recent = (detail?.messages ?? []).slice(-4);
    const handleOpenFull = () => {
        onClose();
        host.openThread?.({ kind: "threadRoom", threadRoomId: child.threadId, hostRoomId: roomId });
    };
    const handleCancel = async () => {
        if (canceling || terminal)
            return;
        setCanceling(true);
        try {
            if (!host.preview && host.api?.cancelDelegation) {
                await host.api.cancelDelegation(child.threadId, { mode: "single" });
            }
            onCanceled?.(child.threadId);
            host.toast?.({ title: "Canceled child thread", description: child.title, tone: "info" });
            onClose();
        }
        catch (err) {
            host.toast?.({
                title: "Could not cancel thread",
                description: err instanceof Error ? err.message : undefined,
                tone: "danger",
            });
        }
        finally {
            setCanceling(false);
        }
    };
    return (_jsx(Drawer, { open: true, onOpenChange: (open) => {
            if (!open)
                onClose();
        }, title: child.title, subtitle: _jsxs("span", { className: "inline-flex items-center gap-2", children: [_jsx("span", { children: agentName }), _jsx(Badge, { tone: STATE_TONE[state], children: STATE_LABEL[state] })] }), widthPx: 400, footer: _jsxs("div", { className: "flex items-center justify-between gap-2", children: [!terminal ? (_jsx(Button, { size: "sm", variant: "ghost", "data-testid": `delegation-child-cancel-${child.threadId}`, loading: canceling, onClick: () => {
                        handleCancel().catch(() => undefined);
                    }, children: "Cancel thread" })) : (_jsx("span", {})), _jsx(Button, { size: "sm", variant: "primary", "data-testid": `delegation-child-open-${child.threadId}`, onClick: handleOpenFull, children: "Open full thread" })] }), children: _jsxs("div", { "data-testid": "delegation-child-slideover", className: "flex flex-col gap-4 px-5 py-4 text-caption text-[var(--eh-text)]", children: [_jsxs("div", { className: "flex items-center gap-3 rounded-[var(--eh-radius-md)] border border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)]/50 p-3", children: [_jsx(CastTile, { role: role, size: 32, radius: 9 }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "truncate text-list font-semibold", children: agentName }), _jsx("div", { className: "text-caption text-[var(--eh-text-muted)]", children: detail?.statusSummary || STATE_LABEL[state] })] }), hasCap && (_jsxs("span", { className: "shrink-0 tabular-nums text-[var(--eh-text-muted)]", children: [fmtUsd(child.budgetSpentCents ?? 0), " / ", fmtUsd(child.budgetAllocatedCents)] }))] }), loading && _jsx("div", { className: "text-[var(--eh-text-faint)]", children: "Loading latest activity\u2026" }), recent.length > 0 ? (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("div", { className: "text-micro font-semibold text-[var(--eh-text-faint)] uppercase tracking-wide", children: "Recent updates" }), recent.map((m) => (_jsxs("div", { className: "rounded-[var(--eh-radius-md)] border border-[var(--eh-border-subtle)] bg-[var(--eh-bg)] px-3 py-2", children: [_jsxs("div", { className: "mb-0.5 flex items-center justify-between text-micro text-[var(--eh-text-faint)]", children: [_jsx("span", { children: m.mine ? "You" : agentName }), _jsx("span", { className: "tabular-nums", children: m.time })] }), _jsx("p", { className: "line-clamp-4 whitespace-pre-wrap text-caption leading-relaxed text-[var(--eh-text)]", children: m.text })] }, m.id)))] })) : !loading ? (_jsxs("div", { className: "flex items-center gap-2 text-[var(--eh-text-faint)]", children: [_jsx(Icon, { name: "message", className: "h-3.5 w-3.5", "aria-hidden": "true" }), _jsx("span", { children: "No messages yet." })] })) : null] }) }));
}
