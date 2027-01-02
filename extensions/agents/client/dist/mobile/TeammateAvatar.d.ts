import { type BotCastRole, type BotHairstyle, type BotHairstyleCode } from "../icons/index.js";
import { type AgentsMobileUiKit } from "./types.js";
/** Official cast role for a teammate character. */
export type CastRole = BotCastRole;
/** Each cast role's signature hairstyle from the shared library. */
export declare const CAST_STYLES: Readonly<Record<CastRole, BotHairstyle>>;
/** Side of the square a face is drawn in, in the disc's coordinate units. */
export declare const FACE_SIDE = 108;
/** Visual midpoint of each cast member's whole silhouette, hairstyle and all, from its disc's center. */
export declare const CAST_MIDDLE: Readonly<Record<CastRole, {
    x: number;
    y: number;
}>>;
/** Computes top/left offsets so a face's disc center lands on `(x, y)`. */
export declare function facePlacement(role: CastRole, size: number, x: number, y: number): {
    left: number;
    top: number;
};
/** What a face shows: at rest, at work, waiting on you, pleased, or asleep. */
export type CastState = "idle" | "working" | "waiting" | "happy" | "sleep";
/** Resolves which cast character a teammate is drawn as. */
export declare function castRoleFor(teammate: {
    id?: string | number | null;
    name?: string | null;
    lead?: boolean;
    preset?: string | null;
}): CastRole;
/** Accessible screen-reader label combining teammate name and current state. */
export declare function castLabel(name: string, state: CastState): string;
export interface TeammateAvatarProps {
    readonly role: CastRole;
    /** Optional hairstyle code override (`A1`–`E5`); defaults to the role's signature style. */
    readonly hairstyle?: BotHairstyleCode;
    /** Optional preset ID (legacy or design role name, starter preset, or combined token). */
    readonly preset?: string | null;
    /** Shows the two round hands resting at the bottom edge of the disc. */
    readonly hands?: boolean;
    /** Its name, read out with what it's doing. */
    readonly name: string;
    readonly state?: CastState;
    /** Its width and height, in points. */
    readonly size?: number;
    /** A small ink star at its lower right: your own lead, the one that answers for every Space. */
    readonly lead?: boolean;
    /** `"native"` uses the shared `-52 -61 104 104` viewBox so grouped faces align on one disc baseline. */
    readonly frame?: "centered" | "native";
    readonly testID?: string;
    readonly ui?: AgentsMobileUiKit;
}
/** What a face is drawn from: its role's colour, hair accent colour, the ink of its eyes, and whether it sleeps or smiles. */
export interface FaceInk {
    readonly fill: string;
    readonly deep: string;
    readonly eye: string;
    readonly asleep: boolean;
    readonly happy?: boolean;
}
export interface CastFaceProps {
    readonly role: CastRole;
    readonly ink: FaceInk;
    readonly hairstyle?: BotHairstyleCode;
    readonly hands?: boolean;
    readonly centered?: boolean;
    readonly ui?: AgentsMobileUiKit;
}
/**
 * Draws a teammate's official character whole and centered around the origin using injected SVG primitives:
 * shaded circular disc, official hairstyle path behind it, two eyes (shut while asleep), and optional round hands.
 */
export declare function CastFace({ role, ink, hairstyle, hands, centered, ui: uiOverride }: CastFaceProps): import("react").JSX.Element;
/**
 * A teammate's face (`CastFace`), with status indicators around it: a sun dot while waiting,
 * a blue dot while working, and an ink star for the lead assistant.
 */
export declare function TeammateAvatar({ role, hairstyle, preset, hands, name, state, size, lead, frame, testID, ui: uiOverride, }: TeammateAvatarProps): import("react").JSX.Element;
