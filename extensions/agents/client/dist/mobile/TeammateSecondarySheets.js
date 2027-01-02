import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { AgentModelsSection } from "./AgentModelsSection.js";
import { CONFIGURABLE_KINDS, FIXED_CORE_KINDS, buildOrgTree, kindName, policyTarget, removeAgentRequester, requestersForAgent, setPolicyMode, togglePolicyApprover, upsertAgentRequester, } from "./model.js";
import { MONTHLY_LIMIT_PRESETS, formatCompactUsd, spaceNameOf } from "./spaceTeammates.js";
import { resolveAgentsMobileTheme, useOptionalAgentsMobileHost } from "./types.js";
const CHANNEL_KINDS = ["slack", "whatsapp", "app"];
const VISIBILITY_OPTIONS = [
    { mode: "auto", label: "Auto" },
    { mode: "home_direct", label: "Home" },
    { mode: "team_drawer", label: "Drawer" },
];
const ESCALATION_OPTIONS = [
    { policy: "one_hop", label: "1-hop" },
    { policy: "direct_owner", label: "Owner" },
    { policy: "manager_only", label: "Manager" },
];
function approverSubtitle(approver) {
    if (approver.slackWorkspace && approver.slackUser) {
        return `${approver.id} · Slack ${approver.slackWorkspace} / ${approver.slackUser}`;
    }
    return approver.link ? `${approver.id} · signed links` : approver.id;
}
function formatRequesterIdentity(row) {
    if (row.channel_kind && row.workspace && row.user)
        return `${row.channel_kind} · ${row.workspace} / ${row.user}`;
    if (row.channel_kind && row.user)
        return `${row.channel_kind} · ${row.user}`;
    return "Legacy display-name match";
}
function findTreeNode(nodes, id) {
    for (const node of nodes) {
        if (node.agent.id === id)
            return node;
        const found = findTreeNode(node.children, id);
        if (found)
            return found;
    }
    return null;
}
function FallbackPickChip({ ui, label, selected, dim, accessibilityLabel, onPress, }) {
    if (ui.PickChip) {
        const PickChip = ui.PickChip;
        return _jsx(PickChip, { label: label, selected: selected, check: true, dim: dim, accessibilityLabel: accessibilityLabel, onPress: onPress });
    }
    const { colors, hairlineWidth } = resolveAgentsMobileTheme(ui.theme);
    const { Pressable, Text } = ui;
    return (_jsx(Pressable, { onPress: onPress, disabled: dim, accessibilityRole: "button", accessibilityLabel: accessibilityLabel ?? label, accessibilityState: { selected: Boolean(selected), disabled: Boolean(dim) }, style: {
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 999,
            borderWidth: hairlineWidth,
            backgroundColor: selected ? colors.brand : colors.surfaceRaised,
            borderColor: selected ? colors.brand : colors.borderDefault,
            opacity: dim ? 0.5 : 1,
        }, children: _jsx(Text, { style: { fontSize: 13, fontWeight: "600", color: selected ? colors.onBrand : colors.text }, children: label }) }));
}
function FallbackTextField({ ui, value, onChangeText, placeholder, multiline, autoCapitalize, autoCorrect, keyboardType, accessibilityLabel, }) {
    if (ui.TextField) {
        const TextField = ui.TextField;
        return (_jsx(TextField, { value: value, onChangeText: onChangeText, placeholder: placeholder, multiline: multiline, autoCapitalize: autoCapitalize, autoCorrect: autoCorrect, keyboardType: keyboardType, accessibilityLabel: accessibilityLabel }));
    }
    const { colors, hairlineWidth, radii } = resolveAgentsMobileTheme(ui.theme);
    const { TextInput } = ui;
    return (_jsx(TextInput, { value: value, onChangeText: onChangeText, placeholder: placeholder, placeholderTextColor: colors.textTertiary, multiline: multiline, autoCapitalize: autoCapitalize, autoCorrect: autoCorrect, keyboardType: keyboardType, accessibilityLabel: accessibilityLabel, style: {
            borderWidth: hairlineWidth,
            borderColor: colors.borderDefault,
            backgroundColor: colors.surfaceRaised,
            borderRadius: radii.md,
            color: colors.text,
            paddingHorizontal: 12,
            paddingVertical: 10,
            minHeight: multiline ? 84 : 44,
            fontSize: 15,
        } }));
}
function FallbackSection({ ui, title, subtitle, count, children, }) {
    if (ui.Section) {
        const Section = ui.Section;
        return (_jsx(Section, { title: title, subtitle: subtitle, count: count, children: children }));
    }
    const { colors, hairlineWidth, radii } = resolveAgentsMobileTheme(ui.theme);
    const { Card, Text, View } = ui;
    return (_jsxs(View, { style: { gap: 8 }, children: [_jsxs(View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6 }, children: [_jsx(Text, { accessibilityRole: "header", style: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.7, color: colors.textTertiary }, children: count !== undefined ? `${title.toUpperCase()} (${count})` : title.toUpperCase() }), subtitle ? (_jsx(Text, { variant: "caption", tone: "tertiary", children: subtitle })) : null] }), _jsx(Card, { style: {
                    borderRadius: radii.lg,
                    borderWidth: hairlineWidth,
                    borderColor: colors.borderDefault,
                    backgroundColor: colors.surface,
                    overflow: "hidden",
                }, children: children })] }));
}
function FallbackListRow({ ui, icon, title, subtitle, trailing, onPress, }) {
    if (ui.ListRow) {
        const ListRow = ui.ListRow;
        return _jsx(ListRow, { icon: icon, title: title, subtitle: subtitle, trailing: trailing, onPress: onPress });
    }
    const { colors } = resolveAgentsMobileTheme(ui.theme);
    const { Icon, Pressable, Text, View } = ui;
    const content = (_jsxs(View, { style: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }, children: [icon ? _jsx(Icon, { name: icon, size: 18, color: colors.textSecondary }) : null, _jsxs(View, { style: { flex: 1, minWidth: 0, gap: 2 }, children: [_jsx(Text, { weight: "500", children: title }), subtitle ? (_jsx(Text, { variant: "footnote", tone: "secondary", children: subtitle })) : null] }), trailing] }));
    if (onPress) {
        return (_jsx(Pressable, { onPress: onPress, accessibilityRole: "button", children: content }));
    }
    return content;
}
/** Secondary sheet for inspecting and adjusting one teammate's approval rules. */
export function ApprovalsSheet({ visible, agent, policies, approvers, busy = false, error, onSavePolicies, onOpenPendingApprovals, onClose, ui: uiOverride, }) {
    const host = useOptionalAgentsMobileHost();
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("ApprovalsSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { colors, hairlineWidth, spacing } = resolveAgentsMobileTheme(ui.theme);
    const { Button, Card, ScrollView, SettingsCard, SettingsRow, Sheet, Text, View } = ui;
    const isMain = agent.id === "main";
    const [draft, setDraft] = useState(null);
    const current = draft ?? [...policies];
    const close = () => {
        setDraft(null);
        onClose();
    };
    const renderFixedCoreRows = () => FIXED_CORE_KINDS.map((kind, idx) => SettingsRow ? (_jsx(SettingsRow, { title: kindName(kind), meta: "You", chevron: false }, kind)) : (_jsxs(View, { style: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            paddingVertical: 12,
            borderTopWidth: idx > 0 ? hairlineWidth : 0,
            borderTopColor: colors.borderLight,
        }, children: [_jsx(Text, { children: kindName(kind) }), _jsx(Text, { tone: "secondary", children: "You" })] }, kind)));
    return (_jsx(Sheet, { visible: visible, title: "Approvals", onClose: close, right: { label: "Done", strong: true, onPress: close }, children: _jsxs(ScrollView, { contentContainerStyle: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 16 }, children: [(agent.pendingApprovals ?? 0) > 0 ? (_jsx(Button, { label: `Review ${agent.pendingApprovals} waiting for your OK`, variant: "yes", block: true, onPress: () => {
                        close();
                        onOpenPendingApprovals();
                    } })) : null, _jsxs(View, { style: { gap: 8 }, children: [_jsx(Text, { accessibilityRole: "header", style: {
                                fontSize: 12,
                                lineHeight: 16,
                                fontWeight: "600",
                                letterSpacing: 0.7,
                                paddingHorizontal: 6,
                                color: colors.textTertiary,
                            }, children: "ALWAYS ASKS YOU" }), SettingsCard ? (_jsx(SettingsCard, { children: renderFixedCoreRows() })) : (_jsx(Card, { style: {
                                borderRadius: 18,
                                borderWidth: hairlineWidth,
                                borderColor: colors.borderDefault,
                                backgroundColor: colors.surface,
                                overflow: "hidden",
                            }, children: renderFixedCoreRows() }))] }), !isMain ? (_jsxs(View, { style: { gap: 8 }, children: [_jsx(Text, { accessibilityRole: "header", style: {
                                fontSize: 12,
                                lineHeight: 16,
                                fontWeight: "600",
                                letterSpacing: 0.7,
                                paddingHorizontal: 6,
                                color: colors.textTertiary,
                            }, children: "OTHER ACTIONS" }), _jsxs(View, { style: {
                                borderRadius: 18,
                                borderWidth: 1,
                                padding: 14,
                                backgroundColor: colors.surface,
                                borderColor: colors.borderDefault,
                                gap: spacing.md,
                            }, children: [CONFIGURABLE_KINDS.map((kind) => {
                                    const target = policyTarget(current, kind);
                                    const selectedIds = target.mode === "external" ? target.approvers : [];
                                    return (_jsxs(View, { style: { gap: 6 }, children: [_jsx(Text, { weight: "600", children: kindName(kind) }), _jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: [_jsx(FallbackPickChip, { ui: ui, label: "You", selected: target.mode === "owner", accessibilityLabel: `${kindName(kind)} approved by You`, onPress: () => setDraft((prev) => setPolicyMode(prev ?? current, kind, "owner")) }), _jsx(FallbackPickChip, { ui: ui, label: "Auto-allow", selected: target.mode === "none", accessibilityLabel: `${kindName(kind)} requires no approval`, onPress: () => setDraft((prev) => setPolicyMode(prev ?? current, kind, "none")) }), approvers.map((approver) => (_jsx(FallbackPickChip, { ui: ui, label: approver.name, selected: selectedIds.includes(approver.id), accessibilityLabel: `${kindName(kind)} external approver ${approver.name}`, onPress: () => setDraft((prev) => togglePolicyApprover(prev ?? current, kind, approver.id)) }, approver.id)))] })] }, kind));
                                }), error ? (_jsx(Text, { variant: "footnote", tone: "danger", children: error })) : null, _jsx(Button, { label: "Save approvals", loading: busy, block: true, onPress: () => {
                                        onSavePolicies(current);
                                        setDraft(null);
                                    } })] })] })) : (_jsx(Text, { variant: "footnote", tone: "secondary", style: { paddingHorizontal: 6, lineHeight: 18 }, children: "Your main assistant always asks you directly for spending, passwords, account security, and actions in your name." }))] }) }));
}
/** Secondary sheet for setting a calm monthly spend limit with quick-pick presets. */
export function MonthlyLimitSheet({ visible, agent, busy = false, error, onSaveLimit, onClose, ui: uiOverride }) {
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
    const [selectedCents, setSelectedCents] = useState(savedLimit);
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
        if (!Number.isFinite(parsed) || parsed < 0)
            return;
        onSaveLimit(Math.round(parsed * 100));
    };
    return (_jsx(Sheet, { visible: visible, title: "Monthly limit", onClose: close, right: { label: "Done", strong: true, onPress: close }, children: _jsxs(ScrollView, { contentContainerStyle: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 16 }, keyboardShouldPersistTaps: "handled", children: [spent > 0 ? (_jsxs(View, { style: {
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderRadius: 14,
                        borderWidth: 1,
                        paddingHorizontal: 14,
                        paddingVertical: 11,
                        backgroundColor: colors.surface,
                        borderColor: colors.borderDefault,
                    }, children: [_jsx(Text, { variant: "footnote", tone: "secondary", children: "Used this month" }), _jsx(Text, { weight: "600", children: formatCompactUsd(spent) })] })) : null, _jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: [MONTHLY_LIMIT_PRESETS.map((preset) => (_jsx(FallbackPickChip, { ui: ui, label: preset.label, selected: !customMode && selectedCents === preset.cents, accessibilityLabel: `Monthly limit ${preset.label}`, onPress: () => {
                                setCustomMode(false);
                                setSelectedCents(preset.cents);
                            } }, preset.label))), _jsx(FallbackPickChip, { ui: ui, label: "Custom", selected: customMode, accessibilityLabel: "Custom monthly limit", onPress: () => setCustomMode(true) })] }), customMode ? (_jsx(FallbackTextField, { ui: ui, value: customText, onChangeText: setCustomText, placeholder: "Monthly limit in USD (e.g. 40)", keyboardType: "decimal-pad", accessibilityLabel: "Custom monthly limit in USD" })) : null, _jsx(Text, { variant: "footnote", tone: "secondary", style: { paddingHorizontal: 6, lineHeight: 18 }, children: "Pauses automatically and asks you if the monthly limit is reached." }), error ? (_jsx(Text, { variant: "footnote", tone: "danger", children: error })) : null, _jsx(Button, { label: "Save limit", loading: busy, block: true, onPress: handleSave })] }) }));
}
/**
 * Secondary "Manual & advanced settings" sheet preserving power-user controls
 * (instructions editor, model roles, Space & reporting, external approvers, trusted senders, and Delete teammate).
 */
