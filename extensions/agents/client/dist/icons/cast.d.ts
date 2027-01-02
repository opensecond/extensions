import type { BotHairstyleCode } from "./styles.js";
/** The five cast roles used across OpenSecond apps. */
export type BotCastRole = "lead" | "coder" | "scout" | "everyday" | "guard";
/** The five character names used by the website and design presets. */
export type BotDesignRole = "sun" | "calendar" | "travel" | "inbox" | "bills";
export type BotCastPresetName = "favourites" | "tufts" | "haircuts" | "airy" | "nature" | "playful";
export declare const BOT_CAST_ROLES: readonly BotCastRole[];
/** Native square frame enclosing the r=35 disc, all 25 hairstyles, and optional hands. */
export declare const BOT_VIEW_BOX = "-52 -61 104 104";
/** Radius of the circular character body. */
export declare const BOT_BODY_RADIUS = 35;
/** Circular body path matching the official vector exports. */
export declare const BOT_BODY_PATH = "M0 -35 A35 35 0 1 1 0 35 A35 35 0 1 1 0 -35Z";
/** Warm ink used for eyes and closed-eye strokes. */
export declare const BOT_FACE_INK = "#241D16";
/** Highlight glint in each open eye. */
export declare const BOT_FACE_SPARK = "#FFFFFF";
/** Default body radial gradient geometry in objectBoundingBox percentages (equivalent to cx=-16, cy=-20, r=57 on r=35). */
export declare const BOT_BODY_GRADIENT_GEOMETRY: {
    readonly cx: "27%";
    readonly cy: "21%";
    readonly r: "81%";
};
export interface BotGradientStops {
    readonly body: readonly [string, string, string];
    readonly hair: readonly [string, string];
    readonly hands: readonly [string, string];
}
export interface BotCastMember {
    readonly role: BotCastRole;
    readonly designRole: BotDesignRole;
    /** Default display label when an agent has no custom name. */
    readonly label: string;
    /** Primary body disc colour. */
    readonly disc: string;
    /** Hairstyle, hands, and status accent colour. */
    readonly deep: string;
    /** Soft accent tint from the official palette. */
    readonly hint: string;
    /** Signature hairstyle code from the featured mix. */
    readonly defaultStyle: BotHairstyleCode;
    readonly gradients: BotGradientStops;
}
/** Linear RGB interpolation between two 6-digit hex colours. */
export declare function mixHex(a: string, b: string, t: number): string;
/** Computes the official body, hair, and hand gradient stops for a disc/deep pair. */
export declare function botGradients(disc: string, deep: string): BotGradientStops;
export declare const BOT_CAST: Readonly<Record<BotCastRole, BotCastMember>>;
/** The six official cast presets mapping each cast role to a hairstyle code. */
export declare const BOT_CAST_PRESETS: Readonly<Record<BotCastPresetName, Readonly<Record<BotCastRole, BotHairstyleCode>>>>;
