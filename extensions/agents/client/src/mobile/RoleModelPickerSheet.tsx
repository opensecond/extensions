import type { PickerInstance } from "@opensecond/api-types";
import { ROLE_COPY, groupPickerEngines, type AgentModelRole, type EngineGroupModel } from "./agentModels.js";
import {
  resolveAgentsMobileTheme,
  triggerAgentsHaptic,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

export interface RoleModelPickerSheetProps {
  readonly visible: boolean;
  readonly role: AgentModelRole;
  readonly instances: readonly PickerInstance[];
  readonly selectedModelId: string | null;
  readonly selectedDriver?: string | null;
  readonly selectedThinkingLevel: string | null;
  readonly busy?: boolean;
  readonly onClose: () => void;
  readonly onPick: (picked: { instance: PickerInstance; modelId: string; thinkingLevel: string | null }) => void;
  readonly onClearWork?: () => void;
  readonly ui?: AgentsMobileUiKit;
  readonly host?: AgentsMobileHost;
}

/**
 * Pure inner content of the role model picker sub-sheet: renders the 1-line role explanation, connected engine groups,
 * active checkmark, and inline `Thinking` segmented pill bar underneath the selected model.
 */
export function RoleModelPickerContent({
  role,
  instances,
  selectedModelId,
  selectedDriver,
  selectedThinkingLevel,
  busy = false,
  onPick,
  onClearWork,
  ui: uiOverride,
  host: hostOverride,
}: Omit<RoleModelPickerSheetProps, "visible" | "onClose">) {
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

  const renderCard = (children: React.ReactNode) =>
    SettingsCard ? (
      <SettingsCard inset={16}>{children}</SettingsCard>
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
        {children}
      </Card>
    );

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 28, gap: 16 }}>
      <Text testID="role-picker-subtitle" style={{ fontSize: 13.5, lineHeight: 19, paddingHorizontal: 4, color: colors.textSecondary }}>
        {copy.pickerSubtitle}
      </Text>

      {groups.length === 0
        ? renderCard(
            <View style={{ paddingHorizontal: 16, paddingVertical: 16, gap: 4 }}>
              <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text }}>No connected models</Text>
              <Text style={{ fontSize: 12.5, lineHeight: 17, color: colors.textSecondary }}>
                Connect an AI provider to assign a model to this role.
              </Text>
            </View>,
          )
        : groups.map((group) => (
            <View key={group.key} testID={`engine-group-${group.key}`} style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 6 }}>
                {group.brand && BrandLogo ? (
                  <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
                    <BrandLogo brand={group.brand} size={16} ink={colors.text} />
                  </View>
                ) : (
                  <Icon name="hardware-chip-outline" size={16} color={colors.textSecondary} />
                )}
                <Text style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600", letterSpacing: -0.1, color: colors.text }}>
                  {group.label}
                </Text>
                {group.deviceSummary ? (
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 13, lineHeight: 18, fontWeight: "500", flexShrink: 1, color: colors.textTertiary }}
                  >
                    {`· ${group.deviceSummary}`}
                  </Text>
                ) : null}
              </View>

              {renderCard(
                group.models.map((entry) => {
                  const isSelected =
                    selectedModelId === entry.model.id &&
                    (!selectedDriver || selectedDriver.toLowerCase() === entry.instance.driver.toLowerCase());
                  const activeLevel = selectedThinkingLevel ?? entry.defaultThinking;
                  return (
                    <ModelRow
                      key={entry.model.id}
                      entry={entry}
                      selected={isSelected}
                      activeLevel={activeLevel}
                      busy={busy}
                      trackBg={trackBg}
                      edgeColor={warm.glassEdge}
                      minTap={minTap}
                      ui={ui}
                      onSelect={() => {
                        triggerAgentsHaptic(host, "select");
                        onPick({
                          instance: entry.instance,
                          modelId: entry.model.id,
                          thinkingLevel: isSelected ? activeLevel : entry.defaultThinking,
                        });
                      }}
                      onSelectLevel={(level) => {
                        triggerAgentsHaptic(host, "select");
                        onPick({
                          instance: entry.instance,
                          modelId: entry.model.id,
                          thinkingLevel: level,
                        });
                      }}
                    />
                  );
                }),
              )}
            </View>
          ))}

      {role === "work" && onClearWork ? (
        <View style={{ gap: 8 }}>
          {renderCard(
            <Pressable
              testID="role-picker-clear-work"
              disabled={busy}
              onPress={onClearWork}
              accessibilityRole="button"
              accessibilityLabel="Use Space worker policy"
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                minHeight: 58,
                paddingHorizontal: 16,
                paddingVertical: 10,
                gap: 12,
                backgroundColor: pressed ? colors.surfaceL3 : "transparent",
              })}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ fontSize: 15.5, lineHeight: 21, letterSpacing: -0.25, color: colors.text }}>Use Space default</Text>
                <Text style={{ fontSize: 12.5, lineHeight: 17, color: colors.textSecondary }}>
                  Follow the Space worker policy instead of a fixed model
                </Text>
              </View>
              {selectedModelId === null ? <Icon name="checkmark" size={18} color={colors.text} /> : null}
            </Pressable>,
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

