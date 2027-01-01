import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { GoalHealth } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { TasksDesktopIcon, type TasksDesktopIconName } from "./icons.js";
import { TASKS_TOKENS } from "./theme.js";

/** Default hold duration (ms) for [`HoldToConfirmButton`]. */
export const HOLD_DURATION_MS = 900;

/** Default undo window duration (ms) for [`UndoStrip`]. */
export const UNDO_WINDOW_MS = 6_000;

export type DesktopButtonVariant = "primary" | "secondary" | "ghost" | "sun" | "danger" | "link";
export type DesktopTone = "neutral" | "accent" | "success" | "warn" | "danger" | "info";

export interface DesktopButtonProps {
  readonly children: ReactNode;
  readonly variant?: DesktopButtonVariant;
  readonly size?: "sm" | "md";
  readonly icon?: TasksDesktopIconName;
  readonly disabled?: boolean;
  readonly active?: boolean;
  readonly type?: "button" | "submit";
  readonly testId?: string;
  readonly ariaLabel?: string;
  readonly style?: CSSProperties;
  readonly onClick?: () => void;
}

export function DesktopButton({
  children,
  variant = "secondary",
  size = "sm",
  icon,
  disabled = false,
  active = false,
  type = "button",
  testId,
  ariaLabel,
  style,
  onClick,
}: DesktopButtonProps) {
  const height = size === "md" ? 36 : 30;
  const padding = variant === "link" ? "0 2px" : size === "md" ? "0 14px" : "0 11px";

  const colors: Record<DesktopButtonVariant, CSSProperties> = {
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

  return (
    <button
      type={type}
      disabled={disabled}
      data-testid={testId}
      aria-label={ariaLabel}
      onClick={onClick}
      style={{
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
      }}
    >
      {icon ? <TasksDesktopIcon name={icon} size={14} /> : null}
      {children}
    </button>
  );
}

export function DesktopBadge({
  children,
  tone = "neutral",
  dot = false,
  testId,
  style,
}: {
  readonly children: ReactNode;
  readonly tone?: DesktopTone;
  readonly dot?: boolean;
  readonly testId?: string;
  readonly style?: CSSProperties;
}) {
  const palette: Record<DesktopTone, { bg: string; fg: string; dotColor: string }> = {
    neutral: { bg: TASKS_TOKENS.surfaceRaised, fg: TASKS_TOKENS.textMuted, dotColor: TASKS_TOKENS.textFaint },
    accent: { bg: TASKS_TOKENS.selected, fg: TASKS_TOKENS.text, dotColor: TASKS_TOKENS.cta },
    success: { bg: TASKS_TOKENS.successSoft, fg: TASKS_TOKENS.successText, dotColor: TASKS_TOKENS.success },
    warn: { bg: TASKS_TOKENS.warnSoft, fg: TASKS_TOKENS.warnText, dotColor: TASKS_TOKENS.warn },
    danger: { bg: TASKS_TOKENS.dangerSoft, fg: TASKS_TOKENS.dangerText, dotColor: TASKS_TOKENS.danger },
    info: { bg: TASKS_TOKENS.infoSoft, fg: TASKS_TOKENS.info, dotColor: TASKS_TOKENS.info },
  };
  const p = palette[tone];
  return (
    <span
      data-testid={testId}
      style={{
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
      }}
    >
      {dot ? (
        <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: RADII.full, backgroundColor: p.dotColor, flexShrink: 0 }} />
      ) : null}
      {children}
    </span>
  );
}

