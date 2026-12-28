import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { FocusSummaryResponse, PluginDescriptor } from "@opensecond/api-types";
import type { ClientLiveEvent, HostHttpClient } from "@opensecond/client-kernel/host";
import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { createFocusClient, type FocusClient } from "../api.js";
import { extractEventRoomId } from "../model.js";

/** Accepts either a typed [`FocusClient`] or a raw [`HostHttpClient`]. */
export type FocusClientLike = FocusClient | HostHttpClient;

/** Navigation targets emitted by Focus Desktop views. */
export type FocusNavigationTarget =
  | { readonly kind: "room"; readonly roomId: number }
  | {
      readonly kind: "settings";
      readonly pane: "privacy" | "account" | "connections";
      readonly pluginId?: string;
      readonly reveal?: string;
    };

/** Thread targets emitted when clicking a linked task chip in Focus Desktop views. */
export type FocusThreadTarget = { readonly kind: "task"; readonly taskId: number };

/** Payload emitted when opening or toggling the Focus right rail. */
export interface FocusRailOpenDetail {
  readonly roomId?: number;
  readonly openCreate?: boolean;
}

/** Immutable snapshot emitted by [`FocusSummaryStore`]. */
export interface FocusSummarySnapshot {
  readonly summary: FocusSummaryResponse | null;
  readonly loading: boolean;
  readonly error: string | null;
}

/** External summary cache contract accepted by Focus Desktop views. */
export interface FocusSummaryStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): FocusSummarySnapshot;
  refresh(client?: FocusClientLike): Promise<void>;
  reset?(): void;
}

/** Semantic tone for inline Focus badges, dots, and progress bars. */
export type FocusBadgeTone = "neutral" | "accent" | "success" | "warn" | "danger";

export type FocusIconName =
  | "layers"
  | "plus"
  | "chevron-right"
  | "check-circle"
  | "alert-circle"
  | "clock"
  | "circle"
  | "list-checks"
  | "pause"
  | "play"
  | "refresh"
  | "user"
  | "sparkles";

export const FOCUS_RAIL_OPEN_EVENT = "opensecond:focus-rail-open";
export const FOCUS_REVEAL_STORAGE_KEY = "opensecond:reveal";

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
  selectedBg: `var(--eh-selected-bg, ${LIGHT_COLORS.selectedBg})`,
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
  spaceXxs: `${SPACING.xxs}px`,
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
  transitionFast: `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.decelerate}`,
} as const;

const EMPTY_EVENTS: readonly ClientLiveEvent[] = [];
const INITIAL_SUMMARY_SNAPSHOT: FocusSummarySnapshot = Object.freeze({
  summary: null,
  loading: false,
  error: null,
});

/** Type guard identifying typed [`FocusClient`] implementations. */
function isFocusClient(client: FocusClientLike): client is FocusClient {
  return "getState" in client && typeof client.getState === "function";
}

/** Resolves a [`FocusClientLike`] union into a typed [`FocusClient`]. */
export function resolveFocusClient(client: FocusClientLike | null | undefined): FocusClient | null {
  if (!client) return null;
  if (isFocusClient(client)) {
    return client;
  }
  return createFocusClient(client);
}

/** Creates a lightweight deduplicating summary store for Focus Desktop views. */
export function createFocusSummaryStore(getClient?: () => FocusClientLike | null | undefined): FocusSummaryStore {
  let snapshot: FocusSummarySnapshot = INITIAL_SUMMARY_SNAPSHOT;
  let lastClient: FocusClientLike | null = null;
  let inFlight: Promise<void> | null = null;
  let generation = 0;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of [...listeners]) {
      listener();
    }
  };

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot(): FocusSummarySnapshot {
      return snapshot;
    },
    refresh(clientOverride?: FocusClientLike): Promise<void> {
      const rawClient = clientOverride ?? getClient?.() ?? null;
      const resolved = resolveFocusClient(rawClient);
      if (!resolved || !rawClient) return Promise.resolve();
      if (lastClient !== rawClient) {
        generation += 1;
        lastClient = rawClient;
        inFlight = null;
      }
      if (inFlight) return inFlight;

      generation += 1;
      const reqGen = generation;
      snapshot = { ...snapshot, loading: true, error: null };
      emit();

      const pending = resolved
        .getSummary()
        .then((summary) => {
          if (reqGen !== generation) return;
          snapshot = { summary, loading: false, error: null };
          inFlight = null;
          emit();
        })
        .catch((err: unknown) => {
          if (reqGen !== generation) return;
          snapshot = {
            ...snapshot,
            loading: false,
            error: err instanceof Error && err.message.length > 0 ? err.message : "Failed to load Focus summary",
          };
          inFlight = null;
          emit();
        });

      inFlight = pending;
      return pending;
    },
    reset(): void {
      generation += 1;
      lastClient = null;
      inFlight = null;
      snapshot = INITIAL_SUMMARY_SNAPSHOT;
      emit();
    },
  };
}

