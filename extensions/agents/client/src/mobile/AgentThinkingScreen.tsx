import { useEffect, useMemo, useState } from "react";
import type { Agent, AgentBrainView, AgentInfoResponse, ConnectionView, ProviderInstance, SpaceComputeView } from "@opensecond/api-types";
import { formatUsdFromCents } from "./agentInfoModel.js";
import { LivingHairBot } from "./LivingHairBot.js";
import {
  DIAL_PROVIDERS,
  DIAL_PROVIDER_LABEL,
  buildDialBrainWrite,
  buildSpaceAccountView,
  deriveDialStateFromBrain,
  providerHasAccountInSpace,
  resolveDialCatalog,
  upsertPreferredAccount,
  type DialAccountInfo,
  type DialProvider,
  type ShareableAccountOption,
  type SpaceAccountView,
  type SpaceDescriptor,
} from "./modelPickerDial.js";
import { ProviderAccountSheet } from "./ProviderAccountSheet.js";
import { QuickToDeepDial } from "./QuickToDeepDial.js";
import { castRoleFor } from "./TeammateAvatar.js";
import { MonthlyLimitSheet } from "./TeammateSecondarySheets.js";
import {
  resolveAgentsMobileTheme,
  triggerAgentsAlert,
  useAgentsMobileHost,
  useAgentsSafeAreaInsets,
  useAgentsWindowDimensions,
  useOptionalAgentsMobileHost,
  type AgentsMobileHost,
  type AgentsMobileUiKit,
} from "./types.js";

const SUN = "#FFB84D";
const SUN_INK = "#1B1712";
const ICON_TINT = "#A08C70";

function ProviderIcon({
  provider,
  color,
  ui,
}: {
  readonly provider: DialProvider;
  readonly color: string;
  readonly ui: AgentsMobileUiKit;
}) {
  const { Path, Svg } = ui;
  if (provider === "auto") {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5L3.5 12 10 10Z"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (provider === "gemini") {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill={ICON_TINT}>
        <Path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z" />
      </Svg>
    );
  }
  if (provider === "claude") {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill={ICON_TINT}>
        <Path d="M12 2.5l1.1 6.7 5.6-4.1-3.3 6 6.1 1.4-6.1 1.4 3.3 6-5.6-4.1L12 21.5l-1.1-6.7-5.6 4.1 3.3-6-6.1-1.4 6.1-1.4-3.3-6 5.6 4.1L12 2.5Z" />
      </Svg>
    );
  }
  return (
    <Svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke={ICON_TINT}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M12 4.5a4 4 0 0 1 3.5 2.1 4 4 0 0 1 3.7 4 4 4 0 0 1-1.4 3.1 4 4 0 0 1-3.3 5.8 4 4 0 0 1-3.5-2.1 4 4 0 0 1-3.7-4 4 4 0 0 1 1.4-3.1A4 4 0 0 1 12 4.5Z" />
    </Svg>
  );
}

