import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo } from "react";
import { FocusBadge, FocusIcon, TOKENS, dispatchFocusRailOpen, useFocusSummaryState, } from "./primitives.js";
/** Builds and filters Focus command palette entries for `activeRoom`, `query`, and `summary`. */
export function buildFocusPaletteCommands(options) {
    const { activeRoom, summary } = options;
    const normalizedQuery = (options.query ?? "").trim().toLowerCase();
    const items = [
        {
            id: "focus:open-rail",
            label: "Open Focus Stack rail",
            subtitle: `Inspect active discourse focus & DAG steps in room #${activeRoom}`,
            badge: "Focus",
            keywords: "focus stack rail dag plan",
            target: { kind: "room", roomId: activeRoom },
            railOpen: { roomId: activeRoom },
        },
        {
            id: "focus:new-frame",
            label: "Push new Focus frame",
            subtitle: `Start or interrupt a Focus goal in room #${activeRoom}`,
            badge: "Focus",
            keywords: "focus push create new frame interruption",
            target: { kind: "room", roomId: activeRoom },
            railOpen: { roomId: activeRoom, openCreate: true },
        },
        {
            id: "focus:settings-health",
            label: "Inspect Focus Engine status",
            subtitle: summary
                ? `${summary.activeFrames} active · ${summary.totalFrames} frames · ${summary.routedTurns} routed turns`
                : "Open Focus Engine telemetry in Connections",
            badge: "Connections",
            keywords: "focus health settings status sticky crp",
            target: { kind: "settings", pane: "connections", pluginId: "focus" },
        },
    ];
    if (summary) {
        for (const scope of summary.scopes) {
            if (typeof scope.roomId === "number" && scope.activeFrameTitle) {
                const targetRoom = scope.roomId;
                items.push({
                    id: `focus:jump:${scope.scopeId}`,
                    label: `Jump to Focus: ${scope.activeFrameTitle}`,
                    subtitle: `Room #${targetRoom} · ${scope.frameCount} frame(s)`,
                    badge: "Active",
                    keywords: `focus jump ${scope.activeFrameTitle.toLowerCase()} room ${targetRoom}`,
                    target: { kind: "room", roomId: targetRoom },
                    railOpen: { roomId: targetRoom },
                });
            }
        }
    }
    if (!normalizedQuery)
        return items;
    return items.filter((item) => item.label.toLowerCase().includes(normalizedQuery) ||
        item.subtitle.toLowerCase().includes(normalizedQuery) ||
        item.keywords.includes(normalizedQuery));
}
/** Desktop `command.palette` items injected into Spotlight for navigating Focus frames, rail, and settings. */
export function FocusCommandPalette({ activeRoom = 1, query = "", onClose, summary: summaryProp, summaryStore, client = null, events, onNavigate, onDispatchFocusRailOpen, }) {
    const { summary } = useFocusSummaryState({ summaryStore, summary: summaryProp, client, events });
    const commands = useMemo(() => buildFocusPaletteCommands({ activeRoom, query, summary }), [activeRoom, query, summary]);
    if (commands.length === 0)
        return null;
    return (_jsxs("div", { "data-testid": "focus-command-palette", style: { display: "flex", flexDirection: "column", gap: 2 }, children: [_jsx("div", { style: {
                    padding: "4px 10px",
                    fontSize: TOKENS.microSize,
                    lineHeight: TOKENS.microLine,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: TOKENS.textFaint,
                }, children: "Focus Plugin" }), commands.map((cmd) => (_jsxs("button", { type: "button", onClick: () => {
                    onNavigate?.(cmd.target);
                    if (cmd.railOpen) {
                        dispatchFocusRailOpen(cmd.railOpen, onDispatchFocusRailOpen);
                    }
                    onClose?.();
                }, style: {
                    display: "flex",
                    alignItems: "center",
                    gap: TOKENS.spaceMd,
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: TOKENS.radiusMd,
                    border: "none",
                    backgroundColor: "transparent",
                    color: TOKENS.textMuted,
                    textAlign: "left",
                    cursor: "pointer",
                    transition: `background-color ${TOKENS.transitionFast}`,
                }, children: [_jsx(FocusIcon, { name: "layers", size: 16, color: TOKENS.text }), _jsxs("div", { style: { display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }, children: [_jsx("span", { style: {
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    fontSize: TOKENS.listSize,
                                    lineHeight: TOKENS.listLine,
                                    fontWeight: 500,
                                    color: TOKENS.text,
                                }, children: cmd.label }), _jsx("span", { style: {
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    fontSize: TOKENS.captionSize,
                                    lineHeight: TOKENS.captionLine,
                                    color: TOKENS.textFaint,
                                }, children: cmd.subtitle })] }), cmd.badge && (_jsx(FocusBadge, { tone: "neutral", variant: "soft", children: cmd.badge }))] }, cmd.id)))] }));
}
export default FocusCommandPalette;