/** Latest Focus event key across all rooms for reactive summary refreshes. */
export function latestFocusEventKey(events: readonly ClientLiveEvent[] = EMPTY_EVENTS): string {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const evt = events[i];
    if (!evt || evt.pluginId !== "focus") continue;
    return `${evt.emittedAt ?? ""}:${evt.topic}:${i}`;
  }
  return "";
}

/** Latest Focus event key affecting a specific room (or unscoped global Focus events). */
export function latestFocusRoomEventKey(events: readonly ClientLiveEvent[] = EMPTY_EVENTS, roomId: number): string {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const evt = events[i];
    if (!evt || evt.pluginId !== "focus") continue;
    const evtRoom = extractEventRoomId(evt);
    if (evtRoom !== undefined && evtRoom !== roomId) continue;
    return `${evt.emittedAt ?? ""}:${evt.topic}:${i}`;
  }
  return "";
}

/** Safely marks the Built-in AI section for host reveal when supported. */
export function markBuiltinAiReveal(): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(FOCUS_REVEAL_STORAGE_KEY, "builtin-ai");
    }
  } catch {
    // Ignore restricted storage environments.
  }
}

/** Dispatches a Focus right-rail open request through the host callback or DOM event fallback. */
export function dispatchFocusRailOpen(detail: FocusRailOpenDetail, onDispatchFocusRailOpen?: (next: FocusRailOpenDetail) => void): void {
  if (onDispatchFocusRailOpen) {
    onDispatchFocusRailOpen(detail);
    return;
  }
  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    window.dispatchEvent(new CustomEvent(FOCUS_RAIL_OPEN_EVENT, { detail }));
  }
}

/** Maps a server plugin health status string onto a semantic badge tone. */
export function pluginHealthTone(status: PluginDescriptor["health"]["status"]): FocusBadgeTone {
  if (status === "healthy") return "success";
  if (status === "degraded") return "warn";
  if (status === "error") return "danger";
  return "neutral";
}

const subscribeNoop = (): (() => void) => () => undefined;
const getEmptySnapshot = (): FocusSummarySnapshot => INITIAL_SUMMARY_SNAPSHOT;

