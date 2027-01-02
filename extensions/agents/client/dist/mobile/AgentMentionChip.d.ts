import { type CastRole } from "./TeammateAvatar.js";
import { type AgentsMobileUiKit } from "./types.js";
export type MentionChipRole = CastRole | "human";
export type MentionPresence = "online" | "busy" | "waiting";
export type MentionChipSize = "inline" | "composer" | "header";
export interface MentionToneTokens {
    readonly fill: string;
    readonly userFill: string;
    readonly hoverFill: string;
    readonly border: string;
    readonly borderStrong: string;
    readonly ink: string;
}
export interface MentionPaletteEntry {
    readonly disc: string;
    readonly deep: string;
    readonly light: MentionToneTokens;
    readonly dark: MentionToneTokens;
}
/** Shared Warm Light & Evening Dark accent-tinted chip tokens (WCAG AA >= 4.5:1 ink contrast). */
export declare const MENTION_CHIP_PALETTE: Readonly<Record<MentionChipRole, MentionPaletteEntry>>;
export declare const MENTION_TAG_COLORS: Readonly<Record<"light" | "dark", Readonly<Record<MentionChipRole, string>>>>;
export declare function mentionTagColor(role: MentionChipRole, scheme: "light" | "dark"): string;
export interface MentionMeta {
    readonly id?: string;
    readonly handle: string;
    readonly name: string;
    readonly role: MentionChipRole;
    readonly presence?: MentionPresence;
    readonly detail?: string;
    readonly dmRoomId?: number | null;
}
export declare function mentionInitials(name: string): string;
export interface MentionAvatarProps {
    readonly role: MentionChipRole;
    readonly name: string;
    readonly size?: number;
    readonly presence?: MentionPresence;
    readonly cutoutColor?: string;
    readonly ui?: AgentsMobileUiKit;
}
/** 16pt (or 24pt in MentionList) cast avatar or human monogram with optional presence dot. */
export declare function MentionAvatar({ role, name, size, presence, cutoutColor, ui: uiOverride }: MentionAvatarProps): import("react").JSX.Element;
export interface AgentMentionChipProps {
    readonly name: string;
    readonly role?: MentionChipRole;
    readonly size?: MentionChipSize;
    readonly presence?: MentionPresence;
    readonly selected?: boolean;
    readonly onUserBubble?: boolean;
    readonly onPress?: () => void;
    readonly onRemove?: () => void;
    readonly testID?: string;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Unified Warm Agent Mention Chip for mobile (inline prose 22pt, composer 26pt, card header 28pt):
 * 16pt avatar (or human monogram), WCAG AA tinted pill, optional presence dot, and `×` clear button.
 */
export declare function AgentMentionChip({ name, role, size, presence, selected, onUserBubble, onPress, onRemove, testID, ui: uiOverride, }: AgentMentionChipProps): import("react").JSX.Element;
