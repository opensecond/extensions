import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { MemorySummaryResponse, PluginDescriptor } from "@opensecond/api-types";
import type { ClientLiveEvent, HostHttpClient } from "@opensecond/client-kernel/host";
import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { createMemoryClient, type MemoryClient } from "../api.js";
import type { MemoryStatusTone } from "../model.js";
import type { MemorySummarySnapshot, MemorySummaryStore } from "../store.js";

/** Accepts either a typed [`MemoryClient`] or a raw [`HostHttpClient`]. */
export type MemoryClientLike = MemoryClient | HostHttpClient;

/** Navigation targets emitted by Memory Desktop views. */
export type MemoryNavigationTarget =
  | { readonly kind: "room"; readonly roomId: number }
  | { readonly kind: "settings"; readonly pane: "connections"; readonly pluginId?: string };

export type MemoryBadgeTone = MemoryStatusTone | "accent";

export type MemoryIconName = "layers" | "refresh" | "file-search" | "bookmark" | "chevron-down" | "chevron-right";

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
} as const;

const EMPTY_EVENTS: readonly ClientLiveEvent[] = [];
const INITIAL_SUMMARY_SNAPSHOT: MemorySummarySnapshot = Object.freeze({
  summary: null,
  loading: false,
  error: null,
});

/** Type guard identifying typed [`MemoryClient`] implementations. */
function isMemoryClient(client: MemoryClientLike): client is MemoryClient {
  return "getSummary" in client && typeof client.getSummary === "function";
}

/** Type guard identifying raw [`HostHttpClient`] implementations. */
export function isHostHttpClient(client: MemoryClientLike | null | undefined): client is HostHttpClient {
  return Boolean(client && "get" in client && typeof client.get === "function" && !("getSummary" in client));
}

/** Resolves a [`MemoryClientLike`] union into a typed [`MemoryClient`]. */
export function resolveMemoryClient(client: MemoryClientLike | null | undefined): MemoryClient | null {
  if (!client) return null;
  if (isMemoryClient(client)) {
    return client;
  }
  return createMemoryClient(client);
}

/** Latest Memory live event key used to trigger reactive summary refreshes. */
export function latestMemoryEventKey(events: readonly ClientLiveEvent[] = EMPTY_EVENTS): string {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const evt = events[i];
    if (!evt || evt.pluginId !== "memory") continue;
    return `${evt.emittedAt ?? ""}:${evt.topic}:${i}`;
  }
  return "";
}

/** Maps a server plugin health status string onto a semantic badge tone. */
export function pluginHealthTone(status: PluginDescriptor["health"]["status"]): MemoryBadgeTone {
  if (status === "healthy") return "success";
  if (status === "degraded") return "warn";
  if (status === "error") return "danger";
  return "neutral";
}

const subscribeNoop = (): (() => void) => () => undefined;
const getEmptySnapshot = (): MemorySummarySnapshot => INITIAL_SUMMARY_SNAPSHOT;

