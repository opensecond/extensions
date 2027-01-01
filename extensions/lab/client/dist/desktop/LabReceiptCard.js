import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { PIPELINE, STAGE_LABEL, VERDICT_LABEL, decisionLabel, decisionTone, formatAt, formatNumber, isUnit, numberLabel, verdictChoices, } from "../format.js";
import { DEFAULT_LAB_DESKTOP_UI_KIT } from "./types.js";
/** One number: its value, the cutoff it was compared to, and a meter when it is a probability. */
function NumberRow({ n }) {
    const unit = isUnit(n);
    const threshold = n.threshold ?? null;
    const passes = threshold === null ? null : n.value >= threshold;
    return (_jsxs("div", { className: "lab-num", "data-testid": `lab-num-${n.key}`, children: [_jsx("span", { className: "lab-num-key", children: numberLabel(n.key) }), _jsxs("span", { className: "lab-num-value", children: [formatNumber(n), threshold !== null && (_jsxs("span", { className: "lab-num-cut", children: [passes ? " ≥ " : " < ", threshold.toFixed(3)] }))] }), unit && (_jsxs("span", { className: "lab-meter", "aria-hidden": "true", children: [_jsx("span", { className: passes === false ? "lab-meter-fill lab-meter-fill-under" : "lab-meter-fill", style: { width: `${n.value * 100}%` } }), threshold !== null && threshold >= 0 && threshold <= 1 && (_jsx("span", { className: "lab-meter-tick", style: { left: `${threshold * 100}%` } }))] }))] }));
}
/** Perceive → Ground → Revision → Focus → Wake → Compact, with this receipt's stage lit. */
function PipelineStrip({ receipt }) {
    const lit = new Set([receipt.stage, ...(receipt.stage === "revision" ? ["ground"] : [])]);
    return (_jsx("ol", { className: "lab-pipe", "aria-label": "Pipeline stage", children: PIPELINE.map((stage) => (_jsx("li", { className: stage === "ground" && !lit.has(stage)
                ? "lab-pipe-step lab-pipe-soon"
                : lit.has(stage)
                    ? "lab-pipe-step lab-pipe-lit"
                    : "lab-pipe-step", children: STAGE_LABEL[stage] }, stage))) }));
}
/** A gate receipt: what was decided, and (opened) the exact numbers behind it. */
export function LabReceiptCard({ receipt, defaultOpen = false, onLabel, labeling = false, alwaysLabel = false, ui = DEFAULT_LAB_DESKTOP_UI_KIT, }) {
    const { Badge, Icon } = ui;
    const [open, setOpen] = useState(defaultOpen);
    const label = receipt.label?.verdict ?? null;
    return (_jsxs("article", { className: receipt.anomaly ? "lab-receipt lab-receipt-anomaly" : "lab-receipt", "data-testid": `lab-receipt-${receipt.id}`, children: [_jsxs("button", { type: "button", className: "lab-receipt-head", "aria-expanded": open, onClick: () => setOpen((v) => !v), children: [_jsx("span", { className: "lab-stage", children: STAGE_LABEL[receipt.stage] }), _jsx(Badge, { tone: decisionTone(receipt), children: decisionLabel(receipt.decision) }), _jsx("span", { className: "lab-receipt-summary", children: receipt.summary }), label && (_jsx(Badge, { tone: label === "right" ? "success" : "danger", variant: "outline", children: VERDICT_LABEL[label] })), _jsx("span", { className: "lab-receipt-at", children: formatAt(receipt.at) }), _jsx(Icon, { name: open ? "chevron-up" : "chevron-down", className: "lab-chevron", "aria-hidden": "true" })] }), open && (_jsxs("div", { className: "lab-receipt-body", children: [_jsx(PipelineStrip, { receipt: receipt }), receipt.numbers.length > 0 ? (_jsx("div", { className: "lab-nums", children: receipt.numbers.map((n) => (_jsx(NumberRow, { n: n }, n.key))) })) : (_jsx("p", { className: "lab-muted", children: receipt.stage === "revision" ? "Settled on facts below." : "Context event (no scores)." })), receipt.facts.length > 0 && (_jsx("dl", { className: "lab-facts", children: receipt.facts.map((f) => (_jsxs("div", { className: "lab-fact", children: [_jsx("dt", { children: f.key.replace(/_/g, " ") }), _jsx("dd", { children: f.value })] }, f.key))) })), _jsxs("div", { className: "lab-receipt-foot", children: [_jsx("code", { className: "lab-id", children: receipt.id }), receipt.roomId ? _jsxs("span", { className: "lab-muted", children: ["room ", receipt.roomId] }) : null, receipt.messageId ? _jsxs("span", { className: "lab-muted", children: ["message ", receipt.messageId] }) : null] })] })), onLabel && receipt.gateDecision && (open || alwaysLabel) && (_jsx("div", { className: "lab-label-row", role: "group", "aria-label": "Label this decision", children: verdictChoices(receipt.stage).map((choice) => (_jsx("button", { type: "button", className: label === choice.verdict ? "lab-chip lab-chip-on" : "lab-chip", "aria-pressed": label === choice.verdict, disabled: labeling, onClick: () => onLabel(receipt, choice.verdict), children: choice.label }, choice.verdict))) }))] }));
}
