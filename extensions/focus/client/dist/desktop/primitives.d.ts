import { type CSSProperties, type ReactNode } from "react";
import type { FocusSummaryResponse, PluginDescriptor } from "@opensecond/api-types";
import type { ClientLiveEvent, HostHttpClient } from "@opensecond/client-kernel/host";
import { type FocusClient } from "../api.js";
/** Accepts either a typed [`FocusClient`] or a raw [`HostHttpClient`]. */
export type FocusClientLike = FocusClient | HostHttpClient;
/** Navigation targets emitted by Focus Desktop views. */
export type FocusNavigationTarget = {
    readonly kind: "room";
    readonly roomId: number;
} | {
    readonly kind: "settings";
    readonly pane: "privacy" | "account" | "connections";
    readonly pluginId?: string;
    readonly reveal?: string;
};
/** Thread targets emitted when clicking a linked task chip in Focus Desktop views. */
export type FocusThreadTarget = {
    readonly kind: "task";
    readonly taskId: number;
};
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
export type FocusIconName = "layers" | "plus" | "chevron-right" | "check-circle" | "alert-circle" | "clock" | "circle" | "list-checks" | "pause" | "play" | "refresh" | "user" | "sparkles";
export declare const FOCUS_RAIL_OPEN_EVENT = "opensecond:focus-rail-open";
export declare const FOCUS_REVEAL_STORAGE_KEY = "opensecond:reveal";
export declare const TOKENS: {
    readonly bg: `var(--eh-bg, ${string})`;
    readonly cardBg: `var(--eh-card-bg, ${string})`;
    readonly insetBg: `var(--eh-inset-bg, ${string})`;
    readonly inputBg: `var(--eh-input-bg, ${string})`;
    readonly text: `var(--eh-text, ${string})`;
    readonly textMuted: `var(--eh-text-muted, ${string})`;
    readonly textFaint: `var(--eh-text-faint, ${string})`;
    readonly border: `var(--eh-border, ${string})`;
    readonly borderSubtle: `var(--eh-border-subtle, ${string})`;
    readonly hover: `var(--eh-hover, ${string})`;
    readonly cta: `var(--eh-cta, ${string})`;
    readonly ctaFg: `var(--eh-cta-fg, ${string})`;
    readonly controlOff: `var(--eh-control-off, ${string})`;
    readonly switchThumb: `var(--eh-switch-thumb, ${string})`;
    readonly selectedBg: `var(--eh-selected-bg, ${string})`;
    readonly success: `var(--eh-success, ${string})`;
    readonly successSoft: `var(--eh-success-soft, ${string})`;
    readonly successText: `var(--eh-success-text, ${string})`;
    readonly warn: `var(--eh-warn, ${string})`;
    readonly warnSoft: `var(--eh-warn-soft, ${string})`;
    readonly warnText: `var(--eh-warn-text, ${string})`;
    readonly danger: `var(--eh-danger, ${string})`;
    readonly dangerSoft: `var(--eh-danger-soft, ${string})`;
    readonly dangerText: `var(--eh-danger-text, ${string})`;
    readonly accent: `var(--eh-sun, ${string})`;
    readonly accentSoft: `var(--eh-sun-soft, ${string})`;
    readonly accentText: `var(--eh-sun-text, ${string})`;
    readonly radiusSm: "var(--eh-radius-sm, 6px)";
    readonly radiusMd: "var(--eh-radius-md, 10px)";
    readonly radiusLg: "var(--eh-radius-lg, 14px)";
    readonly radiusPill: "var(--eh-radius-pill, 9999px)";
    readonly spaceXxs: "2px";
    readonly spaceXs: "4px";
    readonly spaceSm: "8px";
    readonly spaceMd: "12px";
    readonly spaceLg: "16px";
    readonly microSize: `${number}px`;
    readonly microLine: `${number}px`;
    readonly captionSize: `${number}px`;
    readonly captionLine: `${number}px`;
    readonly listSize: "13px";
    readonly listLine: "18px";
    readonly bodySize: `${number}px`;
    readonly bodyLine: `${number}px`;
    readonly titleSize: `${number}px`;
    readonly titleLine: `${number}px`;
    readonly transitionFast: "120ms cubic-bezier(0.22, 1, 0.36, 1)";
};
/** Resolves a [`FocusClientLike`] union into a typed [`FocusClient`]. */
export declare function resolveFocusClient(client: FocusClientLike | null | undefined): FocusClient | null;
/** Creates a lightweight deduplicating summary store for Focus Desktop views. */
export declare function createFocusSummaryStore(getClient?: () => FocusClientLike | null | undefined): FocusSummaryStore;
/** Latest Focus event key across all rooms for reactive summary refreshes. */
export declare function latestFocusEventKey(events?: readonly ClientLiveEvent[]): string;
/** Latest Focus event key affecting a specific room (or unscoped global Focus events). */
export declare function latestFocusRoomEventKey(events: readonly ClientLiveEvent[] | undefined, roomId: number): string;
/** Safely marks the Built-in AI section for host reveal when supported. */
export declare function markBuiltinAiReveal(): void;
/** Dispatches a Focus right-rail open request through the host callback or DOM event fallback. */
export declare function dispatchFocusRailOpen(detail: FocusRailOpenDetail, onDispatchFocusRailOpen?: (next: FocusRailOpenDetail) => void): void;
/** Maps a server plugin health status string onto a semantic badge tone. */
export declare function pluginHealthTone(status: PluginDescriptor["health"]["status"]): FocusBadgeTone;
/** Subscribes to an injected `summaryStore`, falling back to direct `client.getSummary()` or static `summary` props. */
export declare function useFocusSummaryState(options: {
    readonly summaryStore?: FocusSummaryStore;
    readonly summary?: FocusSummaryResponse | null;
    readonly loading?: boolean;
    readonly client?: FocusClientLike | null;
    readonly events?: readonly ClientLiveEvent[];
}): FocusSummarySnapshot;
export declare function FocusBadge({ tone, variant, dot, children, style, "data-testid": testId, }: {
    readonly tone?: FocusBadgeTone;
    readonly variant?: "soft" | "outline";
    readonly dot?: boolean;
    readonly children: ReactNode;
    readonly style?: CSSProperties;
    readonly "data-testid"?: string;
}): import("react").JSX.Element;
export declare function FocusButton({ variant, size, loading, disabled, iconLeft, type, onClick, style, children, "data-testid": testId, "aria-label": ariaLabel, }: {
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
}): import("react").JSX.Element;
export declare function FocusIconButton({ icon, tooltip, variant, type, disabled, onClick, "aria-label": ariaLabel, }: {
    readonly icon: ReactNode;
    readonly tooltip?: string;
    readonly variant?: "ghost" | "secondary";
    readonly type?: "button" | "submit";
    readonly disabled?: boolean;
    readonly onClick?: () => void;
    readonly "aria-label": string;
}): import("react").JSX.Element;
export declare function FocusSwitch({ checked, disabled, onCheckedChange, "aria-label": ariaLabel, }: {
    readonly checked: boolean;
    readonly disabled?: boolean;
    readonly onCheckedChange: (next: boolean) => void;
    readonly "aria-label": string;
}): import("react").JSX.Element;
export declare function FocusInput({ value, placeholder, disabled, onChange, "aria-label": ariaLabel, }: {
    readonly value: string;
    readonly placeholder?: string;
    readonly disabled?: boolean;
    readonly onChange: (next: string) => void;
    readonly "aria-label": string;
}): import("react").JSX.Element;
export declare function FocusProgressBar({ value, label, tone, }: {
    readonly value: number;
    readonly label: string;
    readonly tone?: "accent" | "warn";
}): import("react").JSX.Element;
export declare function FocusIcon({ name, size, color, style, }: {
    readonly name: FocusIconName;
    readonly size?: number;
    readonly color?: string;
    readonly style?: CSSProperties;
}): import("react").JSX.Element;
