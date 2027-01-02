import { Fragment, useEffect, useMemo, useState } from "react";
import type { Agent, RoomRow, SpaceView } from "@opensecond/api-types";
import { NewTeammateSheet } from "./NewTeammateSheet.js";
import {
  PERSONAL_SPACE_ID,
  avatarTileBg,
  calmStatus,
  chiefOfStaffOf,
  groupTeammatesBySpace,
  humanRoleSummary,
  newTeammateContext,
  newTeammatePrompt,
  spaceNameOf,
  userSpaces,
  type ChiefOfStaff,
  type SpaceTeammateGroup,
} from "./spaceTeammates.js";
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

export interface SpaceTeammatesContentProps {
  readonly groups: readonly SpaceTeammateGroup[];
  readonly spaces: readonly SpaceView[];
  readonly selectedSpaceId: number | null;
  readonly chief: ChiefOfStaff;
  readonly onSelectSpace: (spaceId: number | null) => void;
  readonly onOpenTeammate: (agent: Agent) => void;
  readonly onOpenChat: (room: number) => void;
  readonly onMessageAgent?: (agent: Agent) => void;
  readonly onNewTeammate?: () => void;
  readonly ui?: AgentsMobileUiKit;
}

/**
 * Pure Space-native teammates body: warm editorial heading, Space section headers with icons & counts,
 * rounded-square tinted avatar tiles, inline `Main assistant`/`Paused` badges, amber waiting line, and `Chat` pills.
 */
