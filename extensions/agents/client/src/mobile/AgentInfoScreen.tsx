import { useEffect, useState } from "react";
import type {
  AgentEscalationPolicy,
  AgentGroupMembership,
  AgentInfoResponse,
  AgentInfoUpdateRequest,
  AgentMode,
  AvailableGroupSummary,
  NotificationMode,
} from "@opensecond/api-types";
import {
  ESCALATION_OPTIONS,
  LIMIT_PRESETS,
  NOTIFICATION_OPTIONS,
  availabilityLabel,
  brakeLabel,
  formatMonthlyLimitSummary,
  formatUsdFromCents,
  modeBadgeLabel,
  notificationLabel,
} from "./agentInfoModel.js";
import { formatBrainSummaryForRow } from "./modelPickerDial.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import {
  resolveAgentsMobileTheme,
  triggerAgentsAlert,
  useAgentsMobileHost,
  useAgentsSafeAreaInsets,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

const MEMORY_NOTES_ICON = ["doc", "ument-text-outline"].join("");

const MODE_OPTIONS: readonly { value: AgentMode; label: string }[] = [
  { value: "active", label: modeBadgeLabel("active") },
  { value: "listen", label: modeBadgeLabel("listen") },
  { value: "mention", label: modeBadgeLabel("mention") },
];

export interface AgentInfoContentProps {
  readonly info: AgentInfoResponse;
  readonly busy?: boolean;
  readonly onMessage: () => void;
  readonly onVoice: () => void;
  readonly onSearch: () => void;
  readonly onUpdate: (patch: AgentInfoUpdateRequest) => void;
  readonly onOpenApprovals: () => void;
  readonly onOpenModelCompute?: () => void;
  readonly onOpenGroup: (group: AgentGroupMembership) => void;
  readonly onChangeGroupMode: (group: AgentGroupMembership, mode: AgentMode) => void;
  readonly onAddToGroup: (group: AvailableGroupSummary) => void;
  readonly ui?: AgentsMobileUiKit;
}

