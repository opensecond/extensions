import type { MouseEvent } from "react";
import { MENTION_CHIP_PALETTE, MENTION_TAG_COLORS, mentionTagColor, type MentionChipRole, type MentionPaletteEntry, type MentionPresence, type MentionToneTokens } from "./cast.js";
import { type AgentsDesktopUiKit } from "./types.js";
export { MENTION_CHIP_PALETTE, MENTION_TAG_COLORS, mentionTagColor, type MentionChipRole, type MentionPaletteEntry, type MentionPresence, type MentionToneTokens, };
export type MentionChipSize = "inline" | "composer" | "header";
/** Two-letter uppercase initials for human mention monograms (`Alex Chen` -> `AC`, `Alex` -> `AL`). */
export declare function initialsOf(name: string): string;
export interface MentionAvatarProps {
    role: MentionChipRole;
    name: string;
    size?: number;
    presence?: MentionPresence;
    cutoutColor?: string;
    scheme?: "light" | "dark";
}
/** 16px (or 20px in typeahead) Eclipse-Cut cast avatar or warm-stone human monogram with optional presence dot. */
export declare function MentionAvatar({ role, name, size, presence, cutoutColor, scheme: schemeProp }: MentionAvatarProps): import("react").JSX.Element;
export interface AgentMentionChipProps {
    name: string;
    role?: MentionChipRole;
    size?: MentionChipSize;
    presence?: MentionPresence;
    selected?: boolean;
    onUserBubble?: boolean;
    tooltip?: string;
    scheme?: "light" | "dark";
    ui?: Partial<AgentsDesktopUiKit>;
    onClick?: (e: MouseEvent<HTMLSpanElement | HTMLButtonElement>) => void;
    onRemove?: () => void;
    "aria-expanded"?: boolean;
    "aria-controls"?: string;
    "data-testid"?: string;
    className?: string;
}
/**
 * Unified Warm Agent Mention Chip: 16px Eclipse-Cut cast avatar (or human monogram),
 * WCAG AA accent-tinted pill, optional presence dot, composing `×` remove & armed-selection state.
 */
export declare function AgentMentionChip({ name, role, size, presence, selected, onUserBubble, tooltip, scheme: schemeProp, ui: uiOverride, onClick, onRemove, "aria-expanded": ariaExpanded, "aria-controls": ariaControls, "data-testid": testId, className, }: AgentMentionChipProps): import("react").JSX.Element;
