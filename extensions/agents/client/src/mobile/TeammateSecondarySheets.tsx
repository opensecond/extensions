import { useState, type ReactNode } from "react";
import type {
  Agent,
  AgentEscalationPolicy,
  AgentRow,
  AgentSupervisionAction,
  AgentVisibilityMode,
  Approver,
  ApproverChange,
  ChannelKind,
  Policy,
  SpaceView,
  TrustedRequester,
} from "@opensecond/api-types";
import { AgentModelsSection } from "./AgentModelsSection.js";
import {
  CONFIGURABLE_KINDS,
  FIXED_CORE_KINDS,
  buildOrgTree,
  kindName,
  policyTarget,
  removeAgentRequester,
  requestersForAgent,
  setPolicyMode,
  togglePolicyApprover,
  upsertAgentRequester,
  type OrgTreeNode,
} from "./model.js";
import { MONTHLY_LIMIT_PRESETS, formatCompactUsd, spaceNameOf } from "./spaceTeammates.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost, type AgentsMobileHost, type AgentsMobileUiKit } from "./types.js";

const CHANNEL_KINDS: readonly ChannelKind[] = ["slack", "whatsapp", "app"];

const VISIBILITY_OPTIONS: readonly { mode: AgentVisibilityMode; label: string }[] = [
  { mode: "auto", label: "Auto" },
  { mode: "home_direct", label: "Home" },
  { mode: "team_drawer", label: "Drawer" },
];

const ESCALATION_OPTIONS: readonly { policy: AgentEscalationPolicy; label: string }[] = [
  { policy: "one_hop", label: "1-hop" },
  { policy: "direct_owner", label: "Owner" },
  { policy: "manager_only", label: "Manager" },
];

function approverSubtitle(approver: Approver): string {
  if (approver.slackWorkspace && approver.slackUser) {
    return `${approver.id} · Slack ${approver.slackWorkspace} / ${approver.slackUser}`;
  }
  return approver.link ? `${approver.id} · signed links` : approver.id;
}

function formatRequesterIdentity(row: TrustedRequester): string {
  if (row.channel_kind && row.workspace && row.user) return `${row.channel_kind} · ${row.workspace} / ${row.user}`;
  if (row.channel_kind && row.user) return `${row.channel_kind} · ${row.user}`;
  return "Legacy display-name match";
}

function findTreeNode(nodes: readonly OrgTreeNode[], id: string): OrgTreeNode | null {
  for (const node of nodes) {
    if (node.agent.id === id) return node;
    const found = findTreeNode(node.children, id);
    if (found) return found;
  }
  return null;
}

function FallbackPickChip({
  ui,
  label,
  selected,
  dim,
  accessibilityLabel,
  onPress,
}: {
  readonly ui: AgentsMobileUiKit;
  readonly label: string;
  readonly selected?: boolean;
  readonly check?: boolean;
  readonly dim?: boolean;
  readonly accessibilityLabel?: string;
  readonly onPress: () => void;
}) {
  if (ui.PickChip) {
    const PickChip = ui.PickChip;
    return <PickChip label={label} selected={selected} check dim={dim} accessibilityLabel={accessibilityLabel} onPress={onPress} />;
  }
  const { colors, hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
  const { Pressable, Text } = ui;
  return (
    <Pressable
      onPress={onPress}
      disabled={dim}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: Boolean(selected), disabled: Boolean(dim) }}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: hairlineWidth,
        backgroundColor: selected ? colors.brand : colors.surfaceRaised,
        borderColor: selected ? colors.brand : colors.borderDefault,
        opacity: dim ? 0.5 : 1,
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: "600", color: selected ? colors.onBrand : colors.text }}>{label}</Text>
    </Pressable>
  );
}

