import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { ROLE_COPY, buildRoleBrainWrite, parseRoleSelection } from "./agentModels.js";
import { RoleModelPickerSheet } from "./RoleModelPickerSheet.js";
import { resolveAgentsMobileTheme, useAgentsMobileHost, useOptionalAgentsMobileHost, } from "./types.js";
/**
 * Pure warm `MODELS` grouped card showing an agent's two model roles (`Chat & Orchestration`, `Threads & Deep Work`),
 * `Fast background checks` (low thinking on quiet watch/event checks), and `Stay on selected provider` lock.
 */
export function AgentModelsSectionView({ brain, instances, busy = false, error, onOpenRole, onToggleLowEffort, onToggleStrictProvider, ui: uiOverride, }) {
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
    const wrapCard = (children) => SettingsCard ? (_jsx(SettingsCard, { inset: 62, children: children })) : (_jsx(Card, { style: {
            borderRadius: 20,
            borderWidth: hairlineWidth,
            borderColor: warm.glassEdge,
            backgroundColor: scheme === "dark" ? colors.surfaceL1 : colors.surface,
            overflow: "hidden",
        }, children: children }));
    const renderTile = (icon) => IconTile ? (_jsx(IconTile, { icon: icon, size: 36 })) : (_jsx(View, { style: {
            width: 36,
            height: 36,
            borderRadius: 11,
            borderWidth: 1,
            backgroundColor: tileBg,
            borderColor: warm.glassEdge,
            alignItems: "center",
            justifyContent: "center",
        }, children: _jsx(Icon, { name: icon, size: 18, color: colors.text }) }));
    const renderSwitch = (testID, value, label, onChange) => SettingsSwitch ? (_jsx(SettingsSwitch, { testID: testID, value: value, disabled: busy, label: label, onChange: onChange })) : (_jsx(Switch, { testID: testID, value: value, disabled: busy, accessibilityLabel: label, onValueChange: onChange }));
    return (_jsxs(View, { testID: "agent-models-section", style: { gap: 8 }, children: [_jsx(Text, { accessibilityRole: "header", style: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.7, paddingHorizontal: 6, color: colors.textSecondary }, children: "MODELS" }), brain === null
                ? wrapCard(_jsxs(View, { style: { paddingHorizontal: 14, paddingVertical: 14, gap: 3 }, children: [_jsx(Text, { style: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }, children: "Model roles unavailable" }), _jsx(Text, { style: { fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }, children: "Update your server to configure per-agent model roles." })] }))
                : wrapCard(_jsxs(_Fragment, { children: [_jsx(RoleRow, { testID: "agent-role-primary", title: ROLE_COPY.primary.title, subtitle: ROLE_COPY.primary.subtitle, value: primary.summary, brand: primary.brand, tileBg: tileBg, edgeColor: warm.glassEdge, ui: ui, onPress: () => onOpenRole("primary") }), _jsxs(View, { testID: "agent-low-effort-row", style: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }, children: [renderTile("flash-outline"), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }, children: "Fast background checks" }), _jsx(Text, { numberOfLines: 2, style: { fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }, children: "Use Low thinking on quiet watch & event checks" })] }), renderSwitch("agent-low-effort-switch", lowEffortEvents, "Fast background checks", onToggleLowEffort)] }), _jsx(RoleRow, { testID: "agent-role-work", title: ROLE_COPY.work.title, subtitle: ROLE_COPY.work.subtitle, value: work.summary, brand: work.brand ?? primary.brand, tileBg: tileBg, edgeColor: warm.glassEdge, ui: ui, onPress: () => onOpenRole("work") }), _jsxs(View, { testID: "agent-strict-provider-row", style: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }, children: [renderTile("lock-closed-outline"), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }, children: "Stay on selected provider" }), _jsx(Text, { numberOfLines: 2, style: { fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }, children: "Never fall back to another AI provider" })] }), renderSwitch("agent-strict-provider-switch", strictProvider, "Stay on selected provider", onToggleStrictProvider)] })] })), error ? (_jsx(Text, { testID: "agent-models-error", variant: "footnote", tone: "danger", style: { paddingHorizontal: 6 }, children: error })) : null] }));
}
function RoleRow({ testID, title, subtitle, value, brand, tileBg, edgeColor, ui, onPress, }) {
    const { colors } = resolveAgentsMobileTheme(ui.theme);
    const { BrandLogo, Icon, Pressable, Text, View } = ui;
    return (_jsxs(Pressable, { testID: testID, onPress: onPress, accessibilityRole: "button", accessibilityLabel: `${title}, ${value}. ${subtitle}`, style: ({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            backgroundColor: pressed ? colors.surfaceL3 : "transparent",
        }), children: [_jsx(View, { style: {
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    borderWidth: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: tileBg,
                    borderColor: edgeColor,
                }, children: brand && BrandLogo ? (_jsx(BrandLogo, { brand: brand, size: 20, ink: colors.text })) : (_jsx(Icon, { name: "hardware-chip-outline", size: 19, color: colors.text })) }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { numberOfLines: 1, style: { fontSize: 15, lineHeight: 20, fontWeight: "600", letterSpacing: -0.25, color: colors.text }, children: title }), _jsx(Text, { numberOfLines: 2, style: { fontSize: 12.5, lineHeight: 17, marginTop: 2, color: colors.textSecondary }, children: subtitle }), _jsx(View, { style: { flexDirection: "row", marginTop: 7 }, children: _jsx(View, { style: {
                                borderRadius: 999,
                                borderWidth: 1,
                                paddingHorizontal: 10,
                                paddingVertical: 3.5,
                                maxWidth: "100%",
                                backgroundColor: colors.surfaceL3,
                                borderColor: edgeColor,
                            }, children: _jsx(Text, { numberOfLines: 1, style: { fontSize: 12.5, lineHeight: 16, fontWeight: "600", letterSpacing: -0.15, color: colors.text }, children: value }) }) })] }), _jsx(Icon, { name: "chevron-forward", size: 17, color: colors.textTertiary })] }));
}
/** Wired `MODELS` section backed by `AgentsMobileHost` (`client.getBrainOrNull` / `client.setBrain`). */
export function AgentModelsSection({ agentId, room, enabled = true, initialBrain, instances: instancesProp, host: hostOverride, }) {
    const host = useAgentsMobileHost(hostOverride);
    const [brain, setBrain] = useState(initialBrain);
    const [instances, setInstances] = useState(instancesProp ?? host.pickerInstances ?? []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [pickingRole, setPickingRole] = useState(null);
    useEffect(() => {
        if (!enabled)
            return;
        let active = true;
        const loadBrain = host.fetchAgentBrain
            ? host.fetchAgentBrain(agentId)
            : host.client
                ? host.client.getBrainOrNull(agentId)
                : Promise.resolve(initialBrain ?? null);
        loadBrain
            .then((next) => {
            if (active)
                setBrain(next);
        })
            .catch(() => {
            if (active)
                setBrain(null);
        });
        if (instancesProp === undefined && host.fetchPickerInstances) {
            host
                .fetchPickerInstances(room)
                .then((next) => {
                if (active)
                    setInstances(next);
            })
                .catch(() => undefined);
        }
        return () => {
            active = false;
        };
    }, [agentId, enabled, host, initialBrain, instancesProp, room]);
    const resolvedInstances = instancesProp ?? instances;
    if (brain === undefined)
        return null;
    const primary = parseRoleSelection(brain?.primary, brain?.options, resolvedInstances);
    const work = parseRoleSelection(brain?.work, brain?.workOptions, resolvedInstances);
    const activeRole = pickingRole ?? "primary";
    const activeSummary = activeRole === "primary" ? primary : work;
    const activeDriver = activeRole === "primary" ? brain?.primary?.driver : brain?.work?.driver;
    const saveBrain = (write, onSuccess) => {
        if (!host.client)
            return;
        setBusy(true);
        setError(null);
        host.client
            .setBrain(agentId, write)
            .then((updated) => {
            setBrain(updated);
            onSuccess?.();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not update model settings.");
        })
            .finally(() => {
            setBusy(false);
        });
    };
    return (_jsxs(_Fragment, { children: [_jsx(AgentModelsSectionView, { brain: brain, instances: resolvedInstances, busy: busy, error: error, ui: host.ui, onOpenRole: (role) => setPickingRole(role), onToggleLowEffort: (value) => {
                    if (!brain)
                        return;
                    saveBrain({
                        primary: brain.primary ?? null,
                        policyId: brain.policyId ?? null,
                        options: brain.options ?? {},
                        lowEffortEvents: value,
                        mode: brain.mode ?? null,
                    });
                }, onToggleStrictProvider: (value) => {
                    if (!brain)
                        return;
                    saveBrain({
                        primary: brain.primary ?? null,
                        policyId: brain.policyId ?? null,
                        options: brain.options ?? {},
                        strictProvider: value,
                        mode: brain.mode ?? null,
                    });
                } }), brain ? (_jsx(RoleModelPickerSheet, { visible: pickingRole !== null, role: activeRole, instances: resolvedInstances, selectedModelId: activeSummary.baseModelId, selectedDriver: activeDriver, selectedThinkingLevel: activeSummary.thinkingLevel, busy: busy, ui: host.ui, host: host, onClose: () => setPickingRole(null), onPick: (picked) => {
                    saveBrain(buildRoleBrainWrite(brain, activeRole, picked));
                }, onClearWork: activeRole === "work"
                    ? () => {
                        saveBrain({
                            primary: brain.primary ?? null,
                            policyId: brain.policyId ?? null,
                            options: brain.options ?? {},
                            work: null,
                            mode: brain.mode ?? null,
                        }, () => setPickingRole(null));
                    }
                    : undefined })) : null] }));
}
