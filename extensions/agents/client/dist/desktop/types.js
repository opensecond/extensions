import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { createContext, forwardRef, useContext, useId, useState, } from "react";
/** Concatenates truthy CSS class tokens. */
export function cn(...parts) {
    return parts.filter(Boolean).join(" ");
}
/** Extracts a machine-readable `code` field from an HTTP error payload, when present. */
export function apiErrorCode(error) {
    if (typeof error !== "object" || error === null)
        return null;
    const body = "body" in error ? error.body : null;
    if (typeof body === "object" && body !== null && "code" in body && typeof body.code === "string") {
        return body.code;
    }
    if ("code" in error && typeof error.code === "string") {
        return error.code;
    }
    return null;
}
/** True when a delegated child thread has reached a terminal state. */
export function isDelegationTerminal(state) {
    return state === "completed" || state === "failed" || state === "canceled";
}
function FallbackBadge({ tone = "neutral", variant = "soft", className, children }) {
    return (_jsx("span", { "data-tone": tone, "data-variant": variant, className: className, children: children }));
}
function FallbackButton({ disabled, loading, iconLeft, onClick, style, className, "data-testid": testId, children }) {
    return (_jsxs("button", { type: "button", "data-testid": testId, disabled: disabled || loading, onClick: onClick, style: style, className: className, children: [iconLeft, children] }));
}
function FallbackIconButton({ icon, "aria-label": ariaLabel, disabled, onClick, className }) {
    return (_jsx("button", { type: "button", "aria-label": ariaLabel, disabled: disabled, onClick: onClick, className: className, children: icon }));
}
function FallbackIcon({ name, className, "aria-hidden": ariaHidden = true }) {
    const glyph = (() => {
        switch (name) {
            case "plus":
                return (_jsxs(_Fragment, { children: [_jsx("line", { x1: "12", y1: "5", x2: "12", y2: "19" }), _jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" })] }));
            case "x":
                return (_jsxs(_Fragment, { children: [_jsx("line", { x1: "18", y1: "6", x2: "6", y2: "18" }), _jsx("line", { x1: "6", y1: "6", x2: "18", y2: "18" })] }));
            case "chevron-right":
                return _jsx("polyline", { points: "9 18 15 12 9 6" });
            case "chevron-up":
                return _jsx("polyline", { points: "18 15 12 9 6 15" });
            case "chevron-down":
                return _jsx("polyline", { points: "6 9 12 15 18 9" });
            case "arrow-left":
                return (_jsxs(_Fragment, { children: [_jsx("line", { x1: "19", y1: "12", x2: "5", y2: "12" }), _jsx("polyline", { points: "12 19 5 12 12 5" })] }));
            case "arrow-right":
                return (_jsxs(_Fragment, { children: [_jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" }), _jsx("polyline", { points: "12 5 19 12 12 19" })] }));
            case "check":
                return _jsx("polyline", { points: "20 6 9 17 4 12" });
            case "lock":
                return (_jsxs(_Fragment, { children: [_jsx("rect", { x: "3", y: "11", width: "18", height: "11", rx: "2", ry: "2" }), _jsx("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })] }));
            case "search":
                return (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "11", cy: "11", r: "8" }), _jsx("line", { x1: "21", y1: "21", x2: "16.65", y2: "16.65" })] }));
            case "info":
                return (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "12", cy: "12", r: "10" }), _jsx("line", { x1: "12", y1: "16", x2: "12", y2: "12" }), _jsx("line", { x1: "12", y1: "8", x2: "12.01", y2: "8" })] }));
            case "trash":
                return (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "3 6 5 6 21 6" }), _jsx("path", { d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" })] }));
            default:
                return _jsx("circle", { cx: "12", cy: "12", r: "7" });
        }
    })();
    return (_jsx("svg", { "aria-hidden": ariaHidden, "data-icon": name, width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className: className, children: glyph }));
}
const FallbackInput = forwardRef(function FallbackInput({ label, value, onChange, onKeyDown, placeholder, error, spellCheck, autoComplete, "aria-label": ariaLabel, "data-testid": testId, className, }, ref) {
    const id = useId();
    return (_jsxs("div", { className: className, children: [label && _jsx("label", { htmlFor: id, children: label }), _jsx("input", { ref: ref, id: id, "data-testid": testId, value: value ?? "", onChange: onChange, onKeyDown: onKeyDown, placeholder: placeholder, spellCheck: spellCheck, autoComplete: autoComplete, "aria-label": ariaLabel ?? label }), error && _jsx("span", { role: "alert", children: error })] }));
});
function FallbackTextarea({ label, value, onChange, placeholder, rows, "aria-label": ariaLabel, "data-testid": testId, className, }) {
    const id = useId();
    return (_jsxs("div", { className: className, children: [label && _jsx("label", { htmlFor: id, children: label }), _jsx("textarea", { id: id, "data-testid": testId, value: value ?? "", onChange: onChange, placeholder: placeholder, rows: rows, "aria-label": ariaLabel ?? label })] }));
}
function FallbackSelect({ label, value, onChange, options, disabled, className }) {
    const id = useId();
    return (_jsxs("div", { className: className, children: [label && _jsx("label", { htmlFor: id, children: label }), _jsx("select", { id: id, value: value, disabled: disabled, "aria-label": label, onChange: (e) => onChange(e.target.value), children: options.map((opt) => (_jsx("option", { value: opt.value, disabled: opt.disabled, children: opt.label }, opt.value))) })] }));
}
function FallbackSwitch({ checked, onCheckedChange, label, disabled, className, "aria-label": ariaLabel, "data-testid": testId, }) {
    const id = useId();
    return (_jsxs("div", { className: className, children: [_jsx("button", { id: id, type: "button", role: "switch", "data-testid": testId, "aria-checked": checked, "aria-label": ariaLabel ?? label, disabled: disabled, onClick: () => onCheckedChange(!checked), children: checked ? "On" : "Off" }), label && _jsx("label", { htmlFor: id, children: label })] }));
}
function FallbackSegmentedControl({ options, value, onChange, "aria-label": ariaLabel, className, }) {
    return (_jsx("div", { role: "radiogroup", "aria-label": ariaLabel, className: className, children: options.map((opt) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": opt.value === value, disabled: opt.disabled, onClick: () => onChange(opt.value), children: [opt.icon, opt.label] }, opt.value))) }));
}
const FallbackTabsContext = createContext(null);
function FallbackTabs({ value, onValueChange, children, className }) {
    return (_jsx(FallbackTabsContext.Provider, { value: { value, onValueChange }, children: _jsx("div", { className: className, children: children }) }));
}
function FallbackTabList({ "aria-label": ariaLabel, children, className }) {
    return (_jsx("div", { role: "tablist", "aria-label": ariaLabel, className: className, children: children }));
}
function FallbackTab({ value, children, disabled, className }) {
    const ctx = useContext(FallbackTabsContext);
    return (_jsx("button", { type: "button", role: "tab", "aria-selected": ctx?.value === value, disabled: disabled, onClick: () => ctx?.onValueChange(value), className: className, children: children }));
}
function FallbackTabPanel({ value, children, className }) {
    const ctx = useContext(FallbackTabsContext);
    if (ctx && ctx.value !== value)
        return null;
    return (_jsx("div", { role: "tabpanel", className: className, children: children }));
}
function FallbackDialog({ open, onOpenChange, title, description, footer, "data-testid": testId, children }) {
    if (!open)
        return null;
    return (_jsx("div", { role: "dialog", "aria-modal": "true", "data-testid": testId, children: _jsxs("div", { children: [_jsxs("div", { children: [_jsx("h2", { children: title }), description && _jsx("p", { children: description }), _jsx("button", { type: "button", "aria-label": "Close", onClick: () => onOpenChange(false), children: "\u00D7" })] }), _jsx("div", { children: children }), footer && _jsx("div", { children: footer })] }) }));
}
function FallbackDrawer({ open, onOpenChange, title, subtitle, footer, children }) {
    if (!open)
        return null;
    return (_jsx("aside", { role: "dialog", "aria-modal": "true", children: _jsxs("div", { children: [_jsxs("div", { children: [_jsx("h2", { children: title }), subtitle && _jsx("div", { children: subtitle }), _jsx("button", { type: "button", "aria-label": "Close", onClick: () => onOpenChange(false), children: "\u00D7" })] }), _jsx("div", { children: children }), footer && _jsx("div", { children: footer })] }) }));
}
function FallbackPopover({ className, triggerClassName, trigger, children }) {
    const [open, setOpen] = useState(false);
    const contentId = useId();
    return (_jsxs("div", { className: triggerClassName, children: [trigger({ toggle: () => setOpen((o) => !o), "aria-expanded": open, "aria-controls": contentId }), open && (_jsx("div", { id: contentId, className: className, children: children(() => setOpen(false)) }))] }));
}
function FallbackDropdownMenu({ "aria-label": ariaLabel, items, trigger }) {
    const [open, setOpen] = useState(false);
    const contentId = useId();
    return (_jsxs("div", { children: [trigger({ toggle: () => setOpen((o) => !o), "aria-expanded": open, "aria-controls": contentId }), open && (_jsx("div", { id: contentId, role: "menu", "aria-label": ariaLabel, children: items.map((item) => item.kind === "label" ? (_jsx("div", { children: item.label }, item.id)) : (_jsxs("button", { type: "button", role: "menuitem", onClick: () => {
                        item.onSelect();
                        setOpen(false);
                    }, children: [item.icon, item.label] }, item.id))) }))] }));
}
function FallbackEmptyState({ icon, title, description, action, className }) {
    return (_jsxs("div", { className: className, children: [icon, _jsx("h3", { children: title }), description && _jsx("p", { children: description }), action] }));
}
function FallbackTooltip({ content, children }) {
    const title = typeof content === "string" ? content : undefined;
    return _jsx("span", { title: title, children: children });
}
function FallbackProgressBar({ value, className }) {
    const clamped = Math.max(0, Math.min(100, value));
    return _jsx("progress", { max: 100, value: clamped, className: className });
}
function FallbackCircularProgressRing({ done, total, size = 16 }) {
    const pct = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0.25;
    const r = 6;
    const c = 2 * Math.PI * r;
    return (_jsxs("svg", { width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": "true", children: [_jsx("circle", { cx: "8", cy: "8", r: r, fill: "none", stroke: "currentColor", strokeOpacity: 0.2, strokeWidth: 2 }), _jsx("circle", { cx: "8", cy: "8", r: r, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeDasharray: c, strokeDashoffset: c * (1 - pct), transform: "rotate(-90 8 8)" })] }));
}
function FallbackMarkdown({ source, className }) {
    return _jsx("div", { className: className, children: source });
}
function FallbackWarmPage({ testId, className, children }) {
    return (_jsx("div", { "data-testid": testId, className: className, children: children }));
}
function FallbackWarmPageHeader({ title, subtitle, actions }) {
    return (_jsxs("header", { className: "flex items-center justify-between gap-3 px-5 py-3", children: [_jsxs("div", { className: "flex items-baseline gap-2", children: [_jsx("h1", { className: "text-header font-semibold", children: title }), subtitle && _jsx("span", { className: "wk-xs wk-mt", children: subtitle })] }), actions && _jsx("div", { className: "flex items-center gap-2", children: actions })] }));
}
function FallbackWarmButton({ icon, style, onClick, "data-testid": testId, className, children }) {
    return (_jsxs("button", { type: "button", "data-testid": testId, style: style, onClick: onClick, className: className, children: [icon, children] }));
}
function FallbackWarmLabel({ className, children }) {
    return _jsx("div", { className: className, children: children });
}
function FallbackWarmSettingRow({ lead, title, detail, control }) {
    return (_jsxs("div", { className: "flex items-center justify-between gap-3 px-3.5 py-2.5", children: [_jsxs("div", { className: "flex min-w-0 items-center gap-2", children: [lead, _jsxs("div", { className: "min-w-0", children: [_jsx("div", { className: "text-list font-medium", children: title }), detail && _jsx("div", { className: "wk-xs wk-mt", children: detail })] })] }), _jsx("div", { className: "flex shrink-0 items-center gap-2", children: control })] }));
}
function FallbackWarmSelect({ label, value, disabled, onChange, options }) {
    return (_jsx("select", { "aria-label": label, value: value, disabled: disabled, onChange: (e) => onChange(e.target.value), children: options.map((opt) => (_jsx("option", { value: opt.value, disabled: opt.disabled, children: opt.label }, opt.value))) }));
}
function FallbackWarmSwitch({ checked, disabled, onChange, label, testId }) {
    return (_jsx("button", { type: "button", role: "switch", "data-testid": testId, "aria-checked": checked, "aria-label": label, disabled: disabled, onClick: () => onChange(!checked), children: checked ? "On" : "Off" }));
}
function FallbackWarmDot({ tone = "ok" }) {
    return _jsx("span", { "aria-hidden": "true", className: cn("wk-dot", tone) });
}
function FallbackRoomIconBadge({ icon, roomName }) {
    return _jsx("span", { "aria-hidden": "true", children: typeof icon === "string" && icon ? icon : roomName.charAt(0).toUpperCase() });
}
/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export const DEFAULT_AGENTS_DESKTOP_UI_KIT = {
    Badge: FallbackBadge,
    Button: FallbackButton,
    IconButton: FallbackIconButton,
    Icon: FallbackIcon,
    Input: FallbackInput,
    Textarea: FallbackTextarea,
    Select: FallbackSelect,
    Switch: FallbackSwitch,
    SegmentedControl: FallbackSegmentedControl,
    Tabs: FallbackTabs,
    TabList: FallbackTabList,
    Tab: FallbackTab,
    TabPanel: FallbackTabPanel,
    Dialog: FallbackDialog,
    Drawer: FallbackDrawer,
    Popover: FallbackPopover,
    DropdownMenu: FallbackDropdownMenu,
    EmptyState: FallbackEmptyState,
    Tooltip: FallbackTooltip,
    ProgressBar: FallbackProgressBar,
    CircularProgressRing: FallbackCircularProgressRing,
    Markdown: FallbackMarkdown,
    WarmPage: FallbackWarmPage,
    WarmPageHeader: FallbackWarmPageHeader,
    WarmButton: FallbackWarmButton,
    WarmLabel: FallbackWarmLabel,
    WarmSettingRow: FallbackWarmSettingRow,
    WarmSelect: FallbackWarmSelect,
    WarmSwitch: FallbackWarmSwitch,
    WarmDot: FallbackWarmDot,
    RoomIconBadge: FallbackRoomIconBadge,
};
const AgentsDesktopContext = createContext({
    host: {},
    ui: DEFAULT_AGENTS_DESKTOP_UI_KIT,
});
/** Provides host capabilities and design-system primitives to all nested Agents desktop views. */
export function AgentsDesktopProvider({ host, ui, children }) {
    const mergedUi = ui ? { ...DEFAULT_AGENTS_DESKTOP_UI_KIT, ...ui } : DEFAULT_AGENTS_DESKTOP_UI_KIT;
    return _jsx(AgentsDesktopContext.Provider, { value: { host: host ?? {}, ui: mergedUi }, children: children });
}
/** Resolves the effective {@link AgentsDesktopHost}, preferring an explicit prop override over context. */
export function useAgentsDesktopHost(override) {
    const ctx = useContext(AgentsDesktopContext);
    return override ? { ...ctx.host, ...override } : ctx.host;
}
/** Resolves the effective {@link AgentsDesktopUiKit}, merging optional partial overrides over defaults. */
export function useAgentsDesktopUiKit(override) {
    const ctx = useContext(AgentsDesktopContext);
    return override ? { ...ctx.ui, ...override } : ctx.ui;
}
