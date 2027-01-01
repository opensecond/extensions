import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { STAGE_LABEL, VERDICT_LABEL, count } from "../format.js";
import { previewScoreboard, previewTrace } from "../preview.js";
import { LabReceiptCard } from "./LabReceiptCard.js";
import { LabReplayView } from "./LabReplay.js";
import { LabScoreboardView } from "./LabScoreboard.js";
import { DEFAULT_LAB_DESKTOP_UI_KIT } from "./types.js";
const WINDOWS = [
    ["1", "24 h"],
    ["7", "7 days"],
    ["30", "30 days"],
].map(([value, label]) => ({ value, label }));
const STAGE_FILTERS = [
    ["all", "All"],
    ["perceive", "Perceive"],
    ["revision", "Revision"],
    ["focus", "Focus"],
    ["wake", "Wake"],
    ["compact", "Compact"],
].map(([value, label]) => ({ value, label }));
function errText(err) {
    return err instanceof Error ? err.message : "The Lab could not be read.";
}
/** Reads a trace (or, in Preview Mode, the sample one) and lets a receipt's label change in place. */
function useLabTrace(host, query, reloadKey) {
    const api = host.api ?? null;
    const preview = host.preview ?? false;
    const [trace, setTrace] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    const key = JSON.stringify(query);
    useEffect(() => {
        const controller = new AbortController();
        const q = JSON.parse(key);
        setLoading(true);
        Promise.resolve()
            .then(() => (preview || !api ? previewTrace(q) : api.getTrace(q, controller.signal)))
            .then((next) => {
            setTrace(next);
            setError(null);
        })
            .catch((err) => {
            if (!controller.signal.aborted)
                setError(errText(err));
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        })
            .catch(() => undefined);
        return () => controller.abort();
    }, [api, preview, key, reloadKey]);
    const relabel = useCallback((id, verdict) => {
        setTrace((t) => t
            ? { ...t, receipts: t.receipts.map((r) => (r.id === id ? { ...r, label: { receiptId: id, verdict, at: Date.now() / 1000 } } : r)) }
            : t);
    }, []);
    return { trace, error, loading, relabel };
}
function useLabel(host, onLabeled) {
    const api = host.api ?? null;
    const preview = host.preview ?? false;
    const toast = host.toast;
    const [busy, setBusy] = useState(false);
    return {
        busy,
        label: (receipt, verdict) => {
            setBusy(true);
            Promise.resolve()
                .then(() => (preview || !api ? undefined : api.labelReceipt({ receiptId: receipt.id, verdict })))
                .then(() => {
                onLabeled(receipt.id, verdict);
                toast?.({ title: `Labeled ${VERDICT_LABEL[verdict]}`, description: receipt.id, tone: "success", durationMs: 1800 });
            })
                .catch((err) => toast?.({ title: "Label not kept", description: errText(err), tone: "danger" }))
                .finally(() => setBusy(false))
                .catch(() => undefined);
        },
    };
}
function ReceiptList({ trace, loading, error, empty, onLabel, labeling, openFirst, alwaysLabel, ui, }) {
    const { EmptyState, Icon } = ui;
    if (error)
        return _jsx("p", { className: "lab-error", children: error });
    if (!trace && loading)
        return _jsx("p", { className: "lab-muted", children: "Reading receipts\u2026" });
    if (!trace || trace.receipts.length === 0)
        return _jsx(EmptyState, { icon: _jsx(Icon, { name: "activity", className: "h-5 w-5" }), title: empty.title, description: empty.description });
    return (_jsxs("div", { className: "lab-list", children: [trace.receipts.map((r, i) => (_jsx(LabReceiptCard, { receipt: r, defaultOpen: openFirst && i === 0, onLabel: onLabel, labeling: labeling, alwaysLabel: alwaysLabel, ui: ui }, r.id))), trace.total > trace.receipts.length && (_jsxs("p", { className: "lab-muted", children: ["Showing ", count(trace.receipts.length), " of ", count(trace.total), ". Narrow the search to see the rest."] }))] }));
}
function TraceView({ days, reloadKey, host, ui }) {
    const { Icon, Input, SegmentedControl, Switch } = ui;
    const [q, setQ] = useState("");
    const [stage, setStage] = useState("all");
    const [anomalies, setAnomalies] = useState(false);
    const [context, setContext] = useState(false);
    const [debounced, setDebounced] = useState("");
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(q.trim()), 250);
        return () => clearTimeout(timer);
    }, [q]);
    const query = useMemo(() => ({
        days,
        ...(stage === "all" ? {} : { stage }),
        ...(debounced ? { q: debounced } : {}),
        ...(anomalies ? { anomalies: true } : {}),
        ...(context ? {} : { decisions: true }),
    }), [days, stage, debounced, anomalies, context]);
    const { trace, error, loading, relabel } = useLabTrace(host, query, reloadKey);
    const { label, busy } = useLabel(host, relabel);
    return (_jsxs("div", { className: "lab-section", "data-testid": "lab-trace", children: [_jsxs("div", { className: "lab-filters", children: [_jsx("div", { className: "lab-search", children: _jsx(Input, { leading: _jsx(Icon, { name: "search", className: "h-3.5 w-3.5" }), value: q, onChange: (e) => setQ(e.target.value), onClear: () => setQ(""), placeholder: "Search receipts\u2026", "aria-label": "Search receipts" }) }), _jsx(SegmentedControl, { size: "sm", "aria-label": "Stage", options: STAGE_FILTERS, value: stage, onChange: setStage }), _jsxs("div", { className: "lab-switches", children: [_jsx(Switch, { checked: anomalies, onCheckedChange: setAnomalies, label: "Only anomalies" }), _jsx(Switch, { checked: context, onCheckedChange: setContext, label: "Context events" })] })] }), trace && (_jsxs("div", { className: "lab-sources", "aria-label": "Receipts per stage", children: [trace.sources.map((s) => (_jsxs("span", { className: s.live ? "lab-source" : "lab-source lab-source-soon", children: [STAGE_LABEL[s.stage], " ", _jsx("strong", { children: s.live ? count(s.receipts) : "soon" })] }, s.stage))), _jsxs("span", { className: "lab-source lab-source-total", children: [count(trace.total), " matching \u00B7 last ", trace.days === 1 ? "24 h" : `${trace.days} days`] })] })), _jsx(ReceiptList, { trace: trace, loading: loading, error: error, onLabel: label, labeling: busy, openFirst: true, ui: ui, empty: {
                    title: "No receipts yet",
                    description: "Stage receipts appear here as turns run.",
                } })] }));
}
function BreakageView({ days, reloadKey, host, ui }) {
    const { Switch } = ui;
    const [unlabeled, setUnlabeled] = useState(true);
    const query = useMemo(() => ({ days, anomalies: true, ...(unlabeled ? { unlabeled: true } : {}) }), [days, unlabeled]);
    const { trace, error, loading, relabel } = useLabTrace(host, query, reloadKey);
    const { label, busy } = useLabel(host, relabel);
    return (_jsxs("div", { className: "lab-section", "data-testid": "lab-breakage", children: [_jsxs("div", { className: "lab-filters", children: [_jsx("p", { className: "lab-lede", children: "Anomalies worth labeling; verdicts feed calibration and evals." }), _jsx(Switch, { checked: unlabeled, onCheckedChange: setUnlabeled, label: "Unlabeled only" })] }), _jsx(ReceiptList, { trace: trace, loading: loading, error: error, onLabel: label, labeling: busy, alwaysLabel: true, ui: ui, empty: { title: "Nothing to look at", description: "No uncertain or deferred decisions in this window." } })] }));
}
function ScoreboardTab({ days, reloadKey, host }) {
    const api = host.api ?? null;
    const preview = host.preview ?? false;
    const [board, setBoard] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        Promise.resolve()
            .then(() => (preview || !api ? previewScoreboard(days) : api.getScoreboard(days, controller.signal)))
            .then((next) => {
            setBoard(next);
            setError(null);
        })
            .catch((err) => {
            if (!controller.signal.aborted)
                setError(errText(err));
        })
            .catch(() => undefined);
        return () => controller.abort();
    }, [api, preview, days, reloadKey]);
    if (error)
        return _jsx("p", { className: "lab-error", children: error });
    if (!board)
        return _jsx("p", { className: "lab-muted", children: "Measuring\u2026" });
    return _jsx(LabScoreboardView, { board: board });
}
const DEFAULT_HOST = { preview: true };
/** Developer Mode's Lab: Pipeline Trace, Scoreboard, Breakage Queue and 7-Day Replay. */
export function LabPage({ host = DEFAULT_HOST, ui = DEFAULT_LAB_DESKTOP_UI_KIT }) {
    const { Badge, Button, Icon, SegmentedControl, Tab, TabList, TabPanel, Tabs } = ui;
    const [tab, setTab] = useState("trace");
    const [windowDays, setWindowDays] = useState("7");
    const [reloadKey, setReloadKey] = useState(0);
    const preview = host.preview ?? false;
    const days = Number(windowDays);
    return (_jsx("div", { className: "lab-page", "data-testid": "lab-page", children: _jsxs("div", { className: "lab-inner", children: [_jsxs("header", { className: "lab-header", children: [_jsxs("div", { children: [_jsxs("h1", { className: "lab-title", children: ["Lab ", _jsx(Badge, { tone: "accent", children: "Developer Mode" }), preview && _jsx(Badge, { tone: "neutral", children: "Preview data" })] }), _jsx("p", { className: "lab-lede", children: "Gate numbers, scoreboard metrics, and offline replay." })] }), _jsxs("div", { className: "lab-header-actions", children: [_jsx(SegmentedControl, { size: "sm", "aria-label": "Window", options: WINDOWS, value: windowDays, onChange: setWindowDays }), _jsx(Button, { size: "sm", variant: "secondary", iconLeft: _jsx(Icon, { name: "refresh", className: "h-3.5 w-3.5" }), onClick: () => setReloadKey((k) => k + 1), children: "Refresh" })] })] }), _jsxs(Tabs, { value: tab, onValueChange: (v) => setTab(v), children: [_jsxs(TabList, { "aria-label": "Lab views", children: [_jsx(Tab, { value: "trace", children: "Pipeline Trace" }), _jsx(Tab, { value: "scoreboard", children: "Scoreboard" }), _jsx(Tab, { value: "breakage", children: "Breakage Queue" }), _jsx(Tab, { value: "replay", children: "7-Day Replay" })] }), [
                            ["trace", _jsx(TraceView, { days: days, reloadKey: reloadKey, host: host, ui: ui })],
                            ["scoreboard", _jsx(ScoreboardTab, { days: days, reloadKey: reloadKey, host: host })],
                            ["breakage", _jsx(BreakageView, { days: days, reloadKey: reloadKey, host: host, ui: ui })],
                            ["replay", _jsx(LabReplayView, { days: days, host: host, ui: ui })],
                        ].map(([value, panel]) => (_jsx(TabPanel, { value: value, className: "lab-panel", children: panel }, value)))] })] }) }));
}
