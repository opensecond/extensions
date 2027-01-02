import { SIGNATURE_HAIRSTYLES, resolveCoreBotIcon, resolveCoreBotPreset, resolveCoreBotRole, type BotCastRole, type BotDesignRole, type BotGradientStops, type BotHairstyle, type BotHairstyleCode } from "../icons/index.js";
export { SIGNATURE_HAIRSTYLES, resolveCoreBotIcon as resolveBotIcon, resolveCoreBotPreset as resolveBotPreset, resolveCoreBotRole as resolveBotRole, type BotDesignRole, type BotGradientStops, type BotHairstyle, type BotHairstyleCode, };
/**
 * The cast: five teammates drawn from the official OpenSecond character set. Each role pairs a signature colour with
 * its default hairstyle from the 25-style library, matching desktop, mobile, and web in every theme.
 */
export type TeammateRole = BotCastRole;
export interface TeammateCastMember {
    /** What the teammate is called when nobody has named it. */
    label: string;
    /** Corresponding role name used by the website and design presets. */
    designRole: BotDesignRole;
    /** The disc. */
    disc: string;
    /** The hairstyle, hands, and marks it makes (thinking dots, a question, sleep). */
    deep: string;
    /** Soft accent tint from the official palette. */
    hint: string;
    /** Signature hairstyle code for this role. */
    style: BotHairstyleCode;
    /** SVG path for this role's signature hairstyle, drawn behind the disc. */
    hairPath: string;
    /** Gradient stop triplets/pairs matching the official vector exports. */
    gradients: BotGradientStops;
}
export declare const TEAMMATE_ROLES: readonly TeammateRole[];
export declare const TEAMMATE_CAST: Readonly<Record<TeammateRole, TeammateCastMember>>;
/** The eyes and closed-eye strokes. */
export declare const TEAMMATE_FACE_INK = "#241D16";
/** The glint in each eye. */
export declare const TEAMMATE_FACE_SPARK = "#FFFFFF";
/**
 * Which character of the cast draws a teammate. The main assistant is always the Lead; a teammate matching a cast
 * role, design role, or preset uses that character; anyone else keeps the same character for the same id.
 */
export declare function castRoleFor(agent: {
    id: string;
    name?: string | null;
    principal?: string | null;
    preset?: string | null;
} | null | undefined): TeammateRole;
/** A teammate's tile tint: its colour washed into the tile ground (the wash is off by night). */
export declare function castTileBackground(role: TeammateRole): string;
export type MentionChipRole = TeammateRole | "human";
export type MentionPresence = "online" | "busy" | "waiting";
export interface MentionToneTokens {
    fill: string;
    userFill: string;
    hoverFill: string;
    border: string;
    borderStrong: string;
    ink: string;
}
export interface MentionPaletteEntry {
    disc: string;
    deep: string;
    light: MentionToneTokens;
    dark: MentionToneTokens;
}
/** Warm Light & Evening Dark accent-tinted chip tokens (WCAG AA >= 4.5:1 ink contrast on every role). */
export declare const MENTION_CHIP_PALETTE: Readonly<Record<MentionChipRole, MentionPaletteEntry>>;
export declare const MENTION_TAG_COLORS: Readonly<Record<"light" | "dark", Readonly<Record<MentionChipRole, string>>>>;
export declare function mentionTagColor(role: MentionChipRole, scheme: "light" | "dark"): string;
export declare const MENTION_AVATAR_COLORS: {
    readonly light: {
        readonly ring: "#FFFFFF";
        readonly humanBg: "#E7DFD1";
        readonly humanInk: "#1C1917";
    };
    readonly dark: {
        readonly ring: "#1A1917";
        readonly humanBg: "#34302A";
        readonly humanInk: "#F7F4EE";
    };
};
export declare function mentionPresenceColor(presence: MentionPresence, scheme: "light" | "dark"): string;
