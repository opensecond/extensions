import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useAgentsMobileHost, useAgentsSafeAreaInsets } from "./types.js";
/** Default zero-form hatch starter chips shown inside `HatchBotSheet`. */
export const HATCH_SUGGESTION_CHIPS = [
    "Watch my Stripe account and alert me on churn",
    "Review open PRs every morning and flag risks",
    "Summarize urgent inbox threads and calendar conflicts",
];
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readNonEmptyString(value) {
    if (typeof value !== "string")
        return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}
function readOptionalNullableString(value) {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    return typeof value === "string" ? value : undefined;
}
function readOptionalNullablePositiveInt(value) {
    if (value === undefined)
        return undefined;
    if (value === null)
        return null;
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}
/** Safely normalizes a raw flat or `{ kind, payload }` `bot_hatched` message block. */
export function parseBotHatchedBlock(raw) {
    if (!isRecord(raw))
        return null;
    if (raw.kind !== "bot_hatched")
        return null;
    const obj = "payload" in raw && raw.payload !== undefined ? (isRecord(raw.payload) ? raw.payload : null) : raw;
    if (!obj)
        return null;
    const agentId = readNonEmptyString(obj.agentId);
    const name = readNonEmptyString(obj.name);
    const purpose = readNonEmptyString(obj.purpose);
    if (!agentId || !name || !purpose)
        return null;
    const avatar = readOptionalNullableString(obj.avatar);
    const accent = readOptionalNullableString(obj.accent);
    const dmRoomId = readOptionalNullablePositiveInt(obj.dmRoomId);
    const suggestedConnector = readOptionalNullableString(obj.suggestedConnector);
    return {
        kind: "bot_hatched",
        agentId,
        name,
        purpose,
        ...(avatar !== undefined ? { avatar } : {}),
        ...(accent !== undefined ? { accent } : {}),
        ...(dmRoomId !== undefined ? { dmRoomId } : {}),
        ...(suggestedConnector !== undefined ? { suggestedConnector } : {}),
    };
}
/** Zero-form `+ New bot` chat sheet with starter chips and an inline hatched bot preview. */
export function HatchBotSheet({ visible, onClose, spaceId, roomId, onHatch, onConnect, onOpenChat, onLater, initialHatched = null, host: hostOverride, }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const theme = resolveAgentsMobileTheme(ui.theme);
    const insets = useAgentsSafeAreaInsets(ui);
    const { ActivityIndicator, Icon, Modal, Pressable, ScrollView, Text, TextInput, View } = ui;
    const { colors, hairlineWidth, minTap, radii, spacing, warm } = theme;
    const [prompt, setPrompt] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [hatched, setHatched] = useState(initialHatched);
    const resetAndClose = () => {
        setError(null);
        setSubmitting(false);
        setPrompt("");
        setHatched(initialHatched);
        onClose();
    };
    const hatchViaClient = async (trimmed) => {
        if (!host.client) {
            throw new Error("No Agents API client is configured.");
        }
        const response = await host.client.hatch({
            prompt: trimmed,
            ...(spaceId !== undefined ? { spaceId } : {}),
            ...(roomId !== undefined ? { roomId } : {}),
        });
        const parsed = parseBotHatchedBlock(response.block) ?? parseBotHatchedBlock({ kind: "bot_hatched", payload: response.block });
        if (parsed)
            return parsed;
        return {
            kind: "bot_hatched",
            agentId: response.agent.id,
            name: response.agent.name,
            purpose: trimmed,
            dmRoomId: response.dmRoomId ?? null,
        };
    };
    const handleSubmit = async (overridePrompt) => {
        const trimmed = (overridePrompt ?? prompt).trim();
        if (!trimmed || submitting)
            return;
        setError(null);
        setSubmitting(true);
        try {
            const result = onHatch ? await onHatch(trimmed) : await hatchViaClient(trimmed);
            setHatched(result);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not hatch bot");
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleLater = () => {
        if (hatched && onLater)
            onLater(hatched);
        resetAndClose();
    };
    const borderColor = colors.borderDefault;
    const sunFill = warm.sun;
    const sunInk = warm.sunInk;
    return (_jsx(Modal, { visible: visible, transparent: true, animationType: "slide", onRequestClose: resetAndClose, statusBarTranslucent: true, navigationBarTranslucent: true, children: _jsxs(View, { style: { flex: 1 }, children: [_jsx(Pressable, { style: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }, onPress: resetAndClose, accessibilityLabel: "Close", accessibilityRole: "button" }), _jsxs(View, { testID: "mobile-hatch-bot-sheet", style: {
                        maxHeight: "86%",
                        backgroundColor: colors.surface,
                        borderTopLeftRadius: radii.lg,
                        borderTopRightRadius: radii.lg,
                        paddingTop: spacing.md,
                        paddingBottom: insets.bottom + spacing.md,
                    }, children: [_jsxs(View, { style: {
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                borderBottomWidth: hairlineWidth,
                                paddingHorizontal: spacing.lg,
                                paddingBottom: spacing.sm,
                                borderBottomColor: borderColor,
                            }, children: [_jsxs(View, { style: { flex: 1, gap: 2 }, children: [_jsx(Text, { variant: "headline", children: "What should your new bot do?" }), _jsx(Text, { variant: "footnote", tone: "secondary", children: "Describe it in one sentence \u2014 no forms required." })] }), _jsx(Pressable, { onPress: resetAndClose, accessibilityRole: "button", accessibilityLabel: "Close new bot sheet", hitSlop: 8, style: ({ pressed }) => ({
                                        width: 32,
                                        height: 32,
                                        alignItems: "center",
                                        justifyContent: "center",
                                        backgroundColor: colors.surfaceRaised,
                                        borderRadius: radii.pill,
                                        opacity: pressed ? 0.65 : 1,
                                    }), children: _jsx(Icon, { name: "close", size: 16, color: colors.textSecondary }) })] }), _jsx(ScrollView, { keyboardShouldPersistTaps: "handled", contentContainerStyle: { padding: spacing.lg, gap: spacing.md }, children: hatched ? (_jsxs(View, { testID: "mobile-hatch-bot-preview", style: {
                                    borderWidth: hairlineWidth,
                                    backgroundColor: colors.surfaceRaised,
                                    borderColor,
                                    borderRadius: radii.md,
                                    padding: spacing.md,
                                    gap: spacing.md,
                                }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, children: [_jsx(View, { style: {
                                                    width: 44,
                                                    height: 44,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    flexShrink: 0,
                                                    backgroundColor: colors.surface,
                                                    borderRadius: radii.sm,
                                                }, children: _jsx(TeammateAvatar, { role: castRoleFor({ id: hatched.agentId, name: hatched.name }), name: hatched.name, size: 32, ui: ui }) }), _jsxs(View, { style: { flex: 1 }, children: [_jsx(Text, { variant: "callout", weight: "600", numberOfLines: 1, style: { color: colors.text }, children: hatched.name }), _jsx(Text, { variant: "footnote", tone: "secondary", children: hatched.purpose })] })] }), hatched.suggestedConnector ? (_jsx(Text, { variant: "caption", tone: "tertiary", children: `Suggested connector: ${hatched.suggestedConnector}` })) : null, _jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }, children: [_jsx(Pressable, { testID: "mobile-hatch-bot-connect", onPress: () => {
                                                    onConnect?.(hatched);
                                                    resetAndClose();
                                                }, accessibilityRole: "button", accessibilityLabel: `Connect ${hatched.name}`, style: ({ pressed }) => ({
                                                    flexGrow: 1,
                                                    minWidth: 96,
                                                    minHeight: minTap,
                                                    borderWidth: hairlineWidth,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    paddingHorizontal: 14,
                                                    backgroundColor: sunFill,
                                                    borderColor: "transparent",
                                                    borderRadius: radii.pill,
                                                    opacity: pressed ? 0.78 : 1,
                                                }), children: _jsx(Text, { variant: "footnote", weight: "600", style: { color: sunInk }, children: "Connect" }) }), _jsx(Pressable, { testID: "mobile-hatch-bot-open-chat", onPress: () => {
                                                    onOpenChat?.(hatched);
                                                    resetAndClose();
                                                }, accessibilityRole: "button", accessibilityLabel: `Open chat with ${hatched.name}`, style: ({ pressed }) => ({
                                                    flexGrow: 1,
                                                    minWidth: 96,
                                                    minHeight: minTap,
                                                    borderWidth: hairlineWidth,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    paddingHorizontal: 14,
                                                    backgroundColor: colors.surface,
                                                    borderColor,
                                                    borderRadius: radii.pill,
                                                    opacity: pressed ? 0.72 : 1,
                                                }), children: _jsx(Text, { variant: "footnote", weight: "600", style: { color: colors.text }, children: "Open chat" }) }), _jsx(Pressable, { testID: "mobile-hatch-bot-later", onPress: handleLater, accessibilityRole: "button", accessibilityLabel: "Later", style: ({ pressed }) => ({
                                                    minHeight: minTap,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    paddingHorizontal: 12,
                                                    opacity: pressed ? 0.65 : 1,
                                                }), children: _jsx(Text, { variant: "footnote", weight: "600", tone: "secondary", children: "Later" }) })] })] })) : (_jsxs(_Fragment, { children: [_jsx(View, { testID: "mobile-hatch-bot-chips", style: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, children: HATCH_SUGGESTION_CHIPS.slice(0, 3).map((chip, idx) => (_jsx(Pressable, { testID: `mobile-hatch-bot-chip-${idx}`, onPress: () => setPrompt(chip), accessibilityRole: "button", accessibilityLabel: chip, style: ({ pressed }) => ({
                                                borderWidth: hairlineWidth,
                                                paddingHorizontal: 12,
                                                paddingVertical: 8,
                                                minHeight: 36,
                                                justifyContent: "center",
                                                backgroundColor: colors.surfaceRaised,
                                                borderColor,
                                                borderRadius: radii.pill,
                                                opacity: pressed ? 0.72 : 1,
                                            }), children: _jsx(Text, { variant: "footnote", tone: "primary", numberOfLines: 1, children: chip }) }, chip))) }), _jsx(TextInput, { testID: "mobile-hatch-bot-input", value: prompt, onChangeText: setPrompt, multiline: true, editable: !submitting, placeholder: "e.g. Watch my inbox and draft replies before 9am", placeholderTextColor: colors.textTertiary, style: {
                                            borderWidth: hairlineWidth,
                                            minHeight: 88,
                                            paddingHorizontal: 12,
                                            paddingVertical: 10,
                                            fontSize: 15,
                                            lineHeight: 21,
                                            textAlignVertical: "top",
                                            color: colors.text,
                                            backgroundColor: colors.surfaceRaised,
                                            borderColor,
                                            borderRadius: radii.md,
                                        }, accessibilityLabel: "Describe what your new bot should do" }), error ? (_jsx(Text, { testID: "mobile-hatch-bot-error", variant: "footnote", tone: "danger", children: error })) : null, submitting ? (_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, children: [_jsx(ActivityIndicator, { size: "small", color: colors.accent }), _jsx(Text, { variant: "footnote", tone: "secondary", children: "Hatching your bot\u2026" })] })) : null, _jsx(Pressable, { testID: "mobile-hatch-bot-submit", disabled: submitting || prompt.trim() === "", onPress: () => {
                                            handleSubmit().catch(() => undefined);
                                        }, accessibilityRole: "button", accessibilityLabel: "Create bot", accessibilityState: { disabled: submitting || prompt.trim() === "", busy: submitting }, style: ({ pressed }) => ({
                                            minHeight: minTap,
                                            alignSelf: "stretch",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            paddingHorizontal: 24,
                                            paddingVertical: 8,
                                            backgroundColor: pressed ? warm.sunPressed : sunFill,
                                            borderRadius: radii.pill,
                                            opacity: submitting || prompt.trim() === "" ? 0.5 : 1,
                                        }), children: submitting ? (_jsx(ActivityIndicator, { size: "small", color: sunInk })) : (_jsx(Text, { variant: "headline", align: "center", style: { color: sunInk }, children: "Create bot" })) })] })) })] })] }) }));
}
