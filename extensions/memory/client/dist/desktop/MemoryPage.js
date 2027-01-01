import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { W3_DEMO_MEMORY } from "./memoryDemo.js";
const EMPTY = { facts: [], lessons: [], trials: [] };
const DAY_MS = 86_400_000;
function FallbackWarmPage({ children, className, testId, look }) {
    return (_jsx("div", { "data-testid": testId, "data-look": look, className: className ? `wk ${className}` : "wk", children: children }));
}
function FallbackWorkHeader({ title = "Work", tabs, active = null, onTabChange, action, trailing, testId = "work-header", className, }) {
    return (_jsxs("header", { "data-testid": testId, className: className, children: [_jsx("b", { children: title }), tabs && tabs.length > 0 && (_jsx("div", { role: "tablist", "aria-label": "Sections", children: tabs.map((tab) => (_jsx("button", { type: "button", role: "tab", "aria-selected": active === tab.id, "data-testid": tab.testId ?? `work-tab-${tab.id}`, onClick: () => onTabChange?.(tab.id), children: tab.label }, tab.id))) })), action, trailing] }));
}
function FallbackWarmButton({ tone = "default", size = "md", icon, disabled, onClick, className, children, "data-testid": testId, }) {
    const classes = [
        "wk-btn",
        tone === "sun" ? "sun" : "",
        tone === "ink" ? "ink" : "",
        tone === "quiet" ? "q" : "",
        size === "sm" ? "sm" : "",
        size === "lg" ? "lg" : "",
        className ?? "",
    ]
        .filter(Boolean)
        .join(" ");
    return (_jsxs("button", { type: "button", "data-testid": testId, disabled: disabled, onClick: onClick, className: classes, children: [icon, children] }));
}
function FallbackWarmTag({ tone = "neutral", dot, strong, testId, className, children }) {
    const classes = ["wk-tg", tone === "sun" ? "sun" : "", tone === "ok" ? "ok" : "", strong ? "strong" : "", className ?? ""]
        .filter(Boolean)
        .join(" ");
    return (_jsxs("span", { "data-testid": testId, className: classes, children: [dot && _jsx("span", { "aria-hidden": "true", className: tone === "neutral" ? "wk-dot" : `wk-dot ${tone}` }), children] }));
}
function FallbackWarmProgress({ value, color, label, thin }) {
    const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
    return (_jsx("div", { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(pct * 100), className: thin ? "wk-pb thin" : "wk-pb", children: _jsx("i", { style: { width: `${pct * 100}%`, ...(color ? { background: color } : {}) } }) }));
}
function FallbackCastTile({ role, size = 40, radius, className }) {
    return (_jsx("span", { "aria-hidden": "true", "data-role": role, className: className, style: {
            display: "inline-grid",
            placeItems: "center",
            width: size,
            height: size,
            borderRadius: radius ?? Math.round(size * 0.3),
            flexShrink: 0,
        }, children: role[0]?.toUpperCase() ?? "?" }));
}
function FallbackInitialsTile({ name, size = 40, radius, className }) {
    const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase() ?? "")
        .join("");
    return (_jsx("span", { "aria-hidden": "true", className: className, style: {
            display: "inline-grid",
            placeItems: "center",
            width: size,
            height: size,
            borderRadius: radius ?? Math.round(size * 0.3),
            fontSize: Math.round(size * 0.35),
            fontWeight: 600,
            flexShrink: 0,
        }, children: initials }));
}
function FallbackIcon({ className, "aria-hidden": ariaHidden = true }) {
    return (_jsxs("svg", { "aria-hidden": ariaHidden, width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className: className, children: [_jsx("circle", { cx: "11", cy: "11", r: "8" }), _jsx("line", { x1: "21", y1: "21", x2: "16.65", y2: "16.65" })] }));
}
/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export const DEFAULT_MEMORY_PAGE_UI_KIT = {
    WarmPage: FallbackWarmPage,
    WorkHeader: FallbackWorkHeader,
    WarmButton: FallbackWarmButton,
    WarmTag: FallbackWarmTag,
    WarmProgress: FallbackWarmProgress,
    CastTile: FallbackCastTile,
    InitialsTile: FallbackInitialsTile,
    Icon: FallbackIcon,
};
function categoryLabel(category) {
    const c = category.trim();
    return c ? `${c[0]?.toUpperCase() ?? ""}${c.slice(1)}` : "Note";
}
/** Which day of its trial a habit is on, and how long the trial runs. */
export function trialDays(trial, now = Date.now()) {
    const start = Date.parse(trial.at);
    const end = Date.parse(trial.ends);
    const total = Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.max(1, Math.round((end - start) / DAY_MS)) : 14;
    const day = Number.isFinite(start) ? Math.min(total, Math.max(1, Math.floor((now - start) / DAY_MS) + 1)) : 1;
    return { day, total };
}
function SectionHead({ title, note, trail }) {
    return (_jsxs("div", { className: "flex items-center gap-2.5", children: [_jsx("b", { className: "wk-sm", children: title }), _jsx("span", { className: "wk-xs wk-ft", children: note }), trail && _jsx("span", { className: "ml-auto", children: trail })] }));
}
function ConfirmCard({ ui, id, text, from, onDrop, onKeep, }) {
    const { WarmButton } = ui;
    return (_jsxs("div", { className: "wk-card w3-confirm", "data-testid": `memory-confirm-${id}`, children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "w3-mem-t", children: text }), from && _jsx("div", { className: "wk-xs wk-ft", children: from })] }), _jsx(WarmButton, { size: "sm", onClick: onDrop, children: "Not true" }), _jsx(WarmButton, { size: "sm", tone: "sun", onClick: onKeep, children: "Keep it" })] }));
}
function LearnedRow(props) {
    const { CastTile, WarmButton, WarmProgress } = props.ui;
    return (_jsxs("div", { className: "w3-learn", "data-testid": `memory-trial-${props.id}`, children: [_jsx(CastTile, { role: props.role, size: 32, radius: 10 }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "w3-mem-t", children: props.text }), props.from && _jsx("div", { className: "wk-xs wk-ft", children: props.from }), _jsxs("div", { className: "mt-1.5 flex items-center gap-2", children: [_jsx("div", { className: "w-[140px]", children: _jsx(WarmProgress, { value: props.day / props.total, color: "var(--eh-text)", label: `${props.text}, day ${props.day} of ${props.total}` }) }), _jsxs("span", { className: "wk-xs wk-mt", children: ["Day ", props.day, " of ", props.total] })] })] }), _jsx(WarmButton, { size: "sm", onClick: props.onDrop, children: "Drop" }), _jsx(WarmButton, { size: "sm", tone: "sun", onClick: props.onKeep, children: "Keep" })] }));
}
/**
 * Work › Memory (W3.4): what OpenSecond heard and wants confirmed, what it always keeps in mind, the habits it is
 * trying out, and your data. Live mode maps the facts page; anything the server does not send stays hidden.
 */