export function SpaceTeammatesContent({
  groups,
  spaces,
  selectedSpaceId,
  chief,
  onSelectSpace,
  onOpenTeammate,
  onOpenChat,
  onMessageAgent,
  ui: uiOverride,
}: SpaceTeammatesContentProps) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("SpaceTeammatesContent requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, hairlineWidth, scheme, warm } = resolveAgentsMobileTheme(ui.theme);
  const { EditorialHeading, EmptyState, Icon, Pressable, ScrollView, Text, View } = ui;

  const visibleSpaces = userSpaces(spaces);
  const showFilterPills = visibleSpaces.length > 2 || selectedSpaceId !== null;
  const waitingColor = scheme === "dark" ? warm.waitingInk : "#9A5B00";
  const cardBg = scheme === "dark" ? colors.surfaceL1 : colors.surface;
  const badgeBg = scheme === "dark" ? colors.surfaceL3 : colors.controlFill;
  const chatBg = scheme === "dark" ? colors.surfaceL2 : colors.surface;

  return (
    <View style={{ gap: 20, paddingTop: 6 }}>
      <View style={{ gap: 4, paddingHorizontal: 2 }}>
        {EditorialHeading ? (
          <EditorialHeading lead="Your" serif="teammates" size={30} testID="teammates-heading" />
        ) : (
          <Text testID="teammates-heading" variant="largeTitle" weight="700" style={{ fontSize: 30, lineHeight: 36, color: colors.text }}>
            Your teammates
          </Text>
        )}
        <Text style={{ fontSize: 14.5, lineHeight: 20, color: colors.textSecondary }}>
          {`Grouped by Space. Ask ${chief.name} to tune anyone.`}
        </Text>
      </View>

      {showFilterPills ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          accessibilityRole="tablist"
        >
          {[{ id: null as number | null, name: "All Spaces" }, ...visibleSpaces.map((s) => ({ id: s.id, name: s.name }))].map((chip) => {
            const active = chip.id === selectedSpaceId;
            return (
              <Pressable
                key={chip.id ?? "all"}
                testID={chip.id === null ? "space-pill-all" : `space-pill-${chip.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectSpace(chip.id)}
                style={{
                  minHeight: 34,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  borderWidth: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? colors.brand : colors.surface,
                  borderColor: active ? colors.brand : warm.glassEdge,
                }}
              >
                <Text
                  style={{
                    fontSize: 13.5,
                    lineHeight: 18,
                    fontWeight: "600",
                    letterSpacing: -0.15,
                    color: active ? colors.onBrand : colors.textSecondary,
                  }}
                >
                  {chip.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {groups.map((group) => (
        <View key={group.spaceId} testID={`space-group-${group.spaceId}`} style={{ gap: 9 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 6 }} accessibilityRole="header">
            <Icon name={group.personal ? "home" : "briefcase"} weight="regular" size={14} color={colors.textSecondary} />
            <Text style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600", letterSpacing: -0.1, color: colors.textSecondary }}>
              {group.spaceName}
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: "500", color: colors.textTertiary }}>{group.teammates.length}</Text>
          </View>

          {group.teammates.length === 0 ? (
            <View
              style={{
                borderRadius: 22,
                borderWidth: 1,
                paddingVertical: 12,
                backgroundColor: cardBg,
                borderColor: warm.glassEdge,
              }}
            >
              <EmptyState
                icon="people-outline"
                title={`No teammates in ${group.spaceName} yet`}
                message={`Tell ${chief.name} who you need and they will set one up here.`}
              />
            </View>
          ) : (
            <View
              style={{
                borderRadius: 22,
                borderWidth: 1,
                overflow: "hidden",
                backgroundColor: cardBg,
                borderColor: warm.glassEdge,
              }}
            >
              {group.teammates.map((agent, index) => {
                const isMain = agent.id === "main";
                const status = calmStatus(agent);
                const roleLine = humanRoleSummary(agent, group.spaceName);
                const avatarRole = castRoleFor({ id: agent.id, name: agent.name, lead: isMain });
                const badgeLabel = isMain ? "Main assistant" : !agent.enabled ? "Paused" : null;
                return (
                  <Fragment key={agent.id}>
                    {index > 0 ? <View style={{ height: hairlineWidth, marginHorizontal: 16, backgroundColor: warm.glassEdge }} /> : null}
                    <Pressable
                      testID={`teammate-row-${agent.id}`}
                      onPress={() => onOpenTeammate(agent)}
                      accessibilityRole="button"
                      accessibilityLabel={`${agent.name}. ${roleLine}${status ? `. ${status.label}` : ""}`}
                      style={({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 13,
                        paddingHorizontal: 14,
                        paddingVertical: 14,
                        minHeight: 78,
                        backgroundColor: pressed ? colors.surfaceL3 : "transparent",
                      })}
                    >
                      <View
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 14,
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          backgroundColor: avatarTileBg(avatarRole, scheme),
                          opacity: agent.enabled ? 1 : 0.72,
                        }}
                      >
                        <TeammateAvatar
                          role={avatarRole}
                          name={agent.name}
                          lead={isMain}
                          state={!agent.enabled ? "sleep" : "idle"}
                          size={38}
                          ui={ui}
                        />
                      </View>

                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              fontSize: 16,
                              lineHeight: 21,
                              fontWeight: "600",
                              letterSpacing: -0.3,
                              flexShrink: 1,
                              color: agent.enabled ? colors.text : colors.textSecondary,
                            }}
                          >
                            {agent.name}
                          </Text>
                          {badgeLabel ? (
                            <View
                              style={{
                                borderRadius: 999,
                                paddingHorizontal: 9,
                                paddingVertical: 2.5,
                                flexShrink: 0,
                                backgroundColor: badgeBg,
                              }}
                            >
                              <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: "500", color: colors.textSecondary }}>
                                {badgeLabel}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: 13.5, lineHeight: 18, color: colors.textSecondary }}>
                          {roleLine}
                        </Text>
                        {status?.tone === "needs" ? (
                          <View
                            testID={`teammate-status-${agent.id}`}
                            style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}
                          >
                            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: warm.sun }} />
                            <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: waitingColor }}>
                              {status.label}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Pressable
                        testID={`teammate-chat-${agent.id}`}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          if (onMessageAgent) {
                            onMessageAgent(agent);
                            return;
                          }
                          const dmId = agent.dmRoomId ?? agent.room;
                          if (dmId != null) onOpenChat(dmId);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Chat with ${agent.name}`}
                        style={({ pressed }) => ({
                          minHeight: 34,
                          paddingHorizontal: 16,
                          borderRadius: 999,
                          borderWidth: 1,
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          backgroundColor: pressed ? colors.surfaceL3 : chatBg,
                          borderColor: warm.glassEdge,
                        })}
                      >
                        <Text
                          style={{
                            fontSize: 14,
                            lineHeight: 18,
                            fontWeight: "600",
                            color: agent.enabled ? colors.text : colors.textSecondary,
                          }}
                        >
                          Chat
                        </Text>
                      </Pressable>
                    </Pressable>
                  </Fragment>
                );
              })}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

/** Floating bottom bar: 1-tap straight to Chief of Staff chat to add a teammate. */
export function FloatingNewTeammateBar({
  chief,
  spaceName,
  onPress,
  ui: uiOverride,
}: {
  readonly chief: ChiefOfStaff;
  readonly spaceName: string;
  readonly onPress: () => void;
  readonly ui?: AgentsMobileUiKit;
}) {
  const host = useOptionalAgentsMobileHost();
  const ui = uiOverride ?? host?.ui;
  if (!ui) {
    throw new Error("FloatingNewTeammateBar requires an AgentsMobileHostProvider or explicit `ui` prop.");
  }
  const { colors, warm } = resolveAgentsMobileTheme(ui.theme);
  const insets = useAgentsSafeAreaInsets(ui);
  const { GlassPill, Icon, Pressable, Text, View } = ui;
  const bottom = Math.max(insets.bottom, 12) + 6;

  const button = (
    <Pressable
      testID="space-teammates-new"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`New teammate. Tell ${chief.name} who you need in ${spaceName}`}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingLeft: 10,
        paddingRight: 16,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.brand,
        }}
      >
        <Icon name="add-outline" size={22} color={colors.onBrand} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }}>
          New teammate
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, color: colors.textSecondary }}>
          {`Tell ${chief.name} who you need`}
        </Text>
      </View>
      <TeammateAvatar role="lead" name={chief.name} size={28} ui={ui} />
      <Icon name="chevron-forward" size={16} color={colors.textTertiary} />
    </Pressable>
  );

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, zIndex: 25, bottom }}>
      {GlassPill ? (
        <GlassPill interactive style={{ height: 64 }}>
          {button}
        </GlassPill>
      ) : (
        <View
          style={{
            height: 64,
            borderRadius: 32,
            borderWidth: 1,
            borderColor: warm.glassEdge,
            backgroundColor: colors.surface,
            overflow: "hidden",
          }}
        >
          {button}
        </View>
      )}
    </View>
  );
}

