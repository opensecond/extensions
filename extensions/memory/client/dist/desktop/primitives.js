import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { createMemoryClient } from "../api.js";
export const TOKENS = {
    bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
    cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL1})`,
    insetBg: `var(--eh-inset-bg, ${LIGHT_COLORS.insetBg})`,
    inputBg: `var(--eh-input-bg, ${LIGHT_COLORS.bgPrimary})`,
    text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
    textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
    textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
    border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
    borderSubtle: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
    hover: `var(--eh-hover, ${LIGHT_COLORS.selectedBg})`,
    cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
    ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
    controlOff: `var(--eh-control-off, ${LIGHT_COLORS.borderDefault})`,
    switchThumb: `var(--eh-switch-thumb, ${LIGHT_COLORS.surfaceL1})`,
    success: `var(--eh-success, ${LIGHT_COLORS.statusSuccess})`,
    successSoft: `var(--eh-success-soft, ${LIGHT_COLORS.statusSuccessBg})`,
    successText: `var(--eh-success-text, ${LIGHT_COLORS.statusSuccessText})`,
    warn: `var(--eh-warn, ${LIGHT_COLORS.statusWarning})`,
    warnSoft: `var(--eh-warn-soft, ${LIGHT_COLORS.statusWarningBg})`,
    warnText: `var(--eh-warn-text, ${LIGHT_COLORS.statusWarningText})`,
    danger: `var(--eh-danger, ${LIGHT_COLORS.statusError})`,
    dangerSoft: `var(--eh-danger-soft, ${LIGHT_COLORS.statusErrorBg})`,
    dangerText: `var(--eh-danger-text, ${LIGHT_COLORS.statusErrorText})`,
    accent: `var(--eh-sun, ${LIGHT_COLORS.sun})`,
    accentSoft: `var(--eh-sun-soft, ${LIGHT_COLORS.sunSoft})`,
    accentText: `var(--eh-sun-text, ${LIGHT_COLORS.sunText})`,
    radiusSm: `var(--eh-radius-sm, ${RADII.sm}px)`,
    radiusMd: `var(--eh-radius-md, ${RADII.md}px)`,
    radiusLg: `var(--eh-radius-lg, ${RADII.lg}px)`,
    radiusPill: `var(--eh-radius-pill, ${RADII.full}px)`,
    spaceXs: `${SPACING.xs}px`,
    spaceSm: `${SPACING.sm}px`,
    spaceMd: `${SPACING.md}px`,
    spaceLg: `${SPACING.lg}px`,
    microSize: `${TYPOGRAPHY.micro.fontSize}px`,
    microLine: `${TYPOGRAPHY.micro.lineHeight}px`,
    captionSize: `${TYPOGRAPHY.caption.fontSize}px`,
    captionLine: `${TYPOGRAPHY.caption.lineHeight}px`,
    listSize: "13px",
    listLine: "18px",
    bodySize: `${TYPOGRAPHY.body.fontSize}px`,
    bodyLine: `${TYPOGRAPHY.body.lineHeight}px`,
    titleSize: `${TYPOGRAPHY.title.fontSize}px`,
    titleLine: `${TYPOGRAPHY.title.lineHeight}px`,
    fontMono: `var(--eh-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)`,
    transitionFast: `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.decelerate}`,
};
const EMPTY_EVENTS = [];
const INITIAL_SUMMARY_SNAPSHOT = Object.freeze({
    summary: null,
    loading: false,
    error: null,
});
/** Type guard identifying typed [`MemoryClient`] implementations. */
function isMemoryClient(client) {
    return "getSummary" in client && typeof client.getSummary === "function";
}
/** Type guard identifying raw [`HostHttpClient`] implementations. */
export function isHostHttpClient(client) {
    return Boolean(client && "get" in client && typeof client.get === "function" && !("getSummary" in client));
}
/** Resolves a [`MemoryClientLike`] union into a typed [`MemoryClient`]. */
export function resolveMemoryClient(client) {
    if (!client)
        return null;
    if (isMemoryClient(client)) {
        return client;
    }
    return createMemoryClient(client);
}
/** Latest Memory live event key used to trigger reactive summary refreshes. */
export function latestMemoryEventKey(events = EMPTY_EVENTS) {
    for (let i = events.length - 1; i >= 0; i -= 1) {
        const evt = events[i];
        if (!evt || evt.pluginId !== "memory")
            continue;
        return `${evt.emittedAt ?? ""}:${evt.topic}:${i}`;
    }
    return "";
}
/** Maps a server plugin health status string onto a semantic badge tone. */
export function pluginHealthTone(status) {
    if (status === "healthy")
        return "success";
    if (status === "degraded")
        return "warn";
    if (status === "error")
        return "danger";
    return "neutral";
}
const subscribeNoop = () => () => undefined;
const getEmptySnapshot = () => INITIAL_SUMMARY_SNAPSHOT;
/** Subscribes to an injected `summaryStore`, falling back to direct `client.getSummary()` or static `summary` props. */
export function useMemorySummaryState(options) {
    const { summaryStore, summary: summaryProp, loading: loadingProp, client, events = EMPTY_EVENTS } = options;
    const subscribe = useCallback((listener) => (summaryStore ? summaryStore.subscribe(listener) : subscribeNoop()), [summaryStore]);
    const storeSnap = useSyncExternalStore(subscribe, summaryStore ? () => summaryStore.getSnapshot() : getEmptySnapshot, summaryStore ? () => summaryStore.getSnapshot() : getEmptySnapshot);
    const [localSnap, setLocalSnap] = useState(INITIAL_SUMMARY_SNAPSHOT);
    const eventKey = latestMemoryEventKey(events);
    const lastEventKeyRef = useRef(eventKey);
    const lastClientRef = useRef(null);
    useEffect(() => {
        if (!summaryStore || summaryProp !== undefined || !client)
            return;
        const httpOverride = isHostHttpClient(client) ? client : undefined;
        const clientChanged = lastClientRef.current !== client;
        lastClientRef.current = client;
        const shouldFetch = httpOverride
            ? summaryStore.shouldFetch(httpOverride)
            : clientChanged || (!summaryStore.getSnapshot().summary && !summaryStore.getSnapshot().loading && !summaryStore.getSnapshot().error);
        if (shouldFetch) {
            summaryStore.refresh(httpOverride).catch(() => undefined);
        }
    }, [client, summaryProp, summaryStore]);
    useEffect(() => {
        if (!summaryStore || summaryProp !== undefined)
            return;
        if (eventKey === lastEventKeyRef.current)
            return;
        lastEventKeyRef.current = eventKey;
        if (!eventKey)
            return;
        const httpOverride = isHostHttpClient(client) ? client : undefined;
        summaryStore.refresh(httpOverride).catch(() => undefined);
    }, [client, eventKey, summaryProp, summaryStore]);
    useEffect(() => {
        if (summaryStore || summaryProp !== undefined || !client)
            return;
        const resolved = resolveMemoryClient(client);
        if (!resolved)
            return;
        let active = true;
        setLocalSnap((prev) => ({ ...prev, loading: true, error: null }));
        resolved
            .getSummary()
            .then((next) => {
            if (!active)
                return;
            setLocalSnap({ summary: next, loading: false, error: null });
        })
            .catch((err) => {
            if (!active)
                return;
            setLocalSnap((prev) => ({
                ...prev,
                loading: false,
                error: err instanceof Error && err.message.length > 0 ? err.message : "Failed to load Memory summary",
            }));
        });
        return () => {
            active = false;
        };
    }, [client, eventKey, summaryProp, summaryStore]);
    if (summaryProp !== undefined) {
        return { summary: summaryProp, loading: Boolean(loadingProp), error: null };
    }
    if (summaryStore) {
        return loadingProp !== undefined ? { ...storeSnap, loading: loadingProp } : storeSnap;
    }
    return loadingProp !== undefined ? { ...localSnap, loading: loadingProp } : localSnap;
}
const BADGE_STYLES = {
    neutral: { bg: TOKENS.insetBg, color: TOKENS.textMuted, dot: TOKENS.textFaint, outlineBorder: TOKENS.borderSubtle },
    accent: { bg: TOKENS.accentSoft, color: TOKENS.accentText, dot: TOKENS.accent, outlineBorder: TOKENS.border },
    success: { bg: TOKENS.successSoft, color: TOKENS.successText, dot: TOKENS.success, outlineBorder: TOKENS.borderSubtle },
    warn: { bg: TOKENS.warnSoft, color: TOKENS.warnText, dot: TOKENS.warn, outlineBorder: TOKENS.borderSubtle },
    danger: { bg: TOKENS.dangerSoft, color: TOKENS.dangerText, dot: TOKENS.danger, outlineBorder: TOKENS.borderSubtle },
};
export function MemoryBadge({ tone = "neutral", variant = "soft", dot = false, children, style, }) {
    const look = BADGE_STYLES[tone];
    return (_jsxs("span", { style: {
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            borderRadius: TOKENS.radiusPill,
            padding: "2px 8px",
            fontSize: TOKENS.microSize,
            lineHeight: TOKENS.microLine,
            fontWeight: 600,
            whiteSpace: "nowrap",
            backgroundColor: variant === "outline" ? "transparent" : look.bg,
            color: look.color,
            border: `1px solid ${variant === "outline" ? look.outlineBorder : "transparent"}`,
            ...style,
        }, children: [dot && (_jsx("span", { "aria-hidden": "true", style: { width: 6, height: 6, borderRadius: TOKENS.radiusPill, backgroundColor: look.dot, flexShrink: 0 } })), children] }));
}
export function MemoryButton({ variant = "secondary", size = "sm", loading = false, disabled = false, iconLeft, onClick, children, style, "data-testid": testId, }) {
    const inactive = disabled || loading;
    const palette = {
        primary: { backgroundColor: TOKENS.cta, color: TOKENS.ctaFg, border: "1px solid transparent" },
        secondary: { backgroundColor: TOKENS.cardBg, color: TOKENS.text, border: `1px solid ${TOKENS.border}` },
        ghost: { backgroundColor: "transparent", color: TOKENS.textMuted, border: "1px solid transparent" },
    };
    return (_jsxs("button", { type: "button", "data-testid": testId, disabled: inactive, onClick: onClick, style: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            height: size === "sm" ? 28 : 32,
            padding: size === "sm" ? "0 10px" : "0 12px",
            borderRadius: TOKENS.radiusSm,
            fontSize: TOKENS.captionSize,
            fontWeight: 500,
            lineHeight: 1,
            cursor: inactive ? "default" : "pointer",
            opacity: inactive ? 0.55 : 1,
            transition: `background-color ${TOKENS.transitionFast}, opacity ${TOKENS.transitionFast}`,
            ...palette[variant],
            ...style,
        }, children: [iconLeft, loading ? "Loading…" : children] }));
}
export function MemorySwitch({ checked, disabled = false, onCheckedChange, "aria-label": ariaLabel, }) {
    return (_jsx("button", { type: "button", role: "switch", "aria-checked": checked, "aria-label": ariaLabel, disabled: disabled, onClick: () => onCheckedChange(!checked), style: {
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            width: 36,
            height: 20,
            padding: 2,
            flexShrink: 0,
            borderRadius: TOKENS.radiusPill,
            border: "1px solid transparent",
            backgroundColor: checked ? TOKENS.cta : TOKENS.controlOff,
            cursor: disabled ? "default" : "pointer",
            opacity: disabled ? 0.5 : 1,
            transition: `background-color ${TOKENS.transitionFast}`,
        }, children: _jsx("span", { "aria-hidden": "true", style: {
                width: 14,
                height: 14,
                borderRadius: TOKENS.radiusPill,
                backgroundColor: TOKENS.switchThumb,
                transform: checked ? "translateX(16px)" : "translateX(0px)",
                transition: `transform ${TOKENS.transitionFast}`,
            } }) }));
}
export function MemorySegmentedControl({ value, options, onChange, "aria-label": ariaLabel, }) {
    return (_jsx("div", { role: "radiogroup", "aria-label": ariaLabel, style: {
            display: "inline-flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 2,
            borderRadius: TOKENS.radiusPill,
            border: `1px solid ${TOKENS.border}`,
            backgroundColor: TOKENS.insetBg,
            padding: 2,
        }, children: options.map((opt) => {
            const selected = opt.value === value;
            return (_jsx("button", { type: "button", role: "radio", "aria-checked": selected, onClick: () => onChange(opt.value), style: {
                    height: 24,
                    padding: "0 10px",
                    borderRadius: TOKENS.radiusPill,
                    border: "none",
                    backgroundColor: selected ? TOKENS.cardBg : "transparent",
                    color: selected ? TOKENS.text : TOKENS.textMuted,
                    fontSize: TOKENS.captionSize,
                    fontWeight: selected ? 600 : 500,
                    cursor: "pointer",
                    transition: `background-color ${TOKENS.transitionFast}, color ${TOKENS.transitionFast}`,
                }, children: opt.label }, opt.value));
        }) }));
}
export function MemorySelect({ label, value, options, onChange, "aria-label": ariaLabel, }) {
    return (_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }, children: [label && (_jsx("span", { style: { fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, fontWeight: 500, color: TOKENS.textMuted }, children: label })), _jsx("select", { "aria-label": ariaLabel ?? label, value: value, onChange: (e) => onChange(e.target.value), style: {
                    boxSizing: "border-box",
                    width: "100%",
                    height: 28,
                    padding: "0 8px",
                    borderRadius: TOKENS.radiusSm,
                    border: `1px solid ${TOKENS.border}`,
                    backgroundColor: TOKENS.inputBg,
                    color: TOKENS.text,
                    fontSize: TOKENS.captionSize,
                    lineHeight: TOKENS.captionLine,
                    outline: "none",
                }, children: options.map((opt) => (_jsx("option", { value: opt.value, children: opt.label }, opt.value))) })] }));
}
export function MemoryInput({ label, value, placeholder, monospace = false, onChange, }) {
    return (_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }, children: [_jsx("span", { style: { fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, fontWeight: 500, color: TOKENS.textMuted }, children: label }), _jsx("input", { type: "text", "aria-label": label, value: value, placeholder: placeholder, onChange: (e) => onChange(e.target.value), style: {
                    boxSizing: "border-box",
                    width: "100%",
                    height: 28,
                    padding: "0 8px",
                    borderRadius: TOKENS.radiusSm,
                    border: `1px solid ${TOKENS.border}`,
                    backgroundColor: TOKENS.inputBg,
                    color: TOKENS.text,
                    fontSize: TOKENS.captionSize,
                    lineHeight: TOKENS.captionLine,
                    fontFamily: monospace ? TOKENS.fontMono : "inherit",
                    outline: "none",
                } })] }));
}
export function MemoryCheckbox({ label, checked, onCheckedChange, }) {
    return (_jsxs("label", { style: {
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: TOKENS.captionSize,
            lineHeight: TOKENS.captionLine,
            color: TOKENS.text,
            cursor: "pointer",
        }, children: [_jsx("input", { type: "checkbox", checked: checked, onChange: (e) => onCheckedChange(e.target.checked) }), _jsx("span", { children: label })] }));
}
export function MemoryIcon({ name, size = 14, color = "currentColor", style, }) {
    const common = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: color,
        strokeWidth: 1.75,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": true,
        style: { flexShrink: 0, ...style },
    };
    switch (name) {
        case "layers":
            return (_jsxs("svg", { ...common, children: [_jsx("path", { d: "m12 3 9 4.5-9 4.5-9-4.5L12 3Z" }), _jsx("path", { d: "m3 12 9 4.5 9-4.5" }), _jsx("path", { d: "m3 16.5 9 4.5 9-4.5" })] }));
        case "refresh":
            return (_jsxs("svg", { ...common, children: [_jsx("path", { d: "M20 11a8 8 0 1 0 2 5.3" }), _jsx("path", { d: "M20 5v6h-6" })] }));
        case "file-search":
            return (_jsxs("svg", { ...common, children: [_jsx("path", { d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" }), _jsx("path", { d: "M14 2v6h6" }), _jsx("circle", { cx: "11", cy: "14", r: "2.5" }), _jsx("path", { d: "m13 16 2 2" })] }));
        case "bookmark":
            return (_jsx("svg", { ...common, children: _jsx("path", { d: "M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-3.5L6 21V4Z" }) }));
        case "chevron-down":
            return (_jsx("svg", { ...common, children: _jsx("path", { d: "m6 9 6 6 6-6" }) }));
        case "chevron-right":
        default:
            return (_jsx("svg", { ...common, children: _jsx("path", { d: "m9 6 6 6-6 6" }) }));
    }
}
