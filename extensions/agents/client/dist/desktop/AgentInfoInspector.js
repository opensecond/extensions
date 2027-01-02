import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { castRoleFor } from "./cast.js";
import { CANONICAL_MODE_OPTIONS, ESCALATION_POLICY_OPTIONS, LIMIT_PRESETS, NOTIFICATION_MODE_OPTIONS, availabilityDotColor, availabilityLabel, brakeLabel, buildPreviewAgentInfo, formatMonthlyLimitSummary, formatUsdFromCents, modeBadgeLabel, } from "./groupInfoModel.js";
import { CastTile } from "./TeammateAvatar.js";
import { cn, useAgentsDesktopHost, useAgentsDesktopUiKit } from "./types.js";
const CARD = "overflow-hidden rounded-[var(--eh-radius-lg)] border border-[var(--eh-border-subtle)] bg-[var(--eh-card-bg)]";
const ROW = "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-list";
const ROW_HOVER = `${ROW} hover:bg-[var(--eh-hover)]`;
const SUB_PANEL = "flex flex-col gap-2 border-t border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] px-3.5 py-2.5";
const BADGE_BASE = "shrink-0 rounded-full border px-1.5 py-0.5 text-micro font-semibold";
const GUEST_CLS = `${BADGE_BASE} border-[var(--eh-guest-border)] bg-[var(--eh-guest-bg)] text-[var(--eh-guest-ink)]`;
const LEAD_CLS = `${BADGE_BASE} border-[var(--eh-lead-border)] bg-[var(--eh-lead-bg)] text-[var(--eh-lead-ink)]`;
const MODE_CLS = `${BADGE_BASE} border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] text-[var(--eh-text-muted)]`;
function GuestBadge() {
    return _jsx("span", { className: GUEST_CLS, children: "Guest" });
}
function LeadBadge() {
    return _jsx("span", { className: LEAD_CLS, children: "Lead" });
}
function ModeBadge({ mode }) {
    return _jsx("span", { className: MODE_CLS, children: modeBadgeLabel(mode) });
}
/** W13.8L/D Desktop Agent Info Inspector. */
export function AgentInfoInspector({ roomId, agentId, canReturnToGroup = false, onBackToGroup, onClose, host: hostOverride, ui: uiOverride, }) {
    const host = useAgentsDesktopHost(hostOverride);
    const { Button, Icon, IconButton, Input, ProgressBar, SegmentedControl, Switch, Textarea } = useAgentsDesktopUiKit(uiOverride);
    const api = host.api ?? null;
    const state = host.state ?? null;
    const spaces = host.spaces ?? [];
    const handleClose = useCallback(() => {
        if (onClose)
            onClose();
        else
            host.closeRoomSidebar?.();
    }, [host, onClose]);
    const [info, setInfo] = useState(null);
    const [saving, setSaving] = useState(false);
    const [editingRole, setEditingRole] = useState(false);
    const [roleDraft, setRoleDraft] = useState("");
    const [instrDraft, setInstrDraft] = useState("");
    const [expanded, setExpanded] = useState("none");
    const [addGroupOpen, setAddGroupOpen] = useState(false);
    const [customLimit, setCustomLimit] = useState("");
    const [driverDraft, setDriverDraft] = useState("");
    const [modelDraft, setModelDraft] = useState("");
    const isLive = !host.preview && Boolean(api?.getInfo);
    const previewInfo = useMemo(() => buildPreviewAgentInfo(agentId, state, spaces), [agentId, spaces, state]);
    const loadInfo = useCallback(async (signal) => {
        if (!isLive || !api?.getInfo)
            return;
        try {
            const res = await api.getInfo(agentId, signal);
            if (!signal?.aborted)
                setInfo(res);
        }
        catch {
            // Older server or aborted
        }
    }, [agentId, api, isLive]);
    useEffect(() => {
        setInfo(null);
        setEditingRole(false);
        setAddGroupOpen(false);
        setExpanded("none");
        if (!isLive)
            return undefined;
        const ctrl = new AbortController();
        loadInfo(ctrl.signal).catch(() => undefined);
        return () => ctrl.abort();
    }, [isLive, loadInfo]);
    useEffect(() => {
        if (typeof window === "undefined")
            return undefined;
        const onKeyDown = (e) => {
            if (e.key !== "Escape" || e.defaultPrevented)
                return;
            const target = e.target;
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable))
                return;
            handleClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [handleClose]);
    const data = info ?? previewInfo;
    const isMain = data.id === "main";
    const groups = data.groupsInCommon ?? [];
    const available = data.availableGroups ?? [];
    const appItems = data.appsTools.items ?? [];
    const patchInfo = async (patch) => {
        if (!isLive || !api?.updateInfo || saving)
            return;
        setSaving(true);
        try {
            setInfo(await api.updateInfo(agentId, patch));
            if (host.refreshRoomState) {
                host.refreshRoomState(roomId).catch(() => undefined);
            }
        }
        catch (err) {
            host.toast?.({
                tone: "danger",
                title: `Could not update ${data.name}`,
                description: err instanceof Error ? err.message : "Failed",
            });
        }
        finally {
            setSaving(false);
        }
    };
    const handleGroupMode = async (group, mode) => {
        if (!isLive || !host.updateGroupMember || mode === group.mode)
            return;
        try {
            await host.updateGroupMember(group.room, agentId, { mode });
            await loadInfo();
        }
        catch (err) {
            host.toast?.({
                tone: "danger",
                title: "Could not change mode",
                description: err instanceof Error ? err.message : "Failed",
            });
        }
    };
    const handleAddToGroup = async (group) => {
        if (!isLive || !api?.addToGroup)
            return;
        try {
            setInfo(await api.addToGroup(agentId, {
                room: group.room,
                mode: "listen",
                sharePastMessages: group.wouldJoinAsGuest ? false : group.defaultSharePastMessages,
            }));
            setAddGroupOpen(false);
        }
        catch (err) {
            host.toast?.({
                tone: "danger",
                title: `Could not add to ${group.name}`,
                description: err instanceof Error ? err.message : "Failed",
            });
        }
    };
    const saveRole = async () => {
        const patch = {};
        const nextRole = roleDraft.trim() || null;
        if (nextRole !== (data.role ?? null))
            patch.role = nextRole;
        if (!isMain && (instrDraft.trim() || null) !== (data.instructions ?? null))
            patch.instructions = instrDraft.trim() || null;
        if (Object.keys(patch).length > 0)
            await patchInfo(patch);
        setEditingRole(false);
    };
    const toggle = (k) => setExpanded((c) => (c === k ? "none" : k));
    const sepRow = cn(ROW_HOVER, "border-t border-[var(--eh-border-subtle)]");
    return (_jsxs("div", { "data-testid": "agent-info-inspector", className: "flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-6", children: [_jsxs("header", { className: "flex h-[56px] shrink-0 items-center justify-between gap-2", children: [_jsxs("div", { className: "flex min-w-0 items-center gap-1.5", children: [canReturnToGroup && onBackToGroup && (_jsx(IconButton, { size: "sm", variant: "ghost", "aria-label": "Back to group info", icon: _jsx(Icon, { name: "arrow-left", className: "h-4 w-4" }), onClick: onBackToGroup })), _jsx("h2", { className: "truncate text-header font-semibold text-[var(--eh-text)]", children: "Agent info" })] }), _jsx(IconButton, { size: "sm", variant: "ghost", "aria-label": "Close agent info", icon: _jsx(Icon, { name: "x", className: "h-4 w-4" }), onClick: handleClose })] }), _jsxs("div", { className: "flex flex-col items-center gap-2 pt-2 pb-4 text-center", children: [_jsxs("span", { "data-testid": "desktop-agent-availability", className: "inline-flex items-center gap-1.5 rounded-full border border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] px-2.5 py-0.5 text-caption font-medium text-[var(--eh-text-muted)]", children: [_jsx("span", { className: "h-1.5 w-1.5 rounded-full", style: { backgroundColor: availabilityDotColor(data.availabilityStatus) } }), availabilityLabel(data.availabilityStatus)] }), _jsx(CastTile, { role: castRoleFor({ id: data.id, name: data.name }), size: 60, radius: 18, state: !data.active ? "resting" : data.availabilityStatus === "busy" ? "working" : "idle" }), _jsx("h3", { className: "text-page-title font-bold tracking-[-0.02em] text-[var(--eh-text)]", children: data.name }), _jsx("div", { className: "text-list text-[var(--eh-text-muted)]", children: [data.role, `${data.homeSpaceName} space`].filter(Boolean).join(" · ") })] }), _jsx("div", { "data-testid": "desktop-agent-quick-actions", className: "mb-4 grid grid-cols-3 gap-2", children: [
                    ["voice", "Voice", "mic", () => data.dmRoomId != null && host.openRoom?.(data.dmRoomId)],
                    ["threads", "Threads", "message", () => host.openRoomSidebarTab?.(roomId, "threads")],
                    ["search", "Search", "search", () => host.openRoomSidebarTab?.(roomId, "threads")],
                ].map(([id, label, icon, onClick]) => (_jsxs("button", { type: "button", "data-testid": `desktop-agent-action-${id}`, onClick: onClick, className: "flex flex-col items-center gap-1 rounded-[var(--eh-radius-lg)] border border-[var(--eh-border-subtle)] bg-[var(--eh-surface-raised)] px-2 py-2.5 text-caption font-medium text-[var(--eh-text-muted)] hover:text-[var(--eh-text)]", children: [_jsx(Icon, { name: icon, className: "h-4 w-4", "aria-hidden": "true" }), _jsx("span", { children: label })] }, id))) }), _jsx("div", { "data-testid": "desktop-agent-counts", className: cn(CARD, "mb-4"), children: [
                    ["Threads & tasks", String(data.counts.threads), "git-branch"],
                    ["Media, files and links", String(data.counts.media), "file-text"],
                    ["Memory", `${data.counts.memory} notes`, "layers"],
                    ["Starred", String(data.counts.starred), "star"],
                ].map(([label, value, icon], idx) => (_jsxs("div", { className: cn(ROW, idx > 0 && "border-t border-[var(--eh-border-subtle)]"), children: [_jsx(Icon, { name: icon, className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: label }), _jsx("span", { className: "text-[var(--eh-text-muted)] tabular-nums", children: value })] }, label))) }), _jsxs("div", { className: cn(CARD, "mb-4"), children: [editingRole ? (_jsxs("div", { className: "flex flex-col gap-2 p-3", children: [_jsx(Input, { "data-testid": "desktop-agent-role-input", value: roleDraft, onChange: (e) => setRoleDraft(e.target.value), placeholder: "Role subtitle", "aria-label": "Role subtitle" }), !isMain && (_jsx(Textarea, { "data-testid": "desktop-agent-instructions-input", value: instrDraft, onChange: (e) => setInstrDraft(e.target.value), rows: 3, placeholder: "Instructions\u2026", "aria-label": "Instructions" })), _jsxs("div", { className: "flex justify-end gap-1.5", children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => setEditingRole(false), children: "Cancel" }), _jsx(Button, { size: "sm", variant: "primary", disabled: saving, onClick: () => {
                                            saveRole().catch(() => undefined);
                                        }, children: "Save" })] })] })) : (_jsxs("button", { type: "button", "data-testid": "desktop-agent-role-row", onClick: () => {
                            setRoleDraft(data.role ?? "");
                            setInstrDraft(data.instructions ?? "");
                            setEditingRole(true);
                        }, className: ROW_HOVER, children: [_jsx(Icon, { name: "user", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: "Role & instructions" }), _jsx("span", { className: "max-w-[140px] truncate text-caption text-[var(--eh-text-muted)]", children: data.role || "Edit" })] })), _jsxs("button", { type: "button", onClick: () => toggle("apps"), className: sepRow, children: [_jsx(Icon, { name: "layout-grid", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: "Apps & tools" }), _jsxs("span", { className: "text-caption text-[var(--eh-text-muted)]", children: [data.appsTools.count, " apps"] })] }), expanded === "apps" && (_jsx("div", { className: SUB_PANEL, children: appItems.length === 0 ? (_jsx("span", { className: "text-caption text-[var(--eh-text-faint)]", children: "No connected apps or tools." })) : (appItems.map((item) => (_jsxs("div", { className: "flex items-center gap-2 text-caption", children: [_jsx("span", { className: "h-1.5 w-1.5 rounded-full", style: { backgroundColor: item.connected ? "var(--eh-avail-active)" : "var(--eh-avail-offline)" } }), _jsx("span", { className: "flex-1 truncate font-medium text-[var(--eh-text)]", children: item.name }), _jsx("span", { className: "text-[var(--eh-text-faint)]", children: item.kind })] }, `${item.kind}:${item.name}`)))) })), _jsxs("button", { type: "button", onClick: () => toggle("approvals"), className: sepRow, children: [_jsx(Icon, { name: "shield-check", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: "Approvals & limits" }), _jsx("span", { className: "text-caption text-[var(--eh-text-muted)]", children: data.approvalsLimits.summary })] }), expanded === "approvals" && (_jsxs("div", { className: SUB_PANEL, children: [_jsx(SegmentedControl, { "aria-label": "Escalation policy", size: "sm", value: data.approvalsLimits.escalationPolicy, onChange: (v) => {
                                    patchInfo({ escalationPolicy: v }).catch(() => undefined);
                                }, options: ESCALATION_POLICY_OPTIONS }), _jsxs("div", { className: "flex items-center justify-between gap-2 text-caption text-[var(--eh-text-muted)]", children: [_jsx("span", { children: "Allow worker shell" }), _jsx(Switch, { checked: data.approvalsLimits.workerShell, disabled: saving, "aria-label": "Allow worker shell commands", onCheckedChange: (workerShell) => {
                                            patchInfo({ workerShell }).catch(() => undefined);
                                        } })] })] })), _jsxs("div", { className: "flex flex-col gap-1.5 border-t border-[var(--eh-border-subtle)] px-3.5 py-2.5", children: [_jsxs("div", { className: "flex items-center gap-2.5 text-list", children: [_jsx(Icon, { name: "bell", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: "Notifications" })] }), _jsx(SegmentedControl, { "aria-label": "Agent notifications", size: "sm", value: data.notifications, onChange: (v) => {
                                    patchInfo({ notifications: v }).catch(() => undefined);
                                }, options: NOTIFICATION_MODE_OPTIONS })] }), _jsxs("button", { type: "button", onClick: () => {
                            setDriverDraft(data.modelCompute.brain?.primary?.driver ?? "");
                            setModelDraft(data.modelCompute.brain?.primary?.model ?? "");
                            toggle("model");
                        }, className: sepRow, children: [_jsx(Icon, { name: "cpu", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: "Model & compute" }), _jsx("span", { className: "max-w-[120px] truncate text-caption text-[var(--eh-text-muted)]", children: data.modelCompute.label })] }), expanded === "model" && (_jsxs("div", { className: SUB_PANEL, children: [_jsx(Input, { value: driverDraft, onChange: (e) => setDriverDraft(e.target.value), placeholder: data.modelCompute.defaultProvider ?? "Driver", "aria-label": "Provider override" }), _jsx(Input, { value: modelDraft, onChange: (e) => setModelDraft(e.target.value), placeholder: data.modelCompute.defaultModel ?? "Model", "aria-label": "Model override" }), _jsxs("div", { className: "flex justify-end gap-1.5", children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => {
                                            patchInfo({ modelCompute: { primary: null, work: null } }).catch(() => undefined);
                                            setExpanded("none");
                                        }, children: "Auto" }), _jsx(Button, { size: "sm", variant: "primary", onClick: () => {
                                            const existing = data.modelCompute.brain?.primary;
                                            const drv = driverDraft.trim();
                                            const m = modelDraft.trim();
                                            const driver = (drv || existing?.driver || "claude");
                                            patchInfo({
                                                modelCompute: {
                                                    primary: drv || m
                                                        ? {
                                                            continuationFamily: existing?.continuationFamily ?? driver,
                                                            device: existing?.device ?? "server",
                                                            driver,
                                                            instanceId: existing?.instanceId ?? "default",
                                                            model: m || existing?.model || "",
                                                        }
                                                        : null,
                                                },
                                            }).catch(() => undefined);
                                            setExpanded("none");
                                        }, children: "Save" })] })] })), _jsxs("button", { type: "button", onClick: () => {
                            setCustomLimit(data.monthlyLimit.limitCents != null ? String(data.monthlyLimit.limitCents / 100) : "");
                            toggle("limit");
                        }, className: sepRow, children: [_jsx(Icon, { name: "credit-card", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), _jsx("span", { className: "flex-1 text-[var(--eh-text)]", children: "Monthly limit" }), _jsx("span", { className: "text-caption text-[var(--eh-text-muted)] tabular-nums", children: formatMonthlyLimitSummary(data.monthlyLimit) })] }), expanded === "limit" && (_jsxs("div", { className: SUB_PANEL, children: [data.monthlyLimit.utilizationPct != null && _jsx(ProgressBar, { value: Math.min(100, data.monthlyLimit.utilizationPct) }), _jsx("div", { className: "flex flex-wrap gap-1.5", children: LIMIT_PRESETS.map((p) => (_jsx("button", { type: "button", onClick: () => {
                                        patchInfo({ monthlyLimitCents: p.cents }).catch(() => undefined);
                                    }, className: cn("rounded-full border px-2.5 py-0.5 text-micro font-semibold", data.monthlyLimit.limitCents === p.cents
                                        ? "border-[var(--eh-text)] bg-[var(--eh-text)] text-[var(--eh-cta-fg)]"
                                        : "border-[var(--eh-border)] bg-[var(--eh-card-bg)] text-[var(--eh-text-muted)]"), children: p.label }, p.label))) }), _jsxs("div", { className: "flex items-center gap-1.5", children: [_jsx(Input, { value: customLimit, onChange: (e) => setCustomLimit(e.target.value), placeholder: "Custom USD", "aria-label": "Custom monthly limit USD" }), _jsx(Button, { size: "sm", variant: "primary", onClick: () => {
                                            const n = Number(customLimit.trim());
                                            if (!customLimit.trim())
                                                patchInfo({ monthlyLimitCents: null }).catch(() => undefined);
                                            else if (Number.isFinite(n) && n >= 0)
                                                patchInfo({ monthlyLimitCents: Math.round(n * 100) }).catch(() => undefined);
                                        }, children: "Set" })] }), _jsxs("div", { className: "text-micro text-[var(--eh-text-faint)]", children: [brakeLabel(data.monthlyLimit.brake), " \u00B7 Spent ", formatUsdFromCents(data.monthlyLimit.spentCents)] })] })), _jsxs("div", { className: cn(ROW, "justify-between border-t border-[var(--eh-border-subtle)]"), children: [_jsxs("span", { className: "flex items-center gap-2.5 text-[var(--eh-text)]", children: [_jsx(Icon, { name: "check-circle", className: "h-4 w-4 text-[var(--eh-text-faint)]", "aria-hidden": "true" }), "Active"] }), _jsx(Switch, { "data-testid": "desktop-agent-active-switch", checked: data.active, disabled: saving || isMain, "aria-label": `${data.name} active`, onCheckedChange: (active) => {
                                    patchInfo({ active }).catch(() => undefined);
                                } })] })] }), _jsxs("section", { "data-testid": "desktop-agent-groups", className: "flex flex-col gap-2", children: [_jsxs("div", { className: "flex items-center justify-between px-0.5", children: [_jsxs("span", { className: "text-list font-semibold text-[var(--eh-text)]", children: ["Groups in common \u00B7 ", groups.length] }), _jsxs(Button, { size: "sm", variant: "secondary", "data-testid": "desktop-agent-add-group-btn", onClick: () => setAddGroupOpen((o) => !o), children: [_jsx(Icon, { name: "plus", className: "h-3.5 w-3.5", "aria-hidden": "true" }), "Add to group"] })] }), addGroupOpen && (_jsx("div", { "data-testid": "desktop-agent-add-group-popover", className: "flex flex-col gap-1 rounded-[var(--eh-radius-lg)] border border-[var(--eh-border)] bg-[var(--eh-surface-popover)] p-2 shadow-[var(--eh-shadow-md)]", children: available.length === 0 ? (_jsx("div", { className: "px-2 py-2 text-caption text-[var(--eh-text-faint)]", children: "Already in every group." })) : (available.map((g) => (_jsxs("button", { type: "button", "data-testid": `desktop-agent-add-group-opt-${g.room}`, onClick: () => {
                                handleAddToGroup(g).catch(() => undefined);
                            }, className: "flex w-full items-center justify-between gap-2 rounded-[var(--eh-radius-row)] px-2.5 py-2 text-left hover:bg-[var(--eh-hover)]", children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("div", { className: "flex items-center gap-1.5", children: [_jsx("span", { className: "truncate text-list font-medium text-[var(--eh-text)]", children: g.name }), g.wouldJoinAsGuest && _jsx(GuestBadge, {})] }), _jsx("div", { className: "truncate text-caption text-[var(--eh-text-faint)]", children: g.wouldJoinAsGuest ? `${g.spaceName} · Guest — isolated to this group` : `${g.spaceName} · ${g.memberCount} members` })] }), _jsx("span", { className: "shrink-0 text-caption font-semibold text-[var(--eh-text)]", children: "+ Add" })] }, g.room)))) })), _jsx("div", { className: CARD, children: groups.length === 0 ? (_jsx("div", { className: "px-3.5 py-3 text-caption text-[var(--eh-text-faint)]", children: "No shared groups yet." })) : (groups.map((g, idx) => (_jsxs("div", { "data-testid": `desktop-agent-group-${g.room}`, className: cn("flex flex-col gap-2 px-3.5 py-2.5", idx > 0 && "border-t border-[var(--eh-border-subtle)]"), children: [_jsxs("button", { type: "button", onClick: () => host.openRoom?.(g.room), className: "flex w-full items-center justify-between gap-2 text-left", children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("div", { className: "flex items-center gap-1.5", children: [_jsx("span", { className: "truncate text-list font-medium text-[var(--eh-text)]", children: g.name }), g.isGuest && _jsx(GuestBadge, {}), g.isLead && _jsx(LeadBadge, {})] }), _jsxs("div", { className: "truncate text-caption text-[var(--eh-text-faint)]", children: [g.spaceName, " \u00B7 ", g.memberCount, " members"] })] }), _jsx(ModeBadge, { mode: g.mode })] }), _jsx(SegmentedControl, { "aria-label": `${data.name} mode in ${g.name}`, size: "sm", value: g.mode, onChange: (mode) => {
                                        handleGroupMode(g, mode).catch(() => undefined);
                                    }, options: CANONICAL_MODE_OPTIONS })] }, g.room)))) })] })] }));
}