export function AdvancedTeammateSheet({ visible, agent, allAgents, policies, approvers, allRequesters, spaces, busy = false, error, onSavePersona, onSavePolicies, onSaveSupervision, onSupervisionAction, onSaveRequesters, onCreateApprover, onUpdateApprover, onDeleteApprover, onDeleteAgent, onClose, host: hostOverride, ui: uiOverride, }) {
    const host = useOptionalAgentsMobileHost(hostOverride);
    const ui = uiOverride ?? host?.ui;
    if (!ui) {
        throw new Error("AdvancedTeammateSheet requires an AgentsMobileHostProvider or explicit `ui` prop.");
    }
    const { spacing } = resolveAgentsMobileTheme(ui.theme);
    const { Badge, Button, Chip, ScrollView, Sheet, Switch, Text, Toggle, View } = ui;
    const isMain = agent.id === "main";
    const savedPersona = agent.persona ?? "";
    const [personaDraft, setPersonaDraft] = useState(null);
    const persona = personaDraft ?? savedPersona;
    const personaDirty = personaDraft !== null && personaDraft !== savedPersona;
    const [policiesDraft, setPoliciesDraft] = useState(null);
    const activePolicies = policiesDraft ?? [...policies];
    const [reqOpen, setReqOpen] = useState(false);
    const [reqLabel, setReqLabel] = useState("");
    const [reqKind, setReqKind] = useState("slack");
    const [reqWorkspace, setReqWorkspace] = useState("");
    const [reqUser, setReqUser] = useState("");
    const [appMode, setAppMode] = useState("closed");
    const [appId, setAppId] = useState("");
    const [appName, setAppName] = useState("");
    const [appWs, setAppWs] = useState("");
    const [appUser, setAppUser] = useState("");
    const [appLink, setAppLink] = useState(true);
    const scopedRequesters = requestersForAgent(allRequesters, agent.id);
    const treeNode = findTreeNode(buildOrgTree(allAgents), agent.id);
    const managerCandidates = treeNode?.managerCandidates ?? [];
    const vis = agent.visibilityMode ?? "auto";
    const escPolicy = agent.escalationPolicy ?? "one_hop";
    const spaceLabel = spaceNameOf(agent.homeSpace ?? 1, spaces);
    const close = () => {
        setPersonaDraft(null);
        setPoliciesDraft(null);
        setReqOpen(false);
        setAppMode("closed");
        onClose();
    };
    const addRequester = () => {
        if (!reqLabel.trim() || !reqUser.trim())
            return;
        onSaveRequesters(upsertAgentRequester(allRequesters, {
            agent: agent.id,
            requester: reqLabel,
            channelKind: reqKind,
            workspace: reqKind === "slack" ? reqWorkspace : undefined,
            user: reqUser,
        }));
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
            if (!cleanId || !cleanName)
                return;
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
            if (!ok)
                return;
            close();
            onDeleteAgent();
        };
        run().catch(() => undefined);
    };
    const dmRoom = agent.dmRoomId ?? agent.room;
    return (_jsx(Sheet, { visible: visible, title: "Manual & advanced", onClose: close, right: { label: "Done", strong: true, onPress: close }, children: _jsxs(ScrollView, { contentContainerStyle: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: spacing.lg }, keyboardShouldPersistTaps: "handled", children: [!isMain ? (_jsx(FallbackSection, { ui: ui, title: "Instructions", children: _jsxs(View, { style: { padding: spacing.md, gap: spacing.sm }, children: [_jsx(FallbackTextField, { ui: ui, value: persona, onChangeText: setPersonaDraft, multiline: true, placeholder: "System prompt and instructions", accessibilityLabel: "Agent instructions" }), personaDirty ? (_jsx(Button, { label: "Save instructions", loading: busy, onPress: () => {
                                    onSavePersona(persona.trim() || null);
                                    setPersonaDraft(null);
                                } })) : null] }) })) : null, dmRoom != null && host ? _jsx(AgentModelsSection, { agentId: agent.id, room: dmRoom, enabled: visible, host: host }) : null, _jsx(FallbackSection, { ui: ui, title: "Space & reporting", subtitle: `Space: ${spaceLabel}`, children: _jsxs(View, { style: { padding: spacing.md, gap: spacing.sm }, children: [!isMain ? (_jsxs(View, { style: { gap: 6 }, children: [_jsx(Text, { variant: "footnote", tone: "secondary", children: "Reports to" }), _jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: [_jsx(FallbackPickChip, { ui: ui, label: "Owner", selected: agent.reportsTo == null, accessibilityLabel: "Reports to Owner", onPress: () => onSaveSupervision({ reportsTo: null }) }), managerCandidates.map((cand) => (_jsx(FallbackPickChip, { ui: ui, label: cand.name, selected: agent.reportsTo === cand.id, accessibilityLabel: `Reports to ${cand.name}`, onPress: () => onSaveSupervision({ reportsTo: cand.id }) }, cand.id)))] })] })) : null, _jsxs(View, { style: { gap: 6 }, children: [_jsx(Text, { variant: "footnote", tone: "secondary", children: "Visibility" }), _jsx(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: VISIBILITY_OPTIONS.map((opt) => (_jsx(FallbackPickChip, { ui: ui, label: opt.label, selected: vis === opt.mode, dim: busy || (isMain && opt.mode === "team_drawer"), accessibilityLabel: `Visibility ${opt.label}`, onPress: () => {
                                                if (!(isMain && opt.mode === "team_drawer"))
                                                    onSaveSupervision({ visibilityMode: opt.mode });
                                            } }, opt.mode))) })] }), _jsxs(View, { style: { gap: 6 }, children: [_jsx(Text, { variant: "footnote", tone: "secondary", children: "Escalation" }), _jsx(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: ESCALATION_OPTIONS.map((opt) => (_jsx(FallbackPickChip, { ui: ui, label: opt.label, selected: escPolicy === opt.policy, accessibilityLabel: `Escalation ${opt.label}`, onPress: () => onSaveSupervision({ escalationPolicy: opt.policy }) }, opt.policy))) })] }), agent.reportsTo || agent.escalationNote ? (_jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: [agent.reportsTo ? (_jsx(Button, { label: "Take over", variant: "secondary", disabled: busy, onPress: () => onSupervisionAction("takeover") })) : null, agent.escalationNote ? (_jsx(Button, { label: "Resolve", variant: "secondary", disabled: busy, onPress: () => onSupervisionAction("resolve") })) : null] })) : null] }) }), !isMain ? (_jsx(FallbackSection, { ui: ui, title: "Individual action rules", children: _jsxs(View, { style: { padding: spacing.md, gap: spacing.sm }, children: [CONFIGURABLE_KINDS.map((kind) => {
                                const target = policyTarget(activePolicies, kind);
                                const selectedIds = target.mode === "external" ? target.approvers : [];
                                return (_jsxs(View, { style: { gap: 6 }, children: [_jsx(Text, { weight: "600", children: kindName(kind) }), _jsxs(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: [_jsx(FallbackPickChip, { ui: ui, label: "You", selected: target.mode === "owner", accessibilityLabel: `${kindName(kind)} owner`, onPress: () => setPoliciesDraft((prev) => setPolicyMode(prev ?? activePolicies, kind, "owner")) }), _jsx(FallbackPickChip, { ui: ui, label: "Auto-allow", selected: target.mode === "none", accessibilityLabel: `${kindName(kind)} none`, onPress: () => setPoliciesDraft((prev) => setPolicyMode(prev ?? activePolicies, kind, "none")) }), approvers.map((approver) => (_jsx(FallbackPickChip, { ui: ui, label: approver.name, selected: selectedIds.includes(approver.id), accessibilityLabel: `${kindName(kind)} ${approver.name}`, onPress: () => setPoliciesDraft((prev) => togglePolicyApprover(prev ?? activePolicies, kind, approver.id)) }, approver.id)))] })] }, kind));
                            }), _jsx(Button, { label: "Save action rules", variant: "secondary", loading: busy, onPress: () => {
                                    onSavePolicies(activePolicies);
                                    setPoliciesDraft(null);
                                } })] }) })) : null, _jsxs(FallbackSection, { ui: ui, title: "External approvers", count: approvers.length, children: [approvers.length === 0 ? (_jsx(FallbackListRow, { ui: ui, title: "None configured", subtitle: "Add a reusable approver with a Slack identity or signed link." })) : (approvers.map((approver) => (_jsx(FallbackListRow, { ui: ui, icon: "shield-checkmark-outline", title: approver.name, subtitle: approverSubtitle(approver), onPress: () => {
                                setAppMode(approver.id);
                                setAppId(approver.id);
                                setAppName(approver.name);
                                setAppWs(approver.slackWorkspace ?? "");
                                setAppUser(approver.slackUser ?? "");
                                setAppLink(Boolean(approver.link));
                            }, trailing: _jsx(Button, { label: "Remove", variant: "destructive", disabled: busy, accessibilityLabel: `Remove external approver ${approver.name}`, onPress: () => onDeleteApprover(approver.id) }) }, approver.id)))), appMode === "closed" ? (_jsx(View, { style: { padding: spacing.md }, children: _jsx(Button, { label: "Add external approver", variant: "secondary", icon: "add-outline", onPress: () => {
                                    setAppMode("create");
                                    setAppId("");
                                    setAppName("");
                                    setAppWs("");
                                    setAppUser("");
                                    setAppLink(true);
                                } }) })) : (_jsxs(View, { style: { padding: spacing.md, gap: spacing.sm }, children: [appMode === "create" ? (_jsx(FallbackTextField, { ui: ui, value: appId, onChangeText: setAppId, placeholder: "Approver id (e.g. finance-lead)", accessibilityLabel: "Approver id", autoCapitalize: "none", autoCorrect: false })) : null, _jsx(FallbackTextField, { ui: ui, value: appName, onChangeText: setAppName, placeholder: "Display name", accessibilityLabel: "Approver name" }), _jsx(FallbackTextField, { ui: ui, value: appWs, onChangeText: setAppWs, placeholder: "Slack workspace id (optional)", accessibilityLabel: "Slack workspace id", autoCapitalize: "none", autoCorrect: false }), _jsx(FallbackTextField, { ui: ui, value: appUser, onChangeText: setAppUser, placeholder: "Slack user id (optional)", accessibilityLabel: "Slack user id", autoCapitalize: "none", autoCorrect: false }), _jsxs(View, { style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }, children: [_jsx(Text, { children: "Allow signed approval links" }), Toggle ? (_jsx(Toggle, { value: appLink, onChange: setAppLink, label: "Allow signed approval links" })) : (_jsx(Switch, { value: appLink, onValueChange: setAppLink, accessibilityLabel: "Allow signed approval links" }))] }), _jsxs(View, { style: { flexDirection: "row", justifyContent: "flex-end", gap: 8 }, children: [_jsx(Button, { label: "Cancel", variant: "plain", onPress: () => setAppMode("closed") }), _jsx(Button, { label: "Save approver", loading: busy, disabled: !appName.trim() || (appMode === "create" && !appId.trim()), onPress: saveApprover })] })] }))] }), !isMain ? (_jsxs(FallbackSection, { ui: ui, title: "Trusted senders", count: scopedRequesters.length, children: [scopedRequesters.length === 0 ? (_jsx(FallbackListRow, { ui: ui, title: "None configured", subtitle: "Add a verified Slack, WhatsApp, or app sender identity." })) : (scopedRequesters.map((row, idx) => (_jsx(FallbackListRow, { ui: ui, title: row.requester, subtitle: formatRequesterIdentity(row), trailing: _jsx(Button, { label: "Remove", variant: "destructive", disabled: busy, accessibilityLabel: `Remove trusted sender ${row.requester}`, onPress: () => onSaveRequesters(removeAgentRequester(allRequesters, row)) }) }, `${row.channel_kind ?? "legacy"}-${row.user ?? row.requester}-${idx}`)))), reqOpen ? (_jsxs(View, { style: { padding: spacing.md, gap: spacing.sm }, children: [_jsx(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, children: CHANNEL_KINDS.map((kind) => (_jsx(FallbackPickChip, { ui: ui, label: kind, selected: reqKind === kind, accessibilityLabel: `Channel ${kind}`, onPress: () => setReqKind(kind) }, kind))) }), _jsx(FallbackTextField, { ui: ui, value: reqLabel, onChangeText: setReqLabel, placeholder: "Display label", accessibilityLabel: "Trusted sender label" }), reqKind === "slack" ? (_jsx(FallbackTextField, { ui: ui, value: reqWorkspace, onChangeText: setReqWorkspace, placeholder: "Slack workspace id", accessibilityLabel: "Slack workspace id", autoCapitalize: "none", autoCorrect: false })) : null, _jsx(FallbackTextField, { ui: ui, value: reqUser, onChangeText: setReqUser, placeholder: "Verified user id", accessibilityLabel: "Verified user id", autoCapitalize: "none", autoCorrect: false }), _jsxs(View, { style: { flexDirection: "row", justifyContent: "flex-end", gap: 8 }, children: [_jsx(Button, { label: "Cancel", variant: "plain", onPress: () => setReqOpen(false) }), _jsx(Button, { label: "Add sender", loading: busy, disabled: !reqLabel.trim() || !reqUser.trim(), onPress: addRequester })] })] })) : (_jsx(View, { style: { padding: spacing.md }, children: _jsx(Button, { label: "Add trusted sender", variant: "secondary", icon: "add-outline", onPress: () => setReqOpen(true) }) }))] })) : null, _jsxs(FallbackSection, { ui: ui, title: "Details", children: [_jsx(FallbackListRow, { ui: ui, title: "Internal ID", trailing: Chip ? _jsx(Chip, { label: agent.id }) : _jsx(Badge, { label: agent.id }) }), _jsx(FallbackListRow, { ui: ui, title: "Principal", subtitle: agent.principal }), !isMain ? (_jsx(View, { style: { padding: spacing.md }, children: _jsx(Button, { label: "Delete teammate", variant: "destructive", icon: "trash-outline", block: true, onPress: confirmDelete }) })) : null] }), error ? (_jsx(Text, { variant: "footnote", tone: "danger", children: error })) : null] }) }));
}
