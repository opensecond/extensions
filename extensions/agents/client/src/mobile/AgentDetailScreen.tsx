import { useEffect, useMemo, useState } from "react";
import type { Agent, AgentPage, Approver, Policy, TrustedRequester } from "@opensecond/api-types";
import {
  PERSONAL_SPACE_ID,
  adjustTeammateContext,
  adjustTeammatePrompt,
  approvalsSummary,
  avatarTileBg,
  chiefOfStaffOf,
  humanRoleSummary,
  monthlyLimitSummary,
  resolveAgentSpaceId,
  spaceNameOf,
  type ChiefOfStaff,
} from "./spaceTeammates.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { AdvancedTeammateSheet, ApprovalsSheet, MonthlyLimitSheet } from "./TeammateSecondarySheets.js";
import {
  resolveAgentsMobileTheme,
  triggerAgentsAlert,
  useAgentsMobileHost,
  useAgentsSafeAreaInsets,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

export interface TeammateProfileContentProps {
  readonly agent: Agent;
  readonly spaceName: string;
  readonly isPersonalSpace?: boolean;
  readonly chief: ChiefOfStaff;
  readonly policies: readonly Policy[];
  readonly busy?: boolean;
  readonly onToggleEnabled: (enabled: boolean) => void;
  readonly onMessage: () => void;
  readonly onAskChiefAdjust: (prompt: string) => void;
  readonly onOpenApprovals: () => void;
  readonly onOpenLimit: () => void;
  readonly onOpenAdvanced: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * Pure calm, minimal Teammate profile sheet: centered rounded-square hero avatar, Space pill,
 * Active switch pill, side-by-side `Message` + `Ask [Chief] to adjust` buttons, whisper caption,
 * 2-row icon summary card, and one quiet `Manual & advanced settings` row.
 */
export function TeammateProfileContent({
  agent,
  spaceName,
  isPersonalSpace,
  chief,
  policies,
  busy = false,
  onToggleEnabled,
  onMessage,
  onAskChiefAdjust,
  onOpenApprovals,
  onOpenLimit,
  onOpenAdvanced,
  ui: uiOverride,
}: TeammateProfileContentProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("TeammateProfileContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
  const { Card, Icon, Pressable, SettingsCard, SettingsRow, SettingsSwitch, Switch, Text, View } = ui;

  const isMain = agent.id === "main";
  const personal = isPersonalSpace ?? (agent.id === "main" || (agent.homeSpace ?? PERSONAL_SPACE_ID) === PERSONAL_SPACE_ID);
  const summary = humanRoleSummary(agent, spaceName);
  const avatarRole = castRoleFor({ id: agent.id, name: agent.name, lead: isMain });
  const approvalsLine = approvalsSummary(agent, policies);
  const limitLine = monthlyLimitSummary(agent);
  const surfaceBg = scheme === "dark" ? colors.surfaceL1 : colors.surface;

  const renderSummaryRow = (
    testID: string,
    icon: string,
    title: string,
    subtitle: string,
    onPress: () => void,
    meta?: React.ReactNode,
    borderTop?: boolean,
  ) =>
    SettingsRow ? (
      <SettingsRow testID={testID} icon={icon} title={title} subtitle={subtitle} meta={meta} onPress={onPress} />
    ) : (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderTopWidth: borderTop ? hairlineWidth : 0,
          borderTopColor: colors.borderLight,
          backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        })}
      >
        <Icon name={icon} size={18} color={colors.textSecondary} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text weight="600">{title}</Text>
          <Text variant="footnote" tone="secondary">
            {subtitle}
          </Text>
        </View>
        {meta}
        <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
      </Pressable>
    );

  return (
    <View testID="teammate-profile-clean" style={{ gap: 22 }}>
      <View style={{ alignItems: "center", gap: 10, paddingHorizontal: 12 }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 24,
            borderWidth: hairlineWidth,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: avatarTileBg(avatarRole, scheme),
            borderColor: scheme === "dark" ? warm.glassEdge : "transparent",
            opacity: agent.enabled ? 1 : 0.72,
          }}
        >
          <TeammateAvatar role={avatarRole} name={agent.name} lead={isMain} state={!agent.enabled ? "sleep" : "idle"} size={66} ui={ui} />
        </View>

        <Text
          style={{ fontSize: 28, lineHeight: 33, fontWeight: "700", letterSpacing: -0.6, marginTop: 4, color: colors.text }}
          accessibilityRole="header"
        >
          {agent.name}
        </Text>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            testID="teammate-space-pill"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              borderRadius: 999,
              borderWidth: 1,
              paddingHorizontal: 12,
              paddingVertical: 4.5,
              backgroundColor: scheme === "dark" ? colors.surfaceL2 : surfaceBg,
              borderColor: warm.glassEdge,
            }}
          >
            <Icon name={personal ? "home" : "briefcase"} weight="regular" size={13} color={colors.textSecondary} />
            <Text style={{ fontSize: 13, lineHeight: 16, fontWeight: "600", color: colors.textSecondary }}>{spaceName}</Text>
          </View>
          {isMain ? (
            <Text style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "500", color: colors.textTertiary }}>Main assistant</Text>
          ) : null}
        </View>

        <Text
          numberOfLines={2}
          style={{ fontSize: 15, lineHeight: 21, textAlign: "center", maxWidth: 300, marginTop: 2, color: colors.textSecondary }}
        >
          {summary}
        </Text>

        <View
          testID="teammate-active-toggle"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginTop: 6,
            paddingLeft: 14,
            paddingRight: 10,
            paddingVertical: 6,
            borderRadius: 999,
            borderWidth: 1,
            minHeight: 44,
            backgroundColor: surfaceBg,
            borderColor: warm.glassEdge,
          }}
        >
          <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: agent.enabled ? warm.okDot : colors.textTertiary }} />
          <Text style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600", color: colors.text }}>
            {agent.enabled ? "Active" : "Paused"}
          </Text>
          {!isMain ? (
            SettingsSwitch ? (
              <SettingsSwitch
                testID="teammate-enabled-switch"
                value={agent.enabled}
                disabled={busy}
                label={`${agent.name} active`}
                onChange={onToggleEnabled}
              />
            ) : (
              <Switch
                testID="teammate-enabled-switch"
                value={agent.enabled}
                disabled={busy}
                accessibilityLabel={`${agent.name} active`}
                onValueChange={onToggleEnabled}
              />
            )
          ) : null}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            testID="teammate-message-btn"
            onPress={onMessage}
            accessibilityRole="button"
            accessibilityLabel={`Message ${agent.name}`}
            style={({ pressed }) => ({
              flex: 0.9,
              height: 48,
              borderRadius: 999,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              paddingHorizontal: 14,
              backgroundColor: colors.brand,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Icon name="chatbubble-outline" size={17} color={colors.onBrand} />
            <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 19, fontWeight: "600", color: colors.onBrand }}>
              Message
            </Text>
          </Pressable>

          <Pressable
            testID="teammate-adjust-btn"
            onPress={() => onAskChiefAdjust(adjustTeammatePrompt(agent))}
            accessibilityRole="button"
            accessibilityLabel={`Ask ${chief.name} to adjust ${agent.name}`}
            style={({ pressed }) => ({
              flex: 1.4,
              height: 48,
              borderRadius: 999,
              borderWidth: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              paddingHorizontal: 14,
              backgroundColor: pressed ? colors.surfaceL3 : surfaceBg,
              borderColor: warm.glassEdge,
            })}
          >
            <TeammateAvatar role="lead" name={chief.name} size={22} ui={ui} />
            <Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 19, fontWeight: "600", flexShrink: 1, color: colors.text }}>
              {`Ask ${chief.name} to adjust`}
            </Text>
          </Pressable>
        </View>

        <Text style={{ fontSize: 13, lineHeight: 18, textAlign: "center", color: colors.textTertiary }}>
          {`Tell ${chief.name} what to change — no forms or prompts.`}
        </Text>
      </View>

      {SettingsCard ? (
        <SettingsCard testID="teammate-summary-card" inset={64}>
          {renderSummaryRow(
            "teammate-row-approvals",
            "shield-checkmark-outline",
            "Approvals",
            approvalsLine,
            onOpenApprovals,
            (agent.pendingApprovals ?? 0) > 0 ? (
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: warm.sun }} />
            ) : undefined,
          )}
          {renderSummaryRow("teammate-row-limit", "card-outline", "Monthly limit", limitLine, onOpenLimit, undefined, true)}
        </SettingsCard>
      ) : (
        <Card
          testID="teammate-summary-card"
          style={{
            borderRadius: 20,
            borderWidth: hairlineWidth,
            borderColor: warm.glassEdge,
            backgroundColor: surfaceBg,
            overflow: "hidden",
          }}
        >
          {renderSummaryRow(
            "teammate-row-approvals",
            "shield-checkmark-outline",
            "Approvals",
            approvalsLine,
            onOpenApprovals,
            (agent.pendingApprovals ?? 0) > 0 ? (
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: warm.sun }} />
            ) : undefined,
          )}
          {renderSummaryRow("teammate-row-limit", "card-outline", "Monthly limit", limitLine, onOpenLimit, undefined, true)}
        </Card>
      )}

      <Pressable
        testID="teammate-row-advanced"
        onPress={onOpenAdvanced}
        accessibilityRole="button"
        accessibilityLabel="Manual and advanced settings"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 50,
          paddingHorizontal: 16,
          borderRadius: 18,
          borderWidth: 1,
          backgroundColor: pressed ? colors.surfaceL3 : surfaceBg,
          borderColor: warm.glassEdge,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
          <Icon name="options-outline" size={18} color={colors.textSecondary} />
          <Text style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "500", color: colors.textSecondary }}>
            Manual &amp; advanced settings
          </Text>
        </View>
        <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

