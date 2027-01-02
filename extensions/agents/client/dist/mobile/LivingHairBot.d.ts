import { type BotHairstyleCode, type ThinkingMoveCode, type ThinkingPhase } from "../icons/index.js";
import type { CastRole } from "./TeammateAvatar.js";
import { type AgentsMobileUiKit } from "./types.js";
export interface LivingHairBotProps {
    readonly role: CastRole;
    readonly hairstyle?: BotHairstyleCode;
    readonly name: string;
    /** Character viewport size in points (46 solo, 42 pair, 38 triple). */
    readonly size?: number;
    /** Outer orb frame size in points. */
    readonly orbSize?: number;
    /** Index in the waiting cast for staggered move seeds. */
    readonly index?: number;
    /** Phase: `"thinking"` (character moves), `"typing"` (plain dots), `"done"` (happy settle). */
    readonly phase?: ThinkingPhase;
    /** Convenience alias for `phase="done"`. */
    readonly happy?: boolean;
    /** Renders a calm static character inside compact badges. */
    readonly still?: boolean;
    /** Pauses animation playback when off screen, unfocused, or covered. */
    readonly paused?: boolean;
    /** Optional explicit move override for tests and previews. */
    readonly initialMove?: ThinkingMoveCode;
    /** Optional initial move clock offset in seconds for deterministic pose seeding. */
    readonly clockOffset?: number;
    /** Optional ambient aura ring. */
    readonly showAura?: boolean;
    readonly testID?: string;
    readonly ui?: AgentsMobileUiKit;
}
export declare function hairBotPalette(role: CastRole, scheme: "light" | "dark"): {
    aura: string;
    auraSoft: string;
    ring: string;
    dot: string;
    badgeBg: string;
    badgeLine: string;
};
/**
 * Animated Hair Bot running shared `@opensecond/ext-agents/icons` motion rig over host-injected SVG primitives.
 * Zero direct `react-native-reanimated` or `react-native-svg` imports.
 */
export declare function LivingHairBot({ role, hairstyle, name, size, orbSize, index, phase, happy, still, paused, initialMove, clockOffset, showAura, testID, ui: uiOverride, }: LivingHairBotProps): import("react").JSX.Element;
