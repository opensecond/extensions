import type { CSSProperties } from "react";
import type { Pr5GlyphKind } from "../work-items.js";
/** Supported inline SVG icon names for Tasks Desktop views. */
export type TasksDesktopIconName = "check" | "check-circle" | "circle" | "circle-x" | "clock" | "plus" | "x" | "search" | "chevron-right" | "chevron-down" | "arrow-right" | "arrow-left" | "git-branch" | "message" | "list" | "list-checks" | "calendar" | "sun" | "target" | "folder" | "hash" | "users" | "user" | "more-horizontal" | "link" | "file-text" | "play" | "pause" | "archive" | "refresh" | "alert-triangle" | "shield" | "sparkles" | "terminal" | "layout-grid" | "columns" | "sliders" | "external-link" | "undo" | "trash" | "edit" | "flag" | "minus";
export interface TasksDesktopIconProps {
    readonly name: TasksDesktopIconName;
    readonly size?: number;
    readonly color?: string;
    readonly style?: CSSProperties;
}
/** Zero-dependency inline SVG icon helper for all Tasks Desktop surfaces. */
export declare function TasksDesktopIcon({ name, size, color, style }: TasksDesktopIconProps): import("react").JSX.Element;
/** Work-item finish-line status glyph (`ok`, `bad`, `go`, `hand`, `x`, `ask`, `q`, `need`, `hollow`). */
export declare function WorkItemGlyph({ state, size, style, }: {
    readonly state: Pr5GlyphKind;
    readonly size?: number;
    readonly style?: CSSProperties;
}): import("react").JSX.Element;
/** 16x16 issue ring status glyph (`needs`, `moving`, `paused`, `waiting`, `done`). */
export declare function IssueStatusGlyph({ state, size, }: {
    readonly state: "needs" | "moving" | "paused" | "waiting" | "done";
    readonly size?: number;
}): import("react").JSX.Element;
/** Concentric emblem representing `# issues`. */
export declare function IssueEmblem({ size }: {
    readonly size?: number;
}): import("react").JSX.Element;
/** Three status marks for thread update rows: finished (check), stuck (!), stopped (slash). */
export declare function ThreadStatusGlyph({ kind }: {
    readonly kind: "done" | "stuck" | "stopped";
}): import("react").JSX.Element;
/** Self-contained circular or rounded-square avatar tile for teammates and leads. */
export declare function AvatarBadge({ name, seed, size, radius, }: {
    readonly name: string;
    readonly seed?: string;
    readonly size?: number;
    readonly radius?: number;
}): import("react").JSX.Element;
