import type { CSSProperties, ReactNode } from "react";
import type { Pr5GlyphKind } from "../work-items.js";
import { TASKS_TOKENS, avatarPaletteFor } from "./theme.js";

/** Supported inline SVG icon names for Tasks Desktop views. */
export type TasksDesktopIconName =
  | "check"
  | "check-circle"
  | "circle"
  | "circle-x"
  | "clock"
  | "plus"
  | "x"
  | "search"
  | "chevron-right"
  | "chevron-down"
  | "arrow-right"
  | "arrow-left"
  | "git-branch"
  | "message"
  | "list"
  | "list-checks"
  | "calendar"
  | "sun"
  | "target"
  | "folder"
  | "hash"
  | "users"
  | "user"
  | "more-horizontal"
  | "link"
  | "file-text"
  | "play"
  | "pause"
  | "archive"
  | "refresh"
  | "alert-triangle"
  | "shield"
  | "sparkles"
  | "terminal"
  | "layout-grid"
  | "columns"
  | "sliders"
  | "external-link"
  | "undo"
  | "trash"
  | "edit"
  | "flag"
  | "minus";

export interface TasksDesktopIconProps {
  readonly name: TasksDesktopIconName;
  readonly size?: number;
  readonly color?: string;
  readonly style?: CSSProperties;
}

function SvgBase({ size = 15, color, style, children }: { size?: number; color?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? "currentColor"}
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, display: "inline-block", ...style }}
    >
      {children}
    </svg>
  );
}

/** Zero-dependency inline SVG icon helper for all Tasks Desktop surfaces. */
export function TasksDesktopIcon({ name, size = 15, color, style }: TasksDesktopIconProps) {
  switch (name) {
    case "check":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="20 6 9 17 4 12" />
        </SvgBase>
      );
    case "check-circle":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="12" cy="12" r="9.5" />
          <polyline points="8.5 12.5 11 15 16 9.5" />
        </SvgBase>
      );
    case "circle":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="12" cy="12" r="9" />
        </SvgBase>
      );
    case "circle-x":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="12" cy="12" r="9.5" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </SvgBase>
      );
    case "clock":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="12" cy="12" r="9.5" />
          <polyline points="12 7 12 12 15.5 14" />
        </SvgBase>
      );
    case "plus":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </SvgBase>
      );
    case "x":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </SvgBase>
      );
    case "search":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="11" cy="11" r="7.5" />
          <line x1="20" y1="20" x2="16.4" y2="16.4" />
        </SvgBase>
      );
    case "chevron-right":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="9 18 15 12 9 6" />
        </SvgBase>
      );
    case "chevron-down":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="6 9 12 15 18 9" />
        </SvgBase>
      );
    case "arrow-right":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="13 6 19 12 13 18" />
        </SvgBase>
      );
    case "arrow-left":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="11 18 5 12 11 6" />
        </SvgBase>
      );
    case "git-branch":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="6" y1="3" x2="6" y2="15" />
          <circle cx="18" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <path d="M18 9a9 9 0 0 1-9 9" />
        </SvgBase>
      );
    case "message":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </SvgBase>
      );
    case "list":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" />
          <line x1="3" y1="12" x2="3.01" y2="12" />
          <line x1="3" y1="18" x2="3.01" y2="18" />
        </SvgBase>
      );
    case "list-checks":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M11 6h10" />
          <path d="M11 12h10" />
          <path d="M11 18h10" />
          <path d="M3 7l2 2 4-4" />
          <path d="M3 17l2 2 4-4" />
        </SvgBase>
      );
    case "calendar":
      return (
        <SvgBase size={size} color={color} style={style}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </SvgBase>
      );
    case "sun":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="2" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="4.93" y1="4.93" x2="7.05" y2="7.05" />
          <line x1="16.95" y1="16.95" x2="19.07" y2="19.07" />
          <line x1="2" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="22" y2="12" />
          <line x1="4.93" y1="19.07" x2="7.05" y2="16.95" />
          <line x1="16.95" y1="7.05" x2="19.07" y2="4.93" />
        </SvgBase>
      );
    case "target":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="12" cy="12" r="9.5" />
          <circle cx="12" cy="12" r="5.5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </SvgBase>
      );
    case "folder":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
        </SvgBase>
      );
    case "hash":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="4" y1="9" x2="20" y2="9" />
          <line x1="4" y1="15" x2="20" y2="15" />
          <line x1="10" y1="3" x2="8" y2="21" />
          <line x1="16" y1="3" x2="14" y2="21" />
        </SvgBase>
      );
    case "users":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </SvgBase>
      );
    case "user":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </SvgBase>
      );
    case "more-horizontal":
      return (
        <SvgBase size={size} color={color} style={style}>
          <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </SvgBase>
      );
    case "link":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </SvgBase>
      );
    case "file-text":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </SvgBase>
      );
    case "play":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polygon points="6 4 20 12 6 20 6 4" />
        </SvgBase>
      );
    case "pause":
      return (
        <SvgBase size={size} color={color} style={style}>
          <rect x="6" y="4" width="4" height="16" />
          <rect x="14" y="4" width="4" height="16" />
        </SvgBase>
      );
    case "archive":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="21 8 21 21 3 21 3 8" />
          <rect x="1" y="3" width="22" height="5" />
          <line x1="10" y1="12" x2="14" y2="12" />
        </SvgBase>
      );
    case "refresh":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </SvgBase>
      );
    case "alert-triangle":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </SvgBase>
      );
    case "shield":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </SvgBase>
      );
    case "sparkles":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M12 3l1.6 4.8L18.5 9.5l-4.9 1.7L12 16l-1.6-4.8L5.5 9.5l4.9-1.7L12 3z" />
        </SvgBase>
      );
    case "terminal":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </SvgBase>
      );
    case "layout-grid":
      return (
        <SvgBase size={size} color={color} style={style}>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
        </SvgBase>
      );
    case "columns":
      return (
        <SvgBase size={size} color={color} style={style}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="9" y1="3" x2="9" y2="21" />
          <line x1="15" y1="3" x2="15" y2="21" />
        </SvgBase>
      );
    case "sliders":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="4" y1="21" x2="4" y2="14" />
          <line x1="4" y1="10" x2="4" y2="3" />
          <line x1="12" y1="21" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12" y2="3" />
          <line x1="20" y1="21" x2="20" y2="16" />
          <line x1="20" y1="12" x2="20" y2="3" />
          <line x1="1" y1="14" x2="7" y2="14" />
          <line x1="9" y1="8" x2="15" y2="8" />
          <line x1="17" y1="16" x2="23" y2="16" />
        </SvgBase>
      );
    case "external-link":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </SvgBase>
      );
    case "undo":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="9 14 4 9 9 4" />
          <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
        </SvgBase>
      );
    case "trash":
      return (
        <SvgBase size={size} color={color} style={style}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
        </SvgBase>
      );
    case "edit":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </SvgBase>
      );
    case "flag":
      return (
        <SvgBase size={size} color={color} style={style}>
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </SvgBase>
      );
    case "minus":
      return (
        <SvgBase size={size} color={color} style={style}>
          <line x1="5" y1="12" x2="19" y2="12" />
        </SvgBase>
      );
  }
}