export function DesktopCard({
  children,
  testId,
  style,
}: {
  readonly children: ReactNode;
  readonly testId?: string;
  readonly style?: CSSProperties;
}) {
  return (
    <div
      data-testid={testId}
      style={{
        borderRadius: RADII.lg,
        border: `1px solid ${TASKS_TOKENS.borderLight}`,
        backgroundColor: TASKS_TOKENS.cardBg,
        padding: SPACING.md,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function DesktopSegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  testId,
}: {
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (next: T) => void;
  readonly ariaLabel?: string;
  readonly testId?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: 2,
        gap: 2,
        borderRadius: RADII.md,
        backgroundColor: TASKS_TOKENS.surface,
        border: `1px solid ${TASKS_TOKENS.borderLight}`,
      }}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            data-testid={testId ? `${testId}-${opt.value}` : undefined}
            onClick={() => onChange(opt.value)}
            style={{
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
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function DesktopModal({
  open,
  title,
  description,
  onClose,
  footer,
  testId,
  maxWidth = 460,
  children,
}: {
  readonly open: boolean;
  readonly title: ReactNode;
  readonly description?: string;
  readonly onClose: () => void;
  readonly footer?: ReactNode;
  readonly testId?: string;
  readonly maxWidth?: number;
  readonly children: ReactNode;
}) {
  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid={testId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: TASKS_TOKENS.scrim,
        padding: SPACING.lg,
      }}
    >
      <div
        style={{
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
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: SPACING.sm }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }}>{title}</div>
            {description ? (
              <p style={{ margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{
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
            }}
          >
            <TasksDesktopIcon name="x" size={16} />
          </button>
        </div>
        <div>{children}</div>
        {footer ? <div style={{ display: "flex", justifyContent: "flex-end", gap: SPACING.sm }}>{footer}</div> : null}
      </div>
    </div>
  );
}

export function DesktopEmptyState({
  icon = "sparkles",
  title,
  description,
  action,
  testId,
}: {
  readonly icon?: TasksDesktopIconName;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      style={{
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
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 36,
          height: 36,
          borderRadius: RADII.full,
          backgroundColor: TASKS_TOKENS.surface,
          color: TASKS_TOKENS.textMuted,
        }}
      >
        <TasksDesktopIcon name={icon} size={18} />
      </span>
      <div style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }}>{title}</div>
      {description ? (
        <p style={{ margin: 0, maxWidth: 360, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{description}</p>
      ) : null}
      {action ? <div style={{ marginTop: 6 }}>{action}</div> : null}
    </div>
  );
}

export function DesktopProgressBar({
  value,
  tone = "accent",
  height = 6,
}: {
  readonly value: number;
  readonly tone?: DesktopTone;
  readonly height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const fill =
    tone === "success"
      ? TASKS_TOKENS.success
      : tone === "danger"
        ? TASKS_TOKENS.danger
        : tone === "warn"
          ? TASKS_TOKENS.warn
          : TASKS_TOKENS.text;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      style={{
        width: "100%",
        height,
        borderRadius: RADII.full,
        backgroundColor: TASKS_TOKENS.controlFill,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${clamped}%`,
          borderRadius: RADII.full,
          backgroundColor: fill,
          transition: `width ${TASKS_TOKENS.transitionFast}`,
        }}
      />
    </div>
  );
}

export function DesktopPageHeader({
  title,
  subtitle,
  icon,
  left,
  right,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly icon?: TasksDesktopIconName;
  readonly left?: ReactNode;
  readonly right?: ReactNode;
}) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACING.md,
        padding: `${SPACING.sm}px ${SPACING.lg}px`,
        borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
        backgroundColor: TASKS_TOKENS.bg,
        flexShrink: 0,
        flexWrap: "wrap",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: SPACING.md, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {icon ? <TasksDesktopIcon name={icon} size={17} color={TASKS_TOKENS.textMuted} /> : null}
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 700, color: TASKS_TOKENS.text }}>{title}</h1>
            {subtitle ? <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{subtitle}</div> : null}
          </div>
        </div>
        {left}
      </div>
      {right ? <div style={{ display: "flex", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" }}>{right}</div> : null}
    </header>
  );
}

export interface ProgressRingProps {
  readonly value: number;
  readonly max: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly color?: string;
  readonly health?: GoalHealth | null;
  readonly label?: string;
}

/** Crisp SVG circular progress ring. */
export function ProgressRing({ value, max, size = 44, strokeWidth = 5, color = TASKS_TOKENS.text, health, label }: ProgressRingProps) {
  const safeMax = Math.max(0, max);
  const ratio = safeMax > 0 ? Math.max(0, Math.min(1, value / safeMax)) : 0;
  const radius = Math.max(2, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const drifting = health === "drifting";

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="progressbar"
      aria-label={label ?? "Goal progress"}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.min(value, safeMax)}
      style={{ flexShrink: 0 }}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={TASKS_TOKENS.controlFill}
        strokeWidth={strokeWidth}
        strokeDasharray={drifting ? "3 3" : undefined}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export interface MomentumSparklineProps {
  readonly trend: readonly number[];
  readonly weekStarts?: readonly string[];
  readonly label?: string;
}

/** Compact 8-week bar sparkline for Goals Compass momentum. */
export function MomentumSparkline({ trend, weekStarts, label = "8-week momentum" }: MomentumSparklineProps) {
  const values = trend.length > 0 ? trend.slice(-8) : [0, 0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(1, ...values);
  const barWidth = 5;
  const gap = 3;
  const height = 20;
  const width = values.length * barWidth + Math.max(0, values.length - 1) * gap;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} style={{ flexShrink: 0 }}>
      {values.map((val, idx) => {
        const barH = val > 0 ? Math.max(4, Math.round((val / max) * height)) : 2;
        const x = idx * (barWidth + gap);
        const y = height - barH;
        const weekStart = weekStarts?.[idx];
        const title = weekStart ? `${weekStart.slice(0, 10)}: ${val}` : String(val);
        return (
          <rect
            key={`${idx}-${barH}`}
            x={x}
            y={y}
            width={barWidth}
            height={barH}
            rx={1.5}
            fill={val > 0 ? TASKS_TOKENS.text : TASKS_TOKENS.controlFill}
          >
            <title>{title}</title>
          </rect>
        );
      })}
    </svg>
  );
}

export interface HoldToConfirmButtonProps {
  readonly label: string;
  readonly holdingLabel?: string;
  readonly durationMs?: number;
  readonly disabled?: boolean;
  readonly testId?: string;
  readonly onConfirm: () => void;
}

/** Press-and-hold confirmation control for high-stakes (`hard_confirm`) decisions and approvals. */
export function HoldToConfirmButton({
  label,
  holdingLabel = "Hold to confirm…",
  durationMs = HOLD_DURATION_MS,
  disabled = false,
  testId,
  onConfirm,
}: HoldToConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startRef = useRef<number>(0);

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
    if (disabled) return;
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

  return (
    <button
      type="button"
      disabled={disabled}
      data-testid={testId}
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !holding) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") stop();
      }}
      style={{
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
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: `${progress}%`,
          backgroundColor: TASKS_TOKENS.danger,
          opacity: 0.22,
          pointerEvents: "none",
        }}
      />
      <TasksDesktopIcon name="shield" size={14} />
      <span style={{ position: "relative" }}>{holding ? holdingLabel : label}</span>
    </button>
  );
}

export interface UndoStripProps {
  readonly message: string;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
  readonly durationMs?: number;
  readonly testId?: string;
}

/** Floating undo confirmation strip shown after reversible (`soft_confirm`) decisions. */
export function UndoStrip({ message, onUndo, onDismiss, durationMs = UNDO_WINDOW_MS, testId }: UndoStripProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [durationMs, message, onDismiss]);

  return (
    <div
      role="status"
      data-testid={testId ?? "undo-strip"}
      style={{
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
      }}
    >
      <span>{message}</span>
      <button
        type="button"
        data-testid="undo-strip-action"
        onClick={onUndo}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          border: "none",
          background: "transparent",
          color: TASKS_TOKENS.sun,
          fontWeight: 700,
          cursor: "pointer",
          fontSize: TYPOGRAPHY.caption.fontSize,
        }}
      >
        <TasksDesktopIcon name="undo" size={13} />
        Undo
      </button>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        style={{
          display: "inline-flex",
          border: "none",
          background: "transparent",
          color: TASKS_TOKENS.ctaFg,
          opacity: 0.75,
          cursor: "pointer",
        }}
      >
        <TasksDesktopIcon name="x" size={14} />
      </button>
    </div>
  );
}
