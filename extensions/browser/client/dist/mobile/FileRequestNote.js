import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
function defaultUploadName(picked, nowMs) {
    const name = picked.name?.trim();
    if (name)
        return name;
    return `upload-${nowMs}`;
}
/** Banner rendered when the remote browser page asks for a file upload. */
export function FileRequestNote({ uiKit, onUploadFile, onSent, }) {
    const { colors, radius, spacing } = uiKit.theme;
    const { View, Icon, Text, Button, ActionSheet, filePicker, validateUploadUri, formatUploadName } = uiKit;
    const [choosing, setChoosing] = useState(false);
    const [sending, setSending] = useState(null);
    const [failed, setFailed] = useState(null);
    const send = async (picked) => {
        if (!picked)
            return;
        if (!onUploadFile) {
            setFailed("File upload isn't available here.");
            return;
        }
        const name = formatUploadName ? formatUploadName(picked, Date.now()) : defaultUploadName(picked, Date.now());
        const refused = validateUploadUri?.(picked.uri) ?? null;
        if (refused) {
            setFailed(refused);
            return;
        }
        setSending(name);
        setFailed(null);
        try {
            await onUploadFile(picked.uri, name);
            onSent();
        }
        catch {
            setFailed("It didn't go up. Try again.");
        }
        finally {
            setSending(null);
        }
    };
    const pickPhoto = () => {
        if (!filePicker) {
            setFailed("Photo picker isn't available here.");
            return;
        }
        filePicker
            .pickPhoto()
            .then((picked) => send(picked))
            .catch(() => setFailed("It didn't go up. Try again."));
    };
    const pickFile = () => {
        if (!filePicker) {
            setFailed("File picker isn't available here.");
            return;
        }
        filePicker
            .pickFile()
            .then((picked) => send(picked))
            .catch(() => setFailed("It didn't go up. Try again."));
    };
    return (_jsxs(View, { style: {
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            padding: spacing.sm,
            paddingLeft: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
        }, children: [_jsx(Icon, { name: "attach", color: colors.working }), _jsx(Text, { variant: "callout", weight: "500", style: { flex: 1 }, children: sending ? `Sending ${sending}…` : (failed ?? "The page wants a file") }), _jsx(Button, { label: "Choose\u2026", onPress: () => setChoosing(true), loading: sending !== null }), _jsx(ActionSheet, { visible: choosing, actions: [
                    { label: "Photos", icon: "images-outline", onPress: pickPhoto },
                    { label: "Files", icon: "folder-outline", onPress: pickFile },
                ], onClose: () => setChoosing(false) })] }));
}
