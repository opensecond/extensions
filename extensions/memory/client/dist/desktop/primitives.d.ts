import { type CSSProperties, type ReactNode } from "react";
import type { MemorySummaryResponse, PluginDescriptor } from "@opensecond/api-types";
import type { ClientLiveEvent, HostHttpClient } from "@opensecond/client-kernel/host";
import { type MemoryClient } from "../api.js";
import type { MemoryStatusTone } from "../model.js";
import type { MemorySummarySnapshot, MemorySummaryStore } from "../store.js";
/** Accepts either a typed [`MemoryClient`] or a raw [`HostHttpClient`]. */
export type MemoryClientLike = MemoryClient | HostHttpClient;
/** Navigation targets emitted by Memory Desktop views. */
export type MemoryNavigationTarget = {
    readonly kind: "room";
    readonly roomId: number;
} | {
    readonly kind: "settings";
    readonly pane: "connections";
    readonly pluginId?: string;
};
export type MemoryBadgeTone = MemoryStatusTone | "accent";
export type MemoryIconName = "layers" | "refresh" | "file-search" | "bookmark" | "chevron-down" | "chevron-right";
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
    readonly fontMono: "var(--eh-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)";
    readonly transitionFast: "120ms cubic-bezier(0.22, 1, 0.36, 1)";
};
/** Type guard identifying raw [`HostHttpClient`] implementations. */
export declare function isHostHttpClient(client: MemoryClientLike | null | undefined): client is HostHttpClient;
/** Resolves a [`MemoryClientLike`] union into a typed [`MemoryClient`]. */
export declare function resolveMemoryClient(client: MemoryClientLike | null | undefined): MemoryClient | null;
/** Latest Memory live event key used to trigger reactive summary refreshes. */
export declare function latestMemoryEventKey(events?: readonly ClientLiveEvent[]): string;
/** Maps a server plugin health status string onto a semantic badge tone. */
export declare function pluginHealthTone(status: PluginDescriptor["health"]["status"]): MemoryBadgeTone;
/** Subscribes to an injected `summaryStore`, falling back to direct `client.getSummary()` or static `summary` props. */
export declare function useMemorySummaryState(options: {
    readonly summaryStore?: MemorySummaryStore;
    readonly summary?: MemorySummaryResponse | null;
    readonly loading?: boolean;
    readonly client?: MemoryClientLike | null;
    readonly events?: readonly ClientLiveEvent[];
}): MemorySummarySnapshot;
export declare function MemoryBadge({ tone, variant, dot, children, style, }: {
    readonly tone?: MemoryBadgeTone;
    readonly variant?: "soft" | "outline";
    readonly dot?: boolean;
    readonly children: ReactNode;
    readonly style?: CSSProperties;
}): import("react").JSX.Element;
export declare function MemoryButton({ variant, size, loading, disabled, iconLeft, onClick, children, style, "data-testid": testId, }: {
    readonly variant?: "primary" | "secondary" | "ghost";
    readonly size?: "sm" | "md";
    readonly loading?: boolean;
    readonly disabled?: boolean;
    readonly iconLeft?: ReactNode;
    readonly onClick?: () => void;
    readonly children: ReactNode;
    readonly style?: CSSProperties;
    readonly "data-testid"?: string;
}): import("react").JSX.Element;
export declare function MemorySwitch({ checked, disabled, onCheckedChange, "aria-label": ariaLabel, }: {
    readonly checked: boolean;
    readonly disabled?: boolean;
    readonly onCheckedChange: (next: boolean) => void;
    readonly "aria-label": string;
}): import("react").JSX.Element;
export declare function MemorySegmentedControl<T extends string>({ value, options, onChange, "aria-label": ariaLabel, }: {
    readonly value: T;
    readonly options: readonly {
        readonly value: T;
        readonly label: string;
    }[];
    readonly onChange: (next: T) => void;
    readonly "aria-label": string;
}): import("react").JSX.Element;
export declare function MemorySelect<T extends string>({ label, value, options, onChange, "aria-label": ariaLabel, }: {
    readonly label?: string;
    readonly value: T;
    readonly options: readonly {
        readonly value: T;
        readonly label: string;
    }[];
    readonly onChange: (next: T) => void;
    readonly "aria-label"?: string;
}): import("react").JSX.Element;
export declare function MemoryInput({ label, value, placeholder, monospace, onChange, }: {
    readonly label: string;
    readonly value: string;
    readonly placeholder?: string;
    readonly monospace?: boolean;
    readonly onChange: (next: string) => void;
}): import("react").JSX.Element;
export declare function MemoryCheckbox({ label, checked, onCheckedChange, }: {
    readonly label: string;
    readonly checked: boolean;
    readonly onCheckedChange: (next: boolean) => void;
}): import("react").JSX.Element;
export declare function MemoryIcon({ name, size, color, style, }: {
    readonly name: MemoryIconName;
    readonly size?: number;
    readonly color?: string;
    readonly style?: CSSProperties;
}): import("react").JSX.Element;
