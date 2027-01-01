import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
/** Desktop CSS variable references backed by semantic design tokens. */
export const TASKS_TOKENS = {
    bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
    bgSecondary: `var(--eh-bg-secondary, ${LIGHT_COLORS.bgSecondary})`,
    surface: `var(--eh-surface, ${LIGHT_COLORS.surfaceL1})`,
    surfaceRaised: `var(--eh-surface-raised, ${LIGHT_COLORS.surfaceL2})`,
    surfacePopover: `var(--eh-surface-popover, ${LIGHT_COLORS.surfaceL2})`,
    cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL1})`,
    selected: `var(--eh-selected-bg, ${LIGHT_COLORS.selectedBg})`,
    hover: `var(--eh-hover, ${LIGHT_COLORS.surfaceL3})`,
    pressed: `var(--eh-pressed, ${LIGHT_COLORS.surfaceL3})`,
    controlFill: `var(--eh-control-fill, ${LIGHT_COLORS.surfaceL3})`,
    borderLight: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
    border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
    borderHeavy: `var(--eh-border-heavy, ${LIGHT_COLORS.borderHeavy})`,
    text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
    textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
    textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
    cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
    ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
    sun: `var(--eh-sun, ${LIGHT_COLORS.sun})`,
    sunInk: `var(--eh-sun-ink, #1f1606)`,
    sunSoft: `var(--eh-sun-soft, ${LIGHT_COLORS.statusWarningBg})`,
    sunText: `var(--eh-sun-text, ${LIGHT_COLORS.statusWarningText})`,
    ringNeeds: `var(--eh-ring-needs, ${LIGHT_COLORS.sun})`,
    info: `var(--eh-info, #2563eb)`,
    infoSoft: `var(--eh-info-soft, rgba(37, 99, 235, 0.1))`,
    success: `var(--eh-success, ${LIGHT_COLORS.statusSuccess})`,
    successSoft: `var(--eh-success-soft, ${LIGHT_COLORS.statusSuccessBg})`,
    successText: `var(--eh-success-text, ${LIGHT_COLORS.statusSuccessText})`,
    warn: `var(--eh-warn, ${LIGHT_COLORS.statusWarning})`,
    warnSoft: `var(--eh-warn-soft, ${LIGHT_COLORS.statusWarningBg})`,
    warnText: `var(--eh-warn-text, ${LIGHT_COLORS.statusWarningText})`,
    danger: `var(--eh-danger, ${LIGHT_COLORS.statusError})`,
    dangerSoft: `var(--eh-danger-soft, ${LIGHT_COLORS.statusErrorBg})`,
    dangerText: `var(--eh-danger-text, ${LIGHT_COLORS.statusErrorText})`,
    scrim: `var(--eh-scrim, ${LIGHT_COLORS.bgScrim})`,
    shadowSm: `var(--eh-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06))`,
    shadowMd: `var(--eh-shadow-md, 0 8px 24px -8px rgba(0, 0, 0, 0.16))`,
    shadowLg: `var(--eh-shadow-lg, 0 20px 50px -16px rgba(0, 0, 0, 0.3))`,
    transitionFast: `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.standard}`,
    radii: RADII,
    spacing: SPACING,
    typography: TYPOGRAPHY,
};
const GOAL_FALLBACK_COLORS = ["#d97706", "#2563eb", "#059669", "#7c3aed", "#dc2626", "#0891b2", "#4f46e5"];
/** Resolves a semantic goal accent color CSS variable by rank (1-indexed). */
export function goalColorVar(rank) {
    const idx = ((Math.max(1, Math.floor(rank)) - 1) % 7) + 1;
    const fallback = GOAL_FALLBACK_COLORS[idx - 1] ?? GOAL_FALLBACK_COLORS[0];
    return `var(--eh-goal-${idx}, ${fallback})`;
}
const AVATAR_PALETTE = [
    { bg: "#fef3c7", fg: "#92400e" },
    { bg: "#dbeafe", fg: "#1e40af" },
    { bg: "#d1fae5", fg: "#065f46" },
    { bg: "#ede9fe", fg: "#5b21b6" },
    { bg: "#fce7f3", fg: "#9d174d" },
    { bg: "#e0f2fe", fg: "#075985" },
];
/** Deterministic warm tint for a teammate id or display name. */
export function avatarPaletteFor(seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
        hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? AVATAR_PALETTE[0];
}
/** Shared base container styles for full-bleed Tasks desktop pages. */
export const DESKTOP_PAGE_STYLE = {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 0%",
    minHeight: 0,
    minWidth: 0,
    width: "100%",
    height: "100%",
    backgroundColor: TASKS_TOKENS.bg,
    color: TASKS_TOKENS.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: `${TYPOGRAPHY.body.lineHeight}px`,
};
/** Shared input field style matching host theme tokens. */
export const DESKTOP_INPUT_STYLE = {
    width: "100%",
    height: 34,
    padding: "0 10px",
    borderRadius: RADII.md,
    border: `1px solid ${TASKS_TOKENS.border}`,
    backgroundColor: TASKS_TOKENS.bg,
    color: TASKS_TOKENS.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    boxSizing: "border-box",
    outline: "none",
};
/** Shared multiline textarea style. */
export const DESKTOP_TEXTAREA_STYLE = {
    width: "100%",
    padding: "8px 10px",
    borderRadius: RADII.md,
    border: `1px solid ${TASKS_TOKENS.border}`,
    backgroundColor: TASKS_TOKENS.bg,
    color: TASKS_TOKENS.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: `${TYPOGRAPHY.body.lineHeight}px`,
    boxSizing: "border-box",
    resize: "vertical",
    outline: "none",
    fontFamily: "inherit",
};
/** Shared native select style. */
export const DESKTOP_SELECT_STYLE = {
    height: 32,
    padding: "0 10px",
    borderRadius: RADII.md,
    border: `1px solid ${TASKS_TOKENS.border}`,
    backgroundColor: TASKS_TOKENS.cardBg,
    color: TASKS_TOKENS.text,
    fontSize: TYPOGRAPHY.caption.fontSize,
    boxSizing: "border-box",
};
/** Returns today's local YYYY-MM-DD day string. */
export function todayIsoDay(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}
/** Shifts a YYYY-MM-DD day string by whole days. */
export function addDaysIso(day, days) {
    const ts = Date.parse(`${day}T12:00:00Z`);
    if (!Number.isFinite(ts))
        return day;
    return new Date(ts + days * 86_400_000).toISOString().slice(0, 10);
}
/** Returns the Monday following `day` (or 7 days later when `day` is already Monday). */
export function nextMondayIso(day) {
    const ts = Date.parse(`${day}T12:00:00Z`);
    if (!Number.isFinite(ts))
        return day;
    const weekday = new Date(ts).getUTCDay();
    return addDaysIso(day, (8 - weekday) % 7 || 7);
}
/** Formats a YYYY-MM-DD or ISO timestamp as a concise calendar date (e.g. "May 14"). */
export function formatShortDay(iso) {
    if (!iso)
        return "";
    const day = iso.length >= 10 ? iso.slice(0, 10) : iso;
    const ts = Date.parse(`${day}T12:00:00Z`);
    if (!Number.isFinite(ts))
        return iso;
    return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
/** Formats a timestamp relative to `now` (e.g. "2h ago", "3d ago"). */
export function formatRelativeTime(iso, nowMs = Date.now()) {
    if (!iso)
        return "";
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts))
        return "";
    const diffSec = Math.round((nowMs - ts) / 1000);
    if (diffSec < 60)
        return "just now";
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60)
        return `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24)
        return `${diffHr}h ago`;
    const diffDays = Math.round(diffHr / 24);
    if (diffDays < 30)
        return `${diffDays}d ago`;
    return formatShortDay(iso);
}
/** Deadline pill label relative to `today` ("Today", "Tomorrow", "3d late", "Fri", "May 14"). */
export function deadlineLabel(day, today) {
    const a = Date.parse(`${day.slice(0, 10)}T12:00:00Z`);
    const b = Date.parse(`${today.slice(0, 10)}T12:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b))
        return day;
    const delta = Math.round((a - b) / 86_400_000);
    if (delta === 0)
        return "Today";
    if (delta === 1)
        return "Tomorrow";
    if (delta === -1)
        return "Yesterday";
    if (delta < -1)
        return `${-delta}d late`;
    const date = new Date(a);
    if (delta < 7)
        return date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
/** Heading label for an upcoming day group ("Tomorrow", weekday, or short date). */
export function upcomingDayLabel(day, today) {
    const a = Date.parse(`${day.slice(0, 10)}T12:00:00Z`);
    const b = Date.parse(`${today.slice(0, 10)}T12:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b))
        return day;
    const delta = Math.round((a - b) / 86_400_000);
    const date = new Date(a);
    if (delta === 1)
        return "Tomorrow";
    if (delta > 1 && delta < 7)
        return date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
/** Derives a clean default thread/task title from a chat message body. */
export function deriveBranchTaskTitle(text) {
    const firstLine = (text ?? "")
        .split(/\r?\n/)
        .map((line) => line.replace(/^[#>*\-\s]+/, "").trim())
        .find(Boolean);
    if (!firstLine)
        return "Follow-up thread";
    return firstLine.length > 72 ? `${firstLine.slice(0, 71).trimEnd()}…` : firstLine;
}
