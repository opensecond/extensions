import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { settleProposal } from "../../api.js";
import { resolveTasksMobileTheme, triggerHostHaptic, useOptionalTasksMobileHost, } from "../host.js";
import { proposalLabel, proposalLine, proposalSubtitle } from "./proposals.js";
/**
 * Assistant-proposed tasks rendered under a chat answer: a tile, title and subtitle, a sun Waiting pill while pending,
 * scope preview box, and Not now / Start actions. Start transitions in place to "Started · View thread";
 * Not now folds to a muted "Skipped" line.
 */
export function ProposalCards({ room, proposals, host: hostOverride, ui: uiProp, http: httpProp, onSettle, onOpenThread, onOpenTask, }) {
    const host = useOptionalTasksMobileHost(hostOverride);
    const ui = uiProp ?? host?.ui;
    const http = httpProp ?? host?.http;
    const [settled, setSettled] = useState({});
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(null);
    if (!ui || proposals.length === 0)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const handleSettle = (proposal, action) => {
        if (busy)
            return;
        setBusy({ id: proposal.id, action });
        setError(null);
        if (host)
            triggerHostHaptic(host, "select");
        const run = async () => {
            if (onSettle) {
                const next = await onSettle(room, proposal.id, action);
                if (next) {
                    setSettled((cur) => ({ ...cur, [proposal.id]: next }));
                }
                else {
                    setSettled((cur) => ({ ...cur, [proposal.id]: { ...proposal, state: action === "start" ? "started" : "dismissed" } }));
                }
            }
            else if (http) {
                const reply = await settleProposal(http, room, proposal.id, action);
                setSettled((cur) => ({ ...cur, [proposal.id]: reply.proposal }));
            }
            else {
                throw new Error("Proposal settlement requires a host HTTP client or onSettle callback.");
            }
            await host?.refreshState?.();
        };
        run()
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not update proposal");
        })
            .finally(() => {
            setBusy(null);
        });
    };
    return (_jsxs(ui.View, { style: { alignSelf: "stretch", gap: 10 }, children: [proposals.map((given) => {
                const p = settled[given.id] ?? given;
                if (p.state === "dismissed") {
                    return (_jsx(ui.Text, { testID: `proposal-${p.id}`, variant: "footnote", tone: "tertiary", numberOfLines: 1, children: `Skipped · ${p.title}` }, p.id));
                }
                const thread = p.threadRoom ?? null;
                const waiting = p.state !== "started";
                const line = proposalLine(p);
                return (_jsxs(ui.Card, { testID: `proposal-${p.id}`, style: {
                        padding: 14,
                        borderRadius: 24,
                        borderWidth: 1,
                        borderColor: theme.colors.borderDefault,
                        backgroundColor: theme.colors.surface,
                        gap: 10,
                    }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: 11 }, children: [_jsx(ui.View, { style: {
                                        width: 36,
                                        height: 36,
                                        borderRadius: 11,
                                        borderWidth: 1,
                                        borderColor: theme.colors.borderDefault,
                                        backgroundColor: theme.colors.surfaceL2,
                                        alignItems: "center",
                                        justifyContent: "center",
                                    }, children: _jsx(ui.Icon, { name: p.kind === "routine" ? "time-outline" : "chatbubbles-outline", size: 19, color: theme.colors.text }) }), _jsxs(ui.View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(ui.Text, { numberOfLines: 2, style: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }, children: p.title }), _jsx(ui.Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 17, color: theme.colors.textSecondary }, children: proposalSubtitle(p) })] }), waiting ? (_jsxs(ui.View, { testID: `proposal-waiting-${p.id}`, accessibilityLabel: `${proposalLabel(p).toLowerCase()}: ${p.title}`, style: {
                                        flexDirection: "row",
                                        alignItems: "center",
                                        gap: 6,
                                        height: 24,
                                        borderRadius: theme.radius.pill,
                                        borderWidth: 1,
                                        paddingHorizontal: 9,
                                        backgroundColor: theme.warm.sunFill,
                                        borderColor: theme.warm.sunLine,
                                    }, children: [_jsx(ui.View, { style: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.warm.sun } }), _jsx(ui.Text, { style: { fontSize: 12, lineHeight: 16, fontWeight: "600", color: theme.warm.waitingInk }, children: "Waiting" })] })) : null] }), line && line !== p.title ? (_jsx(ui.View, { style: {
                                borderRadius: 14,
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                backgroundColor: theme.colors.surfaceL2,
                                paddingHorizontal: 12,
                                paddingVertical: 9,
                            }, children: _jsx(ui.Text, { numberOfLines: 3, style: { fontSize: 13, lineHeight: 18, color: theme.colors.textSecondary }, children: line }) })) : null, p.state === "started" ? (_jsxs(ui.Pressable, { testID: `proposal-view-${p.id}`, disabled: typeof thread !== "number" && typeof p.taskId !== "number", onPress: () => {
                                if (typeof thread === "number") {
                                    if (onOpenThread) {
                                        onOpenThread(thread);
                                        return;
                                    }
                                    if (host?.onOpenThread) {
                                        host.onOpenThread(thread, { push: true });
                                        return;
                                    }
                                }
                                if (typeof p.taskId === "number") {
                                    if (onOpenTask) {
                                        onOpenTask(p.taskId, thread);
                                        return;
                                    }
                                    host?.onOpenTask?.(p.taskId, thread);
                                }
                            }, accessibilityRole: "button", accessibilityHint: "Opens this thread", style: ({ pressed }) => ({
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                paddingTop: 4,
                                opacity: pressed ? 0.7 : 1,
                            }), children: [_jsx(ui.Icon, { name: "checkmark", size: 14, color: theme.colors.done }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", children: "Started \u00B7" }), _jsx(ui.Text, { variant: "footnote", weight: "600", children: "View thread" }), _jsx(ui.Icon, { name: "arrow-forward", size: 13, color: theme.colors.text })] })) : (_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: 8 }, children: [_jsx(ui.Pressable, { testID: `proposal-dismiss-${p.id}`, disabled: busy?.id === p.id, onPress: () => handleSettle(p, "dismiss"), accessibilityRole: "button", accessibilityLabel: "Not now", style: ({ pressed }) => ({
                                        height: 44,
                                        borderRadius: theme.radius.pill,
                                        borderWidth: 1,
                                        borderColor: theme.colors.borderHeavy,
                                        paddingHorizontal: 18,
                                        alignItems: "center",
                                        justifyContent: "center",
                                        opacity: pressed || busy?.id === p.id ? 0.6 : 1,
                                    }), children: _jsx(ui.Text, { style: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }, children: "Not now" }) }), _jsx(ui.Pressable, { testID: `proposal-start-${p.id}`, disabled: busy !== null, onPress: () => handleSettle(p, "start"), accessibilityRole: "button", accessibilityLabel: "Start", accessibilityState: { busy: busy?.id === p.id && busy.action === "start" }, style: ({ pressed }) => ({
                                        flex: 1,
                                        height: 44,
                                        borderRadius: theme.radius.pill,
                                        paddingHorizontal: 18,
                                        alignItems: "center",
                                        justifyContent: "center",
                                        backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
                                        opacity: busy !== null && busy.id !== p.id ? 0.6 : 1,
                                    }), children: _jsx(ui.Text, { style: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.warm.sunInk }, children: busy?.id === p.id && busy.action === "start" ? "Starting…" : "Start" }) })] }))] }, p.id));
            }), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null] }));
}
export default ProposalCards;