function FallbackTextField({
  ui,
  value,
  onChangeText,
  placeholder,
  multiline,
  autoCapitalize,
  autoCorrect,
  keyboardType,
  accessibilityLabel,
}: {
  readonly ui: AgentsMobileUiKit;
  readonly value: string;
  readonly onChangeText: (next: string) => void;
  readonly placeholder?: string;
  readonly multiline?: boolean;
  readonly autoCapitalize?: "none" | "sentences" | "words" | "characters";
  readonly autoCorrect?: boolean;
  readonly keyboardType?: "default" | "decimal-pad" | "numeric" | "email-address" | "url";
  readonly accessibilityLabel?: string;
}) {
  if (ui.TextField) {
    const TextField = ui.TextField;
    return (
      <TextField
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        multiline={multiline}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        keyboardType={keyboardType}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }
  const { colors, hairlineWidth, radii } = resolveAgentsMobileTheme(ui.theme);
  const { TextInput } = ui;
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textTertiary}
      multiline={multiline}
      autoCapitalize={autoCapitalize}
      autoCorrect={autoCorrect}
      keyboardType={keyboardType}
      accessibilityLabel={accessibilityLabel}
      style={{
        borderWidth: hairlineWidth,
        borderColor: colors.borderDefault,
        backgroundColor: colors.surfaceRaised,
        borderRadius: radii.md,
        color: colors.text,
        paddingHorizontal: 12,
        paddingVertical: 10,
        minHeight: multiline ? 84 : 44,
        fontSize: 15,
      }}
    />
  );
}

function FallbackSection({
  ui,
  title,
  subtitle,
  count,
  children,
}: {
  readonly ui: AgentsMobileUiKit;
  readonly title: string;
  readonly subtitle?: string;
  readonly count?: number;
  readonly children?: ReactNode;
}) {
  if (ui.Section) {
    const Section = ui.Section;
    return (
      <Section title={title} subtitle={subtitle} count={count}>
        {children}
      </Section>
    );
  }
  const { colors, hairlineWidth, radii } = resolveAgentsMobileTheme(ui.theme);
  const { Card, Text, View } = ui;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6 }}>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.7, color: colors.textTertiary }}
        >
          {count !== undefined ? `${title.toUpperCase()} (${count})` : title.toUpperCase()}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="tertiary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Card
        style={{
          borderRadius: radii.lg,
          borderWidth: hairlineWidth,
          borderColor: colors.borderDefault,
          backgroundColor: colors.surface,
          overflow: "hidden",
        }}
      >
        {children}
      </Card>
    </View>
  );
}

