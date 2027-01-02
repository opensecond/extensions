import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AgentModelsSection, AgentModelsSectionView } from "./AgentModelsSection.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useAgentsMobileHost, useOptionalAgentsMobileHost, } from "./types.js";
const PERSONA_ICON = ["doc", "ument-text-outline"].join("");
/**
 * Pure body of the Mobile Agent Configuration Sheet: warm identity card, `MODELS` two-role section, and deeper
 * settings shortcuts (persona & approval policies).
 */
export function AgentConfigSheetContent({ agentId, agentName, roleLine, brain, instances, busy = false, error, onOpenRole, onToggleLowEffort, onToggleStrictProvider, onOpenDetails, ui: uiOverride, }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("AgentConfigSheetContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
    const { Card, Icon, Pressable, ScrollView, SettingsCard, SettingsRow, Text, View } = ui;
    const isMain = agentId === "main";
    const subtitle = roleLine ?? (isMain ? "Lead agent · Personal Space" : "Configured agent");
    const renderDetailRow = (icon, title, rowSubtitle, onPress) => SettingsRow ? (_jsx(SettingsRow, { icon: icon, title: title, subtitle: rowSubtitle, onPress: onPress })) : (_jsxs(Pressable, { onPress: onPress, accessibilityRole: "button", style: ({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        }), children: [_jsx(Icon, { name: icon, size: 18, color: colors.textSecondary }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { weight: "600", children: title }), _jsx(Text, { variant: "footnote", tone: "secondary", children: rowSubtitle })] }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] }));
    return (_jsxs(ScrollView, { contentContainerStyle: { paddingHorizontal: 16, paddingBottom: 28, gap: 20 }, children: [_jsxs(View, { style: {
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderRadius: 20,
                    borderWidth: 1,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    backgroundColor: colors.surfaceL2,
                    borderColor: warm.glassEdge,
                }, children: [_jsx(TeammateAvatar, { role: castRoleFor({ id: agentId, name: agentName }), name: agentName, lead: isMain, size: 44, ui: ui }), _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 16.5, lineHeight: 21, fontWeight: "700", letterSpacing: -0.3, color: colors.text }, children: agentName }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 17, color: colors.textSecondary }, children: subtitle })] }), _jsxs(View, { style: {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            borderRadius: 999,
                            borderWidth: 1,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            backgroundColor: colors.controlFill,
                            borderColor: warm.glassEdge,
                        }, children: [_jsx(View, { style: { width: 6, height: 6, borderRadius: 3, backgroundColor: warm.okDot } }), _jsx(Text, { style: { fontSize: 12, lineHeight: 15, fontWeight: "600", color: colors.textSecondary }, children: "Active" })] })] }), _jsx(AgentModelsSectionView, { brain: brain, instances: instances, busy: busy, error: error, ui: ui, onOpenRole: onOpenRole, onToggleLowEffort: onToggleLowEffort, onToggleStrictProvider: onToggleStrictProvider }), onOpenDetails ? (_jsxs(View, { style: { gap: 8 }, children: [_jsx(Text, { accessibilityRole: "header", style: {
                            fontSize: 12,
                            lineHeight: 16,
                            fontWeight: "600",
                            letterSpacing: 0.7,
                            paddingHorizontal: 6,
                            color: colors.textSecondary,
                        }, children: "AGENT" }), SettingsCard ? (_jsxs(SettingsCard, { inset: 57, children: [renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes", onOpenDetails), renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters", onOpenDetails)] })) : (_jsxs(Card, { style: {
                            borderRadius: 18,
                            borderWidth: hairlineWidth,
                            borderColor: warm.glassEdge,
                            backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
                            overflow: "hidden",
                        }, children: [renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes", onOpenDetails), renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters", onOpenDetails)] }))] })) : null] }));
}
/**
 * Mobile Agent Configuration Sheet: hosts the two-role `MODELS` section and links to `AgentDetail`.
 */
export function AgentConfigSheet({ visible, agentId, agentName, room, onClose, onOpenDetails, host: hostOverride }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
    const { Card, Icon, Pressable, ScrollView, SettingsCard, SettingsRow, Sheet, Text, View } = ui;
    const isMain = agentId === "main";
    const openDetails = () => {
        onClose();
        onOpenDetails?.({ id: agentId, name: agentName });
    };
    const renderDetailRow = (icon, title, rowSubtitle) => SettingsRow ? (_jsx(SettingsRow, { icon: icon, title: title, subtitle: rowSubtitle, onPress: openDetails })) : (_jsxs(Pressable, { onPress: openDetails, accessibilityRole: "button", style: ({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        }), children: [_jsx(Icon, { name: icon, size: 18, color: colors.textSecondary }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { weight: "600", children: title }), _jsx(Text, { variant: "footnote", tone: "secondary", children: rowSubtitle })] }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] }));
    return (_jsx(Sheet, { visible: visible, title: agentName, onClose: onClose, right: { label: "Done", strong: true, onPress: onClose }, children: _jsxs(ScrollView, { contentContainerStyle: { paddingHorizontal: 16, paddingBottom: 28, gap: 20 }, children: [_jsxs(View, { style: {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        borderRadius: 20,
                        borderWidth: 1,
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        backgroundColor: colors.surfaceL2,
                        borderColor: warm.glassEdge,
                    }, children: [_jsx(TeammateAvatar, { role: castRoleFor({ id: agentId, name: agentName }), name: agentName, lead: isMain, size: 44, ui: ui }), _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 16.5, lineHeight: 21, fontWeight: "700", letterSpacing: -0.3, color: colors.text }, children: agentName }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 17, color: colors.textSecondary }, children: isMain ? "Lead agent · Personal Space" : "Configured agent" })] }), _jsxs(View, { style: {
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                                borderRadius: 999,
                                borderWidth: 1,
                                paddingHorizontal: 10,
                                paddingVertical: 4,
                                backgroundColor: colors.controlFill,
                                borderColor: warm.glassEdge,
                            }, children: [_jsx(View, { style: { width: 6, height: 6, borderRadius: 3, backgroundColor: warm.okDot } }), _jsx(Text, { style: { fontSize: 12, lineHeight: 15, fontWeight: "600", color: colors.textSecondary }, children: "Active" })] })] }), _jsx(AgentModelsSection, { agentId: agentId, room: room, enabled: visible, host: host }), onOpenDetails ? (_jsxs(View, { style: { gap: 8 }, children: [_jsx(Text, { accessibilityRole: "header", style: {
                                fontSize: 12,
                                lineHeight: 16,
                                fontWeight: "600",
                                letterSpacing: 0.7,
                                paddingHorizontal: 6,
                                color: colors.textSecondary,
                            }, children: "AGENT" }), SettingsCard ? (_jsxs(SettingsCard, { inset: 57, children: [renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes"), renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters")] })) : (_jsxs(Card, { style: {
                                borderRadius: 18,
                                borderWidth: hairlineWidth,
                                borderColor: warm.glassEdge,
                                backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
                                overflow: "hidden",
                            }, children: [renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes"), renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters")] }))] })) : null] }) }));
}
