import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { modeBadgeLabel } from "./agentInfoModel.js";
import { MENTION_CHIP_PALETTE, MentionAvatar, mentionTagColor } from "./AgentMentionChip.js";
import { castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost } from "./types.js";
const MAX_LIST_HEIGHT = 264;
function presenceFromAvailability(status) {
    if (!status)
        return undefined;
    if (status === "busy")
        return "busy";
    if (status === "idle")
        return "waiting";
    return "online";
}
/**
 * The `@` typeahead above the message box: grouped into `In this group` and `Add to group`
 * (1-tap add), scrollable across 60+ bots with crisp 44px rows and a pinned `+ New bot` footer.
 */
export function MentionList({ items, onPick, onInviteOutside, onNewBot, ui: uiOverride }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("MentionList requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const theme = resolveAgentsMobileTheme(ui.theme);
    const { Icon, Pressable, ScrollView, Text, View } = ui;
    const { colors, hairlineWidth, radii, scheme, spacing, warm } = theme;
    if (items.length === 0 && !onInviteOutside && !onNewBot)
        return null;
    const inGroup = items.filter((c) => c.here);
    const canAdd = items.filter((c) => !c.here);
    const hasFooter = Boolean(onNewBot || onInviteOutside);
    const renderRow = (c, index) => {
        const role = c.kind === "person" ? "human" : castRoleFor({ id: c.id, name: c.name });
        const tone = scheme === "dark" ? MENTION_CHIP_PALETTE[role].dark : MENTION_CHIP_PALETTE[role].light;
        const tagColor = mentionTagColor(role, scheme);
        const subtitle = [c.role, c.isGuest && c.homeSpaceName ? c.homeSpaceName : null].filter(Boolean).join(" · ");
        return (_jsxs(Pressable, { testID: `mention-candidate-${c.id}`, onPress: () => onPick(c), accessibilityRole: "menuitem", accessibilityLabel: c.here ? `Mention ${c.name}` : `Add ${c.name} to group and mention them`, style: ({ pressed }) => [
                {
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 6,
                    gap: spacing.sm + 2,
                    paddingHorizontal: spacing.md,
                    minHeight: 44,
                },
                index > 0 ? { borderTopWidth: hairlineWidth, borderTopColor: colors.borderLight } : false,
                pressed ? { backgroundColor: c.here ? tone.fill : colors.surfaceL3 } : false,
            ], children: [_jsx(MentionAvatar, { role: role, name: c.name, size: 24, presence: presenceFromAvailability(c.availabilityStatus), ui: ui }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 6 }, children: [_jsx(Text, { numberOfLines: 1, weight: "500", style: { flexShrink: 1, color: tagColor }, children: `@${c.name}` }), c.isGuest ? (_jsx(View, { style: {
                                        paddingHorizontal: 6,
                                        paddingVertical: 1.5,
                                        borderRadius: 999,
                                        borderWidth: hairlineWidth,
                                        backgroundColor: colors.statusErrorBg,
                                        borderColor: colors.statusError,
                                    }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusErrorText }, children: "Guest" }) })) : null] }), subtitle ? (_jsx(Text, { variant: "caption", tone: "tertiary", numberOfLines: 1, children: subtitle })) : null] }), c.here ? (_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 4 }, children: [c.isLead ? (_jsx(View, { style: {
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 999,
                                borderWidth: hairlineWidth,
                                backgroundColor: colors.statusWarningBg,
                                borderColor: colors.statusWarning,
                            }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusWarningText }, children: "Lead" }) })) : null, c.kind === "agent" && c.mode ? (_jsx(View, { style: {
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 999,
                                borderWidth: hairlineWidth,
                                backgroundColor: colors.surfaceL2,
                                borderColor: colors.borderDefault,
                            }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.textSecondary }, children: modeBadgeLabel(c.mode) }) })) : null] })) : (_jsx(View, { style: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: warm.sun }, children: _jsx(Text, { style: { fontSize: 12, lineHeight: 14, fontWeight: "700", color: warm.sunInk }, children: "+ Add" }) }))] }, `${c.kind}:${c.id}`));
    };
    return (_jsxs(View, { testID: "mention-typeahead", accessibilityRole: "menu", style: {
            borderRadius: radii.md,
            borderWidth: hairlineWidth,
            borderColor: colors.borderDefault,
            backgroundColor: colors.surface,
            overflow: "hidden",
        }, children: [items.length > 0 ? (_jsxs(ScrollView, { testID: "mention-list-scroll", keyboardShouldPersistTaps: "always", nestedScrollEnabled: true, style: { maxHeight: MAX_LIST_HEIGHT }, children: [inGroup.length > 0 ? (_jsxs(View, { testID: "mention-group-in", children: [_jsx(View, { style: {
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    paddingTop: 8,
                                    paddingBottom: 4,
                                    paddingHorizontal: spacing.md,
                                }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 0.4, color: colors.textTertiary }, children: "IN THIS GROUP" }) }), inGroup.map(renderRow)] })) : null, canAdd.length > 0 ? (_jsxs(View, { testID: "mention-group-add", style: inGroup.length > 0 ? { borderTopWidth: hairlineWidth, borderTopColor: colors.borderDefault } : undefined, children: [_jsxs(View, { style: {
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    paddingTop: 8,
                                    paddingBottom: 4,
                                    paddingHorizontal: spacing.md,
                                }, children: [_jsx(Text, { style: { fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 0.4, color: colors.textTertiary }, children: "ADD TO GROUP" }), _jsx(Text, { style: { fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.textTertiary }, children: "1-tap add" })] }), canAdd.map(renderRow)] })) : null] })) : null, hasFooter ? (_jsxs(View, { testID: "mention-list-footer", style: items.length > 0 ? { borderTopWidth: hairlineWidth, borderTopColor: colors.borderDefault } : undefined, children: [onNewBot ? (_jsxs(Pressable, { testID: "mobile-mention-new-bot-btn", onPress: onNewBot, accessibilityRole: "menuitem", accessibilityLabel: "New bot", style: ({ pressed }) => [
                            {
                                flexDirection: "row",
                                alignItems: "center",
                                paddingVertical: 6,
                                gap: spacing.sm + 2,
                                paddingHorizontal: spacing.md,
                                minHeight: 44,
                            },
                            pressed ? { backgroundColor: colors.surfaceRaised } : false,
                        ], children: [_jsx(Icon, { name: "add-circle-outline", size: 20, color: colors.accent }), _jsx(Text, { tone: "accent", weight: "600", children: "+ New bot" })] })) : null, onInviteOutside ? (_jsxs(Pressable, { onPress: onInviteOutside, accessibilityRole: "menuitem", accessibilityLabel: "Invite someone outside", style: ({ pressed }) => [
                            {
                                flexDirection: "row",
                                alignItems: "center",
                                paddingVertical: 6,
                                gap: spacing.md,
                                paddingHorizontal: spacing.md,
                                minHeight: 44,
                            },
                            onNewBot ? { borderTopWidth: hairlineWidth, borderTopColor: colors.borderLight } : false,
                            pressed ? { backgroundColor: colors.surfaceRaised } : false,
                        ], children: [_jsx(Icon, { name: "add", size: 20, color: colors.accent }), _jsx(Text, { tone: "accent", children: "Invite someone outside\u2026" })] })) : null] })) : null] }));
}
