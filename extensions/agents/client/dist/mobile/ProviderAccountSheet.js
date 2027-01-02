import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { accountKey } from "./modelPickerDial.js";
import { resolveAgentsMobileTheme, useAgentsSafeAreaInsets, useOptionalAgentsMobileHost } from "./types.js";
const SUN = "#FFB84D";
const SUN_INK = "#1B1712";
function CheckTick({ ui }) {
    const { Path, Svg, View } = ui;
    return (_jsx(View, { style: {
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: SUN,
            alignItems: "center",
            justifyContent: "center",
        }, children: _jsx(Svg, { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", children: _jsx(Path, { d: "M5 12.5 9.5 17 19 7.5", stroke: SUN_INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" }) }) }));
}
/**
 * Pure sheet body rendered inside `ProviderAccountSheet` and directly in UI tests.
 * Covers single-Space selection, multi-Space grouped selection, signed-out inline Sign in,
 * and Add-provider-to-Space (`Sign in to an account` / `Share <Account>`).
 */
export function ProviderAccountSheetContent({ mode, agentName, accountView, isDark, busy = false, onPickAccount, onSignInAccount, onAddNewAccount, onShareAccount, ui: uiOverride, }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("ProviderAccountSheetContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
    const { Pressable, Text, View } = ui;
    const ink = isDark ? "#F5F2EC" : "#1B1712";
    const muted = isDark ? "#B2ABA1" : "#645B50";
    const line = isDark ? "rgba(255, 248, 238, 0.1)" : "rgba(40, 28, 12, 0.09)";
    const well = isDark ? "rgba(255, 248, 238, 0.08)" : "rgba(40, 28, 12, 0.07)";
    const bar = isDark ? "rgba(245, 242, 236, 0.34)" : "rgba(27, 23, 18, 0.28)";
    if (mode === "add") {
        const space = accountView.targetSpace;
        return (_jsxs(View, { testID: "provider-add-sheet", children: [_jsx(View, { style: { width: 38, height: 5, borderRadius: 9, alignSelf: "center", marginBottom: 16, backgroundColor: bar } }), _jsx(Text, { accessibilityRole: "header", style: { fontSize: 21, lineHeight: 26, fontWeight: "600", letterSpacing: -0.6, paddingHorizontal: 24, color: ink }, children: `Add ${accountView.providerLabel} to ${space.name}` }), _jsx(Text, { style: { fontSize: 15, lineHeight: 20, paddingHorizontal: 24, paddingTop: 4, paddingBottom: 10, color: muted }, children: `${space.name} has no ${accountView.providerLabel} account yet.` }), _jsx(Pressable, { testID: "add-sheet-sign-in", disabled: busy, onPress: () => onAddNewAccount(space.id), accessibilityRole: "button", style: ({ pressed }) => ({
                        minHeight: 62,
                        paddingHorizontal: 24,
                        paddingVertical: 10,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 14,
                        opacity: pressed ? 0.72 : 1,
                    }), children: _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: "Sign in to an account" }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: `Only ${space.name} will use it` })] }) }), accountView.shareableFromOtherSpaces.map((option) => (_jsx(Pressable, { testID: `add-sheet-share-${option.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, disabled: busy, onPress: () => onShareAccount(space.id, option), accessibilityRole: "button", style: ({ pressed }) => ({
                        minHeight: 62,
                        paddingHorizontal: 24,
                        paddingVertical: 10,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 14,
                        borderTopWidth: hairlineWidth,
                        borderTopColor: line,
                        opacity: pressed ? 0.72 : 1,
                    }), children: _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: `Share ${option.name}` }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: `${space.name} chats will use it up too` })] }) }, accountKey(option.device, option.instanceId))))] }));
    }
    const multi = accountView.multiSpace;
    return (_jsxs(View, { testID: "provider-account-sheet", children: [_jsx(View, { style: { width: 38, height: 5, borderRadius: 9, alignSelf: "center", marginBottom: 16, backgroundColor: bar } }), _jsx(Text, { accessibilityRole: "header", style: { fontSize: 21, lineHeight: 26, fontWeight: "600", letterSpacing: -0.6, paddingHorizontal: 24, color: ink }, children: multi ? `${accountView.providerLabel} accounts` : `${accountView.providerLabel} account` }), _jsx(Text, { style: { fontSize: 15, lineHeight: 20, paddingHorizontal: 24, paddingTop: 4, paddingBottom: 10, color: muted }, children: multi ? "Each Space only uses its own." : `When one runs out, ${agentName} uses another.` }), accountView.spaces.map((spaceGroup) => {
                const showAuto = spaceGroup.accounts.length > 1;
                const autoChecked = spaceGroup.pinnedKey === null;
                const autoSub = spaceGroup.activeAccount
                    ? spaceGroup.pinnedKey
                        ? "Picks one with room"
                        : `On ${spaceGroup.activeAccount.name} now`
                    : "None has room now";
                return (_jsxs(View, { testID: `account-sheet-space-${spaceGroup.spaceId}`, children: [multi ? (_jsx(Text, { style: {
                                fontSize: 13.5,
                                lineHeight: 18,
                                fontWeight: "600",
                                paddingHorizontal: 24,
                                paddingTop: 14,
                                paddingBottom: 2,
                                color: muted,
                            }, children: `${spaceGroup.spaceName} Space` })) : null, _jsxs(View, { accessibilityRole: showAuto ? "radiogroup" : undefined, accessibilityLabel: spaceGroup.spaceName, children: [spaceGroup.accounts.length === 0 ? (_jsx(Pressable, { testID: `account-sheet-add-${spaceGroup.spaceId}`, disabled: busy, onPress: () => onAddNewAccount(spaceGroup.spaceId), accessibilityRole: "button", style: ({ pressed }) => ({
                                        minHeight: 62,
                                        paddingHorizontal: 24,
                                        paddingVertical: 10,
                                        flexDirection: "row",
                                        alignItems: "center",
                                        gap: 14,
                                        opacity: pressed ? 0.72 : 1,
                                    }), children: _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: `Add ${accountView.providerLabel} to ${spaceGroup.spaceName}` }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: `Sign in to use ${accountView.providerLabel} in ${spaceGroup.spaceName}` })] }) })) : null, showAuto ? (_jsxs(Pressable, { testID: `account-option-${spaceGroup.spaceId}-auto`, disabled: busy, onPress: () => onPickAccount(spaceGroup.spaceId, null), accessibilityRole: "radio", accessibilityState: { checked: autoChecked }, style: ({ pressed }) => ({
                                        minHeight: 62,
                                        paddingHorizontal: 24,
                                        paddingVertical: 10,
                                        flexDirection: "row",
                                        alignItems: "center",
                                        gap: 14,
                                        opacity: pressed ? 0.72 : 1,
                                    }), children: [_jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: "Automatic" }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: autoSub })] }), autoChecked ? _jsx(CheckTick, { ui: ui }) : null] })) : null, spaceGroup.accounts.map((acct, index) => {
                                    const key = accountKey(acct.device, acct.instanceId);
                                    const checked = spaceGroup.pinnedKey === key;
                                    const needsTopRule = showAuto || index > 0;
                                    const ruleStyle = needsTopRule ? { borderTopWidth: hairlineWidth, borderTopColor: line } : undefined;
                                    if (acct.signedOut) {
                                        return (_jsxs(View, { testID: `account-option-signed-out-${index}`, style: [
                                                {
                                                    minHeight: 62,
                                                    paddingHorizontal: 24,
                                                    paddingVertical: 10,
                                                    flexDirection: "row",
                                                    alignItems: "center",
                                                    gap: 14,
                                                },
                                                ruleStyle,
                                            ], children: [_jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: acct.name }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: "Signed out" })] }), _jsx(Pressable, { testID: `account-signin-pill-${index}`, disabled: busy, onPress: () => onSignInAccount(acct), accessibilityRole: "button", accessibilityLabel: `Sign in to ${acct.name}`, style: ({ pressed }) => ({
                                                        minHeight: 44,
                                                        paddingHorizontal: 16,
                                                        borderRadius: 999,
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        backgroundColor: well,
                                                        opacity: pressed ? 0.72 : 1,
                                                    }), children: _jsx(Text, { style: { fontSize: 14.5, lineHeight: 19, fontWeight: "600", color: ink }, children: "Sign in" }) })] }, key));
                                    }
                                    if (spaceGroup.accounts.length < 2) {
                                        return (_jsx(View, { testID: `account-option-single-${spaceGroup.spaceId}`, style: [
                                                {
                                                    minHeight: 62,
                                                    paddingHorizontal: 24,
                                                    paddingVertical: 10,
                                                    flexDirection: "row",
                                                    alignItems: "center",
                                                    gap: 14,
                                                },
                                                ruleStyle,
                                            ], children: _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: acct.name }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: acct.roomLabel })] }) }, key));
                                    }
                                    return (_jsxs(Pressable, { testID: `account-option-${spaceGroup.spaceId}-${index}`, disabled: busy, onPress: () => onPickAccount(spaceGroup.spaceId, { device: acct.device, instanceId: acct.instanceId }), accessibilityRole: "radio", accessibilityState: { checked }, style: ({ pressed }) => [
                                            {
                                                minHeight: 62,
                                                paddingHorizontal: 24,
                                                paddingVertical: 10,
                                                flexDirection: "row",
                                                alignItems: "center",
                                                gap: 14,
                                                opacity: pressed ? 0.72 : 1,
                                            },
                                            ruleStyle,
                                        ], children: [_jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", color: ink }, children: acct.name }), _jsx(Text, { style: { fontSize: 14, lineHeight: 19, marginTop: 2, color: muted }, children: acct.roomLabel })] }), checked ? _jsx(CheckTick, { ui: ui }) : null] }, key));
                                })] })] }, spaceGroup.spaceId));
            })] }));
}
/** Modal bottom sheet wrapping `ProviderAccountSheetContent` with scrim dismiss. */
export function ProviderAccountSheet({ visible, onClose, isDark, ui: uiOverride, ...rest }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("ProviderAccountSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const insets = useAgentsSafeAreaInsets(ui);
    const { Modal, Pressable, ScrollView, View } = ui;
    const sheetBg = isDark ? "#211E1B" : "#FFFFFF";
    const scrim = isDark ? "rgba(0, 0, 0, 0.6)" : "rgba(40, 28, 12, 0.34)";
    return (_jsx(Modal, { visible: visible, transparent: true, animationType: "slide", onRequestClose: onClose, children: _jsxs(View, { style: { flex: 1, justifyContent: "flex-end" }, children: [_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: "Close sheet", onPress: onClose, style: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: scrim } }), _jsx(View, { style: {
                        maxHeight: "88%",
                        borderTopLeftRadius: 30,
                        borderTopRightRadius: 30,
                        paddingTop: 10,
                        overflow: "hidden",
                        backgroundColor: sheetBg,
                        paddingBottom: Math.max(insets.bottom, 20) + 14,
                    }, children: _jsx(ScrollView, { bounces: false, showsVerticalScrollIndicator: false, children: _jsx(ProviderAccountSheetContent, { isDark: isDark, ui: ui, ...rest }) }) })] }) }));
}
