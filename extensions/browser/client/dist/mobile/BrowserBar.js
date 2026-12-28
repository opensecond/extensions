import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { activeTab, address, addressParts, isSecure, site } from "../model.js";
/** Address bar row sitting above the mobile live browser card. */
export function AddressRow({ uiKit, info, mine, act, }) {
    const { colors, calloutFontSize } = uiKit.theme;
    const { View, Pressable, Text, TextInput, Button, Icon } = uiKit;
    const [editing, setEditing] = useState(false);
    const [typed, setTyped] = useState("");
    const { host, rest } = addressParts(info);
    if (editing) {
        return (_jsxs(View, { style: {
                minHeight: 46,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 14,
                borderBottomWidth: 1,
                borderBottomColor: colors.borderDefault,
            }, children: [_jsx(TextInput, { value: typed, onChangeText: setTyped, autoFocus: true, selectTextOnFocus: true, autoCapitalize: "none", autoCorrect: false, keyboardType: "url", returnKeyType: "go", onSubmitEditing: () => {
                        act({ kind: "go", url: typed });
                        setEditing(false);
                    }, placeholder: "Search or enter website", placeholderTextColor: colors.textTertiary, accessibilityLabel: "Address", style: {
                        flex: 1,
                        minHeight: 40,
                        color: colors.text,
                        ...(calloutFontSize !== undefined ? { fontSize: calloutFontSize } : {}),
                    } }), _jsx(Button, { label: "Cancel", variant: "plain", onPress: () => setEditing(false) })] }));
    }
    return (_jsxs(Pressable, { testID: "browser-address", onPress: () => {
            setTyped(address(info));
            setEditing(true);
        }, disabled: !mine, accessibilityRole: "button", accessibilityLabel: `Address ${site(info)}`, accessibilityHint: mine ? "Type an address" : undefined, style: {
            minHeight: 46,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 14,
            borderBottomWidth: 1,
            borderBottomColor: colors.borderDefault,
        }, children: [_jsx(Icon, { name: isSecure(info) ? "lock-closed-outline" : "globe-outline", size: 15, color: colors.textSecondary }), _jsxs(Text, { numberOfLines: 1, style: { flex: 1, fontSize: 14, color: colors.textSecondary }, children: [_jsx(Text, { style: { fontSize: 14, fontWeight: "500", color: colors.text }, children: host }), rest] }), mine && _jsx(BarIcon, { uiKit: uiKit, icon: "refresh", label: "Reload", size: 18, onPress: () => act({ kind: "reload" }) })] }));
}
/** Bottom toolbar offering navigation, typing toggle, paste, shortcuts, tabs, and Take over / Give back. */
export function BrowserBar({ uiKit, info, mine, act, onTakeOver, typing, onTyping, onPaste, onShortcuts, primary = true, }) {
    const { spacing } = uiKit.theme;
    const { View, Button, ActionSheet } = uiKit;
    const [tabsOpen, setTabsOpen] = useState(false);
    const currentTab = activeTab(info);
    const tabActions = [
        ...(info.tabs ?? []).map((t) => ({
            label: `${t.active ? "✓ " : ""}${t.title || t.url}`,
            icon: "browsers-outline",
            onPress: () => act({ kind: "tab", id: t.id }),
        })),
        { label: "New tab", icon: "add", onPress: () => act({ kind: "newtab" }) },
        ...(currentTab
            ? [
                {
                    label: "Close this tab",
                    icon: "close",
                    destructive: true,
                    onPress: () => act({ kind: "closetab", id: currentTab.id }),
                },
            ]
            : []),
    ];
    return (_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: 14, paddingTop: spacing.sm }, children: [_jsx(BarIcon, { uiKit: uiKit, icon: "chevron-back", label: "Back", onPress: () => act({ kind: "back" }), disabled: !mine }), _jsx(BarIcon, { uiKit: uiKit, icon: "chevron-forward", label: "Forward", onPress: () => act({ kind: "forward" }), disabled: !mine }), _jsx(View, { style: { flex: 1 } }), mine && (_jsxs(_Fragment, { children: [_jsx(BarIcon, { uiKit: uiKit, icon: typing ? "chevron-down-circle-outline" : "keypad-outline", label: typing ? "Hide the keyboard row" : "Type into the page", onPress: onTyping }), _jsx(BarIcon, { uiKit: uiKit, icon: "clipboard-outline", label: "Paste from the phone", onPress: onPaste }), _jsx(BarIcon, { uiKit: uiKit, icon: "options-outline", label: "Shortcuts", onPress: onShortcuts })] })), _jsx(BarIcon, { uiKit: uiKit, icon: "copy-outline", label: `Tabs, ${info.tabs?.length ?? 1}`, onPress: () => setTabsOpen(true), disabled: !mine }), primary ? (_jsxs(_Fragment, { children: [_jsx(View, { style: { flex: 1 } }), mine ? (_jsx(Button, { label: "Give back", icon: "arrow-undo", onPress: () => act({ kind: "handback" }) })) : (_jsx(Button, { label: "Take over", icon: "hand-left-outline", variant: "secondary", onPress: onTakeOver }))] })) : null, _jsx(ActionSheet, { visible: tabsOpen, title: "Tabs", actions: tabActions, onClose: () => setTabsOpen(false) })] }));
}
function BarIcon({ uiKit, icon, label, onPress, disabled = false, size = 22, }) {
    const { colors, minTap = 44 } = uiKit.theme;
    const { Pressable, Icon } = uiKit;
    return (_jsx(Pressable, { onPress: onPress, disabled: disabled, accessibilityRole: "button", accessibilityLabel: label, accessibilityState: { disabled }, style: { width: minTap - 4, height: minTap, alignItems: "center", justifyContent: "center" }, children: _jsx(Icon, { name: icon, size: size, color: disabled ? colors.textTertiary : colors.text }) }));
}
