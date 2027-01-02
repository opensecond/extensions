import { type BotCastMember, type BotCastRole } from "./cast.js";
import { type BotHairstyle, type BotHairstyleCode } from "./styles.js";
export interface BotPresetResolution {
    readonly role: BotCastRole;
    readonly style: BotHairstyleCode;
}
export interface BotIconInput {
    readonly id?: string | number | null;
    readonly name?: string | null;
    readonly principal?: string | null;
    readonly lead?: boolean;
    readonly role?: BotCastRole | null;
    readonly preset?: string | null;
    readonly hairstyle?: string | null;
}
export interface ResolvedBotIcon {
    readonly role: BotCastRole;
    readonly style: BotHairstyleCode;
    readonly member: BotCastMember;
    readonly hairstyle: BotHairstyle;
}
/** Resolves a hairstyle code from a code (`"A1"`), slug (`"space-buns"`), or display name (`"Space buns"`). */
export declare function resolveHairstyleCode(input?: string | null): BotHairstyleCode | null;
/**
 * Resolves a preset identifier (cast role, design role, starter preset slug, legacy bot preset ID,
 * or combined tokens like `"B3-inbox"` / `"coder:B2"`) into a canonical role and hairstyle code.
 */
export declare function resolveBotPreset(preset?: string | null): BotPresetResolution | null;
/**
 * Deterministic cast role selection shared by Desktop and Mobile:
 * the primary assistant is always `lead`; explicit presets and role keywords map directly;
 * unknown agents hash stably to one of the four supporting roles (never `lead`).
 */
export declare function resolveBotRole(agent: {
    readonly id?: string | number | null;
    readonly name?: string | null;
    readonly principal?: string | null;
    readonly lead?: boolean;
    readonly preset?: string | null;
} | null | undefined): BotCastRole;
/** Resolves the full official bot character specification (role, member palette, and hairstyle). */
export declare function resolveBotIcon(input?: BotIconInput | null): ResolvedBotIcon;