export interface AgentDetailScreenProps {
  readonly id: string;
  readonly name?: string;
  readonly initialPage?: AgentPage | null;
  readonly host?: AgentsMobileHost;
}

/** Connected Teammate profile screen backed by `AgentsMobileHost`. */
export function AgentDetailScreen({ id, initialPage = null, host: hostOverride }: AgentDetailScreenProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const { colors, hairlineWidth, scheme, spacing } = resolveAgentsMobileTheme(ui.theme);
  const insets = useAgentsSafeAreaInsets(ui);
  const { ActivityIndicator, Button, ErrorState, Icon, Loading, Pressable, ScrollView, Text, View, WarmGlow } = ui;

  const [page, setPage] = useState<AgentPage | null>(initialPage);
  const [approvers, setApprovers] = useState<readonly Approver[]>(host.approvers ?? []);
  const [allRequesters, setAllRequesters] = useState<readonly TrustedRequester[]>(host.trustedRequesters ?? []);
  const [loading, setLoading] = useState(initialPage === null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"none" | "approvals" | "limit" | "advanced">("none");

  const loadAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const nextPage = host.fetchAgent ? await host.fetchAgent(id) : host.client ? await host.client.get(id) : initialPage;
      if (nextPage) setPage(nextPage);
      if (host.client) {
        const [nextApprovers, nextRequesters] = await Promise.all([
          host.approvers ? Promise.resolve(host.approvers) : host.client.listApprovers().catch(() => [] as Approver[]),
          host.trustedRequesters
            ? Promise.resolve(host.trustedRequesters)
            : host.client
                .getTrustedRequesters()
                .then((res) => res.requesters)
                .catch(() => [] as TrustedRequester[]),
        ]);
        setApprovers(nextApprovers);
        setAllRequesters(nextRequesters);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load teammate.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPage) {
      setPage(initialPage);
      setLoading(false);
      return;
    }
    loadAll().catch(() => undefined);
  }, [id]);

  const pull = ui.usePullRefresh
    ? ui.usePullRefresh(loadAll)
    : {
        refreshing: loading,
        onRefresh: () => {
          loadAll().catch(() => undefined);
        },
      };

  const allAgents = useMemo(() => host.agents ?? host.state?.agents ?? [], [host.agents, host.state?.agents]);
  const chief = useMemo(() => chiefOfStaffOf(host.state, allAgents), [allAgents, host.state]);

  if (loading && !page) {
    return Loading ? (
      <Loading label="Loading teammate" />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  if (loadError && !page) {
    return ErrorState ? (
      <ErrorState
        message={loadError}
        onRetry={() => {
          loadAll().catch(() => undefined);
        }}
      />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }}>
        <Text tone="danger">{loadError}</Text>
        <Button
          label="Retry"
          onPress={() => {
            loadAll().catch(() => undefined);
          }}
        />
      </View>
    );
  }

  if (!page) return null;

  const rooms = host.rooms ?? host.state?.rooms ?? [];
  const spaces = host.spaces ?? [];
  const spaceId = resolveAgentSpaceId(page.agent, rooms);
  const spaceName = spaceNameOf(spaceId, spaces);
  const isPersonal = spaceId === PERSONAL_SPACE_ID || spaces.find((s) => s.id === spaceId)?.personal === true;

  const runMutation = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMutationError(null);
    try {
      await fn();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {WarmGlow ? <WarmGlow height={260} /> : null}
      <Pressable
        testID="teammate-profile-close"
        onPress={() => host.navigation.goBack()}
        accessibilityRole="button"
        accessibilityLabel="Close"
        hitSlop={8}
        style={({ pressed }) => ({
          position: "absolute",
          top: Math.max(insets.top, 12) + 4,
          right: 16,
          zIndex: 10,
          width: 34,
          height: 34,
          borderRadius: 17,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: scheme === "dark" ? colors.surfaceL3 : colors.controlFill,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="close" size={16} color={colors.textSecondary} />
      </Pressable>

      <ScrollView
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12) + 38,
          paddingHorizontal: spacing.lg,
          paddingBottom: Math.max(insets.bottom, 16) + spacing.lg,
        }}
      >
        <TeammateProfileContent
          agent={page.agent}
          spaceName={spaceName}
          isPersonalSpace={isPersonal}
          chief={chief}
          policies={page.policies ?? []}
          busy={busy}
          ui={ui}
          onToggleEnabled={(enabled) => {
            if (!host.client) return;
            runMutation(async () => {
              const updated = await host.client!.update(id, { enabled });
              setPage(updated);
              host.store?.upsertAgents([updated.agent]);
            }).catch(() => undefined);
          }}
          onMessage={() => {
            const target = page.agent.dmRoomId ?? page.agent.room;
            if (target != null) {
              host.navigation.openRoom(target);
              return;
            }
            if (!host.client) return;
            host.client
              .openDm(page.agent.id)
              .then((res) => {
                if (res.dmRoomId != null) host.navigation.openRoom(res.dmRoomId);
              })
              .catch((err: unknown) => {
                triggerAgentsAlert(host, "Couldn't open chat", err instanceof Error ? err.message : "Try again.");
              });
          }}
          onAskChiefAdjust={(prompt) =>
            host.navigation.openRoom(chief.room, {
              draft: prompt,
              teammateContext: adjustTeammateContext(page.agent, spaceName),
            })
          }
          onOpenApprovals={() => setSheet("approvals")}
          onOpenLimit={() => setSheet("limit")}
          onOpenAdvanced={() => setSheet("advanced")}
        />

        <Pressable
          testID="teammate-open-agent-info"
          onPress={() => host.navigation.openAgentInfo({ id: page.agent.id, name: page.agent.name })}
          accessibilityRole="button"
          style={({ pressed }) => ({
            marginTop: 12,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderRadius: 16,
            backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
            borderWidth: hairlineWidth,
            borderColor: colors.borderDefault,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="people-outline" size={18} color={colors.textSecondary} />
            <Text weight="500">Groups in common &amp; full profile</Text>
          </View>
          <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
        </Pressable>
      </ScrollView>

      <ApprovalsSheet
        visible={sheet === "approvals"}
        agent={page.agent}
        policies={page.policies ?? []}
        approvers={approvers}
        busy={busy}
        error={mutationError}
        ui={ui}
        onSavePolicies={(next) => {
          if (!host.client) return;
          runMutation(async () => {
            const updated = await host.client!.replacePolicies(id, { policies: next });
            setPage(updated);
          }).catch(() => undefined);
        }}
        onOpenPendingApprovals={() => {
          if (host.navigation.openApprovals) {
            host.navigation.openApprovals({ agent: page.agent.id });
          } else {
            host.navigation.navigate("Approvals", { agent: page.agent.id });
          }
        }}
        onClose={() => setSheet("none")}
      />

      <MonthlyLimitSheet
        visible={sheet === "limit"}
        agent={page.agent}
        busy={busy}
        error={mutationError}
        ui={ui}
        onSaveLimit={(budgetLimitCents) => {
          if (!host.client) return;
          runMutation(async () => {
            const updated = await host.client!.updateSupervision(id, { budgetLimitCents });
            setPage(updated);
            setSheet("none");
          }).catch(() => undefined);
        }}
        onClose={() => setSheet("none")}
      />

      <AdvancedTeammateSheet
        visible={sheet === "advanced"}
        agent={page.agent}
        allAgents={allAgents}
        policies={page.policies ?? []}
        approvers={approvers}
        allRequesters={allRequesters}
        spaces={spaces}
        busy={busy}
        error={mutationError}
        host={host}
        ui={ui}
        onSavePersona={(persona) => {
          if (!host.client) return;
          runMutation(async () => {
            const updated = await host.client!.update(id, { persona });
            setPage(updated);
          }).catch(() => undefined);
        }}
        onSavePolicies={(next) => {
          if (!host.client) return;
          runMutation(async () => {
            const updated = await host.client!.replacePolicies(id, { policies: next });
            setPage(updated);
          }).catch(() => undefined);
        }}
        onSaveSupervision={(change) => {
          if (!host.client) return;
          runMutation(async () => {
            const updated = await host.client!.updateSupervision(id, change);
            setPage(updated);
          }).catch(() => undefined);
        }}
        onSupervisionAction={(action) => {
          if (!host.client) return;
          runMutation(async () => {
            await host.client!.supervisionAction(id, { action });
            const refreshed = await host.client!.get(id);
            setPage(refreshed);
          }).catch(() => undefined);
        }}
        onSaveRequesters={(next) => {
          if (!host.client) return;
          runMutation(async () => {
            const res = await host.client!.replaceTrustedRequesters({ requesters: next });
            setAllRequesters(res.requesters);
          }).catch(() => undefined);
        }}
        onCreateApprover={(approver) => {
          if (!host.client) return;
          runMutation(async () => {
            const created = await host.client!.createApprover(approver);
            setApprovers((prev) => [...prev, created]);
          }).catch(() => undefined);
        }}
        onUpdateApprover={(approverId, change) => {
          if (!host.client) return;
          runMutation(async () => {
            const updated = await host.client!.updateApprover(approverId, change);
            setApprovers((prev) => prev.map((a) => (a.id === approverId ? updated : a)));
          }).catch(() => undefined);
        }}
        onDeleteApprover={(approverId) => {
          if (!host.client) return;
          runMutation(async () => {
            const remaining = await host.client!.deleteApprover(approverId);
            setApprovers(remaining);
          }).catch(() => undefined);
        }}
        onDeleteAgent={() => {
          if (!host.client) return;
          runMutation(async () => {
            await host.client!.delete(page.agent.id);
            host.store?.deleteAgent(page.agent.id);
            host.navigation.goBack();
          }).catch(() => undefined);
        }}
        onClose={() => setSheet("none")}
      />
    </View>
  );
}
