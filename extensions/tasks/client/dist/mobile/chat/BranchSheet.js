import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { resolveTasksMobileTheme, useOptionalTasksMobileHost } from "../host.js";
/** Proposes a concise default thread title from a parent message's text. */
export function branchTitleFromText(text) {
    const first = text
        .split("\n")
        .map((l) => l.trim())
        .find((l) => l.length > 0) ?? "Follow-up thread";
    const cleaned = first.replace(/^[#*\->\s]+/, "");
    const title = cleaned.length > 0 ? cleaned : first;
    return title.length > 80 ? `${title.slice(0, 80)}…` : title;
}
/** Sheet for branching a chat message into a tracked task and anchored thread. */
export function BranchSheet({ message, host, ui, onBranch, onClose, onBranched }) {
    if (message === null)
        return null;
    return (_jsx(BranchSheetBody, { message: message, host: host, ui: ui, onBranch: onBranch, onClose: onClose, onBranched: onBranched }, message.id));
}
function BranchSheetBody({ message, host: hostOverride, ui: uiProp, onBranch, onClose, onBranched, }) {
    const host = useOptionalTasksMobileHost(hostOverride);
    const ui = uiProp ?? host?.ui;
    const [title, setTitle] = useState(() => branchTitleFromText(message.text));
    const [brief, setBrief] = useState("");
    const [start, setStart] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const submit = () => {
        const trimmedTitle = title.trim();
        if (!trimmedTitle || busy)
            return;
        setBusy(true);
        setError(null);
        const trimmedBrief = brief.trim();
        const request = {
            title: trimmedTitle,
            ...(trimmedBrief.length > 0 ? { brief: trimmedBrief } : {}),
            start,
        };
        const run = async () => {
            if (onBranch)
                return onBranch(message.id, request);
            if (host?.onBranchMessage)
                return host.onBranchMessage(message.id, request);
            if (host?.http) {
                return host.http.post(`/api/messages/${encodeURIComponent(String(message.id))}/branch`, request);
            }
            throw new Error("Branching requires a host HTTP client or onBranch callback.");
        };
        run()
            .then((reply) => {
            if (host?.refreshState) {
                host.refreshState().catch(() => undefined);
            }
            onClose();
            onBranched(reply.room);
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Couldn't branch thread");
        })
            .finally(() => {
            setBusy(false);
        });
    };
    return (_jsx(ui.Sheet, { visible: true, title: "Branch as thread", onClose: onClose, children: _jsxs(ui.View, { testID: "branch-sheet", style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { gap: theme.spacing.xs }, children: [_jsx(ui.Text, { variant: "caption", tone: "secondary", children: "Title" }), _jsx(ui.TextInput, { testID: "branch-sheet-title", value: title, onChangeText: setTitle, placeholder: "Thread title", placeholderTextColor: theme.colors.textTertiary, accessibilityLabel: "Thread title", style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                backgroundColor: theme.colors.background,
                                borderRadius: theme.radius.md,
                                paddingHorizontal: 12,
                                paddingVertical: 10,
                                fontSize: 15,
                                color: theme.colors.text,
                            } })] }), _jsxs(ui.View, { style: { gap: theme.spacing.xs }, children: [_jsx(ui.Text, { variant: "caption", tone: "secondary", children: "Brief (optional)" }), _jsx(ui.TextInput, { testID: "branch-sheet-brief", value: brief, onChangeText: setBrief, multiline: true, placeholder: "Extra instructions", placeholderTextColor: theme.colors.textTertiary, accessibilityLabel: "Extra instructions", style: {
                                borderWidth: 1,
                                borderColor: theme.colors.borderDefault,
                                backgroundColor: theme.colors.background,
                                borderRadius: theme.radius.md,
                                paddingHorizontal: 12,
                                paddingVertical: 10,
                                minHeight: 72,
                                fontSize: 15,
                                color: theme.colors.text,
                            } })] }), _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }, children: [_jsx(ui.Text, { variant: "callout", children: "Start worker immediately" }), ui.Toggle ? (_jsx(ui.Toggle, { value: start, onChange: setStart, label: "Start worker immediately", disabled: busy })) : (_jsx(ui.Chip, { label: start ? "On" : "Off", tone: start ? "accent" : "neutral", selected: start, onPress: () => setStart((v) => !v) }))] }), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null, _jsxs(ui.View, { style: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.Button, { label: "Cancel", variant: "plain", disabled: busy, onPress: onClose }), _jsx(ui.Button, { label: "Branch as thread", onPress: submit, loading: busy, disabled: title.trim() === "" || busy })] })] }) }));
}
export default BranchSheet;
