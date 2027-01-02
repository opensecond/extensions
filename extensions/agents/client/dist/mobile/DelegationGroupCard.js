import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { isDelegationTerminal } from "@opensecond/api-types";
import { avatarTileBg } from "./spaceTeammates.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost } from "./types.js";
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
const fmtUsd = (cents) => `$${(cents / 100).toFixed(2)}`;
/** Calm inline rollup card for parallel delegated child Threads, styled with Morning/Evening tokens. */
export function DelegationGroupCard({ block, agents, onOpenThread, onCancelGroup, canceling = false, ui: uiOverride, }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("DelegationGroupCard requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { colors, hairlineWidth, radii, scheme, spacing, warm } = resolveAgentsMobileTheme(ui.theme);
    const { Icon, Pressable, Text, View } = ui;
    const children = block.children;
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
    const stateColor = (state) => {
        if (state === "running")
            return colors.working;
        if (state === "completed")
            return colors.done;
        if (state === "waiting_approval" || state === "blocked")
            return colors.statusWarning;
        if (state === "failed")
            return colors.danger;
        return colors.textTertiary;
    };
    const cardBg = scheme === "dark" ? colors.surfaceL1 : colors.surface;
    const badgeBg = scheme === "dark" ? colors.surfaceL3 : colors.controlFill;
    const progressPct = Math.min(100, Math.round(((completed + failed + canceled) / total) * 100));
    return (_jsxs(View, { testID: "delegation-group-card", style: {
            borderWidth: hairlineWidth,
            overflow: "hidden",
            backgroundColor: cardBg,
            borderColor: warm.glassEdge,
            borderRadius: radii.lg,
        }, children: [_jsxs(View, { style: {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    borderBottomWidth: hairlineWidth,
                    borderBottomColor: warm.glassEdge,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm + 2,
                }, children: [_jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsx(Text, { variant: "caption", weight: "600", numberOfLines: 1, style: { color: colors.text }, children: block.summaryTitle || "Delegated work" }), _jsx(Text, { testID: "delegation-group-summary", variant: "caption", tone: "secondary", style: { fontVariant: ["tabular-nums"] }, children: `${summaryParts.join(" · ")}${totalCap > 0 ? ` · ${fmtUsd(totalSpent)} / ${fmtUsd(totalCap)}` : ""}` })] }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsx(View, { style: { width: 44, height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: badgeBg }, children: _jsx(View, { style: { height: "100%", borderRadius: 2, backgroundColor: colors.text, width: `${progressPct}%` } }) }), hasActive && onCancelGroup ? (_jsx(Pressable, { testID: "delegation-group-cancel", disabled: canceling, onPress: () => {
                                    Promise.resolve(onCancelGroup(block.parentThreadId)).catch(() => undefined);
                                }, accessibilityRole: "button", accessibilityLabel: "Cancel delegated work", hitSlop: 8, style: ({ pressed }) => ({ opacity: canceling || pressed ? 0.5 : 1 }), children: _jsx(Text, { variant: "caption", weight: "600", style: { color: colors.textSecondary }, children: canceling ? "Canceling…" : "Cancel" }) })) : null] })] }), children.map((child, idx) => {
                const agent = child.assigneeAgentId ? agents?.find((a) => a.id === child.assigneeAgentId) : undefined;
                const agentName = agent?.name ?? child.assigneeAgentId ?? "Unassigned";
                const role = castRoleFor({ id: child.assigneeAgentId ?? "main", name: agentName, lead: child.assigneeAgentId === "main" });
                const hasCap = child.budgetAllocatedCents != null && child.budgetAllocatedCents > 0;
                const dotColor = stateColor(child.state);
                return (_jsxs(Pressable, { testID: `delegation-child-${child.threadId}`, onPress: onOpenThread ? () => onOpenThread(child.threadId) : undefined, accessibilityRole: onOpenThread ? "button" : undefined, accessibilityLabel: `${child.title}, ${agentName}, ${STATE_LABEL[child.state]}`, style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm + 2,
                        backgroundColor: pressed && onOpenThread ? colors.surfaceL3 : "transparent",
                        borderTopColor: warm.glassEdge,
                        borderTopWidth: idx > 0 ? hairlineWidth : 0,
                    }), children: [_jsx(View, { style: {
                                width: 30,
                                height: 30,
                                borderRadius: 9,
                                alignItems: "center",
                                justifyContent: "center",
                                backgroundColor: avatarTileBg(role, scheme),
                            }, children: _jsx(TeammateAvatar, { role: role, name: agentName, size: 24, ui: ui }) }), _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 1 }, children: [_jsx(Text, { variant: "caption", weight: "600", numberOfLines: 1, style: { color: colors.text }, children: child.title }), _jsx(Text, { variant: "caption", tone: "tertiary", numberOfLines: 1, style: { fontVariant: ["tabular-nums"] }, children: hasCap ? `${agentName} · ${fmtUsd(child.budgetSpentCents ?? 0)} / ${fmtUsd(child.budgetAllocatedCents)}` : agentName })] }), _jsxs(View, { testID: `delegation-child-state-${child.threadId}`, style: {
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                borderRadius: 999,
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                backgroundColor: badgeBg,
                            }, children: [_jsx(View, { style: { width: 6, height: 6, borderRadius: 3, backgroundColor: dotColor } }), _jsx(Text, { variant: "caption", weight: "600", style: { color: colors.textSecondary }, children: STATE_LABEL[child.state] })] }), onOpenThread ? _jsx(Icon, { name: "chevron-forward", size: 14, color: colors.textTertiary }) : null] }, child.threadId));
            })] }));
}
