import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { ESCALATION_OPTIONS, LIMIT_PRESETS, NOTIFICATION_OPTIONS, availabilityLabel, brakeLabel, formatMonthlyLimitSummary, formatUsdFromCents, modeBadgeLabel, notificationLabel, } from "./agentInfoModel.js";
import { formatBrainSummaryForRow } from "./modelPickerDial.js";
import { TeammateAvatar, castRoleFor } from "./TeammateAvatar.js";
import { resolveAgentsMobileTheme, triggerAgentsAlert, useAgentsMobileHost, useAgentsSafeAreaInsets, useOptionalAgentsMobileHost, } from "./types.js";
const MEMORY_NOTES_ICON = ["doc", "ument-text-outline"].join("");
const MODE_OPTIONS = [
    { value: "active", label: modeBadgeLabel("active") },
    { value: "listen", label: modeBadgeLabel("listen") },
    { value: "mention", label: modeBadgeLabel("mention") },
];
function SegmentedControl({ ui, options, value, onChange, accessibilityLabel, }) {
    if (ui.Segmented) {
        const Segmented = ui.Segmented;
        return _jsx(Segmented, { options: options, value: value, onChange: (next) => onChange(next), accessibilityLabel: accessibilityLabel });
    }
    const { colors, hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
    const { Pressable, Text, View } = ui;
    return (_jsx(View, { accessibilityRole: "radiogroup", accessibilityLabel: accessibilityLabel, style: {
            flexDirection: "row",
            gap: 4,
            padding: 3,
            borderRadius: 12,
            backgroundColor: colors.surfaceL2,
            borderWidth: hairlineWidth,
            borderColor: colors.borderDefault,
        }, children: options.map((opt) => {
            const active = opt.value === value;
            return (_jsx(Pressable, { onPress: () => onChange(opt.value), accessibilityRole: "radio", accessibilityState: { checked: active }, style: {
                    flex: 1,
                    minHeight: 32,
                    borderRadius: 9,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active ? colors.brand : "transparent",
                    paddingHorizontal: 8,
                }, children: _jsx(Text, { style: { fontSize: 12.5, fontWeight: "600", color: active ? colors.onBrand : colors.textSecondary }, children: opt.label }) }, opt.value));
        }) }));
}
/**
 * Pure presentation for Agent Info (Top View + Scrolled Controls & Groups in Common).
 * Full Morning Light & Evening Dark parity via injected `AgentsMobileUiKit`.
 */
export function AgentInfoContent({ info, busy = false, onMessage, onVoice, onSearch, onUpdate, onOpenApprovals, onOpenModelCompute, onOpenGroup, onChangeGroupMode, onAddToGroup, ui: uiOverride, }) {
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
    const [expanded, setExpanded] = useState("none");
    const [addGroupOpen, setAddGroupOpen] = useState(false);
    const [customLimit, setCustomLimit] = useState(info.monthlyLimit.limitCents != null ? String(info.monthlyLimit.limitCents / 100) : "");
    const isMain = info.id === "main";
    const cardBg = scheme === "dark" ? colors.surfaceL1 : colors.surface;
    const groups = info.groupsInCommon ?? [];
    const available = info.availableGroups ?? [];
    const appItems = info.appsTools.items ?? [];
    const availDotColor = info.availabilityStatus === "active"
        ? colors.statusSuccess
        : info.availabilityStatus === "busy"
            ? colors.statusInfo
            : info.availabilityStatus === "idle"
                ? colors.statusWarning
                : colors.textTertiary;
    const quickActions = [
        { id: "message", label: "Message", icon: "chatbubble-outline", onPress: onMessage },
        { id: "voice", label: "Voice", icon: "mic-outline", onPress: onVoice },
        { id: "search", label: "Search", icon: "search-outline", onPress: onSearch },
    ];
    const countRows = [
        { id: "threads", label: "Threads & tasks", icon: "git-branch-outline", value: String(info.counts.threads) },
        { id: "media", label: "Media, files and links", icon: "images-outline", value: String(info.counts.media) },
        { id: "memory", label: "Memory", icon: MEMORY_NOTES_ICON, value: `${info.counts.memory} notes` },
        { id: "starred", label: "Starred", icon: "star-outline", value: String(info.counts.starred) },
    ];
    const saveRole = () => {
        const patch = {};
        const nextRole = roleDraft.trim() || null;
        if (nextRole !== (info.role ?? null))
            patch.role = nextRole;
        if (!isMain) {
            const nextInstr = instructionsDraft.trim() || null;
            if (nextInstr !== (info.instructions ?? null))
                patch.instructions = nextInstr;
        }
        if (Object.keys(patch).length > 0)
            onUpdate(patch);
        setEditingRole(false);
    };
    const toggleExpand = (key) => setExpanded((cur) => (cur === key ? "none" : key));
    const renderInput = (props) => TextField ? (_jsx(TextField, { testID: props.testID, value: props.value, onChangeText: props.onChangeText, placeholder: props.placeholder, accessibilityLabel: props.accessibilityLabel, multiline: props.multiline, keyboardType: props.keyboardType, style: props.flex ? { flex: 1, minWidth: 0 } : undefined })) : (_jsx(TextInput, { testID: props.testID, value: props.value, onChangeText: props.onChangeText, placeholder: props.placeholder, placeholderTextColor: colors.textTertiary, accessibilityLabel: props.accessibilityLabel, multiline: props.multiline, keyboardType: props.keyboardType, style: {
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
        } }));
    return (_jsxs(View, { testID: "agent-info-content", style: { flexDirection: "column", gap: spacing.lg }, children: [_jsxs(View, { style: { alignItems: "center", gap: 8 }, children: [_jsxs(View, { testID: "agent-info-availability", style: {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                            borderWidth: hairlineWidth,
                            backgroundColor: cardBg,
                            borderColor: scheme === "dark" ? warm.glassEdge : colors.borderDefault,
                        }, children: [_jsx(View, { style: { width: 7, height: 7, borderRadius: 4, backgroundColor: availDotColor } }), _jsx(Text, { style: { fontSize: 12, lineHeight: 15, fontWeight: "600", color: colors.text }, children: availabilityLabel(info.availabilityStatus) })] }), _jsx(TeammateAvatar, { role: castRoleFor({ id: info.id, name: info.name, lead: isMain }), name: info.name, lead: isMain, state: !info.active ? "sleep" : info.availabilityStatus === "busy" ? "working" : "idle", size: 72, ui: ui }), _jsx(Text, { variant: "largeTitle", style: { textAlign: "center" }, children: info.name }), _jsx(Text, { variant: "callout", tone: "secondary", style: { textAlign: "center" }, children: [info.role, `${info.homeSpaceName} space`].filter(Boolean).join(" · ") })] }), _jsx(View, { testID: "agent-info-quick-actions", style: { flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 12 }, children: quickActions.map((a) => (_jsxs(Pressable, { testID: `agent-action-${a.id}`, onPress: a.onPress, accessibilityRole: "button", accessibilityLabel: a.label, style: ({ pressed }) => ({ alignItems: "center", gap: 6, minWidth: 68, opacity: pressed ? 0.7 : 1 }), children: [_jsx(View, { style: {
                                width: 48,
                                height: 48,
                                borderRadius: 24,
                                borderWidth: hairlineWidth,
                                alignItems: "center",
                                justifyContent: "center",
                                backgroundColor: cardBg,
                                borderColor: scheme === "dark" ? warm.glassEdge : colors.borderDefault,
                            }, children: _jsx(Icon, { name: a.icon, size: 20, color: colors.text }) }), _jsx(Text, { variant: "caption", tone: "secondary", weight: "500", children: a.label })] }, a.id))) }), _jsx(View, { testID: "agent-info-counts", style: {
                    borderWidth: hairlineWidth,
                    overflow: "hidden",
                    backgroundColor: cardBg,
                    borderColor: colors.borderDefault,
                    borderRadius: radii.lg,
                }, children: countRows.map((row, idx) => (_jsxs(View, { style: {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        paddingHorizontal: 14,
                        paddingVertical: 13,
                        borderTopWidth: idx > 0 ? hairlineWidth : 0,
                        borderTopColor: colors.borderLight,
                    }, children: [_jsx(Icon, { name: row.icon, size: 18, color: colors.textSecondary }), _jsx(Text, { style: { flex: 1, minWidth: 0 }, children: row.label }), _jsx(Text, { tone: "secondary", weight: "500", children: row.value })] }, row.id))) }), _jsx(View, { style: {
                    borderWidth: hairlineWidth,
                    overflow: "hidden",
                    backgroundColor: cardBg,
                    borderColor: colors.borderDefault,
                    borderRadius: radii.lg,
                }, children: editingRole ? (_jsxs(View, { testID: "agent-role-editor", style: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 }, children: [_jsx(Text, { variant: "footnote", weight: "600", tone: "secondary", children: "Role subtitle" }), renderInput({
                            testID: "agent-role-input",
                            value: roleDraft,
                            onChangeText: setRoleDraft,
                            placeholder: "e.g. Architect",
                            accessibilityLabel: "Role subtitle",
                        }), !isMain ? (_jsxs(_Fragment, { children: [_jsx(Text, { variant: "footnote", weight: "600", tone: "secondary", children: "Instructions" }), renderInput({
                                    testID: "agent-instructions-input",
                                    value: instructionsDraft,
                                    onChangeText: setInstructionsDraft,
                                    placeholder: "How this agent should approach tasks…",
                                    accessibilityLabel: "Instructions",
                                    multiline: true,
                                })] })) : (_jsx(Text, { variant: "caption", tone: "tertiary", children: "Main assistant uses your global preferences." })), _jsxs(View, { style: { flexDirection: "row", justifyContent: "flex-end", gap: 8 }, children: [_jsx(Button, { label: "Cancel", variant: "secondary", onPress: () => setEditingRole(false) }), _jsx(Button, { label: "Save", loading: busy, onPress: saveRole })] })] })) : (_jsxs(Pressable, { testID: "agent-role-row", onPress: () => {
                        setRoleDraft(info.role ?? "");
                        setInstructionsDraft(info.instructions ?? "");
                        setEditingRole(true);
                    }, style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        paddingHorizontal: 14,
                        paddingVertical: 13,
                        backgroundColor: pressed ? colors.surfaceL3 : "transparent",
                    }), accessibilityRole: "button", children: [_jsx(Icon, { name: "person-outline", size: 18, color: colors.textSecondary }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { weight: "500", children: "Role & instructions" }), _jsx(Text, { variant: "footnote", tone: "secondary", numberOfLines: 2, children: info.role || info.instructions || "Add a role or instructions…" })] }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] })) }), _jsxs(View, { style: {
                    borderWidth: hairlineWidth,
                    overflow: "hidden",
                    backgroundColor: cardBg,
                    borderColor: colors.borderDefault,
                    borderRadius: radii.lg,
                }, children: [_jsxs(Pressable, { onPress: () => toggleExpand("apps"), style: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13 }, accessibilityRole: "button", children: [_jsx(Icon, { name: "grid-outline", size: 18, color: colors.textSecondary }), _jsx(Text, { style: { flex: 1, minWidth: 0 }, children: "Apps & tools" }), _jsx(Text, { tone: "secondary", children: `${info.appsTools.count} apps` }), _jsx(Icon, { name: expanded === "apps" ? "chevron-down" : "chevron-forward", size: 16, color: colors.textTertiary })] }), expanded === "apps" ? (_jsx(View, { style: {
                            paddingHorizontal: 14,
                            paddingVertical: 12,
                            gap: 10,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, children: appItems.length === 0 ? (_jsx(Text, { variant: "footnote", tone: "tertiary", children: "No connected apps or tools yet." })) : (appItems.map((item) => (_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsx(View, { style: {
                                        width: 7,
                                        height: 7,
                                        borderRadius: 4,
                                        backgroundColor: item.connected ? colors.statusSuccess : colors.textTertiary,
                                    } }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { variant: "footnote", weight: "500", children: item.name }), _jsx(Text, { variant: "caption", tone: "tertiary", children: [item.kind, item.subtitle].filter(Boolean).join(" · ") })] })] }, `${item.kind}:${item.name}`)))) })) : null, _jsxs(Pressable, { onPress: () => toggleExpand("approvals"), style: {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            paddingHorizontal: 14,
                            paddingVertical: 13,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, accessibilityRole: "button", children: [_jsx(Icon, { name: "shield-checkmark-outline", size: 18, color: colors.textSecondary }), _jsx(Text, { style: { flex: 1, minWidth: 0 }, children: "Approvals & limits" }), _jsx(Text, { tone: "secondary", children: info.approvalsLimits.summary }), _jsx(Icon, { name: expanded === "approvals" ? "chevron-down" : "chevron-forward", size: 16, color: colors.textTertiary })] }), expanded === "approvals" ? (_jsxs(View, { style: {
                            paddingHorizontal: 14,
                            paddingVertical: 12,
                            gap: 10,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, children: [info.approvalsLimits.pendingApprovals > 0 ? (_jsx(Button, { label: `Review ${info.approvalsLimits.pendingApprovals} pending`, variant: "secondary", onPress: onOpenApprovals })) : null, _jsx(Text, { variant: "footnote", weight: "600", tone: "secondary", children: "Escalation policy" }), _jsx(SegmentedControl, { ui: ui, accessibilityLabel: "Escalation policy", value: info.approvalsLimits.escalationPolicy, onChange: (escalationPolicy) => onUpdate({ escalationPolicy }), options: ESCALATION_OPTIONS }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsx(Text, { variant: "footnote", style: { flex: 1, minWidth: 0 }, children: "Max concurrent threads" }), _jsx(Pressable, { onPress: () => info.approvalsLimits.maxConcurrentThreads > 1 &&
                                            onUpdate({ maxConcurrentThreads: info.approvalsLimits.maxConcurrentThreads - 1 }), style: {
                                            width: 28,
                                            height: 28,
                                            borderRadius: 14,
                                            borderWidth: 1,
                                            borderColor: colors.borderDefault,
                                            alignItems: "center",
                                            justifyContent: "center",
                                        }, accessibilityLabel: "Decrease max concurrent threads", children: _jsx(Icon, { name: "remove", size: 14, color: colors.text }) }), _jsx(Text, { weight: "600", style: { minWidth: 22, textAlign: "center" }, children: info.approvalsLimits.maxConcurrentThreads }), _jsx(Pressable, { onPress: () => info.approvalsLimits.maxConcurrentThreads < 32 &&
                                            onUpdate({ maxConcurrentThreads: info.approvalsLimits.maxConcurrentThreads + 1 }), style: {
                                            width: 28,
                                            height: 28,
                                            borderRadius: 14,
                                            borderWidth: 1,
                                            borderColor: colors.borderDefault,
                                            alignItems: "center",
                                            justifyContent: "center",
                                        }, accessibilityLabel: "Increase max concurrent threads", children: _jsx(Icon, { name: "add", size: 14, color: colors.text }) })] }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsx(Text, { variant: "footnote", style: { flex: 1, minWidth: 0 }, children: "Allow worker shell commands" }), _jsx(Switch, { value: info.approvalsLimits.workerShell, disabled: busy, onValueChange: (workerShell) => onUpdate({ workerShell }), accessibilityLabel: "Allow worker shell commands" })] })] })) : null, _jsxs(View, { style: {
                            paddingHorizontal: 14,
                            paddingVertical: 12,
                            gap: 10,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [_jsx(Icon, { name: "notifications-outline", size: 18, color: colors.textSecondary }), _jsx(Text, { style: { flex: 1, minWidth: 0 }, children: "Notifications" }), _jsx(Text, { tone: "secondary", children: notificationLabel(info.notifications) })] }), _jsx(SegmentedControl, { ui: ui, accessibilityLabel: "Agent notifications", value: info.notifications, onChange: (notifications) => onUpdate({ notifications }), options: NOTIFICATION_OPTIONS })] }), _jsxs(Pressable, { testID: "agent-model-compute-row", onPress: () => onOpenModelCompute?.(), style: {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            paddingHorizontal: 14,
                            paddingVertical: 13,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, accessibilityRole: "button", children: [_jsx(Icon, { name: "hardware-chip-outline", size: 18, color: colors.textSecondary }), _jsx(Text, { style: { flex: 1, minWidth: 0 }, children: "Model & compute" }), _jsx(Text, { tone: "secondary", numberOfLines: 1, style: { maxWidth: 140 }, children: info.modelCompute.brain ? formatBrainSummaryForRow(info.modelCompute.brain, []) : info.modelCompute.label || "Auto" }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] }), _jsxs(Pressable, { onPress: () => toggleExpand("limit"), style: {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            paddingHorizontal: 14,
                            paddingVertical: 13,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, accessibilityRole: "button", children: [_jsx(Icon, { name: "card-outline", size: 18, color: colors.textSecondary }), _jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsx(Text, { children: "Monthly limit" }), _jsx(Text, { variant: "caption", tone: "tertiary", children: brakeLabel(info.monthlyLimit.brake) })] }), _jsx(Text, { tone: "secondary", children: formatMonthlyLimitSummary(info.monthlyLimit) }), _jsx(Icon, { name: expanded === "limit" ? "chevron-down" : "chevron-forward", size: 16, color: colors.textTertiary })] }), expanded === "limit" ? (_jsxs(View, { style: {
                            paddingHorizontal: 14,
                            paddingVertical: 12,
                            gap: 10,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, children: [info.monthlyLimit.utilizationPct != null ? (ProgressBar ? (_jsx(ProgressBar, { value: Math.min(1, info.monthlyLimit.utilizationPct / 100) })) : (_jsx(View, { style: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceL2, overflow: "hidden" }, children: _jsx(View, { style: {
                                        height: "100%",
                                        width: `${Math.min(100, Math.max(0, Math.round(info.monthlyLimit.utilizationPct)))}%`,
                                        backgroundColor: colors.brand,
                                    } }) }))) : null, _jsx(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, children: LIMIT_PRESETS.map((p) => {
                                    const active = info.monthlyLimit.limitCents === p.cents;
                                    return (_jsx(Pressable, { onPress: () => onUpdate({ monthlyLimitCents: p.cents }), style: {
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                            borderRadius: 999,
                                            borderWidth: hairlineWidth,
                                            backgroundColor: active ? colors.text : colors.surfaceL2,
                                            borderColor: active ? colors.text : colors.borderDefault,
                                        }, children: _jsx(Text, { style: { fontSize: 12, fontWeight: "600", color: active ? colors.background : colors.textSecondary }, children: p.label }) }, p.label));
                                }) }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 10 }, children: [renderInput({
                                        value: customLimit,
                                        onChangeText: setCustomLimit,
                                        placeholder: "Custom USD",
                                        keyboardType: "decimal-pad",
                                        accessibilityLabel: "Custom monthly limit USD",
                                        flex: true,
                                    }), _jsx(Button, { label: "Set", onPress: () => {
                                            const parsed = Number(customLimit.trim());
                                            if (!customLimit.trim())
                                                onUpdate({ monthlyLimitCents: null });
                                            else if (Number.isFinite(parsed) && parsed >= 0)
                                                onUpdate({ monthlyLimitCents: Math.round(parsed * 100) });
                                        } })] }), _jsx(Text, { variant: "caption", tone: "tertiary", children: `Spent ${formatUsdFromCents(info.monthlyLimit.spentCents)} · ${info.monthlyLimit.periodMonth}` })] })) : null, _jsxs(View, { style: {
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            paddingHorizontal: 14,
                            paddingVertical: 13,
                            borderTopWidth: hairlineWidth,
                            borderTopColor: colors.borderLight,
                        }, children: [_jsx(Icon, { name: "checkmark-circle", size: 18, color: info.active ? colors.statusSuccess : colors.textTertiary }), _jsx(Text, { style: { flex: 1, minWidth: 0 }, children: "Active" }), _jsx(Switch, { testID: "agent-info-active-switch", value: info.active, disabled: busy || isMain, onValueChange: (active) => onUpdate({ active }), accessibilityLabel: `${info.name} active` })] })] }), _jsxs(View, { testID: "agent-groups-in-common", style: { gap: 8 }, children: [_jsx(View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 }, children: _jsx(Text, { variant: "headline", children: `${groups.length} ${groups.length === 1 ? "group" : "groups"} in common` }) }), _jsxs(View, { style: {
                            borderWidth: hairlineWidth,
                            overflow: "hidden",
                            backgroundColor: cardBg,
                            borderColor: colors.borderDefault,
                            borderRadius: radii.lg,
                        }, children: [_jsxs(Pressable, { testID: "agent-add-to-group-btn", onPress: () => setAddGroupOpen(true), style: ({ pressed }) => ({
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 12,
                                    paddingHorizontal: 14,
                                    paddingVertical: 13,
                                    backgroundColor: pressed ? colors.surfaceL3 : "transparent",
                                }), accessibilityRole: "button", children: [_jsx(View, { style: {
                                            width: 36,
                                            height: 36,
                                            borderRadius: 10,
                                            borderWidth: hairlineWidth,
                                            alignItems: "center",
                                            justifyContent: "center",
                                            backgroundColor: colors.statusWarningBg,
                                            borderColor: colors.statusWarning,
                                        }, children: _jsx(Icon, { name: "add", size: 20, color: colors.statusWarningText }) }), _jsx(Text, { weight: "600", style: { flex: 1, minWidth: 0 }, children: "Add to a group" }), _jsx(Icon, { name: "chevron-forward", size: 16, color: colors.textTertiary })] }), groups.map((g) => (_jsxs(View, { testID: `agent-common-group-${g.room}`, style: {
                                    paddingHorizontal: 14,
                                    paddingVertical: 12,
                                    gap: 8,
                                    borderTopWidth: hairlineWidth,
                                    borderTopColor: colors.borderLight,
                                }, children: [_jsxs(Pressable, { onPress: () => onOpenGroup(g), style: { flexDirection: "row", alignItems: "center", gap: 10 }, accessibilityRole: "button", children: [_jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 6 }, children: [_jsx(Text, { weight: "500", numberOfLines: 1, style: { flexShrink: 1 }, children: g.name }), g.isGuest ? (_jsx(View, { style: {
                                                                    paddingHorizontal: 8,
                                                                    paddingVertical: 3,
                                                                    borderRadius: 999,
                                                                    borderWidth: hairlineWidth,
                                                                    backgroundColor: colors.statusErrorBg,
                                                                    borderColor: colors.statusError,
                                                                }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusErrorText }, children: "Guest" }) })) : null, g.isLead ? (_jsx(View, { style: {
                                                                    paddingHorizontal: 8,
                                                                    paddingVertical: 3,
                                                                    borderRadius: 999,
                                                                    borderWidth: hairlineWidth,
                                                                    backgroundColor: colors.statusWarningBg,
                                                                    borderColor: colors.statusWarning,
                                                                }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusWarningText }, children: "Lead" }) })) : null] }), _jsx(Text, { variant: "footnote", tone: "secondary", numberOfLines: 1, children: `${g.spaceName} · ${g.memberCount} members` })] }), _jsx(View, { style: {
                                                    paddingHorizontal: 8,
                                                    paddingVertical: 3,
                                                    borderRadius: 999,
                                                    borderWidth: hairlineWidth,
                                                    backgroundColor: colors.surfaceL2,
                                                    borderColor: colors.borderDefault,
                                                }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.textSecondary }, children: modeBadgeLabel(g.mode) }) })] }), _jsx(SegmentedControl, { ui: ui, accessibilityLabel: `${info.name} mode in ${g.name}`, value: g.mode, onChange: (nextMode) => {
                                            if (nextMode !== g.mode)
                                                onChangeGroupMode(g, nextMode);
                                        }, options: MODE_OPTIONS })] }, g.room)))] })] }), _jsx(Sheet, { visible: addGroupOpen, title: "Add to a group", onClose: () => setAddGroupOpen(false), right: { label: "Done", onPress: () => setAddGroupOpen(false) }, children: _jsx(ScrollView, { contentContainerStyle: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm }, children: available.length === 0 ? (_jsx(Text, { variant: "footnote", tone: "tertiary", style: { paddingVertical: spacing.md }, children: `${info.name} is already in every available group.` })) : (available.map((g) => (_jsxs(Pressable, { testID: `agent-add-group-option-${g.room}`, onPress: () => {
                            onAddToGroup(g);
                            setAddGroupOpen(false);
                        }, style: ({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                            padding: 12,
                            borderWidth: hairlineWidth,
                            backgroundColor: pressed ? colors.surfaceL3 : cardBg,
                            borderColor: colors.borderDefault,
                            borderRadius: radii.md,
                        }), accessibilityRole: "button", children: [_jsxs(View, { style: { flex: 1, minWidth: 0 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 6 }, children: [_jsx(Text, { weight: "500", children: g.name }), g.wouldJoinAsGuest ? (_jsx(View, { style: {
                                                    paddingHorizontal: 8,
                                                    paddingVertical: 3,
                                                    borderRadius: 999,
                                                    borderWidth: hairlineWidth,
                                                    backgroundColor: colors.statusErrorBg,
                                                    borderColor: colors.statusError,
                                                }, children: _jsx(Text, { style: { fontSize: 11, lineHeight: 13, fontWeight: "600", color: colors.statusErrorText }, children: "Guest" }) })) : null] }), _jsx(Text, { variant: "caption", tone: "secondary", children: g.wouldJoinAsGuest ? `${g.spaceName} · Guest — isolated to this group` : `${g.spaceName} · ${g.memberCount} members` })] }), _jsx(Text, { weight: "600", style: {
                                    color: warm.sunInk,
                                    backgroundColor: warm.sun,
                                    paddingHorizontal: 10,
                                    paddingVertical: 4,
                                    borderRadius: 999,
                                    fontSize: 12,
                                }, children: "+ Add" })] }, g.room)))) }) })] }));
}
/** Connected Agent Info screen backed by `AgentsMobileHost`. */
export function AgentInfoScreen({ id, room, initialInfo = null, host: hostOverride }) {
    const host = useAgentsMobileHost(hostOverride);
    const { ui } = host;
    const { colors, spacing } = resolveAgentsMobileTheme(ui.theme);
    const insets = useAgentsSafeAreaInsets(ui);
    const { ActivityIndicator, Button, ErrorState, GlassCircle, Icon, Loading, Pressable, ScrollView, Text, View, WarmGlow } = ui;
    const [info, setInfo] = useState(initialInfo);
    const [loading, setLoading] = useState(initialInfo === null);
    const [error, setError] = useState(null);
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
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not load agent info.");
        }
        finally {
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
        return Loading ? (_jsx(Loading, { label: "Loading agent info" })) : (_jsx(View, { style: { flex: 1, alignItems: "center", justifyContent: "center" }, children: _jsx(ActivityIndicator, { size: "small", color: colors.accent }) }));
    }
    if (error && !info) {
        return ErrorState ? (_jsx(ErrorState, { message: error, onRetry: () => {
                loadInfo().catch(() => undefined);
            } })) : (_jsxs(View, { style: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md }, children: [_jsx(Text, { tone: "danger", children: error }), _jsx(Button, { label: "Retry", onPress: () => {
                        loadInfo().catch(() => undefined);
                    } })] }));
    }
    if (!info)
        return null;
    const openDm = () => {
        if (info.dmRoomId != null) {
            host.navigation.openRoom(info.dmRoomId);
            return;
        }
        if (!host.client)
            return;
        host.client
            .openDm(info.id)
            .then((res) => {
            if (res.dmRoomId != null)
                host.navigation.openRoom(res.dmRoomId);
        })
            .catch((err) => triggerAgentsAlert(host, "Couldn't open chat", err instanceof Error ? err.message : "Try again."));
    };
    return (_jsxs(View, { style: { flex: 1, backgroundColor: colors.background }, children: [WarmGlow ? _jsx(WarmGlow, { height: 260 }) : null, _jsxs(View, { style: {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    zIndex: 10,
                    paddingTop: Math.max(insets.top, 12) + 4,
                    paddingHorizontal: spacing.lg,
                }, children: [GlassCircle ? (_jsx(GlassCircle, { icon: "chevron-back", label: "Back", onPress: () => host.navigation.goBack() })) : (_jsx(Pressable, { onPress: () => host.navigation.goBack(), accessibilityRole: "button", accessibilityLabel: "Back", children: _jsx(Icon, { name: "chevron-back", size: 22, color: colors.text }) })), _jsx(Text, { weight: "600", children: "Agent info" }), _jsx(View, { style: { width: 40 } })] }), _jsx(ScrollView, { refreshing: pull.refreshing, onRefresh: pull.onRefresh, contentContainerStyle: {
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.md,
                    paddingBottom: Math.max(insets.bottom, 16) + spacing.xl,
                }, children: _jsx(AgentInfoContent, { info: info, busy: busy, ui: ui, onMessage: openDm, onVoice: openDm, onSearch: openDm, onUpdate: (patch) => {
                        if (!host.client)
                            return;
                        setBusy(true);
                        host.client
                            .updateInfo(info.id, patch)
                            .then((updated) => {
                            setInfo(updated);
                            host.store?.upsertAgentInfo(updated);
                        })
                            .catch((err) => triggerAgentsAlert(host, "Couldn't update agent", err instanceof Error ? err.message : "Try again."))
                            .finally(() => setBusy(false));
                    }, onOpenApprovals: () => {
                        if (host.navigation.openApprovals) {
                            host.navigation.openApprovals({ agent: info.id });
                        }
                        else {
                            host.navigation.navigate("Approvals", { agent: info.id });
                        }
                    }, onOpenModelCompute: () => host.navigation.openAgentThinking({
                        id: info.id,
                        name: info.name,
                        room: info.dmRoomId ?? room,
                    }), onOpenGroup: (g) => host.navigation.openRoom(g.room), onChangeGroupMode: (g, mode) => {
                        if (!host.updateGroupMemberMode)
                            return;
                        setBusy(true);
                        host
                            .updateGroupMemberMode(g.room, info.id, mode)
                            .then(() => loadInfo())
                            .catch((err) => triggerAgentsAlert(host, "Couldn't change mode", err instanceof Error ? err.message : "Try again."))
                            .finally(() => setBusy(false));
                    }, onAddToGroup: (g) => {
                        if (!host.client)
                            return;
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
                            .catch((err) => triggerAgentsAlert(host, "Couldn't add to group", err instanceof Error ? err.message : "Try again."))
                            .finally(() => setBusy(false));
                    } }) })] }));
}