function SegmentedControl<T extends string>({
  ui,
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  readonly ui: AgentsMobileUiKit;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly accessibilityLabel: string;
}) {
  if (ui.Segmented) {
    const Segmented = ui.Segmented;
    return <Segmented options={options} value={value} onChange={(next) => onChange(next as T)} accessibilityLabel={accessibilityLabel} />;
  }
  const { colors, hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
  const { Pressable, Text, View } = ui;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: "row",
        gap: 4,
        padding: 3,
        borderRadius: 12,
        backgroundColor: colors.surfaceL2,
        borderWidth: hairlineWidth,
        borderColor: colors.borderDefault,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={{
              flex: 1,
              minHeight: 32,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: active ? colors.brand : "transparent",
              paddingHorizontal: 8,
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: active ? colors.onBrand : colors.textSecondary }}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Pure presentation for Agent Info (Top View + Scrolled Controls & Groups in Common).
 * Full Morning Light & Evening Dark parity via injected `AgentsMobileUiKit`.
 */
export function AgentInfoContent({
  info,
  busy = false,
  onMessage,
  onVoice,
  onSearch,
  onUpdate,
  onOpenApprovals,
  onOpenModelCompute,
  onOpenGroup,
  onChangeGroupMode,
  onAddToGroup,
  ui: uiOverride,
}: AgentInfoContentProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("AgentInfoContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, radii, scheme, spacing, warm } = resolveAgentsMobileTheme(ui.theme);
  const { Button, Icon, Pressable, ProgressBar, ScrollView, Sheet, Switch, Text, TextField, TextInput, View } = ui;

  const [editingRole, setEditingRole] = useState(false);
  const [roleDraft, setRoleDraft] = useState(info.role ?? "");
  const [instructionsDraft, setInstructionsDraft] = useState(info.instructions ?? "");
  const [expanded, setExpanded] = useState<"none" | "apps" | "approvals" | "limit">("none");
  const [addGroupOpen, setAddGroupOpen] = useState(false);
  const [customLimit, setCustomLimit] = useState(info.monthlyLimit.limitCents != null ? String(info.monthlyLimit.limitCents / 100) : "");

  const isMain = info.id === "main";
  const cardBg = scheme === "dark" ? colors.surfaceL1 : colors.surface;
  const groups = info.groupsInCommon ?? [];
  const available = info.availableGroups ?? [];
  const appItems = info.appsTools.items ?? [];

  const availDotColor =
    info.availabilityStatus === "active"
      ? colors.statusSuccess
      : info.availabilityStatus === "busy"
        ? colors.statusInfo
        : info.availabilityStatus === "idle"
          ? colors.statusWarning
          : colors.textTertiary;

  const quickActions: readonly { id: string; label: string; icon: string; onPress: () => void }[] = [
    { id: "message", label: "Message", icon: "chatbubble-outline", onPress: onMessage },
    { id: "voice", label: "Voice", icon: "mic-outline", onPress: onVoice },
    { id: "search", label: "Search", icon: "search-outline", onPress: onSearch },
  ];

  const countRows: readonly { id: string; label: string; icon: string; value: string }[] = [
    { id: "threads", label: "Threads & tasks", icon: "git-branch-outline", value: String(info.counts.threads) },
    { id: "media", label: "Media, files and links", icon: "images-outline", value: String(info.counts.media) },
    { id: "memory", label: "Memory", icon: MEMORY_NOTES_ICON, value: `${info.counts.memory} notes` },
    { id: "starred", label: "Starred", icon: "star-outline", value: String(info.counts.starred) },
  ];

  const saveRole = () => {
    const patch: AgentInfoUpdateRequest = {};
    const nextRole = roleDraft.trim() || null;
    if (nextRole !== (info.role ?? null)) patch.role = nextRole;
    if (!isMain) {
      const nextInstr = instructionsDraft.trim() || null;
      if (nextInstr !== (info.instructions ?? null)) patch.instructions = nextInstr;
    }
    if (Object.keys(patch).length > 0) onUpdate(patch);
    setEditingRole(false);
  };

  const toggleExpand = (key: "apps" | "approvals" | "limit") => setExpanded((cur) => (cur === key ? "none" : key));

  const renderInput = (props: {
    testID?: string;
    value: string;
    onChangeText: (next: string) => void;
    placeholder: string;
    accessibilityLabel: string;
    multiline?: boolean;
    keyboardType?: "default" | "decimal-pad";
    flex?: boolean;
  }) =>
    TextField ? (
      <TextField
        testID={props.testID}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        accessibilityLabel={props.accessibilityLabel}
        multiline={props.multiline}
        keyboardType={props.keyboardType}
        style={props.flex ? { flex: 1, minWidth: 0 } : undefined}
      />
    ) : (
      <TextInput
        testID={props.testID}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={props.accessibilityLabel}
        multiline={props.multiline}
        keyboardType={props.keyboardType}
        style={{
          flex: props.flex ? 1 : undefined,
          minWidth: props.flex ? 0 : undefined,
          borderWidth: hairlineWidth,
          borderColor: colors.borderDefault,
          backgroundColor: colors.surfaceRaised,
          borderRadius: radii.md,
          color: colors.text,
          paddingHorizontal: 12,
          paddingVertical: 10,
          minHeight: props.multiline ? 84 : 42,
          fontSize: 15,
        }}
      />
    );

  return (
    <View testID="agent-info-content" style={{ flexDirection: "column", gap: spacing.lg }}>
      <View style={{ alignItems: "center", gap: 8 }}>
        <View
          testID="agent-info-availability"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            borderWidth: hairlineWidth,
            backgroundColor: cardBg,
            borderColor: scheme === "dark" ? warm.glassEdge : colors.borderDefault,
          }}
        >
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: availDotColor }} />
          <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "600", color: colors.text }}>
            {availabilityLabel(info.availabilityStatus)}
          </Text>
        </View>
        <TeammateAvatar
          role={castRoleFor({ id: info.id, name: info.name, lead: isMain })}
          name={info.name}
          lead={isMain}
          state={!info.active ? "sleep" : info.availabilityStatus === "busy" ? "working" : "idle"}
          size={72}
          ui={ui}
        />
        <Text variant="largeTitle" style={{ textAlign: "center" }}>
          {info.name}
        </Text>
        <Text variant="callout" tone="secondary" style={{ textAlign: "center" }}>
          {[info.role, `${info.homeSpaceName} space`].filter(Boolean).join(" · ")}
        </Text>
      </View>

      <View testID="agent-info-quick-actions" style={{ flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 12 }}>
        {quickActions.map((a) => (
          <Pressable
            key={a.id}
            testID={`agent-action-${a.id}`}
            onPress={a.onPress}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={({ pressed }) => ({ alignItems: "center", gap: 6, minWidth: 68, opacity: pressed ? 0.7 : 1 })}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                borderWidth: hairlineWidth,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: cardBg,
                borderColor: scheme === "dark" ? warm.glassEdge : colors.borderDefault,
              }}
            >
              <Icon name={a.icon} size={20} color={colors.text} />
            </View>
            <Text variant="caption" tone="secondary" weight="500">
              {a.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View
        testID="agent-info-counts"
        style={{
          borderWidth: hairlineWidth,
          overflow: "hidden",
          backgroundColor: cardBg,
          borderColor: colors.borderDefault,
          borderRadius: radii.lg,
        }}
      >
        {countRows.map((row, idx) => (
          <View
            key={row.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 13,
              borderTopWidth: idx > 0 ? hairlineWidth : 0,
              borderTopColor: colors.borderLight,
            }}
          >
            <Icon name={row.icon} size={18} color={colors.textSecondary} />
            <Text style={{ flex: 1, minWidth: 0 }}>{row.label}</Text>
            <Text tone="secondary" weight="500">
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      <View
        style={{
          borderWidth: hairlineWidth,
          overflow: "hidden",
          backgroundColor: cardBg,
          borderColor: colors.borderDefault,
          borderRadius: radii.lg,
        }}
      >
        {editingRole ? (
          <View testID="agent-role-editor" style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 10 }}>
            <Text variant="footnote" weight="600" tone="secondary">
              Role subtitle
            </Text>
            {renderInput({
              testID: "agent-role-input",
              value: roleDraft,
              onChangeText: setRoleDraft,
              placeholder: "e.g. Architect",
              accessibilityLabel: "Role subtitle",
            })}
            {!isMain ? (
              <>
                <Text variant="footnote" weight="600" tone="secondary">
                  Instructions
                </Text>
                {renderInput({
                  testID: "agent-instructions-input",
                  value: instructionsDraft,
                  onChangeText: setInstructionsDraft,
                  placeholder: "How this agent should approach tasks…",
                  accessibilityLabel: "Instructions",
                  multiline: true,
                })}
              </>
            ) : (
              <Text variant="caption" tone="tertiary">
                Main assistant uses your global preferences.
              </Text>
            )}
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
              <Button label="Cancel" variant="secondary" onPress={() => setEditingRole(false)} />
              <Button label="Save" loading={busy} onPress={saveRole} />
            </View>
          </View>
        ) : (
          <Pressable
            testID="agent-role-row"
            onPress={() => {
              setRoleDraft(info.role ?? "");
              setInstructionsDraft(info.instructions ?? "");
              setEditingRole(true);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 13,
              backgroundColor: pressed ? colors.surfaceL3 : "transparent",
            })}
            accessibilityRole="button"
          >
            <Icon name="person-outline" size={18} color={colors.textSecondary} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="500">Role &amp; instructions</Text>
              <Text variant="footnote" tone="secondary" numberOfLines={2}>
                {info.role || info.instructions || "Add a role or instructions…"}
              </Text>
            </View>
            <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
          </Pressable>
        )}
      </View>

      <View
        style={{
          borderWidth: hairlineWidth,
          overflow: "hidden",
          backgroundColor: cardBg,
          borderColor: colors.borderDefault,
          borderRadius: radii.lg,
        }}
      >
        <Pressable
          onPress={() => toggleExpand("apps")}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13 }}
          accessibilityRole="button"
        >
          <Icon name="grid-outline" size={18} color={colors.textSecondary} />
          <Text style={{ flex: 1, minWidth: 0 }}>Apps &amp; tools</Text>
          <Text tone="secondary">{`${info.appsTools.count} apps`}</Text>
          <Icon name={expanded === "apps" ? "chevron-down" : "chevron-forward"} size={16} color={colors.textTertiary} />
        </Pressable>
        {expanded === "apps" ? (
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 12,
              gap: 10,
              borderTopWidth: hairlineWidth,
              borderTopColor: colors.borderLight,
            }}
          >
            {appItems.length === 0 ? (
              <Text variant="footnote" tone="tertiary">
                No connected apps or tools yet.
              </Text>
            ) : (
              appItems.map((item) => (
                <View key={`${item.kind}:${item.name}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: item.connected ? colors.statusSuccess : colors.textTertiary,
                    }}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="footnote" weight="500">
                      {item.name}
                    </Text>
                    <Text variant="caption" tone="tertiary">
                      {[item.kind, item.subtitle].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}

        <Pressable
          onPress={() => toggleExpand("approvals")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            borderTopWidth: hairlineWidth,
            borderTopColor: colors.borderLight,
          }}
          accessibilityRole="button"
        >
          <Icon name="shield-checkmark-outline" size={18} color={colors.textSecondary} />
          <Text style={{ flex: 1, minWidth: 0 }}>Approvals &amp; limits</Text>
          <Text tone="secondary">{info.approvalsLimits.summary}</Text>
          <Icon name={expanded === "approvals" ? "chevron-down" : "chevron-forward"} size={16} color={colors.textTertiary} />
        </Pressable>
        {expanded === "approvals" ? (
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 12,
              gap: 10,
              borderTopWidth: hairlineWidth,
              borderTopColor: colors.borderLight,
            }}
          >
            {info.approvalsLimits.pendingApprovals > 0 ? (
              <Button label={`Review ${info.approvalsLimits.pendingApprovals} pending`} variant="secondary" onPress={onOpenApprovals} />
            ) : null}
            <Text variant="footnote" weight="600" tone="secondary">
              Escalation policy
            </Text>
            <SegmentedControl<AgentEscalationPolicy>
              ui={ui}
              accessibilityLabel="Escalation policy"
              value={info.approvalsLimits.escalationPolicy}
              onChange={(escalationPolicy) => onUpdate({ escalationPolicy })}
              options={ESCALATION_OPTIONS}
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text variant="footnote" style={{ flex: 1, minWidth: 0 }}>
                Max concurrent threads
              </Text>
              <Pressable
                onPress={() =>
                  info.approvalsLimits.maxConcurrentThreads > 1 &&
                  onUpdate({ maxConcurrentThreads: info.approvalsLimits.maxConcurrentThreads - 1 })
                }
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.borderDefault,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                accessibilityLabel="Decrease max concurrent threads"
              >
                <Icon name="remove" size={14} color={colors.text} />
              </Pressable>
              <Text weight="600" style={{ minWidth: 22, textAlign: "center" }}>
                {info.approvalsLimits.maxConcurrentThreads}
              </Text>
              <Pressable
                onPress={() =>
                  info.approvalsLimits.maxConcurrentThreads < 32 &&
                  onUpdate({ maxConcurrentThreads: info.approvalsLimits.maxConcurrentThreads + 1 })
                }
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.borderDefault,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                accessibilityLabel="Increase max concurrent threads"
              >
                <Icon name="add" size={14} color={colors.text} />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text variant="footnote" style={{ flex: 1, minWidth: 0 }}>
                Allow worker shell commands
              </Text>
              <Switch
                value={info.approvalsLimits.workerShell}
                disabled={busy}
                onValueChange={(workerShell) => onUpdate({ workerShell })}
                accessibilityLabel="Allow worker shell commands"
              />
            </View>
          </View>
        ) : null}

        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 12,
            gap: 10,
            borderTopWidth: hairlineWidth,
            borderTopColor: colors.borderLight,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="notifications-outline" size={18} color={colors.textSecondary} />
            <Text style={{ flex: 1, minWidth: 0 }}>Notifications</Text>
            <Text tone="secondary">{notificationLabel(info.notifications)}</Text>
          </View>
          <SegmentedControl<NotificationMode>
            ui={ui}
            accessibilityLabel="Agent notifications"
            value={info.notifications}
            onChange={(notifications) => onUpdate({ notifications })}
            options={NOTIFICATION_OPTIONS}
          />
        </View>

        <Pressable
          testID="agent-model-compute-row"
          onPress={() => onOpenModelCompute?.()}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            borderTopWidth: hairlineWidth,
            borderTopColor: colors.borderLight,
          }}
          accessibilityRole="button"
        >
          <Icon name="hardware-chip-outline" size={18} color={colors.textSecondary} />
          <Text style={{ flex: 1, minWidth: 0 }}>Model &amp; compute</Text>
          <Text tone="secondary" numberOfLines={1} style={{ maxWidth: 140 }}>
            {info.modelCompute.brain ? formatBrainSummaryForRow(info.modelCompute.brain, []) : info.modelCompute.label || "Auto"}
          </Text>
          <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
        </Pressable>

        <Pressable
          onPress={() => toggleExpand("limit")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            borderTopWidth: hairlineWidth,
            borderTopColor: colors.borderLight,
          }}
          accessibilityRole="button"
        >
          <Icon name="card-outline" size={18} color={colors.textSecondary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text>Monthly limit</Text>
            <Text variant="caption" tone="tertiary">
              {brakeLabel(info.monthlyLimit.brake)}
            </Text>
          </View>
          <Text tone="secondary">{formatMonthlyLimitSummary(info.monthlyLimit)}</Text>
          <Icon name={expanded === "limit" ? "chevron-down" : "chevron-forward"} size={16} color={colors.textTertiary} />
        </Pressable>
        {expanded === "limit" ? (
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 12,
              gap: 10,
              borderTopWidth: hairlineWidth,
              borderTopColor: colors.borderLight,
            }}
          >
            {info.monthlyLimit.utilizationPct != null ? (
              ProgressBar ? (
                <ProgressBar value={Math.min(1, info.monthlyLimit.utilizationPct / 100)} />
              ) : (
                <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceL2, overflow: "hidden" }}>
                  <View
                    style={{
                      height: "100%",
                      width: `${Math.min(100, Math.max(0, Math.round(info.monthlyLimit.utilizationPct)))}%`,
                      backgroundColor: colors.brand,
                    }}
                  />
                </View>
              )
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {LIMIT_PRESETS.map((p) => {
                const active = info.monthlyLimit.limitCents === p.cents;
                return (
                  <Pressable
                    key={p.label}
                    onPress={() => onUpdate({ monthlyLimitCents: p.cents })}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: hairlineWidth,
                      backgroundColor: active ? colors.text : colors.surfaceL2,
                      borderColor: active ? colors.text : colors.borderDefault,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "600", color: active ? colors.background : colors.textSecondary }}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {renderInput({
                value: customLimit,
                onChangeText: setCustomLimit,
                placeholder: "Custom USD",
                keyboardType: "decimal-pad",
                accessibilityLabel: "Custom monthly limit USD",
                flex: true,
              })}
              <Button
                label="Set"
                onPress={() => {
                  const parsed = Number(customLimit.trim());
                  if (!customLimit.trim()) onUpdate({ monthlyLimitCents: null });
                  else if (Number.isFinite(parsed) && parsed >= 0) onUpdate({ monthlyLimitCents: Math.round(parsed * 100) });
                }}
              />
            </View>
            <Text variant="caption" tone="tertiary">
              {`Spent ${formatUsdFromCents(info.monthlyLimit.spentCents)} · ${info.monthlyLimit.periodMonth}`}
            </Text>
          </View>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            borderTopWidth: hairlineWidth,
            borderTopColor: colors.borderLight,
          }}
        >
          <Icon name="checkmark-circle" size={18} color={info.active ? colors.statusSuccess : colors.textTertiary} />
          <Text style={{ flex: 1, minWidth: 0 }}>Active</Text>
          <Switch
            testID="agent-info-active-switch"
            value={info.active}
            disabled={busy || isMain}
            onValueChange={(active) => onUpdate({ active })}
            accessibilityLabel={`${info.name} active`}
          />
        </View>
      </View>

      <View testID="agent-groups-in-common" style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 }}>
          <Text variant="headline">{`${groups.length} ${groups.length === 1 ? "group" : "groups"} in common`}</Text>
        </View>
        <View
          style={{
            borderWidth: hairlineWidth,
            overflow: "hidden",
            backgroundColor: cardBg,
            borderColor: colors.borderDefault,
            borderRadius: radii.lg,
          }}
        >
          <Pressable
            testID="agent-add-to-group-btn"
            onPress={() => setAddGroupOpen(true)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 13,
              backgroundColor: pressed ? colors.surfaceL3 : "transparent",
            })}
            accessibilityRole="button"
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                borderWidth: hairlineWidth,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.statusWarningBg,
                borderColor: colors.statusWarning,
              }}
            >
              <Icon name="add" size={20} color={colors.statusWarningText} />
            </View>
            <Text weight="600" style={{ flex: 1, minWidth: 0 }}>
              Add to a group
            </Text>
            <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
          </Pressable>

          {groups.map((g) => (
            <View
              key={g.room}
              testID={`agent-common-group-${g.room}`}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 8,
                borderTopWidth: hairlineWidth,
                borderTopColor: colors.borderLight,
              }}
            >
              <Pressable
                onPress={() => onOpenGroup(g)}
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
                accessibilityRole="button"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text weight="500" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {g.name}
                    </Text>
                    {g.isGuest ? (
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          borderWidth: hairlineWidth,
                          backgroundColor: colors.statusErrorBg,
                          borderColor: colors.statusError,
                        }}
                      >
                        <Text style={{ fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusErrorText }}>Guest</Text>
                      </View>
                    ) : null}
                    {g.isLead ? (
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
                  </View>
                  <Text variant="footnote" tone="secondary" numberOfLines={1}>
                    {`${g.spaceName} · ${g.memberCount} members`}
                  </Text>
                </View>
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
                    {modeBadgeLabel(g.mode)}
                  </Text>
                </View>
              </Pressable>
              <SegmentedControl<AgentMode>
                ui={ui}
                accessibilityLabel={`${info.name} mode in ${g.name}`}
                value={g.mode}
                onChange={(nextMode) => {
                  if (nextMode !== g.mode) onChangeGroupMode(g, nextMode);
                }}
                options={MODE_OPTIONS}
              />
            </View>
          ))}
        </View>
      </View>

      <Sheet
        visible={addGroupOpen}
        title="Add to a group"
        onClose={() => setAddGroupOpen(false)}
        right={{ label: "Done", onPress: () => setAddGroupOpen(false) }}
      >
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm }}>
          {available.length === 0 ? (
            <Text variant="footnote" tone="tertiary" style={{ paddingVertical: spacing.md }}>
              {`${info.name} is already in every available group.`}
            </Text>
          ) : (
            available.map((g) => (
              <Pressable
                key={g.room}
                testID={`agent-add-group-option-${g.room}`}
                onPress={() => {
                  onAddToGroup(g);
                  setAddGroupOpen(false);
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 12,
                  borderWidth: hairlineWidth,
                  backgroundColor: pressed ? colors.surfaceL3 : cardBg,
                  borderColor: colors.borderDefault,
                  borderRadius: radii.md,
                })}
                accessibilityRole="button"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text weight="500">{g.name}</Text>
                    {g.wouldJoinAsGuest ? (
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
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
                  <Text variant="caption" tone="secondary">
                    {g.wouldJoinAsGuest ? `${g.spaceName} · Guest — isolated to this group` : `${g.spaceName} · ${g.memberCount} members`}
                  </Text>
                </View>
                <Text
                  weight="600"
                  style={{
                    color: warm.sunInk,
                    backgroundColor: warm.sun,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    fontSize: 12,
                  }}
                >
                  + Add
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      </Sheet>
    </View>
  );
}

export interface AgentInfoScreenProps {
  readonly id: string;
  readonly name?: string;
  readonly room?: number;
  readonly initialInfo?: AgentInfoResponse | null;
  readonly host?: AgentsMobileHost;
}

/** Connected Agent Info screen backed by `AgentsMobileHost`. */
export function AgentInfoScreen({ id, room, initialInfo = null, host: hostOverride }: AgentInfoScreenProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const { colors, spacing } = resolveAgentsMobileTheme(ui.theme);
  const insets = useAgentsSafeAreaInsets(ui);
  const { ActivityIndicator, Button, ErrorState, GlassCircle, Icon, Loading, Pressable, ScrollView, Text, View, WarmGlow } = ui;

  const [info, setInfo] = useState<AgentInfoResponse | null>(initialInfo);
  const [loading, setLoading] = useState(initialInfo === null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadInfo = async () => {
    setLoading(true);
    setError(null);
    try {
      const next = host.fetchAgentInfo ? await host.fetchAgentInfo(id) : host.client ? await host.client.getInfo(id) : initialInfo;
      if (next) {
        setInfo(next);
        host.store?.upsertAgentInfo(next);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load agent info.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialInfo) {
      setInfo(initialInfo);
      setLoading(false);
      return;
    }
    loadInfo().catch(() => undefined);
  }, [id]);

  const pull = ui.usePullRefresh
    ? ui.usePullRefresh(loadInfo)
    : {
        refreshing: loading,
        onRefresh: () => {
          loadInfo().catch(() => undefined);
        },
      };

  if (loading && !info) {
    return Loading ? (
      <Loading label="Loading agent info" />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  if (error && !info) {
    return ErrorState ? (
      <ErrorState
        message={error}
        onRetry={() => {
          loadInfo().catch(() => undefined);
        }}
      />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }}>
        <Text tone="danger">{error}</Text>
        <Button
          label="Retry"
          onPress={() => {
            loadInfo().catch(() => undefined);
          }}
        />
      </View>
    );
  }

  if (!info) return null;

  const openDm = () => {
    if (info.dmRoomId != null) {
      host.navigation.openRoom(info.dmRoomId);
      return;
    }
    if (!host.client) return;
    host.client
      .openDm(info.id)
      .then((res) => {
        if (res.dmRoomId != null) host.navigation.openRoom(res.dmRoomId);
      })
      .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't open chat", err instanceof Error ? err.message : "Try again."));
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {WarmGlow ? <WarmGlow height={260} /> : null}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          zIndex: 10,
          paddingTop: Math.max(insets.top, 12) + 4,
          paddingHorizontal: spacing.lg,
        }}
      >
        {GlassCircle ? (
          <GlassCircle icon="chevron-back" label="Back" onPress={() => host.navigation.goBack()} />
        ) : (
          <Pressable onPress={() => host.navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="chevron-back" size={22} color={colors.text} />
          </Pressable>
        )}
        <Text weight="600">Agent info</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom, 16) + spacing.xl,
        }}
      >
        <AgentInfoContent
          info={info}
          busy={busy}
          ui={ui}
          onMessage={openDm}
          onVoice={openDm}
          onSearch={openDm}
          onUpdate={(patch) => {
            if (!host.client) return;
            setBusy(true);
            host.client
              .updateInfo(info.id, patch)
              .then((updated) => {
                setInfo(updated);
                host.store?.upsertAgentInfo(updated);
              })
              .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't update agent", err instanceof Error ? err.message : "Try again."))
              .finally(() => setBusy(false));
          }}
          onOpenApprovals={() => {
            if (host.navigation.openApprovals) {
              host.navigation.openApprovals({ agent: info.id });
            } else {
              host.navigation.navigate("Approvals", { agent: info.id });
            }
          }}
          onOpenModelCompute={() =>
            host.navigation.openAgentThinking({
              id: info.id,
              name: info.name,
              room: info.dmRoomId ?? room,
            })
          }
          onOpenGroup={(g) => host.navigation.openRoom(g.room)}
          onChangeGroupMode={(g, mode) => {
            if (!host.updateGroupMemberMode) return;
            setBusy(true);
            host
              .updateGroupMemberMode(g.room, info.id, mode)
              .then(() => loadInfo())
              .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't change mode", err instanceof Error ? err.message : "Try again."))
              .finally(() => setBusy(false));
          }}
          onAddToGroup={(g) => {
            if (!host.client) return;
            setBusy(true);
            host.client
              .addToGroup(info.id, {
                room: g.room,
                mode: "listen",
                sharePastMessages: g.wouldJoinAsGuest ? false : g.defaultSharePastMessages,
              })
              .then((updated) => {
                setInfo(updated);
                host.store?.upsertAgentInfo(updated);
              })
              .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't add to group", err instanceof Error ? err.message : "Try again."))
              .finally(() => setBusy(false));
          }}
        />
      </ScrollView>
    </View>
  );
}
