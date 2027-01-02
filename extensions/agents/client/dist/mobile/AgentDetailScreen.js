import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { PERSONAL_SPACE_ID, adjustTeammateContext, adjustTeammatePrompt, approvalsSummary, avatarTileBg, chiefOfStaffOf, humanRoleSummary, monthlyLimitSummary, resolveAgentSpaceId, spaceNameOf, } from "./spaceTeammates.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { AdvancedTeammateSheet, ApprovalsSheet, MonthlyLimitSheet } from "./TeammateSecondarySheets.js";
import { resolveAgentsMobileTheme, triggerAgentsAlert, useAgentsMobileHost, useAgentsSafeAreaInsets, useOptionalAgentsMobileHost, } from "./types.js";
/**
 * Pure calm, minimal Teammate profile sheet: centered rounded-square hero avatar, Space pill,
 * Active switch pill, side-by-side `Message` + `Ask [Chief] to adjust` buttons, whisper caption,
 * 2-row icon summary card, and one quiet `Manual & advanced settings` row.
 */
export function TeammateProfileContent({ agent, spaceName, isPersonalSpace, chief, policies, busy = false, onToggleEnabled, onMessage, onAskChiefAdjust, onOpenApprovals, onOpenLimit, onOpenAdvanced, ui: uiOverride, }) {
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
    const renderSummaryRow = (testID, icon, title, subtitle, onPress, meta, borderTop) => SettingsRow ? (_jsx(SettingsRow, { testID: testID, icon: icon, title: title, subtitle: subtitle, meta: meta, onPress: onPress })) : (_jsxs(Pressable, { testID: testID, onPress: onPress, accessibilityRole: "button", style: ({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderTopWidth: borderTop ? hairlineWidth : 0,
            borderTopColor: colors.borderLight,
            backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        }), children: [_jsx(Icon, { name: icon, size: 18, color: colors.textSecondary }), _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsx(Text, { weight: "600", children: title }), _jsx(Text, { variant: "footnote", tone: "secondary", children: subtitle })] }), meta, _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] }));
    return (_jsxs(View, { testID: "teammate-profile-clean", style: { gap: 22 }, children: [_jsxs(View, { style: { alignItems: "center", gap: 10, paddingHorizontal: 12 }, children: [_jsx(View, { style: {
                            width: 88,
                            height: 88,
                            borderRadius: 24,
                            borderWidth: hairlineWidth,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: avatarTileBg(avatarRole, scheme),
                            borderColor: scheme === "dark" ? warm.glassEdge : "transparent",
                            opacity: agent.enabled ? 1 : 0.72,
                        }, children: _jsx(TeammateAvatar, { role: avatarRole, name: agent.name, lead: isMain, state: !agent.enabled ? "sleep" : "idle", size: 66, ui: ui }) }), _jsx(Text, { style: { fontSize: 28, lineHeight: 33, fontWeight: "700", letterSpacing: -0.6, marginTop: 4, color: colors.text }, accessibilityRole: "header", children: agent.name }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 8 }, children: [_jsxs(View, { testID: "teammate-space-pill", style: {
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 5,
                                    borderRadius: 999,
                                    borderWidth: 1,
                                    paddingHorizontal: 12,
                                    paddingVertical: 4.5,
                                    backgroundColor: scheme === "dark" ? colors.surfaceL2 : surfaceBg,
                                    borderColor: warm.glassEdge,
                                }, children: [_jsx(Icon, { name: personal ? "home" : "briefcase", weight: "regular", size: 13, color: colors.textSecondary }), _jsx(Text, { style: { fontSize: 13, lineHeight: 16, fontWeight: "600", color: colors.textSecondary }, children: spaceName })] }), isMain ? (_jsx(Text, { style: { fontSize: 12.5, lineHeight: 16, fontWeight: "500", color: colors.textTertiary }, children: "Main assistant" })) : null] }), _jsx(Text, { numberOfLines: 2, style: { fontSize: 15, lineHeight: 21, textAlign: "center", maxWidth: 300, marginTop: 2, color: colors.textSecondary }, children: summary }), _jsxs(View, { testID: "teammate-active-toggle", style: {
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
                        }, children: [_jsx(View, { style: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: agent.enabled ? warm.okDot : colors.textTertiary } }), _jsx(Text, { style: { fontSize: 14.5, lineHeight: 19, fontWeight: "600", color: colors.text }, children: agent.enabled ? "Active" : "Paused" }), !isMain ? (SettingsSwitch ? (_jsx(SettingsSwitch, { testID: "teammate-enabled-switch", value: agent.enabled, disabled: busy, label: `${agent.name} active`, onChange: onToggleEnabled })) : (_jsx(Switch, { testID: "teammate-enabled-switch", value: agent.enabled, disabled: busy, accessibilityLabel: `${agent.name} active`, onValueChange: onToggleEnabled }))) : null] })] }), _jsxs(View, { style: { gap: 10 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsxs(Pressable, { testID: "teammate-message-btn", onPress: onMessage, accessibilityRole: "button", accessibilityLabel: `Message ${agent.name}`, style: ({ pressed }) => ({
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
                                }), children: [_jsx(Icon, { name: "chatbubble-outline", size: 17, color: colors.onBrand }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 19, fontWeight: "600", color: colors.onBrand }, children: "Message" })] }), _jsxs(Pressable, { testID: "teammate-adjust-btn", onPress: () => onAskChiefAdjust(adjustTeammatePrompt(agent)), accessibilityRole: "button", accessibilityLabel: `Ask ${chief.name} to adjust ${agent.name}`, style: ({ pressed }) => ({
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
                                }), children: [_jsx(TeammateAvatar, { role: "lead", name: chief.name, size: 22, ui: ui }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 19, fontWeight: "600", flexShrink: 1, color: colors.text }, children: `Ask ${chief.name} to adjust` })] })] }), _jsx(Text, { style: { fontSize: 13, lineHeight: 18, textAlign: "center", color: colors.textTertiary }, children: `Tell ${chief.name} what to change — no forms or prompts.` })] }), SettingsCard ? (_jsxs(SettingsCard, { testID: "teammate-summary-card", inset: 64, children: [renderSummaryRow("teammate-row-approvals", "shield-checkmark-outline", "Approvals", approvalsLine, onOpenApprovals, (agent.pendingApprovals ?? 0) > 0 ? (_jsx(View, { style: { width: 8, height: 8, borderRadius: 4, backgroundColor: warm.sun } })) : undefined), renderSummaryRow("teammate-row-limit", "card-outline", "Monthly limit", limitLine, onOpenLimit, undefined, true)] })) : (_jsxs(Card, { testID: "teammate-summary-card", style: {
                    borderRadius: 20,
                    borderWidth: hairlineWidth,
                    borderColor: warm.glassEdge,
                    backgroundColor: surfaceBg,
                    overflow: "hidden",
                }, children: [renderSummaryRow("teammate-row-approvals", "shield-checkmark-outline", "Approvals", approvalsLine, onOpenApprovals, (agent.pendingApprovals ?? 0) > 0 ? (_jsx(View, { style: { width: 8, height: 8, borderRadius: 4, backgroundColor: warm.sun } })) : undefined), renderSummaryRow("teammate-row-limit", "card-outline", "Monthly limit", limitLine, onOpenLimit, undefined, true)] })), _jsxs(Pressable, { testID: "teammate-row-advanced", onPress: onOpenAdvanced, accessibilityRole: "button", accessibilityLabel: "Manual and advanced settings", style: ({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    minHeight: 50,
                    paddingHorizontal: 16,
                    borderRadius: 18,
                    borderWidth: 1,
                    backgroundColor: pressed ? colors.surfaceL3 : surfaceBg,
                    borderColor: warm.glassEdge,
                }), children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 11 }, children: [_jsx(Icon, { name: "options-outline", size: 18, color: colors.textSecondary }), _jsx(Text, { style: { fontSize: 14.5, lineHeight: 19, fontWeight: "500", color: colors.textSecondary }, children: "Manual & advanced settings" })] }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] })] }));
}
/** Connected Teammate profile screen backed by `AgentsMobileHost`. */
export function AgentDetailScreen({ id, initialPage = null, host: hostOverride }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const { colors, hairlineWidth, scheme, spacing } = resolveAgentsMobileTheme(ui.theme);
    const insets = useAgentsSafeAreaInsets(ui);
    const { ActivityIndicator, Button, ErrorState, Icon, Loading, Pressable, ScrollView, Text, View, WarmGlow } = ui;
    const [page, setPage] = useState(initialPage);
    const [approvers, setApprovers] = useState(host.approvers ?? []);
    const [allRequesters, setAllRequesters] = useState(host.trustedRequesters ?? []);
    const [loading, setLoading] = useState(initialPage === null);
    const [loadError, setLoadError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [mutationError, setMutationError] = useState(null);
    const [sheet, setSheet] = useState("none");
    const loadAll = async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const nextPage = host.fetchAgent ? await host.fetchAgent(id) : host.client ? await host.client.get(id) : initialPage;
            if (nextPage)
                setPage(nextPage);
            if (host.client) {
                const [nextApprovers, nextRequesters] = await Promise.all([
                    host.approvers ? Promise.resolve(host.approvers) : host.client.listApprovers().catch(() => []),
                    host.trustedRequesters
                        ? Promise.resolve(host.trustedRequesters)
                        : host.client
                            .getTrustedRequesters()
                            .then((res) => res.requesters)
                            .catch(() => []),
                ]);
                setApprovers(nextApprovers);
                setAllRequesters(nextRequesters);
            }
        }
        catch (err) {
            setLoadError(err instanceof Error ? err.message : "Could not load teammate.");
        }
        finally {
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
        return Loading ? (_jsx(Loading, { label: "Loading teammate" })) : (_jsx(View, { style: { flex: 1, alignItems: "center", justifyContent: "center" }, children: _jsx(ActivityIndicator, { size: "small", color: colors.accent }) }));
    }
    if (loadError && !page) {
        return ErrorState ? (_jsx(ErrorState, { message: loadError, onRetry: () => {
                loadAll().catch(() => undefined);
            } })) : (_jsxs(View, { style: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }, children: [_jsx(Text, { tone: "danger", children: loadError }), _jsx(Button, { label: "Retry", onPress: () => {
                        loadAll().catch(() => undefined);
                    } })] }));
    }
    if (!page)
        return null;
    const rooms = host.rooms ?? host.state?.rooms ?? [];
    const spaces = host.spaces ?? [];
    const spaceId = resolveAgentSpaceId(page.agent, rooms);
    const spaceName = spaceNameOf(spaceId, spaces);
    const isPersonal = spaceId === PERSONAL_SPACE_ID || spaces.find((s) => s.id === spaceId)?.personal === true;
    const runMutation = async (fn) => {
        setBusy(true);
        setMutationError(null);
        try {
            await fn();
        }
        catch (err) {
            setMutationError(err instanceof Error ? err.message : "Could not save changes.");
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs(View, { style: { flex: 1, backgroundColor: colors.background }, children: [WarmGlow ? _jsx(WarmGlow, { height: 260 }) : null, _jsx(Pressable, { testID: "teammate-profile-close", onPress: () => host.navigation.goBack(), accessibilityRole: "button", accessibilityLabel: "Close", hitSlop: 8, style: ({ pressed }) => ({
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
                }), children: _jsx(Icon, { name: "close", size: 16, color: colors.textSecondary }) }), _jsxs(ScrollView, { refreshing: pull.refreshing, onRefresh: pull.onRefresh, contentContainerStyle: {
                    paddingTop: Math.max(insets.top, 12) + 38,
                    paddingHorizontal: spacing.lg,
                    paddingBottom: Math.max(insets.bottom, 16) + spacing.lg,
                }, children: [_jsx(TeammateProfileContent, { agent: page.agent, spaceName: spaceName, isPersonalSpace: isPersonal, chief: chief, policies: page.policies ?? [], busy: busy, ui: ui, onToggleEnabled: (enabled) => {
                            if (!host.client)
                                return;
                            runMutation(async () => {
                                const updated = await host.client.update(id, { enabled });
                                setPage(updated);
                                host.store?.upsertAgents([updated.agent]);
                            }).catch(() => undefined);
                        }, onMessage: () => {
                            const target = page.agent.dmRoomId ?? page.agent.room;
                            if (target != null) {
                                host.navigation.openRoom(target);
                                return;
                            }
                            if (!host.client)
                                return;
                            host.client
                                .openDm(page.agent.id)
                                .then((res) => {
                                if (res.dmRoomId != null)
                                    host.navigation.openRoom(res.dmRoomId);
                            })
                                .catch((err) => {
                                triggerAgentsAlert(host, "Couldn't open chat", err instanceof Error ? err.message : "Try again.");
                            });
                        }, onAskChiefAdjust: (prompt) => host.navigation.openRoom(chief.room, {
                            draft: prompt,
                            teammateContext: adjustTeammateContext(page.agent, spaceName),
                        }), onOpenApprovals: () => setSheet("approvals"), onOpenLimit: () => setSheet("limit"), onOpenAdvanced: () => setSheet("advanced") }), _jsxs(Pressable, { testID: "teammate-open-agent-info", onPress: () => host.navigation.openAgentInfo({ id: page.agent.id, name: page.agent.name }), accessibilityRole: "button", style: ({ pressed }) => ({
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
                        }), children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsx(Icon, { name: "people-outline", size: 18, color: colors.textSecondary }), _jsx(Text, { weight: "500", children: "Groups in common & full profile" })] }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] })] }), _jsx(ApprovalsSheet, { visible: sheet === "approvals", agent: page.agent, policies: page.policies ?? [], approvers: approvers, busy: busy, error: mutationError, ui: ui, onSavePolicies: (next) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const updated = await host.client.replacePolicies(id, { policies: next });
                        setPage(updated);
                    }).catch(() => undefined);
                }, onOpenPendingApprovals: () => {
                    if (host.navigation.openApprovals) {
                        host.navigation.openApprovals({ agent: page.agent.id });
                    }
                    else {
                        host.navigation.navigate("Approvals", { agent: page.agent.id });
                    }
                }, onClose: () => setSheet("none") }), _jsx(MonthlyLimitSheet, { visible: sheet === "limit", agent: page.agent, busy: busy, error: mutationError, ui: ui, onSaveLimit: (budgetLimitCents) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const updated = await host.client.updateSupervision(id, { budgetLimitCents });
                        setPage(updated);
                        setSheet("none");
                    }).catch(() => undefined);
                }, onClose: () => setSheet("none") }), _jsx(AdvancedTeammateSheet, { visible: sheet === "advanced", agent: page.agent, allAgents: allAgents, policies: page.policies ?? [], approvers: approvers, allRequesters: allRequesters, spaces: spaces, busy: busy, error: mutationError, host: host, ui: ui, onSavePersona: (persona) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const updated = await host.client.update(id, { persona });
                        setPage(updated);
                    }).catch(() => undefined);
                }, onSavePolicies: (next) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const updated = await host.client.replacePolicies(id, { policies: next });
                        setPage(updated);
                    }).catch(() => undefined);
                }, onSaveSupervision: (change) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const updated = await host.client.updateSupervision(id, change);
                        setPage(updated);
                    }).catch(() => undefined);
                }, onSupervisionAction: (action) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        await host.client.supervisionAction(id, { action });
                        const refreshed = await host.client.get(id);
                        setPage(refreshed);
                    }).catch(() => undefined);
                }, onSaveRequesters: (next) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const res = await host.client.replaceTrustedRequesters({ requesters: next });
                        setAllRequesters(res.requesters);
                    }).catch(() => undefined);
                }, onCreateApprover: (approver) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const created = await host.client.createApprover(approver);
                        setApprovers((prev) => [...prev, created]);
                    }).catch(() => undefined);
                }, onUpdateApprover: (approverId, change) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const updated = await host.client.updateApprover(approverId, change);
                        setApprovers((prev) => prev.map((a) => (a.id === approverId ? updated : a)));
                    }).catch(() => undefined);
                }, onDeleteApprover: (approverId) => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        const remaining = await host.client.deleteApprover(approverId);
                        setApprovers(remaining);
                    }).catch(() => undefined);
                }, onDeleteAgent: () => {
                    if (!host.client)
                        return;
                    runMutation(async () => {
                        await host.client.delete(page.agent.id);
                        host.store?.deleteAgent(page.agent.id);
                        host.navigation.goBack();
                    }).catch(() => undefined);
                }, onClose: () => setSheet("none") })] }));
}