function FallbackListRow({
  ui,
  icon,
  title,
  subtitle,
  trailing,
  onPress,
}: {
  readonly ui: AgentsMobileUiKit;
  readonly icon?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly trailing?: ReactNode;
  readonly onPress?: () => void;
}) {
  if (ui.ListRow) {
    const ListRow = ui.ListRow;
    return <ListRow icon={icon} title={title} subtitle={subtitle} trailing={trailing} onPress={onPress} />;
  }
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { Icon, Pressable, Text, View } = ui;
  const content = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
      {icon ? <Icon name={icon} size={18} color={colors.textSecondary} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text weight="500">{title}</Text>
        {subtitle ? (
          <Text variant="footnote" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {content}
      </Pressable>
    );
  }
  return content;
}

export interface ApprovalsSheetProps {
  readonly visible: boolean;
  readonly agent: Agent;
  readonly policies: readonly Policy[];
  readonly approvers: readonly Approver[];
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onSavePolicies: (next: Policy[]) => void;
  readonly onOpenPendingApprovals: () => void;
  readonly onClose: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/** Secondary sheet for inspecting and adjusting one teammate's approval rules. */
export function ApprovalsSheet({
  visible,
  agent,
  policies,
  approvers,
  busy = false,
  error,
  onSavePolicies,
  onOpenPendingApprovals,
  onClose,
  ui: uiOverride,
}: ApprovalsSheetProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("ApprovalsSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, spacing } = resolveAgentsMobileTheme(ui.theme);
  const { Button, Card, ScrollView, SettingsCard, SettingsRow, Sheet, Text, View } = ui;

  const isMain = agent.id === "main";
  const [draft, setDraft] = useState<Policy[] | null>(null);
  const current = draft ?? [...policies];

  const close = () => {
    setDraft(null);
    onClose();
  };

  const renderFixedCoreRows = () =>
    FIXED_CORE_KINDS.map((kind, idx) =>
      SettingsRow ? (
        <SettingsRow key={kind} title={kindName(kind)} meta="You" chevron={false} />
      ) : (
        <View
          key={kind}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            paddingVertical: 12,
            borderTopWidth: idx > 0 ? hairlineWidth : 0,
            borderTopColor: colors.borderLight,
          }}
        >
          <Text>{kindName(kind)}</Text>
          <Text tone="secondary">You</Text>
        </View>
      ),
    );

  return (
    <Sheet visible={visible} title="Approvals" onClose={close} right={{ label: "Done", strong: true, onPress: close }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 16 }}>
        {(agent.pendingApprovals ?? 0) > 0 ? (
          <Button
            label={`Review ${agent.pendingApprovals} waiting for your OK`}
            variant="yes"
            block
            onPress={() => {
              close();
              onOpenPendingApprovals();
            }}
          />
        ) : null}

        <View style={{ gap: 8 }}>
          <Text
            accessibilityRole="header"
            style={{
              fontSize: 12,
              lineHeight: 16,
              fontWeight: "600",
              letterSpacing: 0.7,
              paddingHorizontal: 6,
              color: colors.textTertiary,
            }}
          >
            ALWAYS ASKS YOU
          </Text>
          {SettingsCard ? (
            <SettingsCard>{renderFixedCoreRows()}</SettingsCard>
          ) : (
            <Card
              style={{
                borderRadius: 18,
                borderWidth: hairlineWidth,
                borderColor: colors.borderDefault,
                backgroundColor: colors.surface,
                overflow: "hidden",
              }}
            >
              {renderFixedCoreRows()}
            </Card>
          )}
        </View>

        {!isMain ? (
          <View style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={{
                fontSize: 12,
                lineHeight: 16,
                fontWeight: "600",
                letterSpacing: 0.7,
                paddingHorizontal: 6,
                color: colors.textTertiary,
              }}
            >
              OTHER ACTIONS
            </Text>
            <View
              style={{
                borderRadius: 18,
                borderWidth: 1,
                padding: 14,
                backgroundColor: colors.surface,
                borderColor: colors.borderDefault,
                gap: spacing.md,
              }}
            >
              {CONFIGURABLE_KINDS.map((kind) => {
                const target = policyTarget(current, kind);
                const selectedIds = target.mode === "external" ? target.approvers : [];
                return (
                  <View key={kind} style={{ gap: 6 }}>
                    <Text weight="600">{kindName(kind)}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <FallbackPickChip
                        ui={ui}
                        label="You"
                        selected={target.mode === "owner"}
                        accessibilityLabel={`${kindName(kind)} approved by You`}
                        onPress={() => setDraft((prev) => setPolicyMode(prev ?? current, kind, "owner"))}
                      />
                      <FallbackPickChip
                        ui={ui}
                        label="Auto-allow"
                        selected={target.mode === "none"}
                        accessibilityLabel={`${kindName(kind)} requires no approval`}
                        onPress={() => setDraft((prev) => setPolicyMode(prev ?? current, kind, "none"))}
                      />
                      {approvers.map((approver) => (
                        <FallbackPickChip
                          key={approver.id}
                          ui={ui}
                          label={approver.name}
                          selected={selectedIds.includes(approver.id)}
                          accessibilityLabel={`${kindName(kind)} external approver ${approver.name}`}
                          onPress={() => setDraft((prev) => togglePolicyApprover(prev ?? current, kind, approver.id))}
                        />
                      ))}
                    </View>
                  </View>
                );
              })}

              {error ? (
                <Text variant="footnote" tone="danger">
                  {error}
                </Text>
              ) : null}

              <Button
                label="Save approvals"
                loading={busy}
                block
                onPress={() => {
                  onSavePolicies(current);
                  setDraft(null);
                }}
              />
            </View>
          </View>
        ) : (
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: 6, lineHeight: 18 }}>
            Your main assistant always asks you directly for spending, passwords, account security, and actions in your name.
          </Text>
        )}
      </ScrollView>
    </Sheet>
  );
}

