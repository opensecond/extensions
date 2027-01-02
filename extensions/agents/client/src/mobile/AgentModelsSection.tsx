import { useEffect, useState } from "react";
import type { AgentBrainView, AgentBrainWrite, PickerInstance } from "@opensecond/api-types";
import { ROLE_COPY, buildRoleBrainWrite, parseRoleSelection, type AgentModelRole } from "./agentModels.js";
import { RoleModelPickerSheet } from "./RoleModelPickerSheet.js";
import {
  resolveAgentsMobileTheme,
  useAgentsMobileHost,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

export interface AgentModelsSectionViewProps {
  readonly brain: AgentBrainView | null;
  readonly instances: readonly PickerInstance[];
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onOpenRole: (role: AgentModelRole) => void;
  readonly onToggleLowEffort: (value: boolean) => void;
  readonly onToggleStrictProvider: (value: boolean) => void;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * Pure warm `MODELS` grouped card showing an agent's two model roles (`Chat & Orchestration`, `Threads & Deep Work`),
 * `Fast background checks` (low thinking on quiet watch/event checks), and `Stay on selected provider` lock.
 */
export function AgentModelsSectionView({
  brain,
  instances,
  busy = false,
  error,
  onOpenRole,
  onToggleLowEffort,
  onToggleStrictProvider,
  ui: uiOverride,
}: AgentModelsSectionViewProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("AgentModelsSectionView requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
  const { Card, Icon, IconTile, SettingsCard, SettingsSwitch, Switch, Text, View } = ui;

  const primary = parseRoleSelection(brain?.primary, brain?.options, instances);
  const work = parseRoleSelection(brain?.work, brain?.workOptions, instances);
  const lowEffortEvents = brain?.lowEffortEvents === true;
  const strictProvider = brain?.strictProvider === true;
  const tileBg = scheme === "dark" ? colors.surfaceL2 : colors.surfaceRaised;

  const wrapCard = (children: React.ReactNode) =>
    SettingsCard ? (
      <SettingsCard inset={62}>{children}</SettingsCard>
    ) : (
      <Card
        style={{
          borderRadius: 20,
          borderWidth: hairlineWidth,
          borderColor: warm.glassEdge,
          backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
          overflow: "hidden",
        }}
      >
        {children}
      </Card>
    );

  const renderTile = (icon: string) =>
    IconTile ? (
      <IconTile icon={icon} size={36} />
    ) : (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          borderWidth: 1,
          backgroundColor: tileBg,
          borderColor: warm.glassEdge,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={18} color={colors.text} />
      </View>
    );

  const renderSwitch = (testID: string, value: boolean, label: string, onChange: (next: boolean) => void) =>
    SettingsSwitch ? (
      <SettingsSwitch testID={testID} value={value} disabled={busy} label={label} onChange={onChange} />
    ) : (
      <Switch testID={testID} value={value} disabled={busy} accessibilityLabel={label} onValueChange={onChange} />
    );

  return (
    <View testID="agent-models-section" style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.7, paddingHorizontal: 6, color: colors.textSecondary }}
      >
        MODELS
      </Text>

      {brain === null
        ? wrapCard(
            <View style={{ paddingHorizontal: 14, paddingVertical: 14, gap: 3 }}>
              <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }}>
                Model roles unavailable
              </Text>
              <Text style={{ fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }}>
                Update your server to configure per-agent model roles.
              </Text>
            </View>,
          )
        : wrapCard(
            <>
              <RoleRow
                testID="agent-role-primary"
                title={ROLE_COPY.primary.title}
                subtitle={ROLE_COPY.primary.subtitle}
                value={primary.summary}
                brand={primary.brand}
                tileBg={tileBg}
                edgeColor={warm.glassEdge}
                ui={ui}
                onPress={() => onOpenRole("primary")}
              />

              <View
                testID="agent-low-effort-row"
                style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}
              >
                {renderTile("flash-outline")}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }}
                  >
                    Fast background checks
                  </Text>
                  <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }}>
                    Use Low thinking on quiet watch &amp; event checks
                  </Text>
                </View>
                {renderSwitch("agent-low-effort-switch", lowEffortEvents, "Fast background checks", onToggleLowEffort)}
              </View>

              <RoleRow
                testID="agent-role-work"
                title={ROLE_COPY.work.title}
                subtitle={ROLE_COPY.work.subtitle}
                value={work.summary}
                brand={work.brand ?? primary.brand}
                tileBg={tileBg}
                edgeColor={warm.glassEdge}
                ui={ui}
                onPress={() => onOpenRole("work")}
              />

              <View
                testID="agent-strict-provider-row"
                style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}
              >
                {renderTile("lock-closed-outline")}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }}
                  >
                    Stay on selected provider
                  </Text>
                  <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }}>
                    Never fall back to another AI provider
                  </Text>
                </View>
                {renderSwitch("agent-strict-provider-switch", strictProvider, "Stay on selected provider", onToggleStrictProvider)}
              </View>
            </>,
          )}

      {error ? (
        <Text testID="agent-models-error" variant="footnote" tone="danger" style={{ paddingHorizontal: 6 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function RoleRow({
  testID,
  title,
  subtitle,
  value,
  brand,
  tileBg,
  edgeColor,
  ui,
  onPress,
}: {
  readonly testID: string;
  readonly title: string;
  readonly subtitle: string;
  readonly value: string;
  readonly brand: ReturnType<typeof parseRoleSelection>["brand"];
  readonly tileBg: string;
  readonly edgeColor: string;
  readonly ui: AgentsMobileUiKit;
  readonly onPress: () => void;
}) {
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { BrandLogo, Icon, Pressable, Text, View } = ui;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${value}. ${subtitle}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        backgroundColor: pressed ? colors.surfaceL3 : "transparent",
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          borderWidth: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: tileBg,
          borderColor: edgeColor,
        }}
      >
        {brand && BrandLogo ? (
          <BrandLogo brand={brand} size={20} ink={colors.text} />
        ) : (
          <Icon name="hardware-chip-outline" size={19} color={colors.text} />
        )}
      </View>

      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }}>
          {title}
        </Text>
        <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }}>
          {subtitle}
        </Text>
        <View style={{ flexDirection: "row", marginTop: 7 }}>
          <View
            style={{
              borderRadius: 999,
              borderWidth: 1,
              paddingHorizontal: 10,
              paddingVertical: 3.5,
              maxWidth: "100%",
              backgroundColor: colors.surfaceL3,
              borderColor: edgeColor,
            }}
          >
            <Text numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "600", letterSpacing: -0.15, color: colors.text }}>
              {value}
            </Text>
          </View>
        </View>
      </View>

      <Icon name="chevron-forward" size={17} color={colors.textTertiary} />
    </Pressable>
  );
}