/** Subscribes to an injected `summaryStore`, falling back to direct `client.getSummary()` or static `summary` props. */
export function useFocusSummaryState(options: {
  readonly summaryStore?: FocusSummaryStore;
  readonly summary?: FocusSummaryResponse | null;
  readonly loading?: boolean;
  readonly client?: FocusClientLike | null;
  readonly events?: readonly ClientLiveEvent[];
}): FocusSummarySnapshot {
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
  const [localSnap, setLocalSnap] = useState<FocusSummarySnapshot>(INITIAL_SUMMARY_SNAPSHOT);
  const eventKey = latestFocusEventKey(events);
  const lastEventKeyRef = useRef(eventKey);
  const lastClientRef = useRef<FocusClientLike | null>(null);

  useEffect(() => {
    if (!summaryStore || summaryProp !== undefined || !client) return;
    const clientChanged = lastClientRef.current !== client;
    lastClientRef.current = client;
    const snap = summaryStore.getSnapshot();
    if (clientChanged || (!snap.summary && !snap.loading && !snap.error)) {
      summaryStore.refresh(client).catch(() => undefined);
    }
  }, [client, summaryProp, summaryStore]);

  useEffect(() => {
    if (!summaryStore || summaryProp !== undefined) return;
    if (eventKey === lastEventKeyRef.current) return;
    lastEventKeyRef.current = eventKey;
    if (!eventKey || !client) return;
    summaryStore.refresh(client).catch(() => undefined);
  }, [client, eventKey, summaryProp, summaryStore]);

  useEffect(() => {
    if (summaryStore || summaryProp !== undefined || !client) return;
    const resolved = resolveFocusClient(client);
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
          error: err instanceof Error && err.message.length > 0 ? err.message : "Failed to load Focus summary",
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

const BADGE_STYLES: Record<FocusBadgeTone, { bg: string; color: string; dot: string; outlineBorder: string }> = {
  neutral: { bg: TOKENS.insetBg, color: TOKENS.textMuted, dot: TOKENS.textFaint, outlineBorder: TOKENS.borderSubtle },
  accent: { bg: TOKENS.accentSoft, color: TOKENS.accentText, dot: TOKENS.accent, outlineBorder: TOKENS.border },
  success: { bg: TOKENS.successSoft, color: TOKENS.successText, dot: TOKENS.success, outlineBorder: TOKENS.borderSubtle },
  warn: { bg: TOKENS.warnSoft, color: TOKENS.warnText, dot: TOKENS.warn, outlineBorder: TOKENS.borderSubtle },
  danger: { bg: TOKENS.dangerSoft, color: TOKENS.dangerText, dot: TOKENS.danger, outlineBorder: TOKENS.borderSubtle },
};

export function FocusBadge({
  tone = "neutral",
  variant = "soft",
  dot = false,
  children,
  style,
  "data-testid": testId,
}: {
  readonly tone?: FocusBadgeTone;
  readonly variant?: "soft" | "outline";
  readonly dot?: boolean;
  readonly children: ReactNode;
  readonly style?: CSSProperties;
  readonly "data-testid"?: string;
}) {
  const look = BADGE_STYLES[tone];
  return (
    <span
      data-testid={testId}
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

export function FocusButton({
  variant = "secondary",
  size = "sm",
  loading = false,
  disabled = false,
  iconLeft,
  type = "button",
  onClick,
  style,
  children,
  "data-testid": testId,
  "aria-label": ariaLabel,
}: {
  readonly variant?: "primary" | "secondary" | "subtle" | "ghost";
  readonly size?: "sm" | "md";
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly iconLeft?: ReactNode;
  readonly type?: "button" | "submit";
  readonly onClick?: () => void;
  readonly style?: CSSProperties;
  readonly children: ReactNode;
  readonly "data-testid"?: string;
  readonly "aria-label"?: string;
}) {
  const inactive = disabled || loading;
  const palette: Record<string, CSSProperties> = {
    primary: { backgroundColor: TOKENS.cta, color: TOKENS.ctaFg, border: "1px solid transparent" },
    secondary: { backgroundColor: TOKENS.cardBg, color: TOKENS.text, border: `1px solid ${TOKENS.border}` },
    subtle: { backgroundColor: TOKENS.insetBg, color: TOKENS.text, border: `1px solid ${TOKENS.borderSubtle}` },
    ghost: { backgroundColor: "transparent", color: TOKENS.textMuted, border: "1px solid transparent" },
  };
  return (
    <button
      type={type}
      data-testid={testId}
      aria-label={ariaLabel}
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

export function FocusIconButton({
  icon,
  tooltip,
  variant = "ghost",
  type = "button",
  disabled = false,
  onClick,
  "aria-label": ariaLabel,
}: {
  readonly icon: ReactNode;
  readonly tooltip?: string;
  readonly variant?: "ghost" | "secondary";
  readonly type?: "button" | "submit";
  readonly disabled?: boolean;
  readonly onClick?: () => void;
  readonly "aria-label": string;
}) {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      title={tooltip}
      disabled={disabled}
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 26,
        height: 26,
        flexShrink: 0,
        borderRadius: TOKENS.radiusSm,
        border: variant === "secondary" ? `1px solid ${TOKENS.border}` : "1px solid transparent",
        backgroundColor: variant === "secondary" ? TOKENS.cardBg : "transparent",
        color: TOKENS.textMuted,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        padding: 0,
      }}
    >
      {icon}
    </button>
  );
}

export function FocusSwitch({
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

export function FocusInput({
  value,
  placeholder,
  disabled = false,
  onChange,
  "aria-label": ariaLabel,
}: {
  readonly value: string;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly onChange: (next: string) => void;
  readonly "aria-label": string;
}) {
  return (
    <input
      type="text"
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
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
        outline: "none",
      }}
    />
  );
}

export function FocusProgressBar({
  value,
  label,
  tone = "accent",
}: {
  readonly value: number;
  readonly label: string;
  readonly tone?: "accent" | "warn";
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const fill = tone === "warn" ? TOKENS.warn : TOKENS.cta;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: TOKENS.microSize,
          lineHeight: TOKENS.microLine,
          color: TOKENS.textMuted,
        }}
      >
        <span>{label}</span>
        <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, color: TOKENS.text }}>{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        style={{
          height: 5,
          width: "100%",
          borderRadius: TOKENS.radiusPill,
          backgroundColor: TOKENS.insetBg,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${clamped}%`,
            borderRadius: TOKENS.radiusPill,
            backgroundColor: fill,
            transition: `width ${TOKENS.transitionFast}`,
          }}
        />
      </div>
    </div>
  );
}

export function FocusIcon({
  name,
  size = 14,
  color = "currentColor",
  style,
}: {
  readonly name: FocusIconName;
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
    case "plus":
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...common}>
          <path d="m9 6 6 6-6 6" />
        </svg>
      );
    case "check-circle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
        </svg>
      );
    case "alert-circle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4M12 16h.01" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "list-checks":
      return (
        <svg {...common}>
          <path d="m3 7 2 2 4-4M13 7h8M3 17l2 2 4-4M13 17h8" />
        </svg>
      );
    case "pause":
      return (
        <svg {...common}>
          <rect x="7" y="5" width="3.5" height="14" rx="1" />
          <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
        </svg>
      );
    case "play":
      return (
        <svg {...common}>
          <path d="m7 5 12 7-12 7V5Z" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20 11a8 8 0 1 0 2 5.3" />
          <path d="M20 5v6h-6" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...common}>
          <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        </svg>
      );
    case "circle":
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
  }
}
