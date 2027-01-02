import { modeBadgeLabel } from "./agentInfoModel.js";
import { MENTION_CHIP_PALETTE, MentionAvatar, mentionTagColor, type MentionChipRole, type MentionPresence } from "./AgentMentionChip.js";
import type { MentionCandidate } from "./mentions.js";
import { castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost, type AgentsMobileUiKit } from "./types.js";

const MAX_LIST_HEIGHT = 264;

function presenceFromAvailability(status: MentionCandidate["availabilityStatus"]): MentionPresence | undefined {
  if (!status) return undefined;
  if (status === "busy") return "busy";
  if (status === "idle") return "waiting";
  return "online";
}

export interface MentionListProps {
  readonly items: readonly MentionCandidate[];
  readonly onPick: (candidate: MentionCandidate) => void;
  readonly onInviteOutside?: () => void;
  readonly onNewBot?: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * The `@` typeahead above the message box: grouped into `In this group` and `Add to group`
 * (1-tap add), scrollable across 60+ bots with crisp 44px rows and a pinned `+ New bot` footer.
 */
export function MentionList({ items, onPick, onInviteOutside, onNewBot, ui: uiOverride }: MentionListProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("MentionList requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const theme = resolveAgentsMobileTheme(ui.theme);
  const { Icon, Pressable, ScrollView, Text, View } = ui;
  const { colors, hairlineWidth, radii, scheme, spacing, warm } = theme;

  if (items.length === 0 && !onInviteOutside && !onNewBot) return null;
  const inGroup = items.filter((c) => c.here);
  const canAdd = items.filter((c) => !c.here);
  const hasFooter = Boolean(onNewBot || onInviteOutside);

  const renderRow = (c: MentionCandidate, index: number) => {
    const role: MentionChipRole = c.kind === "person" ? "human" : castRoleFor({ id: c.id, name: c.name });
    const tone = scheme === "dark" ? MENTION_CHIP_PALETTE[role].dark : MENTION_CHIP_PALETTE[role].light;
    const tagColor = mentionTagColor(role, scheme);
    const subtitle = [c.role, c.isGuest && c.homeSpaceName ? c.homeSpaceName : null].filter(Boolean).join(" · ");

    return (
      <Pressable
        key={`${c.kind}:${c.id}`}
        testID={`mention-candidate-${c.id}`}
        onPress={() => onPick(c)}
        accessibilityRole="menuitem"
        accessibilityLabel={c.here ? `Mention ${c.name}` : `Add ${c.name} to group and mention them`}
        style={({ pressed }) => [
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
        ]}
      >
        <MentionAvatar role={role} name={c.name} size={24} presence={presenceFromAvailability(c.availabilityStatus)} ui={ui} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text numberOfLines={1} weight="500" style={{ flexShrink: 1, color: tagColor }}>
              {`@${c.name}`}
            </Text>
            {c.isGuest ? (
              <View
                style={{
                  paddingHorizontal: 6,
                  paddingVertical: 1.5,
                  borderRadius: 999,
                  borderWidth: hairlineWidth,
                  backgroundColor: colors.statusErrorBg,
                  borderColor: colors.statusError,
                }}
              >
                <Text style={{ fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusErrorText }}>Guest</Text>
              </View>
            ) : null}
          </View>
          {subtitle ? (
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {c.here ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            {c.isLead ? (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  borderWidth: hairlineWidth,
                  backgroundColor: colors.statusWarningBg,
                  borderColor: colors.statusWarning,
                }}
              >
                <Text style={{ fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusWarningText }}>Lead</Text>
              </View>
            ) : null}
            {c.kind === "agent" && c.mode ? (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  borderWidth: hairlineWidth,
                  backgroundColor: colors.surfaceL2,
                  borderColor: colors.borderDefault,
                }}
              >
                <Text style={{ fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.textSecondary }}>
                  {modeBadgeLabel(c.mode)}
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: warm.sun }}>
            <Text style={{ fontSize: 12, lineHeight: 14, fontWeight: "700", color: warm.sunInk }}>+ Add</Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View
      testID="mention-typeahead"
      accessibilityRole="menu"
      style={{
        borderRadius: radii.md,
        borderWidth: hairlineWidth,
        borderColor: colors.borderDefault,
        backgroundColor: colors.surface,
        overflow: "hidden",
      }}
    >
      {items.length > 0 ? (
        <ScrollView
          testID="mention-list-scroll"
          keyboardShouldPersistTaps="always"
          nestedScrollEnabled
          style={{ maxHeight: MAX_LIST_HEIGHT }}
        >
          {inGroup.length > 0 ? (
            <View testID="mention-group-in">
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingTop: 8,
                  paddingBottom: 4,
                  paddingHorizontal: spacing.md,
                }}
              >
                <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 0.4, color: colors.textTertiary }}>
                  IN THIS GROUP
                </Text>
              </View>
              {inGroup.map(renderRow)}
            </View>
          ) : null}
          {canAdd.length > 0 ? (
            <View
              testID="mention-group-add"
              style={inGroup.length > 0 ? { borderTopWidth: hairlineWidth, borderTopColor: colors.borderDefault } : undefined}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingTop: 8,
                  paddingBottom: 4,
                  paddingHorizontal: spacing.md,
                }}
              >
                <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "600", letterSpacing: 0.4, color: colors.textTertiary }}>
                  ADD TO GROUP
                </Text>
                <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "500", color: colors.textTertiary }}>1-tap add</Text>
              </View>
              {canAdd.map(renderRow)}
            </View>
          ) : null}
        </ScrollView>
      ) : null}
      {hasFooter ? (
        <View
          testID="mention-list-footer"
          style={items.length > 0 ? { borderTopWidth: hairlineWidth, borderTopColor: colors.borderDefault } : undefined}
        >
          {onNewBot ? (
            <Pressable
              testID="mobile-mention-new-bot-btn"
              onPress={onNewBot}
              accessibilityRole="menuitem"
              accessibilityLabel="New bot"
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 6,
                  gap: spacing.sm + 2,
                  paddingHorizontal: spacing.md,
                  minHeight: 44,
                },
                pressed ? { backgroundColor: colors.surfaceRaised } : false,
              ]}
            >
              <Icon name="add-circle-outline" size={20} color={colors.accent} />
              <Text tone="accent" weight="600">
                + New bot
              </Text>
            </Pressable>
          ) : null}
          {onInviteOutside ? (
            <Pressable
              onPress={onInviteOutside}
              accessibilityRole="menuitem"
              accessibilityLabel="Invite someone outside"
              style={({ pressed }) => [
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
              ]}
            >
              <Icon name="add" size={20} color={colors.accent} />
              <Text tone="accent">Invite someone outside…</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
