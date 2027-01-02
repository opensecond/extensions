import type { AgentBrainView, PickerInstance } from "@opensecond/api-types";
import type { AgentModelRole } from "./agentModels.js";
import { AgentModelsSection, AgentModelsSectionView } from "./AgentModelsSection.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import {
  resolveAgentsMobileTheme,
  useAgentsMobileHost,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

const PERSONA_ICON = ["doc", "ument-text-outline"].join("");

export interface AgentConfigSheetViewProps {
  readonly agentId: string;
  readonly agentName: string;
  readonly roleLine?: string;
  readonly brain: AgentBrainView | null;
  readonly instances: readonly PickerInstance[];
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onOpenRole: (role: AgentModelRole) => void;
  readonly onToggleLowEffort: (value: boolean) => void;
  readonly onToggleStrictProvider: (value: boolean) => void;
  readonly onOpenDetails?: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * Pure body of the Mobile Agent Configuration Sheet: warm identity card, `MODELS` two-role section, and deeper
 * settings shortcuts (persona & approval policies).
 */
export function AgentConfigSheetContent({
  agentId,
  agentName,
  roleLine,
  brain,
  instances,
  busy = false,
  error,
  onOpenRole,
  onToggleLowEffort,
  onToggleStrictProvider,
  onOpenDetails,
  ui: uiOverride,
}: AgentConfigSheetViewProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("AgentConfigSheetContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
  const { Card, Icon, Pressable, ScrollView, SettingsCard, SettingsRow, Text, View } = ui;
  const isMain = agentId === "main";
  const subtitle = roleLine ?? (isMain ? "Lead agent · Personal Space" : "Configured agent");

  const renderDetailRow = (icon: string, title: string, rowSubtitle: string, onPress: () => void) =>
    SettingsRow ? (
      <SettingsRow icon={icon} title={title} subtitle={rowSubtitle} onPress={onPress} />
    ) : (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 14,
          paddingVertical: 13,
          backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        })}
      >
        <Icon name={icon} size={18} color={colors.textSecondary} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="600">{title}</Text>
          <Text variant="footnote" tone="secondary">
            {rowSubtitle}
          </Text>
        </View>
        <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
      </Pressable>
    );

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 28, gap: 20 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          borderRadius: 20,
          borderWidth: 1,
          paddingHorizontal: 14,
          paddingVertical: 12,
          backgroundColor: colors.surfaceL2,
          borderColor: warm.glassEdge,
        }}
      >
        <TeammateAvatar role={castRoleFor({ id: agentId, name: agentName })} name={agentName} lead={isMain} size={44} ui={ui} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontSize: 16.5, lineHeight: 21, fontWeight: "700", letterSpacing: -0.3, color: colors.text }}>
            {agentName}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, color: colors.textSecondary }}>
            {subtitle}
          </Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            borderRadius: 999,
            borderWidth: 1,
            paddingHorizontal: 10,
            paddingVertical: 4,
            backgroundColor: colors.controlFill,
            borderColor: warm.glassEdge,
          }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: warm.okDot }} />
          <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "600", color: colors.textSecondary }}>Active</Text>
        </View>
      </View>

      <AgentModelsSectionView
        brain={brain}
        instances={instances}
        busy={busy}
        error={error}
        ui={ui}
        onOpenRole={onOpenRole}
        onToggleLowEffort={onToggleLowEffort}
        onToggleStrictProvider={onToggleStrictProvider}
      />

      {onOpenDetails ? (
        <View style={{ gap: 8 }}>
          <Text
            accessibilityRole="header"
            style={{
              fontSize: 12,
              lineHeight: 16,
              fontWeight: "600",
              letterSpacing: 0.7,
              paddingHorizontal: 6,
              color: colors.textSecondary,
            }}
          >
            AGENT
          </Text>
          {SettingsCard ? (
            <SettingsCard inset={57}>
              {renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes", onOpenDetails)}
              {renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters", onOpenDetails)}
            </SettingsCard>
          ) : (
            <Card
              style={{
                borderRadius: 18,
                borderWidth: hairlineWidth,
                borderColor: warm.glassEdge,
                backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
                overflow: "hidden",
              }}
            >
              {renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes", onOpenDetails)}
              {renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters", onOpenDetails)}
            </Card>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

export interface AgentConfigSheetProps {
  readonly visible: boolean;
  readonly agentId: string;
  readonly agentName: string;
  readonly room: number;
  readonly onClose: () => void;
  readonly onOpenDetails?: (agent: { id: string; name: string }) => void;
  readonly host?: AgentsMobileHost;
}

/**
 * Mobile Agent Configuration Sheet: hosts the two-role `MODELS` section and links to `AgentDetail`.
 */
export function AgentConfigSheet({ visible, agentId, agentName, room, onClose, onOpenDetails, host: hostOverride }: AgentConfigSheetProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
  const { Card, Icon, Pressable, ScrollView, SettingsCard, SettingsRow, Sheet, Text, View } = ui;
  const isMain = agentId === "main";

  const openDetails = () => {
    onClose();
    onOpenDetails?.({ id: agentId, name: agentName });
  };

  const renderDetailRow = (icon: string, title: string, rowSubtitle: string) =>
    SettingsRow ? (
      <SettingsRow icon={icon} title={title} subtitle={rowSubtitle} onPress={openDetails} />
    ) : (
      <Pressable
        onPress={openDetails}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 14,
          paddingVertical: 13,
          backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        })}
      >
        <Icon name={icon} size={18} color={colors.textSecondary} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="600">{title}</Text>
          <Text variant="footnote" tone="secondary">
            {rowSubtitle}
          </Text>
        </View>
        <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
      </Pressable>
    );

  return (
    <Sheet visible={visible} title={agentName} onClose={onClose} right={{ label: "Done", strong: true, onPress: onClose }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 28, gap: 20 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            borderRadius: 20,
            borderWidth: 1,
            paddingHorizontal: 14,
            paddingVertical: 12,
            backgroundColor: colors.surfaceL2,
            borderColor: warm.glassEdge,
          }}
        >
          <TeammateAvatar role={castRoleFor({ id: agentId, name: agentName })} name={agentName} lead={isMain} size={44} ui={ui} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text numberOfLines={1} style={{ fontSize: 16.5, lineHeight: 21, fontWeight: "700", letterSpacing: -0.3, color: colors.text }}>
              {agentName}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, color: colors.textSecondary }}>
              {isMain ? "Lead agent · Personal Space" : "Configured agent"}
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: 999,
              borderWidth: 1,
              paddingHorizontal: 10,
              paddingVertical: 4,
              backgroundColor: colors.controlFill,
              borderColor: warm.glassEdge,
            }}
          >
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: warm.okDot }} />
            <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "600", color: colors.textSecondary }}>Active</Text>
          </View>
        </View>

        <AgentModelsSection agentId={agentId} room={room} enabled={visible} host={host} />

        {onOpenDetails ? (
          <View style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={{
                fontSize: 12,
                lineHeight: 16,
                fontWeight: "600",
                letterSpacing: 0.7,
                paddingHorizontal: 6,
                color: colors.textSecondary,
              }}
            >
              AGENT
            </Text>
            {SettingsCard ? (
              <SettingsCard inset={57}>
                {renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes")}
                {renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters")}
              </SettingsCard>
            ) : (
              <Card
                style={{
                  borderRadius: 18,
                  borderWidth: hairlineWidth,
                  borderColor: warm.glassEdge,
                  backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
                  overflow: "hidden",
                }}
              >
                {renderDetailRow(PERSONA_ICON, "Persona & instructions", "Identity, enabled state and notes")}
                {renderDetailRow("shield-checkmark-outline", "Approval policies", "Review rules and trusted requesters")}
              </Card>
            )}
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
