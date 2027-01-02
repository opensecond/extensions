import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { MENTION_AVATAR_COLORS, MENTION_CHIP_PALETTE, MENTION_TAG_COLORS, mentionPresenceColor, mentionTagColor, } from "./cast.js";
import { BotIconMark } from "./TeammateAvatar.js";
import { cn, useAgentsDesktopHost, useAgentsDesktopUiKit } from "./types.js";
export { MENTION_CHIP_PALETTE, MENTION_TAG_COLORS, mentionTagColor, };
const PRESENCE_LABEL = {
    online: "online",
    busy: "busy",
    waiting: "waiting for you",
};
/** Two-letter uppercase initials for human mention monograms (`Alex Chen` -> `AC`, `Alex` -> `AL`). */
export function initialsOf(name) {
    const clean = name.trim().replace(/^@/, "");
    const parts = clean.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
    }
    const letters = Array.from(clean);
    if (letters.length >= 2)
        return `${letters[0]}${letters[1]}`.toUpperCase();
    return (letters[0] ?? "?").toUpperCase();
}
/** 16px (or 20px in typeahead) Eclipse-Cut cast avatar or warm-stone human monogram with optional presence dot. */
export function MentionAvatar({ role, name, size = 16, presence, cutoutColor, scheme: schemeProp }) {
    const host = useAgentsDesktopHost();
    const scheme = schemeProp ?? host.scheme ?? "light";
    const palette = MENTION_CHIP_PALETTE[role];
    const avatarColors = MENTION_AVATAR_COLORS[scheme];
    const ring = cutoutColor ?? avatarColors.ring;
    return (_jsxs("span", { "aria-hidden": "true", "data-slot": "mention-avatar", "data-role": role, style: { width: size, height: size }, className: "relative inline-flex shrink-0 items-center justify-center rounded-full", children: [role === "human" ? (_jsx("span", { style: {
                    width: size,
                    height: size,
                    backgroundColor: avatarColors.humanBg,
                    color: avatarColors.humanInk,
                    fontSize: Math.max(7, Math.round(size * 0.44)),
                }, className: "inline-flex items-center justify-center rounded-full font-semibold leading-none tracking-[-0.02em]", children: initialsOf(name) })) : (_jsx("span", { style: {
                    width: size,
                    height: size,
                    backgroundColor: scheme === "dark" ? palette.dark.fill : palette.light.fill,
                }, className: "inline-flex items-center justify-center overflow-hidden rounded-full", children: _jsx(BotIconMark, { role: role, size: Math.max(12, Math.round(size * 0.94)) }) })), presence && (_jsx("span", { "data-slot": "mention-presence", "data-presence": presence, style: {
                    backgroundColor: mentionPresenceColor(presence, scheme),
                    boxShadow: `0 0 0 1.5px ${ring}`,
                }, className: cn("absolute -right-[1px] -bottom-[1px] h-[6px] w-[6px] rounded-full", presence === "busy" && "eh-mention-presence-busy") }))] }));
}
const SIZE_CLASSES = {
    inline: "h-[22px] pl-[3px] pr-[7px] gap-[4px] text-[0.94em] font-semibold leading-none tracking-[-0.01em] align-middle",
    composer: "h-[26px] pl-[4px] pr-[6px] gap-[5px] text-list font-medium leading-none tracking-[-0.01em]",
    header: "h-[28px] pl-[5px] pr-[9px] gap-[6px] text-list font-semibold leading-none tracking-[-0.01em]",
};
/**
 * Unified Warm Agent Mention Chip: 16px Eclipse-Cut cast avatar (or human monogram),
 * WCAG AA accent-tinted pill, optional presence dot, composing `×` remove & armed-selection state.
 */
export function AgentMentionChip({ name, role = "lead", size = "inline", presence, selected = false, onUserBubble = false, tooltip, scheme: schemeProp, ui: uiOverride, onClick, onRemove, "aria-expanded": ariaExpanded, "aria-controls": ariaControls, "data-testid": testId = "mention-chip", className, }) {
    const host = useAgentsDesktopHost();
    const { Tooltip } = useAgentsDesktopUiKit(uiOverride);
    const scheme = schemeProp ?? host.scheme ?? "light";
    const displayName = name.trim().replace(/^@/, "");
    const entry = MENTION_CHIP_PALETTE[role];
    const tone = scheme === "dark" ? entry.dark : entry.light;
    const bg = onUserBubble ? tone.userFill : tone.fill;
    const border = selected || size === "composer" ? tone.borderStrong : tone.border;
    const style = {
        "--chip-bg": bg,
        "--chip-bg-hover": tone.hoverFill,
        "--chip-border": border,
        "--chip-border-hover": tone.borderStrong,
        "--chip-ink": tone.ink,
    };
    const label = presence
        ? onClick
            ? `Open ${displayName} profile, ${PRESENCE_LABEL[presence]}`
            : `${displayName}, ${PRESENCE_LABEL[presence]}`
        : onClick
            ? `Open ${displayName} profile`
            : `@${displayName}`;
    const interactive = Boolean(onClick);
    const chipBody = (_jsxs(_Fragment, { children: [_jsx(MentionAvatar, { role: role, name: displayName, size: 16, presence: presence, scheme: scheme }), _jsxs("span", { className: "whitespace-nowrap", children: ["@", displayName] }), onRemove && (_jsx("button", { type: "button", "aria-label": `Remove @${displayName}`, "data-testid": "composer-mention-chip-remove", onClick: (e) => {
                    e.stopPropagation();
                    onRemove();
                }, className: "ml-0.5 inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center rounded-full opacity-65 transition-opacity duration-[90ms] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-current", children: _jsx("svg", { viewBox: "0 0 12 12", className: "h-[9px] w-[9px]", fill: "none", "aria-hidden": "true", children: _jsx("path", { d: "M3 3l6 6M9 3l-6 6", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round" }) }) }))] }));
    const sharedClass = cn("eh-mention-chip inline-flex shrink-0 select-none items-center rounded-full border whitespace-nowrap", SIZE_CLASSES[size], size === "composer" && "eh-mention-chip-enter", selected && "ring-1 ring-[var(--chip-border-hover)]", interactive && "cursor-pointer", className);
    const node = interactive ? (_jsx("button", { type: "button", "data-testid": testId, "data-role": role, "data-size": size, "data-presence": presence, "data-selected": selected ? "true" : undefined, "aria-label": label, "aria-expanded": ariaExpanded, "aria-controls": ariaControls, style: style, onClick: onClick, className: sharedClass, children: chipBody })) : (_jsx("span", { "data-testid": testId, "data-role": role, "data-size": size, "data-presence": presence, "data-selected": selected ? "true" : undefined, "aria-label": presence ? label : undefined, style: style, className: sharedClass, children: chipBody }));
    if (tooltip) {
        return (_jsx(Tooltip, { content: tooltip, delayMs: 350, children: node }));
    }
    return node;
}
