import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { castRoleFor } from "./cast.js";
import { DelegationChildSlideOver } from "./DelegationChildSlideOver.js";
import { CastTile } from "./TeammateAvatar.js";
import { cn, isDelegationTerminal, useAgentsDesktopHost, useAgentsDesktopUiKit, } from "./types.js";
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
const DOT_CLS = {
    queued: "bg-[var(--eh-text-faint)]",
    running: "bg-[var(--eh-success)] eh-working-dot motion-reduce:animate-none",
    waiting_approval: "bg-[var(--eh-warn)]",
    waiting_children: "bg-[var(--eh-text-muted)]",
    blocked: "bg-[var(--eh-warn)]",
    completed: "bg-[var(--eh-success)]",
    failed: "bg-[var(--eh-danger)]",
    canceled: "bg-[var(--eh-text-faint)]",
};
const PILL_CLS = {
    queued: "text-[var(--eh-text-muted)] bg-[var(--eh-surface-raised)]",
    running: "text-[var(--eh-text)] bg-[var(--eh-surface-raised)]",
    waiting_approval: "text-[var(--eh-warn-text)] bg-[var(--eh-surface-raised)]",
    waiting_children: "text-[var(--eh-text-muted)] bg-[var(--eh-surface-raised)]",
    blocked: "text-[var(--eh-warn-text)] bg-[var(--eh-surface-raised)]",
    completed: "text-[var(--eh-success-text,var(--eh-text))] bg-[var(--eh-surface-raised)]",
    failed: "text-[var(--eh-danger)] bg-[var(--eh-surface-raised)]",
    canceled: "text-[var(--eh-text-faint)] bg-[var(--eh-surface-raised)]",
};
const fmtUsd = (cents) => `$${(cents / 100).toFixed(2)}`;
/** Calm inline rollup card for parallel delegated child Threads. */
export function DelegationGroupCard({ block, roomId, onGroupUpdated, host: hostOverride, ui: uiOverride }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Icon } = useAgentsDesktopUiKit(uiOverride);
    const agents = host.agents ?? host.state?.agents;
    const [selectedChild, setSelectedChild] = useState(null);
    const [canceledIds, setCanceledIds] = useState(() => new Set());
    const [canceling, setCanceling] = useState(false);
    const children = block.children.map((c) => (canceledIds.has(c.threadId) ? { ...c, state: "canceled" } : c));
    const total = Math.max(block.total, children.length, 1);
    const completed = children.filter((c) => c.state === "completed").length;
    const running = children.filter((c) => c.state === "running").length;
    const failed = children.filter((c) => c.state === "failed").length;
    const canceled = children.filter((c) => c.state === "canceled").length;
    const hasActive = children.some((c) => !isDelegationTerminal(c.state));
    const cappedChildren = children.filter((c) => c.budgetAllocatedCents != null && c.budgetAllocatedCents > 0);
    const totalCap = cappedChildren.reduce((sum, c) => sum + (c.budgetAllocatedCents ?? 0), 0);
    const totalSpent = cappedChildren.reduce((sum, c) => sum + (c.budgetSpentCents ?? 0), 0);
    const summaryParts = [];
    if (running > 0)
        summaryParts.push(`${running} running`);
    summaryParts.push(`${completed}/${block.total || children.length} done`);
    if (failed > 0)
        summaryParts.push(`${failed} failed`);
    if (canceled > 0)
        summaryParts.push(`${canceled} canceled`);
    const handleCancelGroup = async () => {
        if (canceling || !hasActive)
            return;
        setCanceling(true);
        try {
            const canceledList = !host.preview && host.api?.cancelDelegation
                ? (await host.api.cancelDelegation(block.parentThreadId, { mode: "cascade" })).canceledThreadIds
                : children.filter((c) => !isDelegationTerminal(c.state)).map((c) => c.threadId);
            setCanceledIds((prev) => new Set([...prev, ...canceledList]));
            onGroupUpdated?.();
            host.toast?.({ title: "Canceled delegated work", tone: "info" });
        }
        catch (err) {
            host.toast?.({
                title: "Could not cancel delegation",
                description: err instanceof Error ? err.message : undefined,
                tone: "danger",
            });
        }
        finally {
            setCanceling(false);
        }
    };
    const progressPct = Math.round(((completed + failed + canceled) / total) * 100);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { "data-testid": "message-block-delegation-group", className: "overflow-hidden rounded-[var(--eh-radius-lg)] border border-[var(--eh-border)] bg-[var(--eh-card-bg)]", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2.5 border-b border-[var(--eh-border-subtle)] px-4 py-3 text-caption", children: [_jsx("b", { className: "text-list font-semibold text-[var(--eh-text)]", children: block.summaryTitle || "Delegated work" }), _jsx("span", { "data-testid": "delegation-group-summary", className: "tabular-nums text-[var(--eh-text-faint)]", children: summaryParts.join(" · ") }), totalCap > 0 && (_jsxs("span", { "data-testid": "delegation-group-budget", className: "tabular-nums text-[var(--eh-text-faint)]", children: ["\u00B7 ", fmtUsd(totalSpent), " / ", fmtUsd(totalCap)] })), _jsxs("span", { className: "ml-auto flex items-center gap-2.5", children: [_jsx("span", { "aria-hidden": "true", className: "block h-1 w-16 overflow-hidden rounded-full bg-[var(--eh-surface-raised)]", children: _jsx("span", { className: "block h-full bg-[var(--eh-text)] transition-[width] duration-200", style: { width: `${progressPct}%` } }) }), hasActive && (_jsx("button", { type: "button", "data-testid": "delegation-group-cancel", disabled: canceling, onClick: () => {
                                            handleCancelGroup().catch(() => undefined);
                                        }, className: "text-caption font-medium text-[var(--eh-text-muted)] transition-colors hover:text-[var(--eh-text)] disabled:opacity-50", children: canceling ? "Canceling…" : "Cancel" }))] })] }), _jsx("ul", { className: "flex flex-col divide-y divide-[var(--eh-border-subtle)]", children: children.map((child) => {
                            const agent = child.assigneeAgentId ? agents?.find((a) => a.id === child.assigneeAgentId) : undefined;
                            const agentName = agent?.name ?? child.assigneeAgentId ?? "Unassigned";
                            const role = castRoleFor(agent ?? { id: child.assigneeAgentId ?? "main", name: agentName });
                            const hasCap = child.budgetAllocatedCents != null && child.budgetAllocatedCents > 0;
                            return (_jsx("li", { children: _jsxs("button", { type: "button", "data-testid": `delegation-child-${child.threadId}`, onClick: () => setSelectedChild(child), className: "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--eh-hover)]", children: [_jsx(CastTile, { role: role, size: 24, radius: 7 }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "block truncate text-list font-medium text-[var(--eh-text)]", children: child.title }), _jsxs("span", { className: "block truncate text-caption text-[var(--eh-text-faint)]", children: [agentName, hasCap ? ` · ${fmtUsd(child.budgetSpentCents ?? 0)} / ${fmtUsd(child.budgetAllocatedCents)}` : ""] })] }), _jsxs("span", { "data-testid": `delegation-child-state-${child.threadId}`, className: cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-micro font-medium", PILL_CLS[child.state]), children: [_jsx("span", { "aria-hidden": "true", className: cn("h-1.5 w-1.5 rounded-full", DOT_CLS[child.state]) }), _jsx("span", { children: STATE_LABEL[child.state] })] }), _jsx(Icon, { name: "chevron-right", className: "h-3.5 w-3.5 shrink-0 text-[var(--eh-text-faint)]", "aria-hidden": "true" })] }) }, child.threadId));
                        }) })] }), selectedChild && (_jsx(DelegationChildSlideOver, { child: selectedChild, roomId: roomId, host: hostOverride, ui: uiOverride, onClose: () => setSelectedChild(null), onCanceled: (tid) => {
                    setCanceledIds((prev) => new Set([...prev, tid]));
                    onGroupUpdated?.();
                } }))] }));
}
