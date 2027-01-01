import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { STAGE_LABEL, VERDICT_LABEL, count, decisionLabel, fixed, pct } from "../format.js";
import { previewReplay } from "../preview.js";
import { DEFAULT_LAB_DESKTOP_UI_KIT } from "./types.js";
const KNOBS = [
    ["tauLow", "τ low", "Abstain below", 1, 0.005],
    ["tauHigh", "τ high", "Accept at or above", 1, 0.005],
    ["minMutationMargin", "Mutation margin floor", "Escalate below", 3, 0.05],
    ["stickinessKappa", "Stickiness κ", "Focus stack prior", 8, 0.1],
    ["attachThreshold", "Attach threshold", "Join frame floor", 1, 0.01],
    ["minMargin", "Min margin", "Lead over runner-up", 1, 0.01],
];
const ROWS = [
    ["accept", "Accept", "Perceive"],
    ["escalate", "Escalate", "Perceive"],
    ["abstain", "Abstain", "Perceive"],
    ["attach", "Attach", "Focus"],
    ["switches", "Focus switches", "Focus"],
    ["candidates", "New topic", "Focus"],
    ["focusAbstain", "Held back", "Focus"],
];
function pick(t) {
    return Object.fromEntries(KNOBS.map(([k]) => [k, t[k]]));
}
function Delta({ before, after }) {
    const d = after - before;
    if (d === 0)
        return _jsx("span", { className: "lab-delta", children: "\u00B10" });
    return _jsx("span", { className: d > 0 ? "lab-delta lab-delta-up" : "lab-delta lab-delta-down", children: d > 0 ? `+${count(d)}` : `−${count(-d)}` });
}
/** Sliders over the current thresholds; each change replays the window in the server's pure-Rust replay. */
export function LabReplayView({ days, host, ui = DEFAULT_LAB_DESKTOP_UI_KIT }) {
    const { Badge, Button, Icon } = ui;
    const api = host?.api ?? null;
    const preview = host?.preview ?? false;
    const [current, setCurrent] = useState(null);
    const [knobs, setKnobs] = useState(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [running, setRunning] = useState(false);
    const request = useMemo(() => ({ ...(knobs ?? {}), days }), [knobs, days]);
    const key = JSON.stringify(request);
    useEffect(() => {
        const body = JSON.parse(key);
        if (body.tauLow != null && body.tauHigh != null && body.tauLow >= body.tauHigh) {
            setError("τ low must stay below τ high.");
            return undefined;
        }
        let live = true;
        const timer = setTimeout(() => {
            setRunning(true);
            Promise.resolve()
                .then(() => (preview || !api ? previewReplay(body) : api.replay(body)))
                .then((next) => {
                if (!live)
                    return;
                setResult(next);
                setError(null);
                setCurrent((c) => c ?? next.current);
                setKnobs((k) => k ?? pick(next.current));
            })
                .catch((err) => {
                if (live)
                    setError(err instanceof Error ? err.message : "The replay did not run.");
            })
                .finally(() => {
                if (live)
                    setRunning(false);
            })
                .catch(() => undefined);
        }, 200);
        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [api, preview, key]);
    const moved = Boolean(current && knobs && KNOBS.some(([k]) => Math.abs(knobs[k] - current[k]) > 1e-9));
    return (_jsxs("div", { className: "lab-section", "data-testid": "lab-replay", children: [_jsxs("p", { className: "lab-lede", children: ["What-if over the last ", days === 1 ? "24 h" : `${days} days`, ". Nothing live changes."] }), _jsxs("div", { className: "lab-replay", children: [_jsxs("section", { className: "lab-card lab-knobs", "aria-label": "Candidate thresholds", children: [_jsxs("div", { className: "lab-card-head", children: [_jsx("h3", { className: "lab-card-title", children: "Candidate thresholds" }), _jsx(Button, { size: "sm", variant: "ghost", disabled: !moved, iconLeft: _jsx(Icon, { name: "rotate-ccw", className: "h-3.5 w-3.5" }), onClick: () => current && setKnobs(pick(current)), children: "Reset" })] }), KNOBS.map(([knobKey, label, hint, max, step]) => {
                                const value = knobs?.[knobKey] ?? 0;
                                const changed = current ? Math.abs(value - current[knobKey]) > 1e-9 : false;
                                const d = step < 0.01 ? 3 : 2;
                                return (_jsxs("label", { className: "lab-knob", children: [_jsxs("span", { className: "lab-knob-head", children: [_jsx("span", { className: "lab-knob-label", children: label }), _jsxs("span", { className: changed ? "lab-knob-value lab-knob-changed" : "lab-knob-value", children: [value.toFixed(d), changed && current && _jsxs("span", { className: "lab-knob-was", children: [" was ", current[knobKey].toFixed(d)] })] })] }), _jsx("input", { type: "range", className: "lab-range", min: 0, max: max, step: step, value: value, disabled: !knobs, "aria-label": label, onChange: (e) => {
                                                const next = Number(e.target.value);
                                                setKnobs((prev) => (prev ? { ...prev, [knobKey]: next } : prev));
                                            } }), _jsx("span", { className: "lab-knob-hint", children: hint })] }, knobKey));
                            })] }), _jsxs("section", { className: "lab-card lab-outcome", "aria-live": "polite", children: [_jsxs("div", { className: "lab-card-head", children: [_jsx("h3", { className: "lab-card-title", children: "Before vs after" }), result && (_jsxs("span", { className: "lab-muted", "data-testid": "lab-replay-stats", children: [count(result.replayed), " receipts in ", (result.elapsedMicros / 1000).toFixed(1), " ms \u00B7", " ", pct(result.replayed ? result.exact / result.replayed : null), " exact", running ? " · replaying…" : ""] }))] }), error && _jsx("p", { className: "lab-error", children: error }), result ? (_jsxs(_Fragment, { children: [_jsxs("table", { className: "lab-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Decision" }), _jsx("th", { scope: "col", children: "Before" }), _jsx("th", { scope: "col", children: "After" }), _jsx("th", { scope: "col", children: "\u0394" })] }) }), _jsxs("tbody", { children: [ROWS.map(([rowKey, label, stage]) => (_jsxs("tr", { className: result.before[rowKey] !== result.after[rowKey] ? "lab-tr-changed" : undefined, children: [_jsxs("th", { scope: "row", children: [_jsx("span", { className: "lab-tr-stage", children: stage }), " ", label] }), _jsx("td", { children: count(result.before[rowKey]) }), _jsx("td", { children: count(result.after[rowKey]) }), _jsx("td", { children: _jsx(Delta, { before: result.before[rowKey], after: result.after[rowKey] }) })] }, rowKey))), _jsxs("tr", { children: [_jsxs("th", { scope: "row", children: [_jsx("span", { className: "lab-tr-stage", children: "Labels" }), " Precision (", count(result.labeled), " labeled)"] }), _jsx("td", { children: pct(result.precisionBefore, 1) }), _jsx("td", { children: pct(result.precisionAfter, 1) }), _jsx("td", { children: result.precisionBefore !== null &&
                                                                    result.precisionBefore !== undefined &&
                                                                    result.precisionAfter !== null &&
                                                                    result.precisionAfter !== undefined ? (_jsxs("span", { className: "lab-delta", children: [result.precisionAfter >= result.precisionBefore ? "+" : "−", Math.abs((result.precisionAfter - result.precisionBefore) * 100).toFixed(1), " pts"] })) : (_jsx("span", { className: "lab-delta", children: "\u2014" })) })] })] })] }), _jsxs("div", { className: "lab-flips", children: [_jsxs("h4", { className: "lab-flips-title", children: [count(result.changed), " receipts decided differently", result.changed > result.flips.length ? ` · first ${result.flips.length} shown, labeled first` : ""] }), result.flips.length === 0 ? (_jsx("p", { className: "lab-muted", children: "Move a slider to preview flips." })) : (_jsx("ul", { className: "lab-flip-list", children: result.flips.map((f) => (_jsxs("li", { className: "lab-flip", children: [_jsx("span", { className: "lab-stage", children: STAGE_LABEL[f.stage] }), _jsxs("span", { className: "lab-flip-move", children: [decisionLabel(f.before), " ", _jsx(Icon, { name: "arrow-right", className: "lab-flip-arrow", "aria-hidden": "true" }), " ", decisionLabel(f.after)] }), _jsx("span", { className: "lab-flip-value", children: fixed(f.value) }), f.verdict && (_jsx(Badge, { tone: f.verdict === "right" ? "success" : "danger", variant: "outline", children: VERDICT_LABEL[f.verdict] })), _jsx("code", { className: "lab-id", children: f.receiptId })] }, f.receiptId))) }))] })] })) : (!error && _jsx("p", { className: "lab-muted", children: "Replaying\u2026" }))] })] })] }));
}