/** Subscribes to an injected `summaryStore`, falling back to direct `client.getSummary()` or static `summary` props. */
export function useMemorySummaryState(options: {
  readonly summaryStore?: MemorySummaryStore;
  readonly summary?: MemorySummaryResponse | null;
  readonly loading?: boolean;
  readonly client?: MemoryClientLike | null;
  readonly events?: readonly ClientLiveEvent[];
}): MemorySummarySnapshot {
  const { summaryStore, summary: summaryProp, loading: loadingProp, client, events = EMPTY_EVENTS } = options;
  const subscribe = useCallback(
    (listener: () => void) => (summaryStore ? summaryStore.subscribe(listener) : subscribeNoop()),
    [summaryStore],
  );
  const storeSnap = useSyncExternalStore(
    subscribe,
    summaryStore ? () => summaryStore.getSnapshot() : getEmptySnapshot,
    summaryStore ? () => summaryStore.getSnapshot() : getEmptySnapshot,
  );
  const [localSnap, setLocalSnap] = useState<MemorySummarySnapshot>(INITIAL_SUMMARY_SNAPSHOT);
  const eventKey = latestMemoryEventKey(events);
  const lastEventKeyRef = useRef(eventKey);
  const lastClientRef = useRef<MemoryClientLike | null>(null);

  useEffect(() => {
    if (!summaryStore || summaryProp !== undefined || !client) return;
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
    if (!summaryStore || summaryProp !== undefined) return;
    if (eventKey === lastEventKeyRef.current) return;
    lastEventKeyRef.current = eventKey;
    if (!eventKey) return;
    const httpOverride = isHostHttpClient(client) ? client : undefined;
    summaryStore.refresh(httpOverride).catch(() => undefined);
  }, [client, eventKey, summaryProp, summaryStore]);

  useEffect(() => {
    if (summaryStore || summaryProp !== undefined || !client) return;
    const resolved = resolveMemoryClient(client);
    if (!resolved) return;
    let active = true;
    setLocalSnap((prev) => ({ ...prev, loading: true, error: null }));
    resolved
      .getSummary()
      .then((next) => {
        if (!active) return;
        setLocalSnap({ summary: next, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (!active) return;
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

const BADGE_STYLES: Record<MemoryBadgeTone, { bg: string; color: string; dot: string; outlineBorder: string }> = {
  neutral: { bg: TOKENS.insetBg, color: TOKENS.textMuted, dot: TOKENS.textFaint, outlineBorder: TOKENS.borderSubtle },
  accent: { bg: TOKENS.accentSoft, color: TOKENS.accentText, dot: TOKENS.accent, outlineBorder: TOKENS.border },
  success: { bg: TOKENS.successSoft, color: TOKENS.successText, dot: TOKENS.success, outlineBorder: TOKENS.borderSubtle },
  warn: { bg: TOKENS.warnSoft, color: TOKENS.warnText, dot: TOKENS.warn, outlineBorder: TOKENS.borderSubtle },
  danger: { bg: TOKENS.dangerSoft, color: TOKENS.dangerText, dot: TOKENS.danger, outlineBorder: TOKENS.borderSubtle },
};

export function MemoryBadge({
  tone = "neutral",
  variant = "soft",
  dot = false,
  children,
  style,
}: {
  readonly tone?: MemoryBadgeTone;
  readonly variant?: "soft" | "outline";
  readonly dot?: boolean;
  readonly children: ReactNode;
  readonly style?: CSSProperties;
}) {
  const look = BADGE_STYLES[tone];
  return (
    <span
      style={{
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
      }}
    >
      {dot && (
        <span
          aria-hidden="true"
          style={{ width: 6, height: 6, borderRadius: TOKENS.radiusPill, backgroundColor: look.dot, flexShrink: 0 }}
        />
      )}
      {children}
    </span>
  );
}

export function MemoryButton({
  variant = "secondary",
  size = "sm",
  loading = false,
  disabled = false,
  iconLeft,
  onClick,
  children,
  style,
  "data-testid": testId,
}: {
  readonly variant?: "primary" | "secondary" | "ghost";
  readonly size?: "sm" | "md";
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly iconLeft?: ReactNode;
  readonly onClick?: () => void;
  readonly children: ReactNode;
  readonly style?: CSSProperties;
  readonly "data-testid"?: string;
}) {
  const inactive = disabled || loading;
  const palette: Record<string, CSSProperties> = {
    primary: { backgroundColor: TOKENS.cta, color: TOKENS.ctaFg, border: "1px solid transparent" },
    secondary: { backgroundColor: TOKENS.cardBg, color: TOKENS.text, border: `1px solid ${TOKENS.border}` },
    ghost: { backgroundColor: "transparent", color: TOKENS.textMuted, border: "1px solid transparent" },
  };
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={inactive}
      onClick={onClick}
      style={{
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
      }}
    >
      {iconLeft}
      {loading ? "Loading…" : children}
    </button>
  );
}

export function MemorySwitch({
  checked,
  disabled = false,
  onCheckedChange,
  "aria-label": ariaLabel,
}: {
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onCheckedChange: (next: boolean) => void;
  readonly "aria-label": string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      style={{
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
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 14,
          height: 14,
          borderRadius: TOKENS.radiusPill,
          backgroundColor: TOKENS.switchThumb,
          transform: checked ? "translateX(16px)" : "translateX(0px)",
          transition: `transform ${TOKENS.transitionFast}`,
        }}
      />
    </button>
  );
}

export function MemorySegmentedControl<T extends string>({
  value,
  options,
  onChange,
  "aria-label": ariaLabel,
}: {
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (next: T) => void;
  readonly "aria-label": string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      style={{
        display: "inline-flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 2,
        borderRadius: TOKENS.radiusPill,
        border: `1px solid ${TOKENS.border}`,
        backgroundColor: TOKENS.insetBg,
        padding: 2,
      }}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            style={{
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
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function MemorySelect<T extends string>({
  label,
  value,
  options,
  onChange,
  "aria-label": ariaLabel,
}: {
  readonly label?: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (next: T) => void;
  readonly "aria-label"?: string;
}) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      {label && (
        <span style={{ fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, fontWeight: 500, color: TOKENS.textMuted }}>{label}</span>
      )}
      <select
        aria-label={ariaLabel ?? label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        style={{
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
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function MemoryInput({
  label,
  value,
  placeholder,
  monospace = false,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly placeholder?: string;
  readonly monospace?: boolean;
  readonly onChange: (next: string) => void;
}) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <span style={{ fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, fontWeight: 500, color: TOKENS.textMuted }}>{label}</span>
      <input
        type="text"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{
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
        }}
      />
    </label>
  );
}

export function MemoryCheckbox({
  label,
  checked,
  onCheckedChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onCheckedChange: (next: boolean) => void;
}) {
  return (
    <label
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontSize: TOKENS.captionSize,
        lineHeight: TOKENS.captionLine,
        color: TOKENS.text,
        cursor: "pointer",
      }}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onCheckedChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function MemoryIcon({
  name,
  size = 14,
  color = "currentColor",
  style,
}: {
  readonly name: MemoryIconName;
  readonly size?: number;
  readonly color?: string;
  readonly style?: CSSProperties;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    style: { flexShrink: 0, ...style },
  };
  switch (name) {
    case "layers":
      return (
        <svg {...common}>
          <path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" />
          <path d="m3 12 9 4.5 9-4.5" />
          <path d="m3 16.5 9 4.5 9-4.5" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20 11a8 8 0 1 0 2 5.3" />
          <path d="M20 5v6h-6" />
        </svg>
      );
    case "file-search":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
          <path d="M14 2v6h6" />
          <circle cx="11" cy="14" r="2.5" />
          <path d="m13 16 2 2" />
        </svg>
      );
    case "bookmark":
      return (
        <svg {...common}>
          <path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-3.5L6 21V4Z" />
        </svg>
      );
    case "chevron-down":
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "chevron-right":
    default:
      return (
        <svg {...common}>
          <path d="m9 6 6 6-6 6" />
        </svg>
      );
  }
}
