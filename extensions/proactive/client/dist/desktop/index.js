import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Lightweight Desktop React surface for `opensecond-plugin-proactive`. */
export function ProactiveDesktopPanel({ status, timeline, onToggleEnabled }) {
    const enabled = status?.proactive_enabled ?? false;
    return (_jsxs("section", { "data-testid": "ext-proactive-desktop-panel", children: [_jsxs("header", { children: [_jsx("h2", { children: "Proactive Engine" }), _jsx("button", { type: "button", onClick: () => {
                            onToggleEnabled?.(!enabled);
                        }, children: enabled ? "Turn Proactive OFF" : "Turn Proactive ON" })] }), _jsxs("p", { children: [enabled ? "Active" : "Switched OFF", " \u00B7 Dispatches: ", status?.recent_dispatches ?? 0, " \u00B7 Suppressed:", " ", status?.recent_suppressions ?? 0] }), _jsx("ul", { children: timeline.map((entry) => (_jsxs("li", { children: [_jsx("strong", { children: entry.title }), " (", entry.source, ") \u2014 ", entry.rationale] }, entry.id))) })] }));
}
