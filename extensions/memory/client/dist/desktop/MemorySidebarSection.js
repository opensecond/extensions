import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { filterVisibleMemoryCues, formatMemoryCueSubtitle, formatMemoryOpenConflictsLabel, formatMemoryRetentionAlertLabel, formatMemorySidebarEmptyLabel, hasMemoryCognitionAlerts, } from "../model.js";
import { MemoryBadge, MemoryIcon, TOKENS, useMemorySummaryState, } from "./primitives.js";
/** Computes visible cues (capped at 4), badge count, alerts, and empty label for the active Space. */
export function deriveMemorySidebarModel(summary, activeSpaceId) {
    const allVisible = filterVisibleMemoryCues(summary?.activeCues ?? [], activeSpaceId);
    return {
        visibleCues: allVisible.slice(0, 4),
        totalBadge: allVisible.length > 0 ? allVisible.length : undefined,
        openConflicts: summary?.cognition?.openConflicts ?? 0,
        dueItems: summary?.mnemonic?.dueItems ?? 0,
        belowItems: summary?.mnemonic?.belowThresholdItems ?? 0,
        superseded: summary?.facts.superseded ?? 0,
        hasAlerts: hasMemoryCognitionAlerts(summary),
        emptyLabel: formatMemorySidebarEmptyLabel(summary),
    };
}
/** Desktop `sidebar.section` component showing active pinned memory cues and cognition alerts. */
export function MemorySidebarSection({ summaryStore, summary: summaryProp, client = null, activeSpaceId = null, events, onNavigate, }) {
    const { summary } = useMemorySummaryState({ summaryStore, summary: summaryProp, client, events });
    const model = deriveMemorySidebarModel(summary, activeSpaceId);
    const [userExpanded, setUserExpanded] = useState(null);
    const expanded = userExpanded ?? model.visibleCues.length > 0;
    return (_jsxs("section", { "data-testid": "memory-sidebar-section", style: { display: "flex", flexDirection: "column", gap: 4, color: TOKENS.text }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, padding: "4px 8px" }, children: [_jsxs("button", { type: "button", "aria-expanded": expanded, onClick: () => setUserExpanded(!expanded), style: {
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            flex: 1,
                            minWidth: 0,
                            padding: 0,
                            border: "none",
                            background: "transparent",
                            fontSize: TOKENS.microSize,
                            lineHeight: TOKENS.microLine,
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                            color: TOKENS.textFaint,
                            cursor: "pointer",
                            textAlign: "left",
                        }, children: [_jsx(MemoryIcon, { name: expanded ? "chevron-down" : "chevron-right", size: 12, color: TOKENS.textFaint }), _jsx("span", { children: "Memory Cues" }), model.totalBadge !== undefined && _jsx(MemoryBadge, { tone: "neutral", children: model.totalBadge })] }), _jsx("button", { type: "button", onClick: () => onNavigate?.({ kind: "settings", pane: "connections" }), style: {
                            padding: 0,
                            border: "none",
                            background: "transparent",
                            fontSize: TOKENS.microSize,
                            lineHeight: TOKENS.microLine,
                            fontWeight: 500,
                            color: TOKENS.text,
                            cursor: "pointer",
                        }, children: "Manage" })] }), expanded && (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 2 }, children: [model.hasAlerts && (_jsxs("div", { "data-testid": "memory-sidebar-cognition-alerts", style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, padding: "0 10px 6px" }, children: [model.openConflicts > 0 && (_jsx("button", { type: "button", onClick: () => onNavigate?.({ kind: "settings", pane: "connections", pluginId: "memory" }), style: { padding: 0, border: "none", background: "transparent", cursor: "pointer" }, children: _jsx(MemoryBadge, { tone: "warn", children: formatMemoryOpenConflictsLabel(model.openConflicts) }) })), (model.dueItems > 0 || model.belowItems > 0) && (_jsx("button", { type: "button", onClick: () => onNavigate?.({ kind: "settings", pane: "connections", pluginId: "memory" }), style: { padding: 0, border: "none", background: "transparent", cursor: "pointer" }, children: _jsx(MemoryBadge, { tone: "neutral", children: formatMemoryRetentionAlertLabel({ dueItems: model.dueItems, belowThresholdItems: model.belowItems }) }) })), model.superseded > 0 && (_jsx("span", { style: { fontSize: TOKENS.microSize, color: TOKENS.textFaint }, children: `${model.superseded} superseded` }))] })), model.visibleCues.length > 0 ? (model.visibleCues.map((cue) => (_jsxs("button", { type: "button", "data-testid": `memory-sidebar-cue-${cue.cueId}`, onClick: () => {
                            if (cue.roomId) {
                                onNavigate?.({ kind: "room", roomId: cue.roomId });
                            }
                            else {
                                onNavigate?.({ kind: "settings", pane: "connections" });
                            }
                        }, style: {
                            display: "flex",
                            alignItems: "center",
                            gap: TOKENS.spaceSm,
                            width: "100%",
                            padding: "6px 10px",
                            borderRadius: TOKENS.radiusSm,
                            border: "none",
                            backgroundColor: "transparent",
                            color: TOKENS.text,
                            textAlign: "left",
                            cursor: "pointer",
                        }, children: [_jsx(MemoryIcon, { name: "bookmark", size: 14, color: TOKENS.text }), _jsxs("div", { style: { display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }, children: [_jsx("span", { style: {
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                            fontSize: TOKENS.captionSize,
                                            lineHeight: TOKENS.captionLine,
                                            fontWeight: 500,
                                            color: TOKENS.text,
                                        }, children: cue.title }), _jsx("span", { style: {
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                            fontSize: TOKENS.microSize,
                                            lineHeight: TOKENS.microLine,
                                            color: TOKENS.textFaint,
                                        }, children: formatMemoryCueSubtitle(cue) })] }), _jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }, children: [cue.shared && _jsx(MemoryBadge, { tone: "neutral", children: "Shared" }), _jsx(MemoryBadge, { tone: "neutral", variant: "outline", children: `p${cue.priority}` })] })] }, cue.cueId)))) : (_jsxs("div", { style: {
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "flex-start",
                            gap: 6,
                            padding: "6px 10px",
                            fontSize: TOKENS.captionSize,
                            lineHeight: TOKENS.captionLine,
                            color: TOKENS.textFaint,
                        }, children: [_jsx("span", { children: model.emptyLabel }), summary && (_jsx("button", { type: "button", "data-testid": "memory-sidebar-empty-action", onClick: () => onNavigate?.({ kind: "settings", pane: "connections", pluginId: "memory" }), style: {
                                    padding: 0,
                                    border: "none",
                                    background: "transparent",
                                    fontSize: TOKENS.microSize,
                                    lineHeight: TOKENS.microLine,
                                    fontWeight: 500,
                                    color: TOKENS.text,
                                    cursor: "pointer",
                                }, children: "Manage memory" }))] }))] }))] }));
}
export default MemorySidebarSection;