/** Work-item finish-line status glyph (`ok`, `bad`, `go`, `hand`, `x`, `ask`, `q`, `need`, `hollow`). */
export function WorkItemGlyph({
  state,
  size = 16,
  style,
}: {
  readonly state: Pr5GlyphKind;
  readonly size?: number;
  readonly style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      data-glyph={state}
      aria-hidden="true"
      style={{ flexShrink: 0, display: "inline-block", ...style }}
    >
      {state === "ok" ? (
        <>
          <circle cx="8" cy="8" r="7.5" fill={TASKS_TOKENS.success} />
          <path d="M4.8 8.3l2.2 2.2 4.3-4.7" stroke={TASKS_TOKENS.bg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : state === "bad" ? (
        <>
          <circle cx="8" cy="8" r="7.5" fill={TASKS_TOKENS.danger} />
          <path d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2" stroke={TASKS_TOKENS.bg} strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : state === "go" ? (
        <>
          <circle cx="8" cy="8" r="6.7" stroke={TASKS_TOKENS.success} strokeWidth="1.6" opacity="0.45" />
          <circle cx="8" cy="8" r="3.4" fill={TASKS_TOKENS.success} />
        </>
      ) : state === "hand" ? (
        <>
          <circle cx="8" cy="8" r="7.5" fill={TASKS_TOKENS.textFaint} />
          <path d="M4.8 8.3l2.2 2.2 4.3-4.7" stroke={TASKS_TOKENS.bg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : state === "x" ? (
        <>
          <circle cx="8" cy="8" r="6.7" stroke={TASKS_TOKENS.textFaint} strokeWidth="1.6" />
          <path d="M3.5 12.5l9-9" stroke={TASKS_TOKENS.textFaint} strokeWidth="1.6" />
        </>
      ) : state === "ask" ? (
        <>
          <circle cx="8" cy="8" r="6.7" stroke={TASKS_TOKENS.text} strokeWidth="1.6" />
          <circle cx="8" cy="8" r="1.8" fill={TASKS_TOKENS.text} />
        </>
      ) : state === "q" ? (
        <>
          <circle cx="8" cy="8" r="6.7" stroke={TASKS_TOKENS.textFaint} strokeWidth="1.6" />
          <path
            d="M6.2 6.4a1.8 1.8 0 1 1 2.7 1.6c-.6.35-.9.6-.9 1.2M8 11.3v.01"
            stroke={TASKS_TOKENS.textFaint}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      ) : state === "need" ? (
        <circle cx="8" cy="8" r="5" fill={TASKS_TOKENS.ringNeeds} />
      ) : (
        <circle cx="8" cy="8" r="6.7" stroke={TASKS_TOKENS.borderHeavy} strokeWidth="1.6" strokeDasharray="2.6 2.6" />
      )}
    </svg>
  );
}

/** 16x16 issue ring status glyph (`needs`, `moving`, `paused`, `waiting`, `done`). */
export function IssueStatusGlyph({
  state,
  size = 16,
}: {
  readonly state: "needs" | "moving" | "paused" | "waiting" | "done";
  readonly size?: number;
}) {
  if (state === "done") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0, color: TASKS_TOKENS.textFaint }}
      >
        <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5.2 8.2l2 2 3.8-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  const color = state === "needs" ? TASKS_TOKENS.ringNeeds : state === "moving" ? TASKS_TOKENS.success : TASKS_TOKENS.textFaint;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke={color}
      data-state={state}
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {state === "needs" ? (
        <>
          <circle cx="8" cy="8" r="6.6" fill={color} stroke="none" />
          <path d="M8 4.7v3.9M8 11.2v.1" stroke={TASKS_TOKENS.bg} strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : state === "moving" ? (
        <>
          <circle cx="8" cy="8" r="5.8" strokeWidth="1.6" />
          <path d="M8 4.6a3.4 3.4 0 0 1 0 6.8z" fill={color} stroke="none" />
        </>
      ) : state === "paused" ? (
        <>
          <circle cx="8" cy="8" r="6" strokeWidth="1.4" strokeDasharray="2.2 2.5" />
          <path d="M6.6 5.7v4.6M9.4 5.7v4.6" strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <circle cx="8" cy="8" r="6" strokeWidth="1.4" strokeDasharray="2.2 2.5" />
      )}
    </svg>
  );
}

/** Concentric emblem representing `# issues`. */
export function IssueEmblem({ size = 20 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={TASKS_TOKENS.info}
      strokeLinecap="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <circle cx="12" cy="12" r="9" strokeWidth="2" strokeDasharray="14.6 4.25" />
      <circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Three status marks for thread update rows: finished (check), stuck (!), stopped (slash). */
export function ThreadStatusGlyph({ kind }: { readonly kind: "done" | "stuck" | "stopped" }) {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      {kind === "done" ? (
        <>
          <circle cx={8} cy={8} r={7.5} fill={TASKS_TOKENS.success} />
          <path d="M4.8 8.3L7 10.5L11.3 5.8" stroke={TASKS_TOKENS.bg} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : kind === "stuck" ? (
        <>
          <circle cx={8} cy={8} r={7.5} fill={TASKS_TOKENS.danger} />
          <path d="M8 4.3V8.7" stroke={TASKS_TOKENS.bg} strokeWidth={1.9} strokeLinecap="round" />
          <circle cx={8} cy={11.5} r={1} fill={TASKS_TOKENS.bg} />
        </>
      ) : (
        <>
          <circle cx={8} cy={8} r={6.7} stroke={TASKS_TOKENS.textFaint} strokeWidth={1.6} />
          <path d="M3.5 12.5L12.5 3.5" stroke={TASKS_TOKENS.textFaint} strokeWidth={1.6} />
        </>
      )}
    </svg>
  );
}

/** Self-contained circular or rounded-square avatar tile for teammates and leads. */
export function AvatarBadge({
  name,
  seed,
  size = 24,
  radius,
}: {
  readonly name: string;
  readonly seed?: string;
  readonly size?: number;
  readonly radius?: number;
}) {
  const palette = avatarPaletteFor(seed || name);
  const initial = (name.trim().charAt(0) || "?").toUpperCase();
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size / 2),
        backgroundColor: palette.bg,
        color: palette.fg,
        fontSize: Math.max(10, Math.round(size * 0.44)),
        fontWeight: 700,
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {initial}
    </span>
  );
}
