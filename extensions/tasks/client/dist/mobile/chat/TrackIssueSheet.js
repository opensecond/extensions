import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { resolveTasksMobileTheme, useOptionalTasksMobileHost } from "../host.js";
import { findLocalDuplicates } from "./issuesChannel.js";
/**
 * Sheet opened when holding a chat message to track it in `# issues`.
 * Runs a duplicate check first (server endpoint with local stem-overlap fallback) so the owner can
 * choose "Same thing" (merge) or "It is new" instead of creating duplicate tickets.
 */
export function TrackIssueSheet({ message, spaceId, roomId, existingIssues, host: hostOverride, ui: uiProp, checkDuplicate, onTrack, onClose, }) {
    const host = useOptionalTasksMobileHost(hostOverride);
    const ui = uiProp ?? host?.ui;
    const resolvedIssues = existingIssues ?? host?.state?.issues;
    const [checking, setChecking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [duplicate, setDuplicate] = useState(null);
    const [prevMsgId, setPrevMsgId] = useState(message?.id ?? null);
    const messageId = message?.id ?? null;
    if (messageId !== prevMsgId) {
        setPrevMsgId(messageId);
        setDuplicate(null);
        setChecking(messageId !== null);
        setBusy(false);
        setError(null);
    }
    useEffect(() => {
        if (!message)
            return undefined;
        let cancelled = false;
        const check = async () => {
            if (checkDuplicate) {
                return checkDuplicate(message.text, spaceId);
            }
            if (host) {
                const res = await host.api.issues.checkDuplicate({ text: message.text, ...(spaceId != null ? { spaceId } : {}) });
                return (res.duplicates ?? []).map((m) => ({
                    id: m.id,
                    key: m.key,
                    title: m.title,
                    status: m.status,
                }));
            }
            return findLocalDuplicates(message.text, resolvedIssues, spaceId);
        };
        check()
            .then((matches) => {
            if (!cancelled)
                setDuplicate(matches[0] ?? null);
        })
            .catch(() => {
            if (!cancelled) {
                const fallback = findLocalDuplicates(message.text, resolvedIssues, spaceId)[0];
                setDuplicate(fallback ? { id: fallback.id, key: fallback.key, title: fallback.title, status: fallback.status } : null);
            }
        })
            .finally(() => {
            if (!cancelled)
                setChecking(false);
        });
        return () => {
            cancelled = true;
        };
    }, [message, spaceId, resolvedIssues, checkDuplicate, host]);
    if (!ui || !message)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const submit = (opts) => {
        if (busy)
            return;
        setBusy(true);
        setError(null);
        const params = {
            messageId: message.id,
            text: message.text,
            spaceId,
            channelId: roomId,
            ...(opts.mergeIntoTaskId != null ? { mergeIntoTaskId: opts.mergeIntoTaskId } : {}),
            ...(opts.forceNew !== undefined ? { forceNew: opts.forceNew } : {}),
        };
        const run = async () => {
            if (onTrack) {
                await onTrack(params);
            }
            else if (host) {
                await host.api.issues.track({
                    text: params.text,
                    channelId: params.channelId,
                    messageId: params.messageId,
                    ...(params.spaceId != null ? { spaceId: params.spaceId } : {}),
                    ...(params.mergeIntoTaskId != null ? { mergeIntoTaskId: params.mergeIntoTaskId } : {}),
                    ...(params.forceNew !== undefined ? { forceNew: params.forceNew } : {}),
                });
                await host.refreshState?.();
            }
            else {
                throw new Error("Tracking an issue requires a host bridge or onTrack callback.");
            }
        };
        run()
            .then(() => {
            onClose();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not track this issue");
        })
            .finally(() => {
            setBusy(false);
        });
    };
    return (_jsx(ui.Sheet, { visible: true, title: "Track in # issues", onClose: onClose, children: _jsxs(ui.View, { testID: "track-issue-sheet", style: { gap: 10 }, children: [_jsx(ui.Text, { numberOfLines: 4, style: { fontSize: 16, lineHeight: 22, fontWeight: "500", color: theme.colors.text }, children: message.text.trim() }), checking ? (_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }, children: [_jsx(ui.Icon, { name: "search-outline", size: 16, color: theme.colors.textSecondary }), _jsx(ui.Text, { style: { fontSize: 15, color: theme.colors.textSecondary }, children: "Checking open issues\u2026" })] })) : duplicate ? (_jsxs(ui.View, { style: { gap: 10 }, children: [_jsxs(ui.View, { style: {
                                borderWidth: 1,
                                borderRadius: theme.radius.lg,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                gap: 3,
                                backgroundColor: theme.colors.surfaceL2,
                                borderColor: theme.colors.borderDefault,
                            }, children: [_jsx(ui.Text, { style: { fontSize: 13, fontWeight: "600", color: theme.warm.waitingInk }, children: `Sounds like ${duplicate.key}` }), _jsx(ui.Text, { numberOfLines: 2, style: { fontSize: 15, fontWeight: "600", lineHeight: 21, color: theme.colors.text }, children: duplicate.title })] }), _jsx(ui.Pressable, { testID: "track-dup-merge", disabled: busy, onPress: () => submit({ mergeIntoTaskId: duplicate.id }), accessibilityRole: "button", accessibilityLabel: "Same thing", style: ({ pressed }) => ({
                                height: 52,
                                borderRadius: theme.radius.pill,
                                alignItems: "center",
                                justifyContent: "center",
                                paddingHorizontal: 16,
                                backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
                                opacity: busy ? 0.55 : 1,
                            }), children: _jsx(ui.Text, { style: { fontSize: 16, fontWeight: "600", color: theme.warm.sunInk }, children: "Same thing" }) }), _jsx(ui.Pressable, { testID: "track-dup-new", disabled: busy, onPress: () => submit({ forceNew: true }), accessibilityRole: "button", accessibilityLabel: "It is new", style: ({ pressed }) => ({
                                height: 52,
                                borderRadius: theme.radius.pill,
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                alignItems: "center",
                                justifyContent: "center",
                                paddingHorizontal: 16,
                                backgroundColor: pressed ? theme.colors.surfaceL3 : "transparent",
                                opacity: busy ? 0.55 : 1,
                            }), children: _jsx(ui.Text, { style: { fontSize: 16, fontWeight: "600", color: theme.colors.text }, children: "It is new" }) })] })) : (_jsx(ui.Pressable, { testID: "track-issue-confirm", disabled: busy, onPress: () => submit({ forceNew: false }), accessibilityRole: "button", accessibilityLabel: "Track it in # issues", style: ({ pressed }) => ({
                        height: 52,
                        borderRadius: theme.radius.pill,
                        alignItems: "center",
                        justifyContent: "center",
                        paddingHorizontal: 16,
                        backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
                        opacity: busy ? 0.55 : 1,
                    }), children: _jsx(ui.Text, { style: { fontSize: 16, fontWeight: "600", color: theme.warm.sunInk }, children: busy ? "Tracking…" : "Track it in # issues" }) })), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", align: "center", children: error })) : null, _jsx(ui.Pressable, { testID: "track-issue-cancel", disabled: busy, onPress: onClose, accessibilityRole: "button", accessibilityLabel: "Cancel", style: ({ pressed }) => ({
                        height: 50,
                        borderRadius: theme.radius.pill,
                        borderWidth: 1,
                        borderColor: theme.colors.borderDefault,
                        alignItems: "center",
                        justifyContent: "center",
                        paddingHorizontal: 16,
                        backgroundColor: pressed ? theme.colors.surfaceL3 : "transparent",
                    }), children: _jsx(ui.Text, { style: { fontSize: 16, fontWeight: "600", color: theme.colors.text }, children: "Cancel" }) })] }) }));
}
export default TrackIssueSheet;