export interface SpaceTeammatesViewProps {
  readonly host?: AgentsMobileHost;
}

/** Connected Space-native Teammates screen backed by `AgentsMobileHost`. */
export function SpaceTeammatesView({ host: hostOverride }: SpaceTeammatesViewProps) {
  const host = useAgentsMobileHost(hostOverride);
  const { ui } = host;
  const { colors, spacing } = resolveAgentsMobileTheme(ui.theme);
  const insets = useAgentsSafeAreaInsets(ui);
  const { ActivityIndicator, Button, ErrorState, FloatingPage, GlassCircle, Icon, Loading, Pressable, ScrollView, Text, View, WarmGlow } =
    ui;

  const [fetchedAgents, setFetchedAgents] = useState<readonly Agent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  const loadAgents = async () => {
    if (!host.fetchAgents && !host.client) return;
    setLoading(true);
    setError(null);
    try {
      const list = host.fetchAgents ? await host.fetchAgents() : await host.client!.list();
      setFetchedAgents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load teammates.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (host.agents !== undefined) return;
    loadAgents().catch(() => undefined);
  }, [host.agents]);

  const pull = ui.usePullRefresh
    ? ui.usePullRefresh(async () => {
        await Promise.all([host.refreshState?.(), loadAgents()]);
      })
    : {
        refreshing: loading,
        onRefresh: () => {
          Promise.all([host.refreshState?.(), loadAgents()]).catch(() => undefined);
        },
      };

  const roomList: readonly RoomRow[] = useMemo(() => host.rooms ?? host.state?.rooms ?? [], [host.rooms, host.state?.rooms]);
  const spaceList: readonly SpaceView[] = useMemo(() => host.spaces ?? [], [host.spaces]);
  const agentList: readonly Agent[] = useMemo(() => host.agents ?? fetchedAgents ?? [], [fetchedAgents, host.agents]);
  const chief = useMemo(() => chiefOfStaffOf(host.state, agentList), [agentList, host.state]);
  const groups = useMemo(
    () => groupTeammatesBySpace(agentList, spaceList, roomList, selectedSpaceId),
    [agentList, roomList, selectedSpaceId, spaceList],
  );
  const activeSpaceId = selectedSpaceId ?? PERSONAL_SPACE_ID;
  const activeSpaceName = useMemo(() => spaceNameOf(activeSpaceId, userSpaces(spaceList)), [activeSpaceId, spaceList]);

  const askChiefNew = (prompt: string, spaceName: string) => {
    host.navigation.openRoom(chief.room, {
      draft: prompt,
      teammateContext: newTeammateContext(spaceName),
    });
  };

  const handleMessageAgent = (agent: Agent) => {
    const dmId = agent.dmRoomId ?? agent.room;
    if (dmId != null) {
      host.navigation.openRoom(dmId);
      return;
    }
    if (!host.client) return;
    host.client
      .openDm(agent.id)
      .then((res) => {
        if (res.dmRoomId != null) host.navigation.openRoom(res.dmRoomId);
      })
      .catch((err: unknown) => {
        triggerAgentsAlert(host, "Couldn't open chat", err instanceof Error ? err.message : "Try again.");
      });
  };

  if (loading && agentList.length === 0) {
    return Loading ? (
      <Loading label="Loading teammates" />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  if (error && agentList.length === 0) {
    return ErrorState ? (
      <ErrorState
        message={error}
        onRetry={() => {
          loadAgents().catch(() => undefined);
        }}
      />
    ) : (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }}>
        <Text tone="danger">{error}</Text>
        <Button
          label="Retry"
          onPress={() => {
            loadAgents().catch(() => undefined);
          }}
        />
      </View>
    );
  }

  const content = (
    <>
      {WarmGlow ? (
        <View style={{ position: "absolute", top: -120, left: -16, right: -16, height: 300 }} pointerEvents="none">
          <WarmGlow height={300} />
        </View>
      ) : null}
      <SpaceTeammatesContent
        groups={groups}
        spaces={spaceList}
        selectedSpaceId={selectedSpaceId}
        chief={chief}
        ui={ui}
        onSelectSpace={setSelectedSpaceId}
        onOpenTeammate={(agent) => host.navigation.openAgentDetail({ id: agent.id, name: agent.name })}
        onOpenChat={(room) => host.navigation.openRoom(room)}
        onMessageAgent={handleMessageAgent}
        onNewTeammate={() => setAdding(true)}
      />
    </>
  );

  const floatingBar = (
    <FloatingNewTeammateBar
      chief={chief}
      spaceName={activeSpaceName}
      ui={ui}
      onPress={() => askChiefNew(newTeammatePrompt(activeSpaceName), activeSpaceName)}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {FloatingPage ? (
        <FloatingPage
          testID="space-teammates"
          title="Teammates"
          onBack={() => host.navigation.goBack()}
          right={
            GlassCircle ? (
              <GlassCircle testID="space-teammates-add" icon="add-outline" label="New teammate" onPress={() => setAdding(true)} />
            ) : (
              <Pressable
                testID="space-teammates-add"
                onPress={() => setAdding(true)}
                accessibilityRole="button"
                accessibilityLabel="New teammate"
              >
                <Icon name="add-outline" size={22} color={colors.text} />
              </Pressable>
            )
          }
          footSpace={86}
          overlay={floatingBar}
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
        >
          {content}
        </FloatingPage>
      ) : (
        <View testID="space-teammates" style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: Math.max(insets.top, 12) + 4,
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.sm,
            }}
          >
            <Pressable onPress={() => host.navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back">
              <Icon name="chevron-back" size={22} color={colors.text} />
            </Pressable>
            <Text weight="600">Teammates</Text>
            <Pressable
              testID="space-teammates-add"
              onPress={() => setAdding(true)}
              accessibilityRole="button"
              accessibilityLabel="New teammate"
            >
              <Icon name="add-outline" size={22} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 100 }}
          >
            {content}
          </ScrollView>
          {floatingBar}
        </View>
      )}

      <NewTeammateSheet
        visible={adding}
        chief={chief}
        spaces={spaceList}
        defaultSpaceId={activeSpaceId}
        host={host}
        onClose={() => setAdding(false)}
        onAskChief={askChiefNew}
        onCreated={(created) => host.navigation.openAgentDetail({ id: created.id, name: created.name })}
        onImport={() => host.navigation.openImportTeammate()}
      />
    </View>
  );
}
