import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { formatUsdFromCents } from "./agentInfoModel.js";
import { LivingHairBot } from "./LivingHairBot.js";
import { DIAL_PROVIDERS, DIAL_PROVIDER_LABEL, buildDialBrainWrite, buildSpaceAccountView, deriveDialStateFromBrain, providerHasAccountInSpace, resolveDialCatalog, upsertPreferredAccount, } from "./modelPickerDial.js";
import { ProviderAccountSheet } from "./ProviderAccountSheet.js";
import { QuickToDeepDial } from "./QuickToDeepDial.js";
import { castRoleFor } from "./TeammateAvatar.js";
import { MonthlyLimitSheet } from "./TeammateSecondarySheets.js";
import { resolveAgentsMobileTheme, triggerAgentsAlert, useAgentsMobileHost, useAgentsSafeAreaInsets, useAgentsWindowDimensions, useOptionalAgentsMobileHost, } from "./types.js";
const SUN = "#FFB84D";
const SUN_INK = "#1B1712";
const ICON_TINT = "#A08C70";
function ProviderIcon({ provider, color, ui, }) {
    const { Path, Svg } = ui;
    if (provider === "auto") {
        return (_jsx(Svg, { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", children: _jsx(Path, { d: "M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5L3.5 12 10 10Z", stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }) }));
    }
    if (provider === "gemini") {
        return (_jsx(Svg, { width: 20, height: 20, viewBox: "0 0 24 24", fill: ICON_TINT, children: _jsx(Path, { d: "M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10Z" }) }));
    }
    if (provider === "claude") {
        return (_jsx(Svg, { width: 20, height: 20, viewBox: "0 0 24 24", fill: ICON_TINT, children: _jsx(Path, { d: "M12 2.5l1.1 6.7 5.6-4.1-3.3 6 6.1 1.4-6.1 1.4 3.3 6-5.6-4.1L12 21.5l-1.1-6.7-5.6 4.1 3.3-6-6.1-1.4 6.1-1.4-3.3-6 5.6 4.1L12 2.5Z" }) }));
    }
    return (_jsx(Svg, { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: ICON_TINT, strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", children: _jsx(Path, { d: "M12 4.5a4 4 0 0 1 3.5 2.1 4 4 0 0 1 3.7 4 4 4 0 0 1-1.4 3.1 4 4 0 0 1-3.3 5.8 4 4 0 0 1-3.5-2.1 4 4 0 0 1-3.7-4 4 4 0 0 1 1.4-3.1A4 4 0 0 1 12 4.5Z" }) }));
}
function PlusBadge({ ui }) {
    const { Path, Svg, View } = ui;
    return (_jsx(View, { style: {
            position: "absolute",
            right: -9,
            top: -5,
            width: 15,
            height: 15,
            borderRadius: 7.5,
            backgroundColor: SUN,
            alignItems: "center",
            justifyContent: "center",
        }, children: _jsx(Svg, { width: 9, height: 9, viewBox: "0 0 24 24", fill: "none", children: _jsx(Path, { d: "M12 5v14M5 12h14", stroke: SUN_INK, strokeWidth: 3.6, strokeLinecap: "round" }) }) }));
}
function ChevronRight({ color, ui }) {
    const { Path, Svg } = ui;
    return (_jsx(Svg, { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", children: _jsx(Path, { d: "m9 6 6 6-6 6", stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }) }));
}
/**
 * Pure presentation of Model Picker Option C ("One dial") with full Evening Dark & Morning Light parity.
 */
export function AgentThinkingContent({ agentId, agentName, provider, stop, goDeeperInThreads, monthlyLimitLabel, instances, accountView, missingProviders = {}, busy = false, onBack, onChangeStop, onSelectProvider, onToggleGoDeeper, onOpenAccountSheet, onOpenMonthlyLimit, onUseAutoForNow, onSignIn, ui: uiOverride, host: hostOverride, }) {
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
    return (_jsx(View, { testID: "agent-thinking-screen", style: { flex: 1, backgroundColor: palette.bg }, children: _jsxs(ScrollView, { contentContainerStyle: {
                paddingTop: Math.max(insets.top, 12) + 4,
                paddingBottom: Math.max(insets.bottom, 16) + 22,
            }, showsVerticalScrollIndicator: false, children: [_jsxs(View, { style: {
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 16,
                        paddingTop: 6,
                    }, children: [GlassCircle ? (_jsx(GlassCircle, { icon: "chevron-back", label: "Back", onPress: onBack })) : (_jsx(Pressable, { onPress: onBack, accessibilityRole: "button", accessibilityLabel: "Back", children: _jsx(Icon, { name: "chevron-back", size: 22, color: palette.ink }) })), _jsx(Text, { numberOfLines: 1, style: { fontSize: 16.5, lineHeight: 22, fontWeight: "600", letterSpacing: -0.2, color: palette.ink }, children: `How ${agentName} thinks` }), _jsx(View, { style: { width: 42 } })] }), _jsx(View, { style: { alignItems: "center", justifyContent: "center", marginTop: compact ? 6 : 20 }, children: _jsx(LivingHairBot, { role: role, name: agentName, size: botSize, orbSize: botSize, still: Boolean(stuck), testID: "thinking-hero-bot", ui: ui }) }), _jsxs(View, { style: { alignItems: "center", paddingHorizontal: 24, paddingTop: 10, paddingBottom: compact ? 16 : 22 }, children: [_jsx(Text, { testID: "thinking-feel", style: { fontSize: 30, lineHeight: 34, fontWeight: "700", letterSpacing: -1.1, textAlign: "center", color: palette.ink }, children: catalog.feel }), _jsx(Text, { testID: "thinking-model", style: {
                                fontSize: 16,
                                lineHeight: 21,
                                marginTop: 8,
                                textAlign: "center",
                                color: stuck ? palette.ink : palette.muted,
                                fontWeight: stuck ? "600" : "400",
                            }, children: stuck ? stuck.message : catalog.subtitle }), stuck ? (_jsx(Pressable, { testID: "thinking-stuck-cta", disabled: busy, onPress: stuck.kind === "all_out" ? onUseAutoForNow : onSignIn, accessibilityRole: "button", style: ({ pressed }) => ({
                                minHeight: 44,
                                paddingHorizontal: 22,
                                marginTop: 12,
                                borderRadius: 999,
                                backgroundColor: SUN,
                                alignItems: "center",
                                justifyContent: "center",
                                opacity: pressed ? 0.8 : 1,
                            }), children: _jsx(Text, { style: { color: SUN_INK, fontSize: 15.5, lineHeight: 20, fontWeight: "600" }, children: stuck.ctaLabel }) })) : null] }), _jsxs(View, { style: {
                        marginHorizontal: 16,
                        borderRadius: 24,
                        borderWidth: 1,
                        overflow: "hidden",
                        paddingHorizontal: 18,
                        paddingTop: 20,
                        paddingBottom: 18,
                        backgroundColor: palette.card,
                        borderColor: palette.line,
                    }, children: [_jsx(QuickToDeepDial, { value: stop, disabled: busy, isDark: isDark, onChange: onChangeStop, ui: ui, host: hostOverride }), _jsxs(View, { style: { flexDirection: "row", justifyContent: "space-between", marginTop: 10, marginBottom: 20, paddingHorizontal: 4 }, children: [_jsx(Text, { style: { fontSize: 14, lineHeight: 18, fontWeight: "500", color: palette.muted }, children: "Quick, costs less" }), _jsx(Text, { style: { fontSize: 14, lineHeight: 18, fontWeight: "500", color: palette.muted }, children: "Deep, costs more" })] }), _jsx(View, { style: { flexDirection: "row", gap: 3, padding: 3, borderRadius: 16, backgroundColor: palette.well }, children: DIAL_PROVIDERS.map((entry) => {
                                const selected = entry === provider;
                                const isMissing = entry !== "auto" && missingProviders[entry] === true;
                                const label = DIAL_PROVIDER_LABEL[entry];
                                return (_jsxs(Pressable, { testID: `provider-tab-${entry}`, disabled: busy, onPress: () => onSelectProvider(entry), accessibilityRole: "button", accessibilityState: { selected }, accessibilityLabel: isMissing ? `Add ${label}` : label, style: ({ pressed }) => ({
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
                                    }), children: [_jsxs(View, { style: { position: "relative", width: 20, height: 20, alignItems: "center", justifyContent: "center" }, children: [_jsx(ProviderIcon, { provider: entry, color: selected ? palette.ink : palette.muted, ui: ui }), isMissing ? _jsx(PlusBadge, { ui: ui }) : null] }), _jsx(Text, { numberOfLines: 1, style: { fontSize: 13.5, lineHeight: 17, fontWeight: "600", color: selected ? palette.ink : palette.muted }, children: label })] }, entry));
                            }) })] }), _jsxs(View, { style: {
                        marginHorizontal: 16,
                        borderRadius: 24,
                        borderWidth: 1,
                        overflow: "hidden",
                        marginTop: 14,
                        backgroundColor: palette.card,
                        borderColor: palette.line,
                    }, children: [accountView.showAccountRow ? (_jsxs(Pressable, { testID: "thinking-account-row", disabled: busy, onPress: onOpenAccountSheet, accessibilityRole: "button", style: ({ pressed }) => ({
                                minHeight: 58,
                                paddingHorizontal: 18,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                opacity: pressed ? 0.72 : 1,
                            }), children: [_jsxs(View, { style: { flex: 1, minWidth: 0, paddingVertical: 10 }, children: [_jsx(Text, { style: { fontSize: 15.5, lineHeight: 20, fontWeight: "500", color: palette.ink }, children: accountView.rowLabel }), accountView.rowSubtitle ? (_jsx(Text, { testID: "thinking-account-subtitle", style: { fontSize: 13.5, lineHeight: 18, marginTop: 2, color: palette.muted }, children: accountView.rowSubtitle })) : null] }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 5 }, children: [_jsx(Text, { testID: "thinking-account-value", style: { fontSize: 15.5, lineHeight: 20, color: palette.muted }, children: accountView.rowValue }), _jsx(ChevronRight, { color: palette.faint, ui: ui })] })] })) : null, _jsxs(View, { style: {
                                minHeight: 58,
                                paddingHorizontal: 18,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                borderTopWidth: accountView.showAccountRow ? hairlineWidth : 0,
                                borderTopColor: palette.line,
                            }, children: [_jsx(Text, { style: { fontSize: 15.5, lineHeight: 20, fontWeight: "500", color: palette.ink, flex: 1 }, children: "Go deeper in threads" }), _jsx(Switch, { testID: "thinking-deeper-switch", value: goDeeperInThreads, disabled: busy, onValueChange: onToggleGoDeeper, trackColor: { false: palette.bar, true: "#4FB581" }, thumbColor: "#FFFFFF", accessibilityLabel: "Go deeper in threads" })] }), _jsxs(Pressable, { testID: "thinking-monthly-limit-row", disabled: busy, onPress: onOpenMonthlyLimit, accessibilityRole: "button", style: ({ pressed }) => ({
                                minHeight: 58,
                                paddingHorizontal: 18,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                borderTopWidth: hairlineWidth,
                                borderTopColor: palette.line,
                                opacity: pressed ? 0.72 : 1,
                            }), children: [_jsx(Text, { style: { fontSize: 15.5, lineHeight: 20, fontWeight: "500", color: palette.ink, flex: 1 }, children: "Monthly limit" }), _jsx(Text, { style: { fontSize: 15.5, lineHeight: 20, color: palette.muted }, children: monthlyLimitLabel })] })] }), _jsx(Text, { style: { textAlign: "center", fontSize: 13, lineHeight: 18, marginTop: 14, color: palette.faint }, children: "Applies from the next message." })] }) }));
}
/** Connected Model Picker Option C screen backed by `AgentsMobileHost`. */
export function AgentThinkingScreen({ id, name: routeName, initialInfo = null, initialBrain, host: hostOverride, }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const { colors, scheme, spacing } = resolveAgentsMobileTheme(ui.theme);
    const { ActivityIndicator, Button, ErrorState, Loading, Text, View } = ui;
    const isDark = scheme === "dark";
    const [info, setInfo] = useState(initialInfo);
    const [brain, setBrain] = useState(initialBrain ?? null);
    const [instances, setInstances] = useState(host.providers ?? []);
    const [localComputes, setLocalComputes] = useState(() => new Map(host.spaceComputes ?? []));
    const [loading, setLoading] = useState(initialInfo === null && initialBrain === undefined);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [sheetMode, setSheetMode] = useState(null);
    const [addProvider, setAddProvider] = useState("claude");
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
            if (nextInfo)
                setInfo(nextInfo);
            setBrain(nextBrain);
            setInstances(nextProviders);
            if (host.fetchSpaceCompute && nextInfo) {
                const sids = Array.from(new Set([nextInfo.homeSpaceId, ...(nextInfo.groupsInCommon ?? []).map((g) => g.spaceId)]));
                const fetched = await Promise.all(sids.map(async (sid) => [sid, await host.fetchSpaceCompute(sid).catch(() => null)]));
                setLocalComputes((prev) => {
                    const next = new Map(prev);
                    for (const [sid, val] of fetched)
                        next.set(sid, val);
                    return next;
                });
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not load model options.");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        loadData().catch(() => undefined);
    }, [id]);
    const spaces = useMemo(() => {
        const out = [];
        const seen = new Set();
        const push = (spaceId, spaceName) => {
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
        }
        else {
            for (const sp of host.spaces ?? []) {
                if (sp.id === 1)
                    push(sp.id, sp.name);
            }
        }
        if (out.length === 0)
            push(1, "Personal");
        return out;
    }, [host.spaces, info]);
    const spaceIds = useMemo(() => spaces.map((s) => s.id), [spaces]);
    const spaceComputes = useMemo(() => {
        const merged = new Map(host.spaceComputes ?? []);
        for (const [sid, val] of localComputes.entries())
            merged.set(sid, val);
        return merged;
    }, [host.spaceComputes, localComputes]);
    if (loading && !info && !brain) {
        return Loading ? (_jsx(Loading, { label: "Loading model options" })) : (_jsx(View, { style: { flex: 1, alignItems: "center", justifyContent: "center" }, children: _jsx(ActivityIndicator, { size: "small", color: colors.accent }) }));
    }
    if (error && !info && !brain) {
        return ErrorState ? (_jsx(ErrorState, { message: error, onRetry: () => {
                loadData().catch(() => undefined);
            } })) : (_jsxs(View, { style: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }, children: [_jsx(Text, { tone: "danger", children: error }), _jsx(Button, { label: "Retry", onPress: () => {
                        loadData().catch(() => undefined);
                    } })] }));
    }
    const connections = host.connections ?? null;
    const agentName = info?.name ?? routeName ?? "Assistant";
    const homeSpaceId = info?.homeSpaceId ?? 1;
    const derived = deriveDialStateFromBrain(brain);
    const missingProviders = {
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
    const sheetAccountView = sheetMode === "add"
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
    const saveDial = (nextProvider, nextStop, nextDeeper, nextPrefs, spaceComputesOverride) => {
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
        if (!host.client)
            return;
        setBusy(true);
        host.client
            .setBrain(id, write)
            .then((updated) => setBrain(updated))
            .catch((err) => triggerAgentsAlert(host, "Couldn't save model", err instanceof Error ? err.message : "Try again."))
            .finally(() => setBusy(false));
    };
    const monthlyLimitLabel = info?.monthlyLimit.limitCents != null ? formatUsdFromCents(info.monthlyLimit.limitCents) : "No limit";
    const limitAgent = info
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
            }
            else {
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
        }
        else {
            host.navigation.navigate("Providers");
        }
    };
    const handleSignInAccount = (account) => {
        setSheetMode(null);
        if (host.navigation.openProviderDetail) {
            host.navigation.openProviderDetail({
                device: account.device,
                id: account.instanceId,
                label: account.name,
            });
        }
        else {
            host.navigation.navigate("ProviderDetail", {
                device: account.device,
                id: account.instanceId,
                label: account.name,
            });
        }
    };
    const handleShareAccount = (spaceId, option) => {
        if (!host.shareProviderToSpace)
            return;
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
            }
            else {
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
            .catch((err) => triggerAgentsAlert(host, "Couldn't share account", err instanceof Error ? err.message : "Try again."))
            .finally(() => setBusy(false));
    };
    return (_jsxs(_Fragment, { children: [_jsx(AgentThinkingContent, { agentId: id, agentName: agentName, provider: derived.provider, stop: derived.stop, goDeeperInThreads: derived.goDeeperInThreads, monthlyLimitLabel: monthlyLimitLabel, instances: instances, accountView: accountView, missingProviders: missingProviders, busy: busy, ui: ui, host: host, onBack: () => host.navigation.goBack(), onChangeStop: (nextStop) => saveDial(derived.provider, nextStop, derived.goDeeperInThreads), onSelectProvider: (entry) => {
                    if (entry !== "auto" && missingProviders[entry]) {
                        setAddProvider(entry);
                        setSheetMode("add");
                        return;
                    }
                    saveDial(entry, derived.stop, derived.goDeeperInThreads);
                }, onToggleGoDeeper: (nextDeeper) => saveDial(derived.provider, derived.stop, nextDeeper), onOpenAccountSheet: () => setSheetMode("accounts"), onOpenMonthlyLimit: () => setLimitOpen(true), onUseAutoForNow: () => saveDial("auto", derived.stop, derived.goDeeperInThreads), onSignIn: handleSignIn }), _jsx(ProviderAccountSheet, { visible: sheetMode !== null, mode: sheetMode ?? "accounts", agentName: agentName, accountView: sheetAccountView, isDark: isDark, busy: busy, ui: ui, onClose: () => setSheetMode(null), onPickAccount: (spaceId, selected) => {
                    if (derived.provider === "auto")
                        return;
                    const nextPrefs = upsertPreferredAccount(brain?.preferredAccounts, spaceId, derived.provider, selected);
                    saveDial(derived.provider, derived.stop, derived.goDeeperInThreads, nextPrefs);
                    if (!accountView.multiSpace)
                        setSheetMode(null);
                }, onSignInAccount: handleSignInAccount, onAddNewAccount: () => {
                    setSheetMode(null);
                    if (host.navigation.openAddProvider) {
                        host.navigation.openAddProvider();
                    }
                    else {
                        host.navigation.navigate("AddProvider");
                    }
                }, onShareAccount: handleShareAccount }), limitAgent ? (_jsx(MonthlyLimitSheet, { visible: limitOpen, agent: limitAgent, busy: busy, ui: ui, onSaveLimit: (monthlyLimitCents) => {
                    if (!host.client)
                        return;
                    setBusy(true);
                    host.client
                        .updateInfo(id, { monthlyLimitCents })
                        .then((updated) => {
                        setInfo(updated);
                        setLimitOpen(false);
                    })
                        .catch((err) => triggerAgentsAlert(host, "Couldn't update limit", err instanceof Error ? err.message : "Try again."))
                        .finally(() => setBusy(false));
                }, onClose: () => setLimitOpen(false) })) : null] }));
}