export function MemoryPage({ host, uiKit } = {}) {
    const ui = useMemo(() => ({ ...DEFAULT_MEMORY_PAGE_UI_KIT, ...uiKit }), [uiKit]);
    const { WarmPage, WorkHeader, WarmButton, WarmTag, CastTile, InitialsTile, Icon } = ui;
    const isPreview = Boolean(host?.isPreview);
    const demo = Boolean(host?.demo);
    const ownerName = host?.ownerName;
    const previewFacts = host?.previewFacts ?? EMPTY;
    const tasksEnabled = Boolean(host?.tasksEnabled);
    const loadFacts = host?.loadFacts;
    const applySettings = host?.applySettings;
    const exportMemory = host?.exportMemory;
    const openAboutYou = host?.openAboutYou;
    const onSelectWorkTab = host?.onSelectWorkTab;
    const pushToast = host?.pushToast;
    const nowFn = host?.now;
    const [page, setPage] = useState(() => host?.initialPage ?? (isPreview ? previewFacts : EMPTY));
    const [exporting, setExporting] = useState(false);
    const load = useCallback(async () => {
        if (isPreview) {
            setPage(previewFacts);
            return;
        }
        if (!loadFacts) {
            setPage(host?.initialPage ?? EMPTY);
            return;
        }
        const next = await loadFacts();
        setPage(next ?? EMPTY);
    }, [host?.initialPage, isPreview, loadFacts, previewFacts]);
    useEffect(() => {
        load().catch(() => undefined);
    }, [load]);
    /** Sends one memory change, or applies it locally in preview. */
    const apply = (patch, local) => {
        if (isPreview || !applySettings) {
            setPage(local);
            return;
        }
        applySettings(patch)
            .then(() => load())
            .catch((err) => pushToast?.({
            title: "Couldn’t update memory",
            description: err instanceof Error ? err.message : undefined,
            tone: "danger",
        }));
    };
    const confirmFact = (id) => apply({ factConfirm: id }, (p) => ({ ...p, facts: p.facts.map((f) => (f.id === id ? { ...f, pending: false } : f)) }));
    const dropFact = (id) => apply({ factDrop: id }, (p) => ({ ...p, facts: p.facts.filter((f) => f.id !== id) }));
    const keepTrial = (id) => apply({ trialKeep: id }, (p) => ({ ...p, trials: (p.trials ?? []).filter((t) => t.id !== id) }));
    const dropTrial = (id) => apply({ trialDrop: id }, (p) => ({ ...p, trials: (p.trials ?? []).filter((t) => t.id !== id) }));
    const exportAll = async () => {
        if (!exportMemory)
            return;
        setExporting(true);
        try {
            await exportMemory(page);
            pushToast?.({ title: "Exported your memory", tone: "success" });
        }
        catch (err) {
            pushToast?.({ title: "Export failed", description: err instanceof Error ? err.message : "Error", tone: "danger" });
        }
        finally {
            setExporting(false);
        }
    };
    const pending = useMemo(() => page.facts.filter((f) => f.pending), [page.facts]);
    const always = useMemo(() => page.facts
        .filter((f) => !f.pending && f.category !== "people" && f.profile !== "hide")
        .sort((a, b) => Number(b.profile === "pin") - Number(a.profile === "pin"))
        .slice(0, 6), [page.facts]);
    const trials = page.trials ?? [];
    const lessons = page.lessons ?? [];
    const workTabs = [
        ...(tasksEnabled ? [{ id: "goals", label: "Goals" }] : []),
        { id: "people", label: "People" },
        ...(tasksEnabled ? [{ id: "review", label: "Review" }] : []),
        { id: "memory", label: "Memory" },
    ];
    const header = (_jsx(WorkHeader, { active: "memory", tabs: workTabs, onTabChange: (tab) => onSelectWorkTab?.(tab), trailing: host?.headerTrailing, action: _jsx(WarmButton, { size: "sm", "data-testid": "memory-search", icon: _jsx(Icon, { name: "search", "aria-hidden": "true", className: "h-4 w-4" }), onClick: openAboutYou, children: "Search memory" }) }));
    const waiting = demo ? W3_DEMO_MEMORY.confirm.length : pending.length;
    const factLine = (f) => (f.title && f.text && f.title !== f.text ? `${f.title}: ${f.text}` : f.text || f.title);
    const nowMs = nowFn ? nowFn() : undefined;
    return (_jsxs(WarmPage, { testId: "memory-page", look: "w3.4", children: [header, _jsx("div", { className: "wk-scroll", children: _jsxs("div", { className: "wk-pg", children: [_jsxs("div", { className: "flex items-center gap-4", children: [_jsx(InitialsTile, { name: ownerName || "You", size: 52, radius: 26 }), _jsxs("div", { children: [_jsx("h1", { className: "wk-h1", children: "Memory" }), _jsx("p", { className: "wk-sub mt-0.5", children: "What OpenSecond knows about you, your people and your goals. Only you see this." })] })] }), _jsxs("div", { className: "w3-mem", children: [_jsxs("div", { children: [_jsx(SectionHead, { title: "Confirm", note: "Heard from someone else. Kept only if you say so.", trail: waiting > 0 ? (_jsxs(WarmTag, { tone: "sun", dot: true, testId: "memory-waiting", children: [waiting, " waiting"] })) : undefined }), _jsx("div", { className: "mt-2.5", children: demo ? (W3_DEMO_MEMORY.confirm.map((c) => _jsx(ConfirmCard, { ui: ui, id: c.id, text: c.text, from: c.from }, c.id))) : pending.length > 0 ? (pending.map((f) => (_jsx(ConfirmCard, { ui: ui, id: f.id, text: factLine(f), from: f.from ? `From ${f.from}` : f.source, onDrop: () => dropFact(f.id), onKeep: () => confirmFact(f.id) }, f.id)))) : (_jsx("p", { className: "wk-sm wk-mt", children: "Nothing to check right now." })) }), _jsx("div", { className: "mt-[22px]", children: _jsx(SectionHead, { title: "Always in mind", note: "Used in every chat", trail: _jsx("button", { type: "button", className: "wk-lnk", "data-testid": "memory-edit", onClick: openAboutYou, children: "Edit" }) }) }), _jsxs("div", { className: "wk-cw mt-2.5 px-4 py-0.5", "data-testid": "memory-always", children: [demo
                                                    ? W3_DEMO_MEMORY.always.map((a) => (_jsxs("div", { className: "w3-aim", children: [_jsx("span", { children: a.label }), _jsx("span", { children: a.text }), _jsx("span", { children: a.pinned ? "Pinned" : "" })] }, a.id)))
                                                    : always.map((f) => (_jsxs("div", { className: "w3-aim", children: [_jsx("span", { children: categoryLabel(f.category) }), _jsx("span", { children: factLine(f) }), _jsx("span", { children: f.profile === "pin" ? "Pinned" : "" })] }, f.id))), !demo && always.length === 0 && _jsx("p", { className: "wk-sm wk-mt py-3", children: "Tell OpenSecond about yourself and it shows here." })] }), (demo || trials.length > 0) && (_jsxs(_Fragment, { children: [_jsx("div", { className: "mt-[22px]", children: _jsx(SectionHead, { title: "Learned", note: "Habits on a 14-day trial. Keep what works." }) }), _jsx("div", { className: "wk-card mt-2.5 px-4 py-0.5", children: demo
                                                        ? W3_DEMO_MEMORY.learned.map((l) => (_jsx(LearnedRow, { ui: ui, id: l.id, role: l.role, text: l.text, from: l.from, day: l.day, total: 14 }, l.id)))
                                                        : trials.map((t) => {
                                                            const { day, total } = trialDays(t, nowMs);
                                                            return (_jsx(LearnedRow, { ui: ui, id: t.id, role: "lead", text: t.text, from: t.said ? `From “${t.said}”` : "", day: day, total: total, onDrop: () => dropTrial(t.id), onKeep: () => keepTrial(t.id) }, t.id));
                                                        }) })] }))] }), _jsxs("div", { className: "grid content-start gap-3.5", children: [(demo || lessons.length > 0 || pending.length > 0) && (_jsxs("div", { className: "wk-cw px-[18px] py-4", "data-testid": "memory-week", children: [_jsx("b", { className: "wk-sm", children: "This week" }), _jsx("p", { className: "wk-sm wk-mt mt-1", children: demo
                                                        ? W3_DEMO_MEMORY.week
                                                        : [
                                                            lessons.length > 0 ? `Learned ${lessons.length} new ${lessons.length === 1 ? "thing" : "things"}.` : "",
                                                            pending.length > 0 ? `${pending.length} ${pending.length === 1 ? "thing needs" : "things need"} a check.` : "",
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" ") })] })), demo && (_jsxs("div", { className: "wk-card px-[18px] py-3.5", children: [_jsx("b", { className: "wk-sm", children: "Each teammate\u2019s notes" }), _jsx("p", { className: "wk-xs wk-ft", children: "Private to that teammate unless you share" }), _jsx("div", { className: "mt-1.5", children: W3_DEMO_MEMORY.teammates.map((t) => (_jsxs("div", { className: "w3-side-row", children: [_jsx(CastTile, { role: t.role, size: 26, radius: 8 }), _jsx("b", { className: "flex-1", children: t.name }), _jsxs("span", { className: "wk-xs wk-ft", children: [t.notes, " notes"] })] }, t.role))) })] })), _jsxs("div", { className: "wk-card w3-data px-[18px] py-3.5", children: [_jsx("b", { className: "wk-sm", children: "Your data" }), _jsx("button", { type: "button", "data-testid": "memory-export", disabled: exporting, onClick: () => {
                                                        exportAll().catch(() => undefined);
                                                    }, children: demo ? "Export everything (Markdown)" : exporting ? "Exporting…" : "Export everything" }), demo ? (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", children: ["Never remember the ", W3_DEMO_MEMORY.privateChat, " chat"] }), _jsx("button", { type: "button", className: "ink", children: "Forget everything\u2026" })] })) : (_jsx("button", { type: "button", className: "ink", "data-testid": "memory-settings", onClick: openAboutYou, children: "Manage in Settings\u2026" }))] })] })] })] }) })] }));
}
