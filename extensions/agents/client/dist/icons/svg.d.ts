import { type BotCastRole } from "./cast.js";
import { type BotHairstyleCode } from "./styles.js";
export interface BotIconSvgOptions {
    readonly role?: BotCastRole;
    readonly style?: BotHairstyleCode;
    readonly hands?: boolean;
    readonly state?: "idle" | "happy" | "sleep";
    readonly size?: number;
    readonly idPrefix?: string;
}
/** Renders a clean, self-contained SVG string matching the official Hair asset exports. */
export declare function renderBotIconSvg(options?: BotIconSvgOptions): string;
