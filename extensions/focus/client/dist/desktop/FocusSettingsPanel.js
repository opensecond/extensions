import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { builtinAiLinkLabel } from "../model.js";
import { FocusBadge, FocusButton, FocusIcon, FocusSwitch, TOKENS, markBuiltinAiReveal, pluginHealthTone, resolveFocusClient, useFocusSummaryState, } from "./primitives.js";
/** Desktop `settings.panel` card inside Settings -> Connections: Focus toggle, active reading engine, KPIs, and health. */
export function FocusSettingsPanel({ plugin, client = null, preview = false, events, summary: summaryProp, summaryStore, loading: loadingProp, onRefresh, onRefreshPlugins, onNavigate, ui, }) {
    const { summary, loading } = useFocusSummaryState({
        summaryStore,
        summary: summaryProp,
        loading: loadingProp,
        client,
        events,
    });
    const [saved, setSaved] = useState(null);
    const [updating, setUpdating] = useState(false);
    const [error, setError] = useState(null);
    const status = saved ??
        summary?.extraction ??
        (preview
            ? {
                enabled: true,
                mode: "auto_lite",
                label: "Ember Lite",
                perceiveReady: false,
                structuredConfigured: false,
                abstainedTurns: 0,
            }
            : null);
    const enabled = status?.enabled !== false;
    const handleRefresh = () => {
        if (onRefreshPlugins) {
            Promise.resolve(onRefreshPlugins()).catch(() => undefined);
        }
        if (onRefresh) {
            onRefresh();
            return;
        }
        if (summaryStore && client) {
            summaryStore.refresh(client).catch(() => undefined);
        }
    };
    const handleToggle = async (next) => {
        const resolved = resolveFocusClient(client);
        if (preview || !resolved) {
            setSaved(status ? { ...status, enabled: next } : null);
            return;
        }
        setUpdating(true);
        setError(null);
        try {
            const config = await resolved.setConfig({ enabled: next });
            setSaved({ ...config.status, enabled: config.enabled });
            if (summaryStore && client) {
                summaryStore.refresh(client).catch(() => undefined);
            }
            else {
                onRefresh?.();
            }
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Failed to update Focus setting";
            setError(message);
            ui?.notify({ title: "Could not update Focus setting", body: message, tone: "danger" });
        }
        finally {
            setUpdating(false);
        }
    };
    const kpis = [
        { label: "Active / Frames", value: summary ? `${summary.activeFrames} / ${summary.totalFrames}` : "—" },
        { label: "Candidates", value: summary ? summary.totalCandidates : "—" },
        { label: "Routed Turns", value: summary ? summary.routedTurns : "—" },
        { label: "Task Syncs / Signals", value: summary ? `${summary.taskSyncs} / ${summary.signalsScored}` : "—" },
    ];
    return (_jsxs("section", { "data-testid": "focus-settings-panel", style: {
            display: "flex",
            flexDirection: "column",
            gap: TOKENS.spaceMd,
            borderRadius: TOKENS.radiusLg,
            border: `1px solid ${TOKENS.border}`,
            backgroundColor: TOKENS.cardBg,
            padding: TOKENS.spaceLg,
            color: TOKENS.text,
        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceMd, flexWrap: "wrap" }, children: [_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: TOKENS.spaceSm, flexWrap: "wrap" }, children: [_jsx(FocusIcon, { name: "layers", size: 16, color: TOKENS.text }), _jsx("h3", { style: { margin: 0, fontSize: TOKENS.titleSize, lineHeight: TOKENS.titleLine, fontWeight: 600 }, children: plugin.name }), _jsx(FocusBadge, { tone: pluginHealthTone(plugin.health.status), dot: true, children: plugin.health.status }), _jsxs(FocusBadge, { tone: "neutral", children: ["v", plugin.version] })] }), _jsx("p", { style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }, children: plugin.description })] }), _jsx(FocusButton, { size: "sm", variant: "secondary", loading: loading, iconLeft: _jsx(FocusIcon, { name: "refresh", size: 13, color: TOKENS.textMuted }), onClick: handleRefresh, children: "Refresh" })] }), plugin.health.message && (_jsx("div", { style: {
                    borderRadius: TOKENS.radiusMd,
                    border: `1px solid ${TOKENS.borderSubtle}`,
                    backgroundColor: TOKENS.insetBg,
                    padding: "8px 12px",
                    fontSize: TOKENS.captionSize,
                    lineHeight: TOKENS.captionLine,
                    color: TOKENS.textMuted,
                }, children: plugin.health.message })), _jsx("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: TOKENS.spaceSm }, children: kpis.map((item) => (_jsxs("div", { style: {
                        borderRadius: TOKENS.radiusMd,
                        border: `1px solid ${TOKENS.borderSubtle}`,
                        backgroundColor: TOKENS.insetBg,
                        padding: 10,
                    }, children: [_jsx("div", { style: { fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, color: TOKENS.textFaint }, children: item.label }), _jsx("div", { style: {
                                marginTop: 2,
                                fontSize: TOKENS.bodySize,
                                lineHeight: TOKENS.bodyLine,
                                fontWeight: 600,
                                fontVariantNumeric: "tabular-nums",
                                color: TOKENS.text,
                            }, children: item.value })] }, item.label))) }), _jsx("div", { style: {
                    display: "flex",
                    flexDirection: "column",
                    borderRadius: TOKENS.radiusMd,
                    border: `1px solid ${TOKENS.borderSubtle}`,
                    padding: "0 12px",
                }, children: _jsxs("div", { style: {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: TOKENS.spaceMd,
                        padding: "10px 0",
                    }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("div", { style: { fontSize: TOKENS.listSize, lineHeight: TOKENS.listLine, fontWeight: 500, color: TOKENS.text }, children: "Focus" }), _jsx("div", { style: { fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }, children: !status ? "Loading…" : enabled ? `Using ${status.label}` : "Off" })] }), _jsx(FocusSwitch, { checked: Boolean(status) && enabled, disabled: !status || updating, "aria-label": "Focus", onCheckedChange: (next) => {
                                handleToggle(next).catch(() => undefined);
                            } })] }) }), error && (_jsx("p", { role: "alert", style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }, children: error })), enabled && status?.hint && (_jsx("p", { "data-testid": "focus-status-hint", style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.warnText }, children: status.hint })), _jsx("button", { type: "button", onClick: () => {
                    markBuiltinAiReveal();
                    onNavigate?.({ kind: "settings", pane: "privacy", reveal: "builtin-ai" });
                }, style: {
                    alignSelf: "flex-start",
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    fontSize: TOKENS.captionSize,
                    lineHeight: TOKENS.captionLine,
                    color: TOKENS.textMuted,
                    cursor: "pointer",
                    textDecoration: "underline",
                    textUnderlineOffset: 2,
                }, children: builtinAiLinkLabel }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [(plugin.uiSlots ?? []).map((slot) => (_jsx(FocusBadge, { tone: "neutral", variant: "outline", children: slot.slot }, slot.slotId))), summary?.lastRouteDecision && _jsx(FocusBadge, { tone: "accent", children: `Last route: ${summary.lastRouteDecision}` })] })] }));
}
export default FocusSettingsPanel;