export interface MonthlyLimitSheetProps {
  readonly visible: boolean;
  readonly agent: Agent;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onSaveLimit: (limitCents: number | null) => void;
  readonly onClose: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/** Secondary sheet for setting a calm monthly spend limit with quick-pick presets. */
export function MonthlyLimitSheet({ visible, agent, busy = false, error, onSaveLimit, onClose, ui: uiOverride }: MonthlyLimitSheetProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("MonthlyLimitSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors } = resolveAgentsMobileTheme(ui.theme);
  const { Button, ScrollView, Sheet, Text, View } = ui;

  const savedLimit = agent.budget?.limitCents ?? agent.budgetLimitCents ?? null;
  const spent = agent.budget?.subtreeSpentCents ?? agent.budgetSpentCents ?? 0;
  const isPreset = MONTHLY_LIMIT_PRESETS.some((p) => p.cents === savedLimit);
  const [customMode, setCustomMode] = useState(!isPreset && savedLimit !== null);
  const [selectedCents, setSelectedCents] = useState<number | null>(savedLimit);
  const [customText, setCustomText] = useState(savedLimit != null ? String(savedLimit / 100) : "");

  const close = () => {
    setCustomMode(!isPreset && savedLimit !== null);
    setSelectedCents(savedLimit);
    setCustomText(savedLimit != null ? String(savedLimit / 100) : "");
    onClose();
  };

  const handleSave = () => {
    if (!customMode) {
      onSaveLimit(selectedCents);
      return;
    }
    const clean = customText.trim();
    if (!clean) {
      onSaveLimit(null);
      return;
    }
    const parsed = Number(clean);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    onSaveLimit(Math.round(parsed * 100));
  };

  return (
    <Sheet visible={visible} title="Monthly limit" onClose={close} right={{ label: "Done", strong: true, onPress: close }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {spent > 0 ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: 14,
              borderWidth: 1,
              paddingHorizontal: 14,
              paddingVertical: 11,
              backgroundColor: colors.surface,
              borderColor: colors.borderDefault,
            }}
          >
            <Text variant="footnote" tone="secondary">
              Used this month
            </Text>
            <Text weight="600">{formatCompactUsd(spent)}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {MONTHLY_LIMIT_PRESETS.map((preset) => (
            <FallbackPickChip
              key={preset.label}
              ui={ui}
              label={preset.label}
              selected={!customMode && selectedCents === preset.cents}
              accessibilityLabel={`Monthly limit ${preset.label}`}
              onPress={() => {
                setCustomMode(false);
                setSelectedCents(preset.cents);
              }}
            />
          ))}
          <FallbackPickChip
            ui={ui}
            label="Custom"
            selected={customMode}
            accessibilityLabel="Custom monthly limit"
            onPress={() => setCustomMode(true)}
          />
        </View>

        {customMode ? (
          <FallbackTextField
            ui={ui}
            value={customText}
            onChangeText={setCustomText}
            placeholder="Monthly limit in USD (e.g. 40)"
            keyboardType="decimal-pad"
            accessibilityLabel="Custom monthly limit in USD"
          />
        ) : null}

        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: 6, lineHeight: 18 }}>
          Pauses automatically and asks you if the monthly limit is reached.
        </Text>

        {error ? (
          <Text variant="footnote" tone="danger">
            {error}
          </Text>
        ) : null}

        <Button label="Save limit" loading={busy} block onPress={handleSave} />
      </ScrollView>
    </Sheet>
  );
}

