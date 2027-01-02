import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Fragment, useEffect, useMemo, useState } from "react";
import { NewTeammateSheet } from "./NewTeammateSheet.js";
import { PERSONAL_SPACE_ID, avatarTileBg, calmStatus, chiefOfStaffOf, groupTeammatesBySpace, humanRoleSummary, newTeammateContext, newTeammatePrompt, spaceNameOf, userSpaces, } from "./spaceTeammates.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, triggerAgentsAlert, useAgentsMobileHost, useAgentsSafeAreaInsets, useOptionalAgentsMobileHost, } from "./types.js";
/**
 * Pure Space-native teammates body: warm editorial heading, Space section headers with icons & counts,
 * rounded-square tinted avatar tiles, inline `Main assistant`/`Paused` badges, amber waiting line, and `Chat` pills.
 */
export function SpaceTeammatesContent({ groups, spaces, selectedSpaceId, chief, onSelectSpace, onOpenTeammate, onOpenChat, onMessageAgent, ui: uiOverride, }) {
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
    return (_jsxs(View, { style: { gap: 20, paddingTop: 6 }, children: [_jsxs(View, { style: { gap: 4, paddingHorizontal: 2 }, children: [EditorialHeading ? (_jsx(EditorialHeading, { lead: "Your", serif: "teammates", size: 30, testID: "teammates-heading" })) : (_jsx(Text, { testID: "teammates-heading", variant: "largeTitle", weight: "700", style: { fontSize: 30, lineHeight: 36, color: colors.text }, children: "Your teammates" })), _jsx(Text, { style: { fontSize: 14.5, lineHeight: 20, color: colors.textSecondary }, children: `Grouped by Space. Ask ${chief.name} to tune anyone.` })] }), showFilterPills ? (_jsx(ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { gap: 8, paddingVertical: 2 }, accessibilityRole: "tablist", children: [{ id: null, name: "All Spaces" }, ...visibleSpaces.map((s) => ({ id: s.id, name: s.name }))].map((chip) => {
                    const active = chip.id === selectedSpaceId;
                    return (_jsx(Pressable, { testID: chip.id === null ? "space-pill-all" : `space-pill-${chip.id}`, accessibilityRole: "tab", accessibilityState: { selected: active }, onPress: () => onSelectSpace(chip.id), style: {
                            minHeight: 34,
                            paddingHorizontal: 14,
                            borderRadius: 999,
                            borderWidth: 1,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: active ? colors.brand : colors.surface,
                            borderColor: active ? colors.brand : warm.glassEdge,
                        }, children: _jsx(Text, { style: {
                                fontSize: 13.5,
                                lineHeight: 18,
                                fontWeight: "600",
                                letterSpacing: -0.15,
                                color: active ? colors.onBrand : colors.textSecondary,
                            }, children: chip.name }) }, chip.id ?? "all"));
                }) })) : null, groups.map((group) => (_jsxs(View, { testID: `space-group-${group.spaceId}`, style: { gap: 9 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 6 }, accessibilityRole: "header", children: [_jsx(Icon, { name: group.personal ? "home" : "briefcase", weight: "regular", size: 14, color: colors.textSecondary }), _jsx(Text, { style: { fontSize: 13.5, lineHeight: 18, fontWeight: "600", letterSpacing: -0.1, color: colors.textSecondary }, children: group.spaceName }), _jsx(Text, { style: { fontSize: 13, lineHeight: 18, fontWeight: "500", color: colors.textTertiary }, children: group.teammates.length })] }), group.teammates.length === 0 ? (_jsx(View, { style: {
                            borderRadius: 22,
                            borderWidth: 1,
                            paddingVertical: 12,
                            backgroundColor: cardBg,
                            borderColor: warm.glassEdge,
                        }, children: _jsx(EmptyState, { icon: "people-outline", title: `No teammates in ${group.spaceName} yet`, message: `Tell ${chief.name} who you need and they will set one up here.` }) })) : (_jsx(View, { style: {
                            borderRadius: 22,
                            borderWidth: 1,
                            overflow: "hidden",
                            backgroundColor: cardBg,
                            borderColor: warm.glassEdge,
                        }, children: group.teammates.map((agent, index) => {
                            const isMain = agent.id === "main";
                            const status = calmStatus(agent);
                            const roleLine = humanRoleSummary(agent, group.spaceName);
                            const avatarRole = castRoleFor({ id: agent.id, name: agent.name, lead: isMain });
                            const badgeLabel = isMain ? "Main assistant" : !agent.enabled ? "Paused" : null;
                            return (_jsxs(Fragment, { children: [index > 0 ? _jsx(View, { style: { height: hairlineWidth, marginHorizontal: 16, backgroundColor: warm.glassEdge } }) : null, _jsxs(Pressable, { testID: `teammate-row-${agent.id}`, onPress: () => onOpenTeammate(agent), accessibilityRole: "button", accessibilityLabel: `${agent.name}. ${roleLine}${status ? `. ${status.label}` : ""}`, style: ({ pressed }) => ({
                                            flexDirection: "row",
                                            alignItems: "center",
                                            gap: 13,
                                            paddingHorizontal: 14,
                                            paddingVertical: 14,
                                            minHeight: 78,
                                            backgroundColor: pressed ? colors.surfaceL3 : "transparent",
                                        }), children: [_jsx(View, { style: {
                                                    width: 48,
                                                    height: 48,
                                                    borderRadius: 14,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    flexShrink: 0,
                                                    backgroundColor: avatarTileBg(avatarRole, scheme),
                                                    opacity: agent.enabled ? 1 : 0.72,
                                                }, children: _jsx(TeammateAvatar, { role: avatarRole, name: agent.name, lead: isMain, state: !agent.enabled ? "sleep" : "idle", size: 38, ui: ui }) }), _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: {
                                                                    fontSize: 16,
                                                                    lineHeight: 21,
                                                                    fontWeight: "600",
                                                                    letterSpacing: -0.3,
                                                                    flexShrink: 1,
                                                                    color: agent.enabled ? colors.text : colors.textSecondary,
                                                                }, children: agent.name }), badgeLabel ? (_jsx(View, { style: {
                                                                    borderRadius: 999,
                                                                    paddingHorizontal: 9,
                                                                    paddingVertical: 2.5,
                                                                    flexShrink: 0,
                                                                    backgroundColor: badgeBg,
                                                                }, children: _jsx(Text, { style: { fontSize: 12, lineHeight: 15, fontWeight: "500", color: colors.textSecondary }, children: badgeLabel }) })) : null] }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 13.5, lineHeight: 18, color: colors.textSecondary }, children: roleLine }), status?.tone === "needs" ? (_jsxs(View, { testID: `teammate-status-${agent.id}`, style: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }, children: [_jsx(View, { style: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: warm.sun } }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 17, fontWeight: "600", color: waitingColor }, children: status.label })] })) : null] }), _jsx(Pressable, { testID: `teammate-chat-${agent.id}`, onPress: (e) => {
                                                    e?.stopPropagation?.();
                                                    if (onMessageAgent) {
                                                        onMessageAgent(agent);
                                                        return;
                                                    }
                                                    const dmId = agent.dmRoomId ?? agent.room;
                                                    if (dmId != null)
                                                        onOpenChat(dmId);
                                                }, accessibilityRole: "button", accessibilityLabel: `Chat with ${agent.name}`, style: ({ pressed }) => ({
                                                    minHeight: 34,
                                                    paddingHorizontal: 16,
                                                    borderRadius: 999,
                                                    borderWidth: 1,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    flexShrink: 0,
                                                    backgroundColor: pressed ? colors.surfaceL3 : chatBg,
                                                    borderColor: warm.glassEdge,
                                                }), children: _jsx(Text, { style: {
                                                        fontSize: 14,
                                                        lineHeight: 18,
                                                        fontWeight: "600",
                                                        color: agent.enabled ? colors.text : colors.textSecondary,
                                                    }, children: "Chat" }) })] })] }, agent.id));
                        }) }))] }, group.spaceId)))] }));
}
/** Floating bottom bar: 1-tap straight to Chief of Staff chat to add a teammate. */
export function FloatingNewTeammateBar({ chief, spaceName, onPress, ui: uiOverride, }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("FloatingNewTeammateBar requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { colors, warm } = resolveAgentsMobileTheme(ui.theme);
    const insets = useAgentsSafeAreaInsets(ui);
    const { GlassPill, Icon, Pressable, Text, View } = ui;
    const bottom = Math.max(insets.bottom, 12) + 6;
    const button = (_jsxs(Pressable, { testID: "space-teammates-new", onPress: onPress, accessibilityRole: "button", accessibilityLabel: `New teammate. Tell ${chief.name} who you need in ${spaceName}`, style: ({ pressed }) => ({
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingLeft: 10,
            paddingRight: 16,
            opacity: pressed ? 0.72 : 1,
        }), children: [_jsx(View, { style: {
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.brand,
                }, children: _jsx(Icon, { name: "add-outline", size: 22, color: colors.onBrand }) }), _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 1 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 15.5, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }, children: "New teammate" }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 13, lineHeight: 17, color: colors.textSecondary }, children: `Tell ${chief.name} who you need` })] }), _jsx(TeammateAvatar, { role: "lead", name: chief.name, size: 28, ui: ui }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] }));
    return (_jsx(View, { pointerEvents: "box-none", style: { position: "absolute", left: 16, right: 16, zIndex: 25, bottom }, children: GlassPill ? (_jsx(GlassPill, { interactive: true, style: { height: 64 }, children: button })) : (_jsx(View, { style: {
                height: 64,
                borderRadius: 32,
                borderWidth: 1,
                borderColor: warm.glassEdge,
                backgroundColor: colors.surface,
                overflow: "hidden",
            }, children: button })) }));
}
/** Connected Space-native Teammates screen backed by `AgentsMobileHost`. */
export function SpaceTeammatesView({ host: hostOverride }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const { colors, spacing } = resolveAgentsMobileTheme(ui.theme);
    const insets = useAgentsSafeAreaInsets(ui);
    const { ActivityIndicator, Button, ErrorState, FloatingPage, GlassCircle, Icon, Loading, Pressable, ScrollView, Text, View, WarmGlow } = ui;
    const [fetchedAgents, setFetchedAgents] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [selectedSpaceId, setSelectedSpaceId] = useState(null);
    const [adding, setAdding] = useState(false);
    const loadAgents = async () => {
        if (!host.fetchAgents && !host.client)
            return;
        setLoading(true);
        setError(null);
        try {
            const list = host.fetchAgents ? await host.fetchAgents() : await host.client.list();
            setFetchedAgents(list);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not load teammates.");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        if (host.agents !== undefined)
            return;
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
    const roomList = useMemo(() => host.rooms ?? host.state?.rooms ?? [], [host.rooms, host.state?.rooms]);
    const spaceList = useMemo(() => host.spaces ?? [], [host.spaces]);
    const agentList = useMemo(() => host.agents ?? fetchedAgents ?? [], [fetchedAgents, host.agents]);
    const chief = useMemo(() => chiefOfStaffOf(host.state, agentList), [agentList, host.state]);
    const groups = useMemo(() => groupTeammatesBySpace(agentList, spaceList, roomList, selectedSpaceId), [agentList, roomList, selectedSpaceId, spaceList]);
    const activeSpaceId = selectedSpaceId ?? PERSONAL_SPACE_ID;
    const activeSpaceName = useMemo(() => spaceNameOf(activeSpaceId, userSpaces(spaceList)), [activeSpaceId, spaceList]);
    const askChiefNew = (prompt, spaceName) => {
        host.navigation.openRoom(chief.room, {
            draft: prompt,
            teammateContext: newTeammateContext(spaceName),
        });
    };
    const handleMessageAgent = (agent) => {
        const dmId = agent.dmRoomId ?? agent.room;
        if (dmId != null) {
            host.navigation.openRoom(dmId);
            return;
        }
        if (!host.client)
            return;
        host.client
            .openDm(agent.id)
            .then((res) => {
            if (res.dmRoomId != null)
                host.navigation.openRoom(res.dmRoomId);
        })
            .catch((err) => {
            triggerAgentsAlert(host, "Couldn't open chat", err instanceof Error ? err.message : "Try again.");
        });
    };
    if (loading && agentList.length === 0) {
        return Loading ? (_jsx(Loading, { label: "Loading teammates" })) : (_jsx(View, { style: { flex: 1, alignItems: "center", justifyContent: "center" }, children: _jsx(ActivityIndicator, { size: "small", color: colors.accent }) }));
    }
    if (error && agentList.length === 0) {
        return ErrorState ? (_jsx(ErrorState, { message: error, onRetry: () => {
                loadAgents().catch(() => undefined);
            } })) : (_jsxs(View, { style: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }, children: [_jsx(Text, { tone: "danger", children: error }), _jsx(Button, { label: "Retry", onPress: () => {
                        loadAgents().catch(() => undefined);
                    } })] }));
    }
    const content = (_jsxs(_Fragment, { children: [WarmGlow ? (_jsx(View, { style: { position: "absolute", top: -120, left: -16, right: -16, height: 300 }, pointerEvents: "none", children: _jsx(WarmGlow, { height: 300 }) })) : null, _jsx(SpaceTeammatesContent, { groups: groups, spaces: spaceList, selectedSpaceId: selectedSpaceId, chief: chief, ui: ui, onSelectSpace: setSelectedSpaceId, onOpenTeammate: (agent) => host.navigation.openAgentDetail({ id: agent.id, name: agent.name }), onOpenChat: (room) => host.navigation.openRoom(room), onMessageAgent: handleMessageAgent, onNewTeammate: () => setAdding(true) })] }));
    const floatingBar = (_jsx(FloatingNewTeammateBar, { chief: chief, spaceName: activeSpaceName, ui: ui, onPress: () => askChiefNew(newTeammatePrompt(activeSpaceName), activeSpaceName) }));
    return (_jsxs(View, { style: { flex: 1, backgroundColor: colors.background }, children: [FloatingPage ? (_jsx(FloatingPage, { testID: "space-teammates", title: "Teammates", onBack: () => host.navigation.goBack(), right: GlassCircle ? (_jsx(GlassCircle, { testID: "space-teammates-add", icon: "add-outline", label: "New teammate", onPress: () => setAdding(true) })) : (_jsx(Pressable, { testID: "space-teammates-add", onPress: () => setAdding(true), accessibilityRole: "button", accessibilityLabel: "New teammate", children: _jsx(Icon, { name: "add-outline", size: 22, color: colors.text }) })), footSpace: 86, overlay: floatingBar, refreshing: pull.refreshing, onRefresh: pull.onRefresh, children: content })) : (_jsxs(View, { testID: "space-teammates", style: { flex: 1 }, children: [_jsxs(View, { style: {
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingTop: Math.max(insets.top, 12) + 4,
                            paddingHorizontal: spacing.lg,
                            paddingBottom: spacing.sm,
                        }, children: [_jsx(Pressable, { onPress: () => host.navigation.goBack(), accessibilityRole: "button", accessibilityLabel: "Back", children: _jsx(Icon, { name: "chevron-back", size: 22, color: colors.text }) }), _jsx(Text, { weight: "600", children: "Teammates" }), _jsx(Pressable, { testID: "space-teammates-add", onPress: () => setAdding(true), accessibilityRole: "button", accessibilityLabel: "New teammate", children: _jsx(Icon, { name: "add-outline", size: 22, color: colors.text }) })] }), _jsx(ScrollView, { refreshing: pull.refreshing, onRefresh: pull.onRefresh, contentContainerStyle: { paddingHorizontal: spacing.lg, paddingBottom: 100 }, children: content }), floatingBar] })), _jsx(NewTeammateSheet, { visible: adding, chief: chief, spaces: spaceList, defaultSpaceId: activeSpaceId, host: host, onClose: () => setAdding(false), onAskChief: askChiefNew, onCreated: (created) => host.navigation.openAgentDetail({ id: created.id, name: created.name }), onImport: () => host.navigation.openImportTeammate() })] }));
}