function PlusBadge({ ui }: { readonly ui: AgentsMobileUiKit }) {
  const { Path, Svg, View } = ui;
  return (
    <View
      style={{
        position: "absolute",
        right: -9,
        top: -5,
        width: 15,
        height: 15,
        borderRadius: 7.5,
        backgroundColor: SUN,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={9} height={9} viewBox="0 0 24 24" fill="none">
        <Path d="M12 5v14M5 12h14" stroke={SUN_INK} strokeWidth={3.6} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function ChevronRight({ color, ui }: { readonly color: string; readonly ui: AgentsMobileUiKit }) {
  const { Path, Svg } = ui;
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
      <Path d="m9 6 6 6-6 6" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export interface AgentThinkingContentProps {
  readonly agentId: string;
  readonly agentName: string;
  readonly provider: DialProvider;
  readonly stop: 0 | 1 | 2 | 3 | 4;
  readonly goDeeperInThreads: boolean;
  readonly monthlyLimitLabel: string;
  readonly instances: readonly ProviderInstance[];
  readonly accountView: SpaceAccountView;
  readonly missingProviders?: Readonly<Partial<Record<Exclude<DialProvider, "auto">, boolean>>>;
  readonly busy?: boolean;
  readonly onBack: () => void;
  readonly onChangeStop: (stop: 0 | 1 | 2 | 3 | 4) => void;
  readonly onSelectProvider: (provider: DialProvider) => void;
  readonly onToggleGoDeeper: (value: boolean) => void;
  readonly onOpenAccountSheet: () => void;
  readonly onOpenMonthlyLimit: () => void;
  readonly onUseAutoForNow: () => void;
  readonly onSignIn: () => void;
  readonly ui?: AgentsMobileUiKit;
  readonly host?: AgentsMobileHost;
}

/**
 * Pure presentation of Model Picker Option C ("One dial") with full Evening Dark & Morning Light parity.
 */
export function AgentThinkingContent({
  agentId,
  agentName,
  provider,
  stop,
  goDeeperInThreads,
  monthlyLimitLabel,
  instances,
  accountView,
  missingProviders = {},
  busy = false,
  onBack,
  onChangeStop,
  onSelectProvider,
  onToggleGoDeeper,
  onOpenAccountSheet,
  onOpenMonthlyLimit,
  onUseAutoForNow,
  onSignIn,
  ui: uiOverride,
  host: hostOverride,
}: AgentThinkingContentProps) {
  const host = useOptionalAgentsMobileHost(hostOverride);
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("AgentThinkingContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { hairlineWidth, scheme } = resolveAgentsMobileTheme(ui.theme);
  const insets = useAgentsSafeAreaInsets(ui);
  const { height } = useAgentsWindowDimensions(ui);
  const { GlassCircle, Icon, Pressable, ScrollView, Switch, Text, View } = ui;

  const isDark = scheme === "dark";
  const compact = height <= 760;

  const palette = isDark
    ? {
        bg: "#0C0B0A",
        card: "#1B1916",
        ink: "#F5F2EC",
        muted: "#B2ABA1",
        faint: "#8F887E",
        line: "rgba(255, 248, 238, 0.1)",
        well: "rgba(255, 248, 238, 0.08)",
        on: "#3A342D",
        bar: "rgba(245, 242, 236, 0.34)",
      }
    : {
        bg: "#F8F6F2",
        card: "#FFFFFF",
        ink: "#1B1712",
        muted: "#645B50",
        faint: "#7A7065",
        line: "rgba(40, 28, 12, 0.09)",
        well: "rgba(40, 28, 12, 0.07)",
        on: "#FFFFFF",
        bar: "rgba(27, 23, 18, 0.28)",
      };

  const catalog = resolveDialCatalog(provider, stop, instances);
  const stuck = accountView.stuck;
  const botSize = compact ? 92 : 128;
  const isMain = agentId === "main";
  const role = castRoleFor({ id: agentId, name: agentName, lead: isMain });

  return (
    <View testID="agent-thinking-screen" style={{ flex: 1, backgroundColor: palette.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12) + 4,
          paddingBottom: Math.max(insets.bottom, 16) + 22,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingTop: 6,
          }}
        >
          {GlassCircle ? (
            <GlassCircle icon="chevron-back" label="Back" onPress={onBack} />
          ) : (
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
              <Icon name="chevron-back" size={22} color={palette.ink} />
            </Pressable>
          )}
          <Text numberOfLines={1} style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600", letterSpacing: -0.2, color: palette.ink }}>
            {`How ${agentName} thinks`}
          </Text>
          <View style={{ width: 42 }} />
        </View>

        <View style={{ alignItems: "center", justifyContent: "center", marginTop: compact ? 6 : 20 }}>
          <LivingHairBot
            role={role}
            name={agentName}
            size={botSize}
            orbSize={botSize}
            still={Boolean(stuck)}
            testID="thinking-hero-bot"
            ui={ui}
          />
        </View>

        <View style={{ alignItems: "center", paddingHorizontal: 24, paddingTop: 10, paddingBottom: compact ? 16 : 22 }}>
          <Text
            testID="thinking-feel"
            style={{ fontSize: 30, lineHeight: 34, fontWeight: "700", letterSpacing: -1.1, textAlign: "center", color: palette.ink }}
          >
            {catalog.feel}
          </Text>
          <Text
            testID="thinking-model"
            style={{
              fontSize: 16,
              lineHeight: 21,
              marginTop: 8,
              textAlign: "center",
              color: stuck ? palette.ink : palette.muted,
              fontWeight: stuck ? "600" : "400",
            }}
          >
            {stuck ? stuck.message : catalog.subtitle}
          </Text>

          {stuck ? (
            <Pressable
              testID="thinking-stuck-cta"
              disabled={busy}
              onPress={stuck.kind === "all_out" ? onUseAutoForNow : onSignIn}
              accessibilityRole="button"
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 22,
                marginTop: 12,
                borderRadius: 999,
                backgroundColor: SUN,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text style={{ color: SUN_INK, fontSize: 15.5, lineHeight: 20, fontWeight: "600" }}>{stuck.ctaLabel}</Text>
            </Pressable>
          ) : null}
        </View>

        <View
          style={{
            marginHorizontal: 16,
            borderRadius: 24,
            borderWidth: 1,
            overflow: "hidden",
            paddingHorizontal: 18,
            paddingTop: 20,
            paddingBottom: 18,
            backgroundColor: palette.card,
            borderColor: palette.line,
          }}
        >
          <QuickToDeepDial value={stop} disabled={busy} isDark={isDark} onChange={onChangeStop} ui={ui} host={hostOverride} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 10, marginBottom: 20, paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: "500", color: palette.muted }}>Quick, costs less</Text>
            <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: "500", color: palette.muted }}>Deep, costs more</Text>
          </View>

          <View style={{ flexDirection: "row", gap: 3, padding: 3, borderRadius: 16, backgroundColor: palette.well }}>
            {DIAL_PROVIDERS.map((entry) => {
              const selected = entry === provider;
              const isMissing = entry !== "auto" && missingProviders[entry] === true;
              const label = DIAL_PROVIDER_LABEL[entry];
              return (
                <Pressable
                  key={entry}
                  testID={`provider-tab-${entry}`}
                  disabled={busy}
                  onPress={() => onSelectProvider(entry)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={isMissing ? `Add ${label}` : label}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: 62,
                    borderRadius: 13,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5,
                    backgroundColor: selected ? palette.on : "transparent",
                    shadowColor: selected ? "#000000" : undefined,
                    shadowOffset: selected ? { width: 0, height: 1 } : undefined,
                    shadowOpacity: selected ? 0.16 : undefined,
                    shadowRadius: selected ? 4 : undefined,
                    elevation: selected ? 2 : undefined,
                    opacity: pressed ? 0.78 : 1,
                  })}
                >
                  <View style={{ position: "relative", width: 20, height: 20, alignItems: "center", justifyContent: "center" }}>
                    <ProviderIcon provider={entry} color={selected ? palette.ink : palette.muted} ui={ui} />
                    {isMissing ? <PlusBadge ui={ui} /> : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 13.5, lineHeight: 17, fontWeight: "600", color: selected ? palette.ink : palette.muted }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={{
            marginHorizontal: 16,
            borderRadius: 24,
            borderWidth: 1,
            overflow: "hidden",
            marginTop: 14,
            backgroundColor: palette.card,
            borderColor: palette.line,
          }}
        >
          {accountView.showAccountRow ? (
            <Pressable
              testID="thinking-account-row"
              disabled={busy}
              onPress={onOpenAccountSheet}
              accessibilityRole="button"
              style={({ pressed }) => ({
                minHeight: 58,
                paddingHorizontal: 18,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <View style={{ flex: 1, minWidth: 0, paddingVertical: 10 }}>
                <Text style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "500", color: palette.ink }}>{accountView.rowLabel}</Text>
                {accountView.rowSubtitle ? (
                  <Text testID="thinking-account-subtitle" style={{ fontSize: 13.5, lineHeight: 18, marginTop: 2, color: palette.muted }}>
                    {accountView.rowSubtitle}
                  </Text>
                ) : null}
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Text testID="thinking-account-value" style={{ fontSize: 15.5, lineHeight: 20, color: palette.muted }}>
                  {accountView.rowValue}
                </Text>
                <ChevronRight color={palette.faint} ui={ui} />
              </View>
            </Pressable>
          ) : null}

          <View
            style={{
              minHeight: 58,
              paddingHorizontal: 18,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: accountView.showAccountRow ? hairlineWidth : 0,
              borderTopColor: palette.line,
            }}
          >
            <Text style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "500", color: palette.ink, flex: 1 }}>Go deeper in threads</Text>
            <Switch
              testID="thinking-deeper-switch"
              value={goDeeperInThreads}
              disabled={busy}
              onValueChange={onToggleGoDeeper}
              trackColor={{ false: palette.bar, true: "#4FB581" }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Go deeper in threads"
            />
          </View>

          <Pressable
            testID="thinking-monthly-limit-row"
            disabled={busy}
            onPress={onOpenMonthlyLimit}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: 58,
              paddingHorizontal: 18,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              borderTopWidth: hairlineWidth,
              borderTopColor: palette.line,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <Text style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "500", color: palette.ink, flex: 1 }}>Monthly limit</Text>
            <Text style={{ fontSize: 15.5, lineHeight: 20, color: palette.muted }}>{monthlyLimitLabel}</Text>
          </Pressable>
        </View>

        <Text style={{ textAlign: "center", fontSize: 13, lineHeight: 18, marginTop: 14, color: palette.faint }}>
          Applies from the next message.
        </Text>
      </ScrollView>
    </View>
  );
}

export interface AgentThinkingScreenProps {
  readonly id: string;
  readonly name?: string;
  readonly room?: number;
  readonly initialInfo?: AgentInfoResponse | null;
  readonly initialBrain?: AgentBrainView | null;
  readonly host?: AgentsMobileHost;
}

/** Connected Model Picker Option C screen backed by `AgentsMobileHost`. */
export function AgentThinkingScreen({
  id,
  name: routeName,
  initialInfo = null,
  initialBrain,
  host: hostOverride,
}: AgentThinkingScreenProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const { colors, scheme, spacing } = resolveAgentsMobileTheme(ui.theme);
  const { ActivityIndicator, Button, ErrorState, Loading, Text, View } = ui;
  const isDark = scheme === "dark";

  const [info, setInfo] = useState<AgentInfoResponse | null>(initialInfo);
  const [brain, setBrain] = useState<AgentBrainView | null>(initialBrain ?? null);
  const [instances, setInstances] = useState<readonly ProviderInstance[]>(host.providers ?? []);
  const [localComputes, setLocalComputes] = useState<Map<number, SpaceComputeView | null | undefined>>(
    () => new Map(host.spaceComputes ?? []),
  );
  const [loading, setLoading] = useState(initialInfo === null && initialBrain === undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetMode, setSheetMode] = useState<"accounts" | "add" | null>(null);
  const [addProvider, setAddProvider] = useState<Exclude<DialProvider, "auto">>("claude");
  const [limitOpen, setLimitOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => host.now?.() ?? Date.now());

  useEffect(() => {
    const idTimer = setInterval(() => setNowMs(host.now?.() ?? Date.now()), 30_000);
    return () => clearInterval(idTimer);
  }, [host]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextInfo, nextBrain, nextProviders] = await Promise.all([
        host.fetchAgentInfo ? host.fetchAgentInfo(id) : host.client ? host.client.getInfo(id) : Promise.resolve(initialInfo),
        host.fetchAgentBrain
          ? host.fetchAgentBrain(id)
          : host.client
            ? host.client.getBrainOrNull(id)
            : Promise.resolve(initialBrain ?? null),
        host.fetchProviders ? host.fetchProviders() : Promise.resolve(host.providers ?? []),
      ]);
      if (nextInfo) setInfo(nextInfo);
      setBrain(nextBrain);
      setInstances(nextProviders);

      if (host.fetchSpaceCompute && nextInfo) {
        const sids = Array.from(new Set([nextInfo.homeSpaceId, ...(nextInfo.groupsInCommon ?? []).map((g) => g.spaceId)]));
        const fetched = await Promise.all(sids.map(async (sid) => [sid, await host.fetchSpaceCompute!(sid).catch(() => null)] as const));
        setLocalComputes((prev) => {
          const next = new Map(prev);
          for (const [sid, val] of fetched) next.set(sid, val);
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load model options.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData().catch(() => undefined);
  }, [id]);

  const spaces = useMemo<SpaceDescriptor[]>(() => {
    const out: SpaceDescriptor[] = [];
    const seen = new Set<number>();
    const push = (spaceId: number, spaceName: string) => {
      if (!seen.has(spaceId) && spaceId > 0) {
        seen.add(spaceId);
        out.push({ id: spaceId, name: spaceName });
      }
    };
    if (info) {
      push(info.homeSpaceId, info.homeSpaceName);
      for (const group of info.groupsInCommon ?? []) {
        push(group.spaceId, group.spaceName);
      }
    } else {
      for (const sp of host.spaces ?? []) {
        if (sp.id === 1) push(sp.id, sp.name);
      }
    }
    if (out.length === 0) push(1, "Personal");
    return out;
  }, [host.spaces, info]);

  const spaceIds = useMemo(() => spaces.map((s) => s.id), [spaces]);
  const spaceComputes = useMemo(() => {
    const merged = new Map<number, SpaceComputeView | null | undefined>(host.spaceComputes ?? []);
    for (const [sid, val] of localComputes.entries()) merged.set(sid, val);
    return merged;
  }, [host.spaceComputes, localComputes]);

  if (loading && !info && !brain) {
    return Loading ? (
      <Loading label="Loading model options" />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  if (error && !info && !brain) {
    return ErrorState ? (
      <ErrorState
        message={error}
        onRetry={() => {
          loadData().catch(() => undefined);
        }}
      />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }}>
        <Text tone="danger">{error}</Text>
        <Button
          label="Retry"
          onPress={() => {
            loadData().catch(() => undefined);
          }}
        />
      </View>
    );
  }

  const connections: readonly ConnectionView[] | null = host.connections ?? null;
  const agentName = info?.name ?? routeName ?? "Assistant";
  const homeSpaceId = info?.homeSpaceId ?? 1;
  const derived = deriveDialStateFromBrain(brain);

  const missingProviders: Partial<Record<Exclude<DialProvider, "auto">, boolean>> = {
    gemini: !providerHasAccountInSpace("gemini", homeSpaceId, instances, spaceComputes.get(homeSpaceId), connections, nowMs),
    claude: !providerHasAccountInSpace("claude", homeSpaceId, instances, spaceComputes.get(homeSpaceId), connections, nowMs),
    codex: !providerHasAccountInSpace("codex", homeSpaceId, instances, spaceComputes.get(homeSpaceId), connections, nowMs),
  };

  const accountView = buildSpaceAccountView({
    provider: derived.provider,
    spaces,
    brain,
    instances,
    spaceComputes,
    connections,
    nowMs,
  });

  const sheetAccountView =
    sheetMode === "add"
      ? buildSpaceAccountView({
          provider: addProvider,
          spaces,
          brain,
          instances,
          spaceComputes,
          connections,
          nowMs,
        })
      : accountView;

  const saveDial = (
    nextProvider: DialProvider,
    nextStop: number,
    nextDeeper: boolean,
    nextPrefs?: AgentBrainView["preferredAccounts"],
    spaceComputesOverride?: ReadonlyMap<number, SpaceComputeView | null | undefined>,
  ) => {
    const write = buildDialBrainWrite({
      current: brain,
      provider: nextProvider,
      stop: nextStop,
      goDeeperInThreads: nextDeeper,
      homeSpaceId,
      instances,
      preferredAccounts: nextPrefs,
      spaceIds,
      spaceComputes: spaceComputesOverride ?? spaceComputes,
      connections,
      nowMs,
    });
    if (!write) {
      if (nextProvider !== "auto") {
        setAddProvider(nextProvider);
        setSheetMode("add");
      }
      return;
    }
    if (!host.client) return;
    setBusy(true);
    host.client
      .setBrain(id, write)
      .then((updated) => setBrain(updated))
      .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't save model", err instanceof Error ? err.message : "Try again."))
      .finally(() => setBusy(false));
  };

  const monthlyLimitLabel = info?.monthlyLimit.limitCents != null ? formatUsdFromCents(info.monthlyLimit.limitCents) : "No limit";

  const limitAgent: Agent | null = info
    ? {
        id: info.id,
        name: info.name,
        enabled: info.active,
        principal: info.principal,
        homeSpace: info.homeSpaceId,
        budgetLimitCents: info.monthlyLimit.limitCents ?? null,
        budgetSpentCents: info.monthlyLimit.spentCents,
        budget: {
          brake: info.monthlyLimit.brake,
          limitCents: info.monthlyLimit.limitCents ?? null,
          ownSpentCents: info.monthlyLimit.spentCents,
          subtreeSpentCents: info.monthlyLimit.spentCents,
          utilizationPct: info.monthlyLimit.utilizationPct ?? null,
        },
      }
    : null;

  const handleSignIn = () => {
    const firstSignedOut = accountView.spaces.flatMap((s) => s.accounts).find((a) => a.signedOut);
    if (firstSignedOut) {
      if (host.navigation.openProviderDetail) {
        host.navigation.openProviderDetail({
          device: firstSignedOut.device,
          id: firstSignedOut.instanceId,
          label: firstSignedOut.name,
        });
      } else {
        host.navigation.navigate("ProviderDetail", {
          device: firstSignedOut.device,
          id: firstSignedOut.instanceId,
          label: firstSignedOut.name,
        });
      }
      return;
    }
    if (host.navigation.openProviders) {
      host.navigation.openProviders();
    } else {
      host.navigation.navigate("Providers");
    }
  };

  const handleSignInAccount = (account: DialAccountInfo) => {
    setSheetMode(null);
    if (host.navigation.openProviderDetail) {
      host.navigation.openProviderDetail({
        device: account.device,
        id: account.instanceId,
        label: account.name,
      });
    } else {
      host.navigation.navigate("ProviderDetail", {
        device: account.device,
        id: account.instanceId,
        label: account.name,
      });
    }
  };

  const handleShareAccount = (spaceId: number, option: ShareableAccountOption) => {
    if (!host.shareProviderToSpace) return;
    const currentCompute = spaceComputes.get(spaceId);
    setBusy(true);
    host
      .shareProviderToSpace({
        device: option.device,
        instanceId: option.instanceId,
        targetSpaceId: spaceId,
        currentSpaces: option.sourceSpaces,
        spaceCompute: currentCompute,
      })
      .then((updatedCompute) => {
        setSheetMode(null);
        const nextComputes = new Map(spaceComputes);
        if (updatedCompute) {
          nextComputes.set(spaceId, updatedCompute);
        } else {
          const added = { device: option.device, instanceId: option.instanceId };
          const prevGrants = currentCompute?.grants ?? [];
          const prevEffective = currentCompute?.effectiveGrants ?? [];
          const hasGrant = prevGrants.some((g) => g.device === added.device && g.instanceId === added.instanceId);
          const hasEffective = prevEffective.some((g) => g.device === added.device && g.instanceId === added.instanceId);
          nextComputes.set(spaceId, {
            spaceId,
            explicitGrants: currentCompute?.explicitGrants ?? false,
            grants: hasGrant ? prevGrants : [...prevGrants, added],
            effectiveGrants: hasEffective ? prevEffective : [...prevEffective, added],
            workerPolicies: currentCompute?.workerPolicies ?? {},
            ...(currentCompute?.defaultChatPolicyId ? { defaultChatPolicyId: currentCompute.defaultChatPolicyId } : {}),
          });
        }
        setLocalComputes(nextComputes);
        saveDial(addProvider, derived.stop, derived.goDeeperInThreads, undefined, nextComputes);
      })
      .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't share account", err instanceof Error ? err.message : "Try again."))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <AgentThinkingContent
        agentId={id}
        agentName={agentName}
        provider={derived.provider}
        stop={derived.stop}
        goDeeperInThreads={derived.goDeeperInThreads}
        monthlyLimitLabel={monthlyLimitLabel}
        instances={instances}
        accountView={accountView}
        missingProviders={missingProviders}
        busy={busy}
        ui={ui}
        host={host}
        onBack={() => host.navigation.goBack()}
        onChangeStop={(nextStop) => saveDial(derived.provider, nextStop, derived.goDeeperInThreads)}
        onSelectProvider={(entry) => {
          if (entry !== "auto" && missingProviders[entry]) {
            setAddProvider(entry);
            setSheetMode("add");
            return;
          }
          saveDial(entry, derived.stop, derived.goDeeperInThreads);
        }}
        onToggleGoDeeper={(nextDeeper) => saveDial(derived.provider, derived.stop, nextDeeper)}
        onOpenAccountSheet={() => setSheetMode("accounts")}
        onOpenMonthlyLimit={() => setLimitOpen(true)}
        onUseAutoForNow={() => saveDial("auto", derived.stop, derived.goDeeperInThreads)}
        onSignIn={handleSignIn}
      />

      <ProviderAccountSheet
        visible={sheetMode !== null}
        mode={sheetMode ?? "accounts"}
        agentName={agentName}
        accountView={sheetAccountView}
        isDark={isDark}
        busy={busy}
        ui={ui}
        onClose={() => setSheetMode(null)}
        onPickAccount={(spaceId, selected) => {
          if (derived.provider === "auto") return;
          const nextPrefs = upsertPreferredAccount(brain?.preferredAccounts, spaceId, derived.provider, selected);
          saveDial(derived.provider, derived.stop, derived.goDeeperInThreads, nextPrefs);
          if (!accountView.multiSpace) setSheetMode(null);
        }}
        onSignInAccount={handleSignInAccount}
        onAddNewAccount={() => {
          setSheetMode(null);
          if (host.navigation.openAddProvider) {
            host.navigation.openAddProvider();
          } else {
            host.navigation.navigate("AddProvider");
          }
        }}
        onShareAccount={handleShareAccount}
      />

      {limitAgent ? (
        <MonthlyLimitSheet
          visible={limitOpen}
          agent={limitAgent}
          busy={busy}
          ui={ui}
          onSaveLimit={(monthlyLimitCents) => {
            if (!host.client) return;
            setBusy(true);
            host.client
              .updateInfo(id, { monthlyLimitCents })
              .then((updated) => {
                setInfo(updated);
                setLimitOpen(false);
              })
              .catch((err: unknown) => triggerAgentsAlert(host, "Couldn't update limit", err instanceof Error ? err.message : "Try again."))
              .finally(() => setBusy(false));
          }}
          onClose={() => setLimitOpen(false)}
        />
      ) : null}
    </>
  );
}
