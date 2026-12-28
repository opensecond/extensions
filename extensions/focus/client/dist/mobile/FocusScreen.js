import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { builtinAiLinkLabel, builtinAiPlace, focusExplainer, focusHealthLine, focusOn, focusStatusLine, readingNotice, toggleUpdate, } from "../model.js";
/** Dispatches a typed Focus Mobile navigation target through `onNavigate` or `HostNavigation`. */
export function navigateFocusMobile(target, onNavigate, navigation) {
    if (onNavigate) {
        onNavigate(target);
        return;
    }
    if (!navigation)
        return;
    if (target.kind === "account") {
        navigation.openRoute("Account");
        return;
    }
    if (target.kind === "focus") {
        navigation.openRoute("Focus");
        return;
    }
    navigation.openSettings({ pane: target.group, ...(target.focus ? { section: target.focus } : {}) });
}
/** Settings -> Connections -> Focus screen: explainer, toggle, reading notice, status chip, health line, and Privacy link. */
export function FocusScreen({ ui, config, save, hasAccount, onNavigate, navigation, onHapticSelect, hostUi }) {
    const pull = ui.usePullRefresh(config.refetch);
    if (config.isPending)
        return _jsx(ui.Loading, {});
    if (config.isError || !config.data) {
        const message = config.error?.message ?? "Failed to load Focus settings";
        return (_jsx(ui.ErrorState, { message: message, onRetry: () => {
                config.refetch().catch(() => undefined);
            } }));
    }
    return (_jsx(ui.Screen, { scroll: true, refreshing: pull.refreshing, onRefresh: pull.onRefresh, children: _jsx(FocusScreenContent, { ui: ui, config: config.data, save: save, hasAccount: hasAccount, onNavigate: onNavigate, navigation: navigation, onHapticSelect: onHapticSelect, hostUi: hostUi }) }));
}
function FocusScreenContent({ ui, config, save, hasAccount, onNavigate, navigation, onHapticSelect, hostUi, }) {
    const { colors, radius, spacing } = ui.theme;
    const on = save.isPending && save.variables ? save.variables.enabled : focusOn(config);
    const line = focusStatusLine({ ...config.status, enabled: on });
    const health = on ? focusHealthLine(config.status) : null;
    const notice = readingNotice({ ...config.status, enabled: on }, hasAccount);
    const toggle = (next) => {
        const hapticResult = onHapticSelect?.();
        if (hapticResult && typeof hapticResult.then === "function") {
            hapticResult.catch(() => undefined);
        }
        if (save.isError && hostUi) {
            hostUi.notify({ title: "Focus setting update pending", tone: "neutral" });
        }
        save.mutate(toggleUpdate(next));
    };
    return (_jsxs(ui.View, { style: { gap: spacing.lg }, children: [_jsxs(ui.View, { style: { gap: spacing.xs }, children: [_jsx(ui.Text, { children: focusExplainer[0] }), _jsx(ui.Text, { tone: "secondary", children: focusExplainer[1] })] }), _jsx(ui.Section, { footer: save.isError ? `Not saved: ${save.error?.message ?? "Request failed"}` : undefined, children: _jsx(ui.ListRow, { icon: "layers-outline", title: "Focus", subtitle: on ? "On in every channel" : "Off", trailing: _jsx(ui.Toggle, { value: on, onChange: toggle, label: "Focus", disabled: save.isPending }) }, "on") }), notice ? (_jsxs(ui.View, { testID: "focus-reading-notice", accessibilityRole: "summary", style: {
                    gap: spacing.sm,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.borderDefault,
                    backgroundColor: colors.surfaceL2,
                }, children: [_jsxs(ui.View, { style: { gap: spacing.xs }, children: [_jsx(ui.Text, { variant: "headline", children: notice.title }), _jsx(ui.Text, { variant: "footnote", tone: "secondary", children: notice.line })] }), _jsx(ui.View, { style: { alignSelf: "flex-start" }, children: _jsx(ui.Button, { label: notice.action.label, variant: "secondary", onPress: () => {
                                const to = notice.action.to;
                                if (to === "Account") {
                                    navigateFocusMobile({ kind: "account" }, onNavigate, navigation);
                                }
                                else {
                                    navigateFocusMobile({ kind: "settingsGroup", group: to.group, focus: to.focus }, onNavigate, navigation);
                                }
                            } }) })] })) : null, _jsxs(ui.View, { style: { gap: spacing.xs }, children: [_jsx(ui.Chip, { label: line.text, tone: line.tone, accessibilityLabel: `Focus now: ${line.text}` }), on && line.hint && !notice ? (_jsx(ui.Text, { variant: "footnote", tone: "warning", children: line.hint })) : null, health ? (_jsx(ui.Text, { variant: "footnote", tone: "secondary", children: health })) : null] }), _jsx(ui.Pressable, { accessibilityRole: "link", hitSlop: 8, onPress: () => navigateFocusMobile({ kind: "settingsGroup", group: builtinAiPlace.group, focus: builtinAiPlace.focus }, onNavigate, navigation), style: ({ pressed }) => ({ opacity: pressed ? 0.6 : 1, alignSelf: "flex-start" }), children: _jsx(ui.Text, { variant: "footnote", style: { color: colors.accent }, children: builtinAiLinkLabel }) })] }));
}
export default FocusScreen;
