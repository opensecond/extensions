import { type BotHairstyle, type BotHairstyleCode } from "../icons/index.js";
import { type TeammateRole } from "./cast.js";
/** What a teammate is doing, shown on its face: looking about, at work, waiting on you, pleased, or asleep. */
export type TeammateState = "idle" | "working" | "waiting" | "happy" | "resting";
export declare const TEAMMATE_STATES: readonly TeammateState[];
/** The words that say what the face shows: a face is decoration, so its state is always in its name too. */
export declare const TEAMMATE_STATE_WORDS: Readonly<Record<TeammateState, string>>;
/** The drawing's frame: the head sits in a 128 by 110 box with room above it for dots, a question or sleep. */
export declare const TEAMMATE_VIEW_BOX = "-64 -72 128 110";
export interface TeammateAvatarProps {
    /** Which of the five it is: Lead (gold), Coder (sky), Scout (violet), Everyday (coral) or Guard (emerald). */
    role?: TeammateRole;
    /** Optional hairstyle definition or signature code override; defaults to the role's signature style. */
    hairstyle?: BotHairstyle | BotHairstyleCode;
    /** Optional preset ID (legacy or design role name, starter preset, or combined token). */
    preset?: string | null;
    /** Shows the two round hands resting at the bottom edge of the disc. */
    hands?: boolean;
    state?: TeammateState;
    /** Width in px; the height follows the 128:110 drawing. */
    size?: number;
    /** The teammate's own name, for its label (the role's name when left out). */
    name?: string;
    /** Holds every face still. The system's reduced-motion setting and the app's own override already do. */
    reducedMotion?: boolean;
    /** Hides it from assistive tech when its name and state are already written next to it. */
    decorative?: boolean;
    className?: string;
    "data-testid"?: string;
}
/** Compact square bot mark for small circular emblems (18px–28px) using the native `-52 -61 104 104` frame. */
export declare function BotIconMark({ role, hairstyle, preset, hands, size, className, }: {
    role?: TeammateRole;
    hairstyle?: BotHairstyle | BotHairstyleCode;
    preset?: string | null;
    hands?: boolean;
    size?: number;
    className?: string;
}): import("react").JSX.Element;
/**
 * A teammate from the official OpenSecond cast: a shaded circular character with its hairstyle from the 25-style
 * library and a face that shows its live state. Plain SVG with no dependencies; it breathes, blinks and looks about,
 * and every movement stops under reduced motion.
 */
export declare function TeammateAvatar({ role, hairstyle, preset, hands, state, size, name, reducedMotion, decorative, className, "data-testid": testId, }: TeammateAvatarProps): import("react").JSX.Element;
export interface CastTileProps {
    role: TeammateRole;
    hairstyle?: BotHairstyle | BotHairstyleCode;
    hands?: boolean;
    state?: TeammateState;
    size?: number;
    radius?: number;
    name?: string;
    decorative?: boolean;
    className?: string;
    "data-testid"?: string;
}
/** One teammate in a rounded tile tinted with its colour. */
export declare function CastTile({ role, hairstyle, hands, state, size, radius, name, decorative, className, "data-testid": testId, }: CastTileProps): import("react").JSX.Element;
/** A channel's tile: two or three of its teammates' faces together on the quiet tile ground. */
export declare function CastGroupTile({ roles, size, radius, className, }: {
    roles: readonly TeammateRole[];
    size?: number;
    radius?: number;
    className?: string;
}): import("react").JSX.Element;