function ModelRow({
  entry,
  selected,
  activeLevel,
  busy,
  trackBg,
  edgeColor,
  minTap,
  ui,
  onSelect,
  onSelectLevel,
}: {
  readonly entry: EngineGroupModel;
  readonly selected: boolean;
  readonly activeLevel: string | null;
  readonly busy: boolean;
  readonly trackBg: string;
  readonly edgeColor: string;
  readonly minTap: number;
  readonly ui: AgentsMobileUiKit;
  readonly onSelect: () => void;
  readonly onSelectLevel: (level: string) => void;
}) {
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { Icon, Pressable, Text, View } = ui;
  return (
    <View
      testID={`picker-model-${entry.model.id}`}
      style={{ paddingVertical: 2, backgroundColor: selected ? colors.surfaceL3 : "transparent" }}
    >
      <Pressable
        disabled={busy}
        onPress={onSelect}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={entry.model.name}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: minTap + 6,
          paddingHorizontal: 16,
          paddingVertical: 10,
          gap: 12,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text
            numberOfLines={1}
            style={{ fontSize: 15.5, lineHeight: 21, letterSpacing: -0.25, color: colors.text, fontWeight: selected ? "600" : "500" }}
          >
            {entry.model.name}
          </Text>
          {entry.model.isDefault && !selected ? (
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.textTertiary }}>Default</Text>
          ) : null}
        </View>
        {selected ? <Icon name="checkmark-circle" size={22} color={colors.brand} /> : null}
      </Pressable>

      {selected && entry.thinkingChoices.length > 0 ? (
        <View testID="thinking-pill-bar" style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2, gap: 8 }}>
          <Text
            style={{
              fontSize: 11.5,
              lineHeight: 15,
              fontWeight: "600",
              letterSpacing: 0.4,
              textTransform: "uppercase",
              color: colors.textSecondary,
            }}
          >
            Thinking
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Thinking level"
            style={{
              flexDirection: "row",
              alignItems: "center",
              borderRadius: 12,
              borderWidth: 1,
              padding: 3,
              gap: 2,
              backgroundColor: trackBg,
              borderColor: edgeColor,
            }}
          >
            {entry.thinkingChoices.map((choice) => {
              const active = choice.value === activeLevel;
              return (
                <Pressable
                  key={choice.value}
                  testID={`thinking-pill-${choice.value}`}
                  disabled={busy}
                  onPress={() => onSelectLevel(choice.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={`${choice.label} thinking`}
                  style={{
                    flex: 1,
                    minHeight: 34,
                    borderRadius: 9,
                    alignItems: "center",
                    justifyContent: "center",
                    paddingHorizontal: 6,
                    backgroundColor: active ? colors.brand : "transparent",
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 13,
                      lineHeight: 17,
                      letterSpacing: -0.1,
                      color: active ? colors.onBrand : colors.textSecondary,
                      fontWeight: active ? "600" : "500",
                    }}
                  >
                    {choice.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Role Model Picker Sub-Sheet (`Chat & Orchestration` or `Threads & Deep Work`). */
export function RoleModelPickerSheet({ visible, onClose, ui: uiOverride, host: hostOverride, ...rest }: RoleModelPickerSheetProps) {
  const host = useOptionalAgentsMobileHost(hostOverride);
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("RoleModelPickerSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { Sheet } = ui;
  return (
    <Sheet visible={visible} title={ROLE_COPY[rest.role].title} onClose={onClose} right={{ label: "Done", strong: true, onPress: onClose }}>
      <RoleModelPickerContent ui={ui} host={hostOverride} {...rest} />
    </Sheet>
  );
}
