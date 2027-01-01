import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { TasksDesktopIcon } from "./icons.js";
import { TASKS_TOKENS } from "./theme.js";
/** Default hold duration (ms) for [`HoldToConfirmButton`]. */
export const HOLD_DURATION_MS = 900;
/** Default undo window duration (ms) for [`UndoStrip`]. */
export const UNDO_WINDOW_MS = 6_000;
export function DesktopButton({ children, variant = "secondary", size = "sm", icon, disabled = false, active = false, type = "button", testId, ariaLabel, style, onClick, }) {
    const height = size === "md" ? 36 : 30;
    const padding = variant === "link" ? "0 2px" : size === "md" ? "0 14px" : "0 11px";
    const colors = {
        primary: {
            backgroundColor: TASKS_TOKENS.cta,
            color: TASKS_TOKENS.ctaFg,
            border: `1px solid ${TASKS_TOKENS.cta}`,
        },
        secondary: {
            backgroundColor: active ? TASKS_TOKENS.selected : TASKS_TOKENS.cardBg,
            color: TASKS_TOKENS.text,
            border: `1px solid ${active ? TASKS_TOKENS.borderHeavy : TASKS_TOKENS.border}`,
        },
        ghost: {
            backgroundColor: active ? TASKS_TOKENS.selected : "transparent",
            color: active ? TASKS_TOKENS.text : TASKS_TOKENS.textMuted,
            border: "1px solid transparent",
        },
        sun: {
            backgroundColor: TASKS_TOKENS.sun,
            color: TASKS_TOKENS.sunInk,
            border: `1px solid ${TASKS_TOKENS.sun}`,
        },
        danger: {
            backgroundColor: TASKS_TOKENS.dangerSoft,
            color: TASKS_TOKENS.dangerText,
            border: `1px solid ${TASKS_TOKENS.danger}`,
        },
        link: {
            backgroundColor: "transparent",
            color: TASKS_TOKENS.textMuted,
            border: "none",
            textDecoration: "underline",
            textUnderlineOffset: 3,
        },
    };
    return (_jsxs("button", { type: type, disabled: disabled, "data-testid": testId, "aria-label": ariaLabel, onClick: onClick, style: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            height,
            padding,
            borderRadius: variant === "sun" ? RADII.full : RADII.md,
            fontSize: TYPOGRAPHY.caption.fontSize,
            fontWeight: 600,
            cursor: disabled ? "not-allowed" : "pointer",
            opacity: disabled ? 0.55 : 1,
            whiteSpace: "nowrap",
            transition: `background-color ${TASKS_TOKENS.transitionFast}, opacity ${TASKS_TOKENS.transitionFast}`,
            ...colors[variant],
            ...style,
        }, children: [icon ? _jsx(TasksDesktopIcon, { name: icon, size: 14 }) : null, children] }));
}
export function DesktopBadge({ children, tone = "neutral", dot = false, testId, style, }) {
    const palette = {
        neutral: { bg: TASKS_TOKENS.surfaceRaised, fg: TASKS_TOKENS.textMuted, dotColor: TASKS_TOKENS.textFaint },
        accent: { bg: TASKS_TOKENS.selected, fg: TASKS_TOKENS.text, dotColor: TASKS_TOKENS.cta },
        success: { bg: TASKS_TOKENS.successSoft, fg: TASKS_TOKENS.successText, dotColor: TASKS_TOKENS.success },
        warn: { bg: TASKS_TOKENS.warnSoft, fg: TASKS_TOKENS.warnText, dotColor: TASKS_TOKENS.warn },
        danger: { bg: TASKS_TOKENS.dangerSoft, fg: TASKS_TOKENS.dangerText, dotColor: TASKS_TOKENS.danger },
        info: { bg: TASKS_TOKENS.infoSoft, fg: TASKS_TOKENS.info, dotColor: TASKS_TOKENS.info },
    };
    const p = palette[tone];
    return (_jsxs("span", { "data-testid": testId, style: {
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "2px 8px",
            borderRadius: RADII.full,
            backgroundColor: p.bg,
            color: p.fg,
            fontSize: TYPOGRAPHY.micro.fontSize,
            fontWeight: 600,
            whiteSpace: "nowrap",
            lineHeight: "16px",
            ...style,
        }, children: [dot ? (_jsx("span", { "aria-hidden": "true", style: { width: 6, height: 6, borderRadius: RADII.full, backgroundColor: p.dotColor, flexShrink: 0 } })) : null, children] }));
}
export function DesktopCard({ children, testId, style, }) {
    return (_jsx("div", { "data-testid": testId, style: {
            borderRadius: RADII.lg,
            border: `1px solid ${TASKS_TOKENS.borderLight}`,
            backgroundColor: TASKS_TOKENS.cardBg,
            padding: SPACING.md,
            ...style,
        }, children: children }));
}
export function DesktopSegmentedControl({ value, options, onChange, ariaLabel, testId, }) {
    return (_jsx("div", { role: "tablist", "aria-label": ariaLabel, "data-testid": testId, style: {
            display: "inline-flex",
            alignItems: "center",
            padding: 2,
            gap: 2,
            borderRadius: RADII.md,
            backgroundColor: TASKS_TOKENS.surface,
            border: `1px solid ${TASKS_TOKENS.borderLight}`,
        }, children: options.map((opt) => {
            const selected = opt.value === value;
            return (_jsx("button", { type: "button", role: "tab", "aria-selected": selected, "data-testid": testId ? `${testId}-${opt.value}` : undefined, onClick: () => onChange(opt.value), style: {
                    height: 26,
                    padding: "0 10px",
                    borderRadius: RADII.sm,
                    border: "none",
                    backgroundColor: selected ? TASKS_TOKENS.bg : "transparent",
                    color: selected ? TASKS_TOKENS.text : TASKS_TOKENS.textMuted,
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    fontWeight: selected ? 600 : 500,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    boxShadow: selected ? TASKS_TOKENS.shadowSm : "none",
                }, children: opt.label }, opt.value));
        }) }));
}
export function DesktopModal({ open, title, description, onClose, footer, testId, maxWidth = 460, children, }) {
    useEffect(() => {
        if (!open || typeof window === "undefined")
            return undefined;
        const onKeyDown = (e) => {
            if (e.key === "Escape")
                onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);
    if (!open)
        return null;
    return (_jsx("div", { role: "dialog", "aria-modal": "true", "data-testid": testId, onClick: (e) => {
            if (e.target === e.currentTarget)
                onClose();
        }, style: {
            position: "fixed",
            inset: 0,
            zIndex: 70,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: TASKS_TOKENS.scrim,
            padding: SPACING.lg,
        }, children: _jsxs("div", { style: {
                width: "100%",
                maxWidth,
                maxHeight: "90vh",
                overflowY: "auto",
                borderRadius: RADII.lg,
                border: `1px solid ${TASKS_TOKENS.border}`,
                backgroundColor: TASKS_TOKENS.surfacePopover,
                boxShadow: TASKS_TOKENS.shadowLg,
                padding: SPACING.lg,
                display: "flex",
                flexDirection: "column",
                gap: SPACING.md,
            }, children: [_jsxs("div", { style: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: SPACING.sm }, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }, children: title }), description ? (_jsx("p", { style: { margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: description })) : null] }), _jsx("button", { type: "button", "aria-label": "Close", onClick: onClose, style: {
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: 28,
                                height: 28,
                                borderRadius: RADII.sm,
                                border: "none",
                                backgroundColor: "transparent",
                                color: TASKS_TOKENS.textMuted,
                                cursor: "pointer",
                            }, children: _jsx(TasksDesktopIcon, { name: "x", size: 16 }) })] }), _jsx("div", { children: children }), footer ? _jsx("div", { style: { display: "flex", justifyContent: "flex-end", gap: SPACING.sm }, children: footer }) : null] }) }));
}
export function DesktopEmptyState({ icon = "sparkles", title, description, action, testId, }) {
    return (_jsxs("div", { "data-testid": testId, style: {
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 8,
            padding: "40px 24px",
            borderRadius: RADII.lg,
            border: `1px dashed ${TASKS_TOKENS.border}`,
            backgroundColor: TASKS_TOKENS.bgSecondary,
        }, children: [_jsx("span", { style: {
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 36,
                    height: 36,
                    borderRadius: RADII.full,
                    backgroundColor: TASKS_TOKENS.surface,
                    color: TASKS_TOKENS.textMuted,
                }, children: _jsx(TasksDesktopIcon, { name: icon, size: 18 }) }), _jsx("div", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }, children: title }), description ? (_jsx("p", { style: { margin: 0, maxWidth: 360, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: description })) : null, action ? _jsx("div", { style: { marginTop: 6 }, children: action }) : null] }));
}
export function DesktopProgressBar({ value, tone = "accent", height = 6, }) {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    const fill = tone === "success"
        ? TASKS_TOKENS.success
        : tone === "danger"
            ? TASKS_TOKENS.danger
            : tone === "warn"
                ? TASKS_TOKENS.warn
                : TASKS_TOKENS.text;
    return (_jsx("div", { role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(clamped), style: {
            width: "100%",
            height,
            borderRadius: RADII.full,
            backgroundColor: TASKS_TOKENS.controlFill,
            overflow: "hidden",
        }, children: _jsx("div", { style: {
                height: "100%",
                width: `${clamped}%`,
                borderRadius: RADII.full,
                backgroundColor: fill,
                transition: `width ${TASKS_TOKENS.transitionFast}`,
            } }) }));
}
export function DesktopPageHeader({ title, subtitle, icon, left, right, }) {
    return (_jsxs("header", { style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: SPACING.md,
            padding: `${SPACING.sm}px ${SPACING.lg}px`,
            borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
            backgroundColor: TASKS_TOKENS.bg,
            flexShrink: 0,
            flexWrap: "wrap",
        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: SPACING.md, minWidth: 0 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 }, children: [icon ? _jsx(TasksDesktopIcon, { name: icon, size: 17, color: TASKS_TOKENS.textMuted }) : null, _jsxs("div", { style: { minWidth: 0 }, children: [_jsx("h1", { style: { margin: 0, fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }, children: title }), subtitle ? _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: subtitle }) : null] })] }), left] }), right ? _jsx("div", { style: { display: "flex", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" }, children: right }) : null] }));
}
/** Crisp SVG circular progress ring. */
export function ProgressRing({ value, max, size = 44, strokeWidth = 5, color = TASKS_TOKENS.text, health, label }) {
    const safeMax = Math.max(0, max);
    const ratio = safeMax > 0 ? Math.max(0, Math.min(1, value / safeMax)) : 0;
    const radius = Math.max(2, (size - strokeWidth) / 2);
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - ratio);
    const drifting = health === "drifting";
    return (_jsxs("svg", { width: size, height: size, viewBox: `0 0 ${size} ${size}`, role: "progressbar", "aria-label": label ?? "Goal progress", "aria-valuemin": 0, "aria-valuemax": safeMax, "aria-valuenow": Math.min(value, safeMax), style: { flexShrink: 0 }, children: [_jsx("circle", { cx: size / 2, cy: size / 2, r: radius, fill: "none", stroke: TASKS_TOKENS.controlFill, strokeWidth: strokeWidth, strokeDasharray: drifting ? "3 3" : undefined }), _jsx("circle", { cx: size / 2, cy: size / 2, r: radius, fill: "none", stroke: color, strokeWidth: strokeWidth, strokeDasharray: circumference, strokeDashoffset: dashOffset, strokeLinecap: "round", transform: `rotate(-90 ${size / 2} ${size / 2})` })] }));
}
/** Compact 8-week bar sparkline for Goals Compass momentum. */
export function MomentumSparkline({ trend, weekStarts, label = "8-week momentum" }) {
    const values = trend.length > 0 ? trend.slice(-8) : [0, 0, 0, 0, 0, 0, 0, 0];
    const max = Math.max(1, ...values);
    const barWidth = 5;
    const gap = 3;
    const height = 20;
    const width = values.length * barWidth + Math.max(0, values.length - 1) * gap;
    return (_jsx("svg", { width: width, height: height, viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label, style: { flexShrink: 0 }, children: values.map((val, idx) => {
            const barH = val > 0 ? Math.max(4, Math.round((val / max) * height)) : 2;
            const x = idx * (barWidth + gap);
            const y = height - barH;
            const weekStart = weekStarts?.[idx];
            const title = weekStart ? `${weekStart.slice(0, 10)}: ${val}` : String(val);
            return (_jsx("rect", { x: x, y: y, width: barWidth, height: barH, rx: 1.5, fill: val > 0 ? TASKS_TOKENS.text : TASKS_TOKENS.controlFill, children: _jsx("title", { children: title }) }, `${idx}-${barH}`));
        }) }));
}
/** Press-and-hold confirmation control for high-stakes (`hard_confirm`) decisions and approvals. */
export function HoldToConfirmButton({ label, holdingLabel = "Hold to confirm…", durationMs = HOLD_DURATION_MS, disabled = false, testId, onConfirm, }) {
    const [progress, setProgress] = useState(0);
    const [holding, setHolding] = useState(false);
    const timerRef = useRef(null);
    const startRef = useRef(0);
    const stop = useCallback(() => {
        if (timerRef.current !== null) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        setHolding(false);
        setProgress(0);
    }, []);
    useEffect(() => stop, [stop]);
    const begin = () => {
        if (disabled)
            return;
        stop();
        setHolding(true);
        startRef.current = Date.now();
        timerRef.current = setInterval(() => {
            const elapsed = Date.now() - startRef.current;
            const pct = Math.min(100, (elapsed / durationMs) * 100);
            setProgress(pct);
            if (elapsed >= durationMs) {
                stop();
                onConfirm();
            }
        }, 30);
    };
    return (_jsxs("button", { type: "button", disabled: disabled, "data-testid": testId, onPointerDown: begin, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onKeyDown: (e) => {
            if ((e.key === "Enter" || e.key === " ") && !holding) {
                e.preventDefault();
                begin();
            }
        }, onKeyUp: (e) => {
            if (e.key === "Enter" || e.key === " ")
                stop();
        }, style: {
            position: "relative",
            overflow: "hidden",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            height: 34,
            padding: "0 14px",
            borderRadius: RADII.full,
            border: `1px solid ${TASKS_TOKENS.danger}`,
            backgroundColor: TASKS_TOKENS.dangerSoft,
            color: TASKS_TOKENS.dangerText,
            fontSize: TYPOGRAPHY.caption.fontSize,
            fontWeight: 600,
            cursor: disabled ? "not-allowed" : "pointer",
            userSelect: "none",
        }, children: [_jsx("span", { "aria-hidden": "true", style: {
                    position: "absolute",
                    inset: 0,
                    width: `${progress}%`,
                    backgroundColor: TASKS_TOKENS.danger,
                    opacity: 0.22,
                    pointerEvents: "none",
                } }), _jsx(TasksDesktopIcon, { name: "shield", size: 14 }), _jsx("span", { style: { position: "relative" }, children: holding ? holdingLabel : label })] }));
}
/** Floating undo confirmation strip shown after reversible (`soft_confirm`) decisions. */
export function UndoStrip({ message, onUndo, onDismiss, durationMs = UNDO_WINDOW_MS, testId }) {
    useEffect(() => {
        const timer = setTimeout(onDismiss, durationMs);
        return () => clearTimeout(timer);
    }, [durationMs, message, onDismiss]);
    return (_jsxs("div", { role: "status", "data-testid": testId ?? "undo-strip", style: {
            position: "fixed",
            bottom: 20,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 65,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "8px 14px",
            borderRadius: RADII.full,
            border: `1px solid ${TASKS_TOKENS.borderHeavy}`,
            backgroundColor: TASKS_TOKENS.cta,
            color: TASKS_TOKENS.ctaFg,
            boxShadow: TASKS_TOKENS.shadowLg,
            fontSize: TYPOGRAPHY.caption.fontSize,
            fontWeight: 500,
        }, children: [_jsx("span", { children: message }), _jsxs("button", { type: "button", "data-testid": "undo-strip-action", onClick: onUndo, style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    border: "none",
                    background: "transparent",
                    color: TASKS_TOKENS.sun,
                    fontWeight: 700,
                    cursor: "pointer",
                    fontSize: TYPOGRAPHY.caption.fontSize,
                }, children: [_jsx(TasksDesktopIcon, { name: "undo", size: 13 }), "Undo"] }), _jsx("button", { type: "button", "aria-label": "Dismiss", onClick: onDismiss, style: {
                    display: "inline-flex",
                    border: "none",
                    background: "transparent",
                    color: TASKS_TOKENS.ctaFg,
                    opacity: 0.75,
                    cursor: "pointer",
                }, children: _jsx(TasksDesktopIcon, { name: "x", size: 14 }) })] }));
}