export interface AgentModelsSectionProps {
  readonly agentId: string;
  readonly room: number;
  readonly enabled?: boolean;
  readonly initialBrain?: AgentBrainView | null;
  readonly instances?: readonly PickerInstance[];
  readonly host?: AgentsMobileHost;
}

/** Wired `MODELS` section backed by `AgentsMobileHost` (`client.getBrainOrNull` / `client.setBrain`). */
export function AgentModelsSection({
  agentId,
  room,
  enabled = true,
  initialBrain,
  instances: instancesProp,
  host: hostOverride,
}: AgentModelsSectionProps) {
  const host = useAgentsMobileHost(hostOverride);
  const [brain, setBrain] = useState<AgentBrainView | null | undefined>(initialBrain);
  const [instances, setInstances] = useState<readonly PickerInstance[]>(instancesProp ?? host.pickerInstances ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickingRole, setPickingRole] = useState<AgentModelRole | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const loadBrain = host.fetchAgentBrain
      ? host.fetchAgentBrain(agentId)
      : host.client
        ? host.client.getBrainOrNull(agentId)
        : Promise.resolve(initialBrain ?? null);
    loadBrain
      .then((next) => {
        if (active) setBrain(next);
      })
      .catch(() => {
        if (active) setBrain(null);
      });

    if (instancesProp === undefined && host.fetchPickerInstances) {
      host
        .fetchPickerInstances(room)
        .then((next) => {
          if (active) setInstances(next);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [agentId, enabled, host, initialBrain, instancesProp, room]);

  const resolvedInstances = instancesProp ?? instances;

  if (brain === undefined) return null;

  const primary = parseRoleSelection(brain?.primary, brain?.options, resolvedInstances);
  const work = parseRoleSelection(brain?.work, brain?.workOptions, resolvedInstances);
  const activeRole = pickingRole ?? "primary";
  const activeSummary = activeRole === "primary" ? primary : work;
  const activeDriver = activeRole === "primary" ? brain?.primary?.driver : brain?.work?.driver;

  const saveBrain = (write: AgentBrainWrite, onSuccess?: () => void) => {
    if (!host.client) return;
    setBusy(true);
    setError(null);
    host.client
      .setBrain(agentId, write)
      .then((updated) => {
        setBrain(updated);
        onSuccess?.();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not update model settings.");
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <>
      <AgentModelsSectionView
        brain={brain}
        instances={resolvedInstances}
        busy={busy}
        error={error}
        ui={host.ui}
        onOpenRole={(role) => setPickingRole(role)}
        onToggleLowEffort={(value) => {
          if (!brain) return;
          saveBrain({
            primary: brain.primary ?? null,
            policyId: brain.policyId ?? null,
            options: brain.options ?? {},
            lowEffortEvents: value,
            mode: brain.mode ?? null,
          });
        }}
        onToggleStrictProvider={(value) => {
          if (!brain) return;
          saveBrain({
            primary: brain.primary ?? null,
            policyId: brain.policyId ?? null,
            options: brain.options ?? {},
            strictProvider: value,
            mode: brain.mode ?? null,
          });
        }}
      />

      {brain ? (
        <RoleModelPickerSheet
          visible={pickingRole !== null}
          role={activeRole}
          instances={resolvedInstances}
          selectedModelId={activeSummary.baseModelId}
          selectedDriver={activeDriver}
          selectedThinkingLevel={activeSummary.thinkingLevel}
          busy={busy}
          ui={host.ui}
          host={host}
          onClose={() => setPickingRole(null)}
          onPick={(picked) => {
            saveBrain(buildRoleBrainWrite(brain, activeRole, picked));
          }}
          onClearWork={
            activeRole === "work"
              ? () => {
                  saveBrain(
                    {
                      primary: brain.primary ?? null,
                      policyId: brain.policyId ?? null,
                      options: brain.options ?? {},
                      work: null,
                      mode: brain.mode ?? null,
                    },
                    () => setPickingRole(null),
                  );
                }
              : undefined
          }
        />
      ) : null}
    </>
  );
}
