import type { CSSProperties } from "react";
/** Desktop CSS variable references backed by semantic design tokens. */
export declare const TASKS_TOKENS: {
    readonly bg: `var(--eh-bg, ${string})`;
    readonly bgSecondary: `var(--eh-bg-secondary, ${string})`;
    readonly surface: `var(--eh-surface, ${string})`;
    readonly surfaceRaised: `var(--eh-surface-raised, ${string})`;
    readonly surfacePopover: `var(--eh-surface-popover, ${string})`;
    readonly cardBg: `var(--eh-card-bg, ${string})`;
    readonly selected: `var(--eh-selected-bg, ${string})`;
    readonly hover: `var(--eh-hover, ${string})`;
    readonly pressed: `var(--eh-pressed, ${string})`;
    readonly controlFill: `var(--eh-control-fill, ${string})`;
    readonly borderLight: `var(--eh-border-subtle, ${string})`;
    readonly border: `var(--eh-border, ${string})`;
    readonly borderHeavy: `var(--eh-border-heavy, ${string})`;
    readonly text: `var(--eh-text, ${string})`;
    readonly textMuted: `var(--eh-text-muted, ${string})`;
    readonly textFaint: `var(--eh-text-faint, ${string})`;
    readonly cta: `var(--eh-cta, ${string})`;
    readonly ctaFg: `var(--eh-cta-fg, ${string})`;
    readonly sun: `var(--eh-sun, ${string})`;
    readonly sunInk: "var(--eh-sun-ink, #1f1606)";
    readonly sunSoft: `var(--eh-sun-soft, ${string})`;
    readonly sunText: `var(--eh-sun-text, ${string})`;
    readonly ringNeeds: `var(--eh-ring-needs, ${string})`;
    readonly info: "var(--eh-info, #2563eb)";
    readonly infoSoft: "var(--eh-info-soft, rgba(37, 99, 235, 0.1))";
    readonly success: `var(--eh-success, ${string})`;
    readonly successSoft: `var(--eh-success-soft, ${string})`;
    readonly successText: `var(--eh-success-text, ${string})`;
    readonly warn: `var(--eh-warn, ${string})`;
    readonly warnSoft: `var(--eh-warn-soft, ${string})`;
    readonly warnText: `var(--eh-warn-text, ${string})`;
    readonly danger: `var(--eh-danger, ${string})`;
    readonly dangerSoft: `var(--eh-danger-soft, ${string})`;
    readonly dangerText: `var(--eh-danger-text, ${string})`;
    readonly scrim: `var(--eh-scrim, ${string})`;
    readonly shadowSm: "var(--eh-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06))";
    readonly shadowMd: "var(--eh-shadow-md, 0 8px 24px -8px rgba(0, 0, 0, 0.16))";
    readonly shadowLg: "var(--eh-shadow-lg, 0 20px 50px -16px rgba(0, 0, 0, 0.3))";
    readonly transitionFast: "120ms cubic-bezier(0.4, 0, 0.2, 1)";
    readonly radii: Readonly<{
        readonly none: 0;
        readonly xs: 4;
        readonly sm: 6;
        readonly md: 10;
        readonly lg: 14;
        readonly xl: 20;
        readonly full: 9999;
    }>;
    readonly spacing: Readonly<{
        readonly none: 0;
        readonly xxs: 2;
        readonly xs: 4;
        readonly sm: 8;
        readonly md: 12;
        readonly lg: 16;
        readonly xl: 24;
        readonly xxl: 32;
    }>;
    readonly typography: Readonly<Record<import("@opensecond/design-tokens").TypographyRole, import("@opensecond/design-tokens").TypographyStyle>>;
};
/** Resolves a semantic goal accent color CSS variable by rank (1-indexed). */
export declare function goalColorVar(rank: number): string;
/** Deterministic warm tint for a teammate id or display name. */
export declare function avatarPaletteFor(seed: string): {
    bg: string;
    fg: string;
};
/** Shared base container styles for full-bleed Tasks desktop pages. */
export declare const DESKTOP_PAGE_STYLE: CSSProperties;
/** Shared input field style matching host theme tokens. */
export declare const DESKTOP_INPUT_STYLE: CSSProperties;
/** Shared multiline textarea style. */
export declare const DESKTOP_TEXTAREA_STYLE: CSSProperties;
/** Shared native select style. */
export declare const DESKTOP_SELECT_STYLE: CSSProperties;
/** Returns today's local YYYY-MM-DD day string. */
export declare function todayIsoDay(now?: Date): string;
/** Shifts a YYYY-MM-DD day string by whole days. */
export declare function addDaysIso(day: string, days: number): string;
/** Returns the Monday following `day` (or 7 days later when `day` is already Monday). */
export declare function nextMondayIso(day: string): string;
/** Formats a YYYY-MM-DD or ISO timestamp as a concise calendar date (e.g. "May 14"). */
export declare function formatShortDay(iso: string | null | undefined): string;
/** Formats a timestamp relative to `now` (e.g. "2h ago", "3d ago"). */
export declare function formatRelativeTime(iso: string | null | undefined, nowMs?: number): string;
/** Deadline pill label relative to `today` ("Today", "Tomorrow", "3d late", "Fri", "May 14"). */
export declare function deadlineLabel(day: string, today: string): string;
/** Heading label for an upcoming day group ("Tomorrow", weekday, or short date). */
export declare function upcomingDayLabel(day: string, today: string): string;
/** Derives a clean default thread/task title from a chat message body. */
export declare function deriveBranchTaskTitle(text: string | null | undefined): string;
