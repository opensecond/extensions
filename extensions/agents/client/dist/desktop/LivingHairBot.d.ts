import { type BotHairstyleCode, type ThinkingMoveCode, type ThinkingPhase } from "../icons/index.js";
import type { TeammateRole } from "./cast.js";
export interface LivingHairBotProps {
    role: TeammateRole;
    hairstyle?: BotHairstyleCode;
    name: string;
    size?: number;
    orbSize?: number;
    index?: number;
    /** W12.6 phase: `"thinking"` (character moves), `"typing"` (J swap plain dots), `"done"` (happy settle). */
    phase?: ThinkingPhase;
    /** Convenience alias for `phase="done"`. */
    happy?: boolean;
    /** Renders a calm static character (used inside `ThinkingSheet` header badges). */
    still?: boolean;
    /** Pauses `requestAnimationFrame` playback when off-screen or hidden. */
    paused?: boolean;
    /** Explicit reduced-motion override; defaults to host preference. */
    reducedMotion?: boolean;
    /** Optional explicit move override for tests and previews. */
    initialMove?: ThinkingMoveCode;
    /** Optional ambient aura ring (off by default in W12.6 waiting row). */
    showAura?: boolean;
    className?: string;
    "data-testid"?: string;
}
export declare function hairBotAccent(role: TeammateRole): {
    aura: string;
    auraSoft: string;
    ring: string;
    dot: string;
    badgeBg: string;
    badgeLine: string;
};
/**
 * Animated official Hair Bot running W12.6 character moves and the J-swap typing dots transition
 * via direct SVG DOM updates (zero React re-renders per frame).
 */
export declare function LivingHairBot({ role, hairstyle, name, size, orbSize, index, phase, happy, still, paused, reducedMotion: reducedMotionProp, initialMove, showAura, className, "data-testid": testId, }: LivingHairBotProps): import("react").JSX.Element;