export interface AdvancedTeammateSheetProps {
  readonly visible: boolean;
  readonly agent: Agent;
  readonly allAgents: readonly AgentRow[];
  readonly policies: readonly Policy[];
  readonly approvers: readonly Approver[];
  readonly allRequesters: readonly TrustedRequester[];
  readonly spaces: readonly SpaceView[];
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onSavePersona: (persona: string | null) => void;
  readonly onSavePolicies: (next: Policy[]) => void;
  readonly onSaveSupervision: (change: {
    reportsTo?: string | null;
    visibilityMode?: AgentVisibilityMode;
    escalationPolicy?: AgentEscalationPolicy;
  }) => void;
  readonly onSupervisionAction: (action: AgentSupervisionAction) => void;
  readonly onSaveRequesters: (next: TrustedRequester[]) => void;
  readonly onCreateApprover: (approver: Approver) => void;
  readonly onUpdateApprover: (id: string, change: ApproverChange) => void;
  readonly onDeleteApprover: (id: string) => void;
  readonly onDeleteAgent: () => void;
  readonly onClose: () => void;
  readonly host?: AgentsMobileHost;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * Secondary "Manual & advanced settings" sheet preserving power-user controls
 * (instructions editor, model roles, Space & reporting, external approvers, trusted senders, and Delete teammate).
 */
export function AdvancedTeammateSheet({
  visible,
  agent,
  allAgents,
  policies,
  approvers,
  allRequesters,
  spaces,
  busy = false,
  error,
  onSavePersona,
  onSavePolicies,
  onSaveSupervision,
  onSupervisionAction,
  onSaveRequesters,
  onCreateApprover,
  onUpdateApprover,
  onDeleteApprover,
  onDeleteAgent,
  onClose,
  host: hostOverride,
  ui: uiOverride,
}: AdvancedTeammateSheetProps) {
  const host = useOptionalAgentsMobileHost(hostOverride);
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("AdvancedTeammateSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { spacing } = resolveAgentsMobileTheme(ui.theme);
  const { Badge, Button, Chip, ScrollView, Sheet, Switch, Text, Toggle, View } = ui;

  const isMain = agent.id === "main";
  const savedPersona = agent.persona ?? "";
  const [personaDraft, setPersonaDraft] = useState<string | null>(null);
  const persona = personaDraft ?? savedPersona;
  const personaDirty = personaDraft !== null && personaDraft !== savedPersona;
  const [policiesDraft, setPoliciesDraft] = useState<Policy[] | null>(null);
  const activePolicies = policiesDraft ?? [...policies];

  const [reqOpen, setReqOpen] = useState(false);
  const [reqLabel, setReqLabel] = useState("");
  const [reqKind, setReqKind] = useState<ChannelKind>("slack");
  const [reqWorkspace, setReqWorkspace] = useState("");
  const [reqUser, setReqUser] = useState("");

  const [appMode, setAppMode] = useState<string>("closed");
  const [appId, setAppId] = useState("");
  const [appName, setAppName] = useState("");
  const [appWs, setAppWs] = useState("");
  const [appUser, setAppUser] = useState("");
  const [appLink, setAppLink] = useState(true);

  const scopedRequesters = requestersForAgent(allRequesters, agent.id);
  const treeNode = findTreeNode(buildOrgTree(allAgents), agent.id);
  const managerCandidates = treeNode?.managerCandidates ?? [];
  const vis: AgentVisibilityMode = agent.visibilityMode ?? "auto";
  const escPolicy: AgentEscalationPolicy = agent.escalationPolicy ?? "one_hop";
  const spaceLabel = spaceNameOf(agent.homeSpace ?? 1, spaces);

  const close = () => {
    setPersonaDraft(null);
    setPoliciesDraft(null);
    setReqOpen(false);
    setAppMode("closed");
    onClose();
  };

  const addRequester = () => {
    if (!reqLabel.trim() || !reqUser.trim()) return;
    onSaveRequesters(
      upsertAgentRequester(allRequesters, {
        agent: agent.id,
        requester: reqLabel,
        channelKind: reqKind,
        workspace: reqKind === "slack" ? reqWorkspace : undefined,
        user: reqUser,
      }),
    );
    setReqOpen(false);
    setReqLabel("");
    setReqWorkspace("");
    setReqUser("");
  };

  const saveApprover = () => {
    const cleanName = appName.trim();
    const cleanWs = appWs.trim() || null;
    const cleanUser = appUser.trim() || null;
    if (appMode === "create") {
      const cleanId = appId.trim();
      if (!cleanId || !cleanName) return;
      onCreateApprover({ id: cleanId, name: cleanName, slackWorkspace: cleanWs, slackUser: cleanUser, link: appLink });
      setAppMode("closed");
      return;
    }
    onUpdateApprover(appMode, { ...(cleanName ? { name: cleanName } : {}), slackWorkspace: cleanWs, slackUser: cleanUser, link: appLink });
    setAppMode("closed");
  };

  const confirmDelete = () => {
    const run = async () => {
      const ok = host?.confirm
        ? await host.confirm({
            title: `Delete ${agent.name}?`,
            message: "This removes the teammate and its configuration.",
            confirmLabel: "Delete",
            cancelLabel: "Cancel",
            destructive: true,
          })
        : true;
      if (!ok) return;
      close();
      onDeleteAgent();
    };
    run().catch(() => undefined);
  };

  const dmRoom = agent.dmRoomId ?? agent.room;

  return (
    <Sheet visible={visible} title="Manual & advanced" onClose={close} right={{ label: "Done", strong: true, onPress: close }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        {!isMain ? (
          <FallbackSection ui={ui} title="Instructions">
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              <FallbackTextField
                ui={ui}
                value={persona}
                onChangeText={setPersonaDraft}
                multiline
                placeholder="System prompt and instructions"
                accessibilityLabel="Agent instructions"
              />
              {personaDirty ? (
                <Button
                  label="Save instructions"
                  loading={busy}
                  onPress={() => {
                    onSavePersona(persona.trim() || null);
                    setPersonaDraft(null);
                  }}
                />
              ) : null}
            </View>
          </FallbackSection>
        ) : null}

        {dmRoom != null && host ? <AgentModelsSection agentId={agent.id} room={dmRoom} enabled={visible} host={host} /> : null}

        <FallbackSection ui={ui} title="Space & reporting" subtitle={`Space: ${spaceLabel}`}>
          <View style={{ padding: spacing.md, gap: spacing.sm }}>
            {!isMain ? (
              <View style={{ gap: 6 }}>
                <Text variant="footnote" tone="secondary">
                  Reports to
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <FallbackPickChip
                    ui={ui}
                    label="Owner"
                    selected={agent.reportsTo == null}
                    accessibilityLabel="Reports to Owner"
                    onPress={() => onSaveSupervision({ reportsTo: null })}
                  />
                  {managerCandidates.map((cand) => (
                    <FallbackPickChip
                      key={cand.id}
                      ui={ui}
                      label={cand.name}
                      selected={agent.reportsTo === cand.id}
                      accessibilityLabel={`Reports to ${cand.name}`}
                      onPress={() => onSaveSupervision({ reportsTo: cand.id })}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={{ gap: 6 }}>
              <Text variant="footnote" tone="secondary">
                Visibility
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {VISIBILITY_OPTIONS.map((opt) => (
                  <FallbackPickChip
                    key={opt.mode}
                    ui={ui}
                    label={opt.label}
                    selected={vis === opt.mode}
                    dim={busy || (isMain && opt.mode === "team_drawer")}
                    accessibilityLabel={`Visibility ${opt.label}`}
                    onPress={() => {
                      if (!(isMain && opt.mode === "team_drawer")) onSaveSupervision({ visibilityMode: opt.mode });
                    }}
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text variant="footnote" tone="secondary">
                Escalation
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {ESCALATION_OPTIONS.map((opt) => (
                  <FallbackPickChip
                    key={opt.policy}
                    ui={ui}
                    label={opt.label}
                    selected={escPolicy === opt.policy}
                    accessibilityLabel={`Escalation ${opt.label}`}
                    onPress={() => onSaveSupervision({ escalationPolicy: opt.policy })}
                  />
                ))}
              </View>
            </View>

            {agent.reportsTo || agent.escalationNote ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {agent.reportsTo ? (
                  <Button label="Take over" variant="secondary" disabled={busy} onPress={() => onSupervisionAction("takeover")} />
                ) : null}
                {agent.escalationNote ? (
                  <Button label="Resolve" variant="secondary" disabled={busy} onPress={() => onSupervisionAction("resolve")} />
                ) : null}
              </View>
            ) : null}
          </View>
        </FallbackSection>

        {!isMain ? (
          <FallbackSection ui={ui} title="Individual action rules">
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              {CONFIGURABLE_KINDS.map((kind) => {
                const target = policyTarget(activePolicies, kind);
                const selectedIds = target.mode === "external" ? target.approvers : [];
                return (
                  <View key={kind} style={{ gap: 6 }}>
                    <Text weight="600">{kindName(kind)}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <FallbackPickChip
                        ui={ui}
                        label="You"
                        selected={target.mode === "owner"}
                        accessibilityLabel={`${kindName(kind)} owner`}
                        onPress={() => setPoliciesDraft((prev) => setPolicyMode(prev ?? activePolicies, kind, "owner"))}
                      />
                      <FallbackPickChip
                        ui={ui}
                        label="Auto-allow"
                        selected={target.mode === "none"}
                        accessibilityLabel={`${kindName(kind)} none`}
                        onPress={() => setPoliciesDraft((prev) => setPolicyMode(prev ?? activePolicies, kind, "none"))}
                      />
                      {approvers.map((approver) => (
                        <FallbackPickChip
                          key={approver.id}
                          ui={ui}
                          label={approver.name}
                          selected={selectedIds.includes(approver.id)}
                          accessibilityLabel={`${kindName(kind)} ${approver.name}`}
                          onPress={() => setPoliciesDraft((prev) => togglePolicyApprover(prev ?? activePolicies, kind, approver.id))}
                        />
                      ))}
                    </View>
                  </View>
                );
              })}
              <Button
                label="Save action rules"
                variant="secondary"
                loading={busy}
                onPress={() => {
                  onSavePolicies(activePolicies);
                  setPoliciesDraft(null);
                }}
              />
            </View>
          </FallbackSection>
        ) : null}

        <FallbackSection ui={ui} title="External approvers" count={approvers.length}>
          {approvers.length === 0 ? (
            <FallbackListRow ui={ui} title="None configured" subtitle="Add a reusable approver with a Slack identity or signed link." />
          ) : (
            approvers.map((approver) => (
              <FallbackListRow
                key={approver.id}
                ui={ui}
                icon="shield-checkmark-outline"
                title={approver.name}
                subtitle={approverSubtitle(approver)}
                onPress={() => {
                  setAppMode(approver.id);
                  setAppId(approver.id);
                  setAppName(approver.name);
                  setAppWs(approver.slackWorkspace ?? "");
                  setAppUser(approver.slackUser ?? "");
                  setAppLink(Boolean(approver.link));
                }}
                trailing={
                  <Button
                    label="Remove"
                    variant="destructive"
                    disabled={busy}
                    accessibilityLabel={`Remove external approver ${approver.name}`}
                    onPress={() => onDeleteApprover(approver.id)}
                  />
                }
              />
            ))
          )}
          {appMode === "closed" ? (
            <View style={{ padding: spacing.md }}>
              <Button
                label="Add external approver"
                variant="secondary"
                icon="add-outline"
                onPress={() => {
                  setAppMode("create");
                  setAppId("");
                  setAppName("");
                  setAppWs("");
                  setAppUser("");
                  setAppLink(true);
                }}
              />
            </View>
          ) : (
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              {appMode === "create" ? (
                <FallbackTextField
                  ui={ui}
                  value={appId}
                  onChangeText={setAppId}
                  placeholder="Approver id (e.g. finance-lead)"
                  accessibilityLabel="Approver id"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              ) : null}
              <FallbackTextField
                ui={ui}
                value={appName}
                onChangeText={setAppName}
                placeholder="Display name"
                accessibilityLabel="Approver name"
              />
              <FallbackTextField
                ui={ui}
                value={appWs}
                onChangeText={setAppWs}
                placeholder="Slack workspace id (optional)"
                accessibilityLabel="Slack workspace id"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <FallbackTextField
                ui={ui}
                value={appUser}
                onChangeText={setAppUser}
                placeholder="Slack user id (optional)"
                accessibilityLabel="Slack user id"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <Text>Allow signed approval links</Text>
                {Toggle ? (
                  <Toggle value={appLink} onChange={setAppLink} label="Allow signed approval links" />
                ) : (
                  <Switch value={appLink} onValueChange={setAppLink} accessibilityLabel="Allow signed approval links" />
                )}
              </View>
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                <Button label="Cancel" variant="plain" onPress={() => setAppMode("closed")} />
                <Button
                  label="Save approver"
                  loading={busy}
                  disabled={!appName.trim() || (appMode === "create" && !appId.trim())}
                  onPress={saveApprover}
                />
              </View>
            </View>
          )}
        </FallbackSection>

        {!isMain ? (
          <FallbackSection ui={ui} title="Trusted senders" count={scopedRequesters.length}>
            {scopedRequesters.length === 0 ? (
              <FallbackListRow ui={ui} title="None configured" subtitle="Add a verified Slack, WhatsApp, or app sender identity." />
            ) : (
              scopedRequesters.map((row, idx) => (
                <FallbackListRow
                  key={`${row.channel_kind ?? "legacy"}-${row.user ?? row.requester}-${idx}`}
                  ui={ui}
                  title={row.requester}
                  subtitle={formatRequesterIdentity(row)}
                  trailing={
                    <Button
                      label="Remove"
                      variant="destructive"
                      disabled={busy}
                      accessibilityLabel={`Remove trusted sender ${row.requester}`}
                      onPress={() => onSaveRequesters(removeAgentRequester(allRequesters, row))}
                    />
                  }
                />
              ))
            )}
            {reqOpen ? (
              <View style={{ padding: spacing.md, gap: spacing.sm }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {CHANNEL_KINDS.map((kind) => (
                    <FallbackPickChip
                      key={kind}
                      ui={ui}
                      label={kind}
                      selected={reqKind === kind}
                      accessibilityLabel={`Channel ${kind}`}
                      onPress={() => setReqKind(kind)}
                    />
                  ))}
                </View>
                <FallbackTextField
                  ui={ui}
                  value={reqLabel}
                  onChangeText={setReqLabel}
                  placeholder="Display label"
                  accessibilityLabel="Trusted sender label"
                />
                {reqKind === "slack" ? (
                  <FallbackTextField
                    ui={ui}
                    value={reqWorkspace}
                    onChangeText={setReqWorkspace}
                    placeholder="Slack workspace id"
                    accessibilityLabel="Slack workspace id"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                ) : null}
                <FallbackTextField
                  ui={ui}
                  value={reqUser}
                  onChangeText={setReqUser}
                  placeholder="Verified user id"
                  accessibilityLabel="Verified user id"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
                  <Button label="Cancel" variant="plain" onPress={() => setReqOpen(false)} />
                  <Button label="Add sender" loading={busy} disabled={!reqLabel.trim() || !reqUser.trim()} onPress={addRequester} />
                </View>
              </View>
            ) : (
              <View style={{ padding: spacing.md }}>
                <Button label="Add trusted sender" variant="secondary" icon="add-outline" onPress={() => setReqOpen(true)} />
              </View>
            )}
          </FallbackSection>
        ) : null}

        <FallbackSection ui={ui} title="Details">
          <FallbackListRow ui={ui} title="Internal ID" trailing={Chip ? <Chip label={agent.id} /> : <Badge label={agent.id} />} />
          <FallbackListRow ui={ui} title="Principal" subtitle={agent.principal} />
          {!isMain ? (
            <View style={{ padding: spacing.md }}>
              <Button label="Delete teammate" variant="destructive" icon="trash-outline" block onPress={confirmDelete} />
            </View>
          ) : null}
        </FallbackSection>

        {error ? (
          <Text variant="footnote" tone="danger">
            {error}
          </Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
