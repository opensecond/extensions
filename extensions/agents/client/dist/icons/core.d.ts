import { BOT_BODY_GRADIENT_GEOMETRY, BOT_BODY_PATH, BOT_BODY_RADIUS, BOT_CAST, BOT_CAST_ROLES, BOT_FACE_INK, BOT_FACE_SPARK, BOT_VIEW_BOX, botGradients, mixHex, type BotCastMember, type BotCastRole, type BotDesignRole, type BotGradientStops } from "./cast.js";
import type { BotHairstyle, BotHairstyleCode, BotHairstyleRow } from "./styles.js";
export { BOT_BODY_GRADIENT_GEOMETRY, BOT_BODY_PATH, BOT_BODY_RADIUS, BOT_CAST, BOT_CAST_ROLES, BOT_FACE_INK, BOT_FACE_SPARK, BOT_VIEW_BOX, botGradients, mixHex, type BotCastMember, type BotCastRole, type BotDesignRole, type BotGradientStops, type BotHairstyle, type BotHairstyleCode, type BotHairstyleRow, };
export interface CoreBotPresetResolution {
    readonly role: BotCastRole;
    readonly style: BotHairstyleCode;
}
export interface CoreBotIconInput {
    readonly id?: string | number | null;
    readonly name?: string | null;
    readonly principal?: string | null;
    readonly lead?: boolean;
    readonly role?: BotCastRole | null;
    readonly preset?: string | null;
    readonly hairstyle?: BotHairstyle | BotHairstyleCode | null;
}
export interface ResolvedCoreBotIcon {
    readonly role: BotCastRole;
    readonly style: BotHairstyleCode;
    readonly member: BotCastMember;
    readonly hairstyle: BotHairstyle;
}
export declare const SIGNATURE_HAIRSTYLE_BY_CODE: Readonly<Partial<Record<BotHairstyleCode, BotHairstyle>>>;
/** The five signature hairstyles for the cast roles (`A1`, `A2`, `C5`, `B3`, `D4`). */
export declare const SIGNATURE_HAIRSTYLES: Readonly<Record<BotCastRole, BotHairstyle>>;
/** Lean preset resolver backed by the five signature roles and legacy/starter preset IDs. */
export declare function resolveCoreBotPreset(preset?: string | null): CoreBotPresetResolution | null;
/** Deterministic cast role selection without pulling in the full 25-style catalog. */
export declare function resolveCoreBotRole(agent: {
    readonly id?: string | number | null;
    readonly name?: string | null;
    readonly principal?: string | null;
    readonly lead?: boolean;
    readonly preset?: string | null;
} | null | undefined): BotCastRole;
/**
 * Resolves a cast icon using only the five signature styles unless a full `BotHairstyle` object is provided directly.
 * Keeps entry bundles lean when the full 25-style picker is loaded lazily.
 */
export declare function resolveCoreBotIcon(input?: CoreBotIconInput | null): ResolvedCoreBotIcon;
