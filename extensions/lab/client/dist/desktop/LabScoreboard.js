import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { count, fixed, pct } from "../format.js";
function Tile({ label, value, detail, testId }) {
    return (_jsxs("div", { className: "lab-tile", "data-testid": testId, children: [_jsx("span", { className: "lab-tile-label", children: label }), _jsx("span", { className: "lab-tile-value", children: value }), detail && _jsx("span", { className: "lab-tile-detail", children: detail })] }));
}
function Row({ label, value }) {
    return (_jsxs("div", { className: "lab-row", children: [_jsx("span", { children: label }), _jsx("strong", { children: value })] }));
}
/** One labeled stacked bar (legend below, each segment named on hover), for the cascade's three ways. */
function SplitBar({ segments, label }) {
    const total = segments.reduce((sum, [, , v]) => sum + v, 0);
    return (_jsxs("div", { className: "lab-split", children: [_jsx("div", { className: "lab-split-bar", role: "img", "aria-label": `${label}: ${segments.map(([, l, v]) => `${l} ${v}`).join(", ")}`, children: total === 0 ? (_jsx("span", { className: "lab-split-empty" })) : (segments
                    .filter(([, , v]) => v > 0)
                    .map(([key, name, value, tone]) => (_jsx("span", { className: `lab-split-seg lab-split-${tone}`, style: { flexGrow: value }, title: `${name}: ${value} (${pct(value / total)})` }, key)))) }), _jsx("div", { className: "lab-legend", children: segments.map(([key, name, value, tone]) => (_jsxs("span", { className: "lab-legend-item", children: [_jsx("span", { className: `lab-swatch lab-split-${tone}`, "aria-hidden": "true" }), name, " ", _jsx("strong", { children: count(value) })] }, key))) })] }));
}
/** The calibration cutoffs on one 0–1 axis: abstain below τ low, escalate between, accept at τ high. */
function ThresholdAxis({ t }) {
    return (_jsxs("div", { className: "lab-axis", "data-testid": "lab-threshold-axis", children: [_jsxs("div", { className: "lab-axis-track", "aria-hidden": "true", children: [_jsx("span", { className: "lab-axis-zone lab-split-quiet", style: { width: `${t.tauLow * 100}%` } }), _jsx("span", { className: "lab-axis-zone lab-split-warn", style: { width: `${(t.tauHigh - t.tauLow) * 100}%` } }), _jsx("span", { className: "lab-axis-zone lab-split-good", style: { width: `${(1 - t.tauHigh) * 100}%` } })] }), _jsxs("div", { className: "lab-axis-labels", children: [_jsxs("span", { style: { left: `${t.tauLow * 100}%` }, children: ["\u03C4 low ", t.tauLow.toFixed(3)] }), _jsxs("span", { style: { left: `${t.tauHigh * 100}%` }, children: ["\u03C4 high ", t.tauHigh.toFixed(3)] })] }), _jsx("div", { className: "lab-legend", children: [
                    ["quiet", "Abstain"],
                    ["warn", "Escalate"],
                    ["good", "Accept"],
                ].map(([tone, label]) => (_jsxs("span", { className: "lab-legend-item", children: [_jsx("span", { className: `lab-swatch lab-split-${tone}`, "aria-hidden": "true" }), label] }, tone))) })] }));
}
/** Precision side by side: the gates, the equal-budget random pick, and the base rate any pick expects. */
function BaselineBars({ board }) {
    const b = board.baseline;
    const rows = [
        ["Gates", b.gatePrecision, b.gateLabeled, 1],
        ["Random pick", b.randomPrecision, b.randomLabeled, 0],
        ["Base rate", b.baseRate, board.labels.labeled, 0],
    ];
    return (_jsx("div", { className: "lab-bars", "data-testid": "lab-baseline", children: rows.map(([label, value, n, strong]) => (_jsxs("div", { className: "lab-bar-row", title: `${label}: ${pct(value, 1)} on ${n} labeled`, children: [_jsx("span", { className: "lab-bar-label", children: label }), _jsx("span", { className: "lab-bar-track", children: value !== null && value !== undefined && (_jsx("span", { className: strong ? "lab-bar-fill lab-bar-strong" : "lab-bar-fill", style: { width: `${Math.max(value * 100, 1)}%` } })) }), _jsx("span", { className: "lab-bar-value", children: pct(value, 1) }), _jsxs("span", { className: "lab-bar-n", children: ["n=", n] })] }, label))) }));
}
function Card({ title, top, rows }) {
    return (_jsxs("section", { className: "lab-card", children: [_jsx("h3", { className: "lab-card-title", children: title }), top, rows.map(([label, value]) => (_jsx(Row, { label: label, value: value }, label)))] }));
}
function modeStat(tok, hit) {
    return `${tok === null || tok === undefined ? "—" : count(Math.round(tok))} · ${pct(hit)}`;
}
/** Scoreboard panel showing gate metrics, calibration thresholds, and baseline precision lift. */
export function LabScoreboardView({ board }) {
    const { perceive, focus, beliefs, wake, compact, labels, baseline, thresholds } = board;
    const lift = baseline.gatePrecision !== null && baseline.gatePrecision !== undefined && baseline.baseRate !== null && baseline.baseRate !== undefined
        ? baseline.gatePrecision - baseline.baseRate
        : null;
    const tiles = [
        ["Receipts", count(board.receipts), `last ${board.days === 1 ? "24 h" : `${board.days} days`}`, "lab-tile-receipts"],
        ["Labeled agreement", pct(labels.agreement), `${count(labels.right)} right · ${count(labels.wrong)} wrong`],
        ["Precision · recall", `${pct(labels.precision)} · ${pct(labels.recall)}`, `${count(labels.labeled)} labeled decisions`],
        [
            "NO_REPLY rate",
            pct(wake.noReplyRate),
            `${count(wake.quietTurns)}/${count(wake.eventTurns)} quiet${wake.gated ? ` · skip ${count(wake.wouldSkip ?? 0)} (${count(wake.saved ?? 0)} ok, ${count(wake.missed ?? 0)} missed)` : ""}`,
        ],
    ];
    return (_jsxs("div", { className: "lab-section", "data-testid": "lab-scoreboard", children: [_jsx("div", { className: "lab-tiles", children: tiles.map(([label, value, detail, testId]) => (_jsx(Tile, { label: label, value: value, detail: detail, testId: testId }, label))) }), _jsxs("div", { className: "lab-grid", children: [_jsx(Card, { title: "Perceive cascade", top: _jsx(SplitBar, { label: "Perceive decisions", segments: [
                                ["accept", "Accept", perceive.accept, "good"],
                                ["escalate", "Escalate", perceive.escalate, "warn"],
                                ["abstain", "Abstain", perceive.abstain, "quiet"],
                            ] }), rows: [
                            ["Decisions", count(perceive.decisions)],
                            ["Mean calibrated confidence", fixed(perceive.meanConfidence)],
                            [
                                "Mean inference latency",
                                perceive.meanLatencyMs === null || perceive.meanLatencyMs === undefined ? "—" : `${Math.round(perceive.meanLatencyMs)} ms`,
                            ],
                            ["Saturated", count(perceive.saturated)],
                        ] }), _jsx(Card, { title: "Calibration thresholds", top: _jsx(ThresholdAxis, { t: thresholds }), rows: [
                            ["Min mutation margin", fixed(thresholds.minMutationMargin)],
                            ["Calibrated on", thresholds.calibrationN > 0 ? `${count(thresholds.calibrationN)} pts` : "cost-derived"],
                        ] }), _jsx(Card, { title: "Focus routing", top: _jsx(SplitBar, { label: "Focus routings", segments: [
                                ["attach", "Attach", focus.attach, "good"],
                                ["candidates", "New topic", focus.candidates, "warn"],
                                ["abstain", "Held back", focus.abstain, "quiet"],
                            ] }), rows: [
                            ["Focus switches", count(focus.switches)],
                            ["Mean joined posterior", fixed(focus.meanPosterior)],
                            [
                                "Stickiness κ · attach · margin",
                                `${thresholds.stickinessKappa.toFixed(2)} · ${thresholds.attachThreshold.toFixed(2)} · ${thresholds.minMargin.toFixed(2)}`,
                            ],
                            ["Events kept", count(focus.events)],
                        ] }), _jsx(Card, { title: "Beliefs (Ground + Revision)", rows: [
                            ["Withdrawn · closed asks", `${count(beliefs.withdrawn)} · ${count(beliefs.alreadyClosed)}`],
                            ["Marked stale", count(beliefs.mayBeStale)],
                            ["Linked entities", count(beliefs.linkedEntities)],
                            ["Slot revisions · invalidations", `${count(beliefs.revisions)} · ${count(beliefs.invalidations)}`],
                            ["Active · held · contested", `${count(beliefs.activeClaims)} · ${count(beliefs.heldClaims)} · ${count(beliefs.contested)}`],
                            ["Asks still watched", count(beliefs.openAsks)],
                        ] }), compact && (_jsx(Card, { title: "Context compaction", rows: [
                            [
                                "Turns · scored · fired · acted",
                                `${count(compact.turns ?? 0)} · ${count(compact.scored ?? 0)} · ${count(compact.fired ?? 0)} · ${count(compact.acted ?? 0)}`,
                            ],
                            ["Predicted net saving", `$${(compact.predictedSavingUsd ?? 0).toFixed(3)}`],
                            ["Shadow tokens/turn · hit", modeStat(compact.shadowTokensPerTurn, compact.shadowCacheHitRate)],
                            ["Active tokens/turn · hit", modeStat(compact.activeTokensPerTurn, compact.activeCacheHitRate)],
                        ] })), _jsxs("section", { className: "lab-card lab-card-wide", children: [_jsxs("div", { className: "lab-card-head", children: [_jsx("h3", { className: "lab-card-title", children: "Gates vs equal-budget random pick" }), _jsxs("span", { className: "lab-muted", children: [count(baseline.budget), " acted on of ", count(baseline.candidates), " decisions \u00B7 seed ", baseline.seed.toString(16).slice(0, 8)] })] }), _jsx(BaselineBars, { board: board }), _jsx("p", { className: "lab-muted", children: lift === null
                                    ? "Label decisions in Breakage Queue to compare against chance."
                                    : `Lift over chance: ${lift >= 0 ? "+" : ""}${(lift * 100).toFixed(1)} pts (random pick matches base rate).` })] })] })] }));
}
