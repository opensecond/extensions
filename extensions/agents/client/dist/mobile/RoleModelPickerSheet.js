import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ROLE_COPY, groupPickerEngines } from "./agentModels.js";
import { resolveAgentsMobileTheme, triggerAgentsHaptic, useOptionalAgentsMobileHost, } from "./types.js";
/**
 * Pure inner content of the role model picker sub-sheet: renders the 1-line role explanation, connected engine groups,
 * active checkmark, and inline `Thinking` segmented pill bar underneath the selected model.
 */
export function RoleModelPickerContent({ role, instances, selectedModelId, selectedDriver, selectedThinkingLevel, busy = false, onPick, onClearWork, ui: uiOverride, host: hostOverride, }) {
    const host = useOptionalAgentsMobileHost(hostOverride);
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("RoleModelPickerContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { colors, hairlineWidth, minTap, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
    const { BrandLogo, Card, Icon, Pressable, ScrollView, SettingsCard, Text, View } = ui;
    const groups = groupPickerEngines(instances);
    const copy = ROLE_COPY[role];
    const trackBg = scheme === "dark" ? colors.surfaceL2 : colors.surfaceRaised;
    const renderCard = (children) => SettingsCard ? (_jsx(SettingsCard, { inset: 16, children: children })) : (_jsx(Card, { style: {
            borderRadius: 18,
            borderWidth: hairlineWidth,
            borderColor: warm.glassEdge,
            backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
            overflow: "hidden",
        }, children: children }));
    return (_jsxs(ScrollView, { contentContainerStyle: { paddingHorizontal: 16, paddingBottom: 28, gap: 16 }, children: [_jsx(Text, { testID: "role-picker-subtitle", style: { fontSize: 13.5, lineHeight: 19, paddingHorizontal: 4, color: colors.textSecondary }, children: copy.pickerSubtitle }), groups.length === 0
                ? renderCard(_jsxs(View, { style: { paddingHorizontal: 16, paddingVertical: 16, gap: 4 }, children: [_jsx(Text, { style: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text }, children: "No connected models" }), _jsx(Text, { style: { fontSize: 12.5, lineHeight: 17, color: colors.textSecondary }, children: "Connect an AI provider to assign a model to this role." })] }))
                : groups.map((group) => (_jsxs(View, { testID: `engine-group-${group.key}`, style: { gap: 8 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 6 }, children: [group.brand && BrandLogo ? (_jsx(View, { style: { width: 18, height: 18, alignItems: "center", justifyContent: "center" }, children: _jsx(BrandLogo, { brand: group.brand, size: 16, ink: colors.text }) })) : (_jsx(Icon, { name: "hardware-chip-outline", size: 16, color: colors.textSecondary })), _jsx(Text, { style: { fontSize: 13.5, lineHeight: 18, fontWeight: "600", letterSpacing: -0.1, color: colors.text }, children: group.label }), group.deviceSummary ? (_jsx(Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 18, fontWeight: "500", flexShrink: 1, color: colors.textTertiary }, children: `· ${group.deviceSummary}` })) : null] }), renderCard(group.models.map((entry) => {
                            const isSelected = selectedModelId === entry.model.id &&
                                (!selectedDriver || selectedDriver.toLowerCase() === entry.instance.driver.toLowerCase());
                            const activeLevel = selectedThinkingLevel ?? entry.defaultThinking;
                            return (_jsx(ModelRow, { entry: entry, selected: isSelected, activeLevel: activeLevel, busy: busy, trackBg: trackBg, edgeColor: warm.glassEdge, minTap: minTap, ui: ui, onSelect: () => {
                                    triggerAgentsHaptic(host, "select");
                                    onPick({
                                        instance: entry.instance,
                                        modelId: entry.model.id,
                                        thinkingLevel: isSelected ? activeLevel : entry.defaultThinking,
                                    });
                                }, onSelectLevel: (level) => {
                                    triggerAgentsHaptic(host, "select");
                                    onPick({
                                        instance: entry.instance,
                                        modelId: entry.model.id,
                                        thinkingLevel: level,
                                    });
                                } }, entry.model.id));
                        }))] }, group.key))), role === "work" && onClearWork ? (_jsx(View, { style: { gap: 8 }, children: renderCard(_jsxs(Pressable, { testID: "role-picker-clear-work", disabled: busy, onPress: onClearWork, accessibilityRole: "button", accessibilityLabel: "Use Space worker policy", style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        minHeight: 58,
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        gap: 12,
                        backgroundColor: pressed ? colors.surfaceL3 : "transparent",
                    }), children: [_jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsx(Text, { style: { fontSize: 15.5, lineHeight: 21, letterSpacing: -0.25, color: colors.text }, children: "Use Space default" }), _jsx(Text, { style: { fontSize: 12.5, lineHeight: 17, color: colors.textSecondary }, children: "Follow the Space worker policy instead of a fixed model" })] }), selectedModelId === null ? _jsx(Icon, { name: "checkmark", size: 18, color: colors.text }) : null] })) })) : null] }));
}
function ModelRow({ entry, selected, activeLevel, busy, trackBg, edgeColor, minTap, ui, onSelect, onSelectLevel, }) {
    const { colors } = resolveAgentsMobileTheme(ui.theme);
    const { Icon, Pressable, Text, View } = ui;
    return (_jsxs(View, { testID: `picker-model-${entry.model.id}`, style: { paddingVertical: 2, backgroundColor: selected ? colors.surfaceL3 : "transparent" }, children: [_jsxs(Pressable, { disabled: busy, onPress: onSelect, accessibilityRole: "button", accessibilityState: { selected }, accessibilityLabel: entry.model.name, style: ({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    minHeight: minTap + 6,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    gap: 12,
                    opacity: pressed ? 0.72 : 1,
                }), children: [_jsxs(View, { style: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 15.5, lineHeight: 21, letterSpacing: -0.25, color: colors.text, fontWeight: selected ? "600" : "500" }, children: entry.model.name }), entry.model.isDefault && !selected ? (_jsx(Text, { style: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.textTertiary }, children: "Default" })) : null] }), selected ? _jsx(Icon, { name: "checkmark-circle", size: 22, color: colors.brand }) : null] }), selected && entry.thinkingChoices.length > 0 ? (_jsxs(View, { testID: "thinking-pill-bar", style: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2, gap: 8 }, children: [_jsx(Text, { style: {
                            fontSize: 11.5,
                            lineHeight: 15,
                            fontWeight: "600",
                            letterSpacing: 0.4,
                            textTransform: "uppercase",
                            color: colors.textSecondary,
                        }, children: "Thinking" }), _jsx(View, { accessibilityRole: "radiogroup", accessibilityLabel: "Thinking level", style: {
                            flexDirection: "row",
                            alignItems: "center",
                            borderRadius: 12,
                            borderWidth: 1,
                            padding: 3,
                            gap: 2,
                            backgroundColor: trackBg,
                            borderColor: edgeColor,
                        }, children: entry.thinkingChoices.map((choice) => {
                            const active = choice.value === activeLevel;
                            return (_jsx(Pressable, { testID: `thinking-pill-${choice.value}`, disabled: busy, onPress: () => onSelectLevel(choice.value), accessibilityRole: "radio", accessibilityState: { checked: active }, accessibilityLabel: `${choice.label} thinking`, style: {
                                    flex: 1,
                                    minHeight: 34,
                                    borderRadius: 9,
                                    alignItems: "center",
                                    justifyContent: "center",
                                    paddingHorizontal: 6,
                                    backgroundColor: active ? colors.brand : "transparent",
                                }, children: _jsx(Text, { numberOfLines: 1, style: {
                                        fontSize: 13,
                                        lineHeight: 17,
                                        letterSpacing: -0.1,
                                        color: active ? colors.onBrand : colors.textSecondary,
                                        fontWeight: active ? "600" : "500",
                                    }, children: choice.label }) }, choice.value));
                        }) })] })) : null] }));
}
/** Role Model Picker Sub-Sheet (`Chat & Orchestration` or `Threads & Deep Work`). */
export function RoleModelPickerSheet({ visible, onClose, ui: uiOverride, host: hostOverride, ...rest }) {
    const host = useOptionalAgentsMobileHost(hostOverride);
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("RoleModelPickerSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { Sheet } = ui;
    return (_jsx(Sheet, { visible: visible, title: ROLE_COPY[rest.role].title, onClose: onClose, right: { label: "Done", strong: true, onPress: onClose }, children: _jsx(RoleModelPickerContent, { ui: ui, host: hostOverride, ...rest }) }));
}
