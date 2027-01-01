import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { createContext, useContext, useId } from "react";
function FallbackBadge({ tone = "neutral", variant = "soft", className, children }) {
    return (_jsx("span", { "data-tone": tone, "data-variant": variant, className: className, children: children }));
}
function FallbackButton({ disabled, iconLeft, onClick, className, children }) {
    return (_jsxs("button", { type: "button", disabled: disabled, onClick: onClick, className: className, children: [iconLeft, children] }));
}
function FallbackEmptyState({ icon, title, description, action, className }) {
    return (_jsxs("div", { className: className, children: [icon, _jsx("h3", { children: title }), description && _jsx("p", { children: description }), action] }));
}
function FallbackIcon({ name, className, "aria-hidden": ariaHidden = true }) {
    const path = (() => {
        switch (name) {
            case "activity":
                return _jsx("polyline", { points: "22 12 18 12 15 21 9 3 6 12 2 12" });
            case "chevron-up":
                return _jsx("polyline", { points: "18 15 12 9 6 15" });
            case "chevron-down":
                return _jsx("polyline", { points: "6 9 12 15 18 9" });
            case "rotate-ccw":
                return (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "1 4 1 10 7 10" }), _jsx("path", { d: "M3.51 15a9 9 0 1 0 2.13-9.36L1 10" })] }));
            case "arrow-right":
                return (_jsxs(_Fragment, { children: [_jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" }), _jsx("polyline", { points: "12 5 19 12 12 19" })] }));
            case "search":
                return (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "11", cy: "11", r: "8" }), _jsx("line", { x1: "21", y1: "21", x2: "16.65", y2: "16.65" })] }));
            case "refresh":
                return (_jsxs(_Fragment, { children: [_jsx("polyline", { points: "23 4 23 10 17 10" }), _jsx("polyline", { points: "1 20 1 14 7 14" }), _jsx("path", { d: "M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" })] }));
        }
    })();
    return (_jsx("svg", { "aria-hidden": ariaHidden, width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", className: className, children: path }));
}
function FallbackInput({ leading, value, onChange, onClear, placeholder, "aria-label": ariaLabel, className }) {
    return (_jsxs("div", { className: className, children: [leading, _jsx("input", { value: value ?? "", onChange: onChange, placeholder: placeholder, "aria-label": ariaLabel }), onClear && value && (_jsx("button", { type: "button", "aria-label": "Clear input", onClick: onClear, children: "\u00D7" }))] }));
}
function FallbackSegmentedControl({ options, value, onChange, "aria-label": ariaLabel, className, }) {
    return (_jsx("div", { role: "radiogroup", "aria-label": ariaLabel, className: className, children: options.map((opt) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": opt.value === value, disabled: opt.disabled, onClick: () => onChange(opt.value), children: [opt.icon, opt.label] }, opt.value))) }));
}
function FallbackSwitch({ checked, onCheckedChange, label, disabled, className, "aria-label": ariaLabel }) {
    const id = useId();
    return (_jsxs("div", { className: className, children: [_jsx("button", { id: id, type: "button", role: "switch", "aria-checked": checked, "aria-label": ariaLabel ?? label, disabled: disabled, onClick: () => onCheckedChange(!checked), children: checked ? "On" : "Off" }), label && _jsx("label", { htmlFor: id, children: label })] }));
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
    const selected = ctx?.value === value;
    return (_jsx("button", { type: "button", role: "tab", "aria-selected": selected, disabled: disabled, onClick: () => ctx?.onValueChange(value), className: className, children: children }));
}
function FallbackTabPanel({ value, children, className }) {
    const ctx = useContext(FallbackTabsContext);
    if (ctx && ctx.value !== value)
        return null;
    return (_jsx("div", { role: "tabpanel", className: className, children: children }));
}
/** Minimal framework-only fallback UI kit used when a host shell omits custom design-system primitives. */
export const DEFAULT_LAB_DESKTOP_UI_KIT = {
    Badge: FallbackBadge,
    Button: FallbackButton,
    EmptyState: FallbackEmptyState,
    Icon: FallbackIcon,
    Input: FallbackInput,
    SegmentedControl: FallbackSegmentedControl,
    Switch: FallbackSwitch,
    Tabs: FallbackTabs,
    TabList: FallbackTabList,
    Tab: FallbackTab,
    TabPanel: FallbackTabPanel,
};
