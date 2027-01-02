import type { BotCastRole } from "./cast.js";
import type { BotHairstyleCode } from "./styles.js";
/** Curved happy eyes drawn as the character pops back out of the typing dots (`xbipEt3s62`). */
export declare const BOT_HAPPY_EYES_PATH = "M-17 1 Q-11.5 -8 -6 1 M6 1 Q11.5 -8 17 1";
/** Left space bun path for Sam (`B3`), separated so `S1`–`S4` animate each bun independently. */
export declare const SPACE_BUN_LEFT_PATH = "M-34 -30a11 11 0 1 0 22 0a11 11 0 1 0 -22 0Z";
/** Right space bun path for Sam (`B3`), separated so `S1`–`S4` animate each bun independently. */
export declare const SPACE_BUN_RIGHT_PATH = "M12 -30a11 11 0 1 0 22 0a11 11 0 1 0 -22 0Z";
/**
 * Expanded headroom viewBox matching the `-52 -61 104 104` origin and scale for native SVG surfaces
 * (`react-native-svg`) that clip strictly to their viewBox bounds.
 */
export declare const BOT_MOTION_VIEW_BOX = "-76 -104 152 152";
/** Floor clip rect used by Elena `E3` (Peeks) so the character hides cleanly behind `y = 35`. */
export declare const BOT_FLOOR_CLIP_RECT: {
    readonly x: -300;
    readonly y: -400;
    readonly width: 600;
    readonly height: 435;
};
/** Radius of each plain typing dot in the J swap (`35 * 0.36`). */
export declare const BOT_DOT_RADIUS = 12.6;
/** Upper clamp for one animation frame delta in seconds. */
export declare const MAX_FRAME_DT = 0.05;
/** Maximum spring integration substep in seconds for numerical stability. */
export declare const MAX_SUBSTEP_DT = 0.006;
/** Seconds a thinking move plays before smoothly J-swapping into typing dots. */
export declare const THINKING_MOVE_DURATION_S = 1.2;
/** Seconds J-swap typing dots stay on screen during a long thinking wait before the next move. */
export declare const THINKING_DOTS_DURATION_S = 2.4;
/** Single tunable thinking/typing cadence shared by Mobile and Desktop. */
export declare const THINKING_CADENCE: {
    readonly moveDurationS: 1.2;
    readonly dotsDurationS: 2.4;
};
export interface ThinkingCadence {
    readonly moveDurationS: number;
    readonly dotsDurationS: number;
}
/** Active visual segment inside the rig (`"move"` = thinking move, `"dots"` = J-swap typing dots, `"done"` = happy settle). */
export type ThinkingVisualPhase = "move" | "dots" | "done";
/** Options controlling how `advanceThinkingRig` rotates moves and alternates with typing dots. */
export interface AdvanceThinkingRigOptions {
    readonly rotateMoves?: boolean;
    readonly alternateTyping?: boolean;
    readonly cadence?: Partial<ThinkingCadence>;
}
/** Minimum dwell in seconds before rotating from a calm move at a clean cycle boundary (when `alternateTyping` is false). */
export declare const MIN_CALM_DWELL_S = 5;
/** Relative selection weight for rare energetic moves (`T2`, `G2`) compared with calm moves (`1.0`). */
export declare const RARE_MOVE_WEIGHT = 0.2;
/**
 * The 18 approved W12.6 thinking move codes.
 * `M2` (Juggles) and `E2` (Follows a spark) are omitted: no orbiting circles.
 */
export type ThinkingMoveCode = "M1" | "M3" | "M4" | "T1" | "T2" | "T3" | "T4" | "E1" | "E3" | "E4" | "S1" | "S2" | "S3" | "S4" | "G1" | "G2" | "G3" | "G4";
/** High-level character motion state: thinking moves, J-swap plain dots, or happy reply settle. */
export type ThinkingPhase = "thinking" | "typing" | "done";
/** Affine 2D transform matrix in SVG / `react-native-svg` order: `[a, b, c, d, tx, ty]`. */
export type Matrix2D = readonly [number, number, number, number, number, number];
/** Partial spring goals produced by a single move pose function at cycle time `t` (seconds). */
export interface ThinkingMovePose {
    readonly x?: number;
    readonly y?: number;
    readonly rot?: number;
    readonly tilt?: number;
    readonly s?: number;
    readonly q?: number;
    readonly yaw?: number;
    readonly pit?: number;
    readonly l?: number;
    readonly r?: number;
    readonly el?: number;
    readonly er?: number;
    readonly hr?: number;
    readonly hy?: number;
    readonly hx?: number;
    readonly b1x?: number;
    readonly b1y?: number;
    readonly b2x?: number;
    readonly b2y?: number;
    readonly spin?: number;
    readonly t?: number;
    readonly hp?: number;
}
/** Definition of one character thinking move. */
export interface ThinkingMoveSpec {
    readonly code: ThinkingMoveCode;
    readonly role: BotCastRole;
    readonly name: string;
    readonly period: number;
    readonly calm: boolean;
    readonly weight: number;
    readonly pose: (t: number) => ThinkingMovePose;
}
export interface SpringChannel {
    x: number;
    v: number;
    g: number;
}
declare const DEF: {
    readonly x: 0;
    readonly y: 0;
    readonly rot: 0;
    readonly tilt: 0;
    readonly s: 1;
    readonly q: 0;
    readonly yaw: 0;
    readonly pit: 0;
    readonly l: 1;
    readonly r: 1;
    readonly el: 1;
    readonly er: 1;
    readonly hr: 0;
    readonly hy: 1;
    readonly hx: 1;
    readonly b1x: 0;
    readonly b1y: 0;
    readonly b2x: 0;
    readonly b2y: 0;
    readonly spin: 0;
    readonly t: 0;
    readonly hp: 0;
};
type ChannelKey = keyof typeof DEF;
/** Mutable spring rig stepped per animation frame outside React state. */
export interface ThinkingRigState {
    readonly role: BotCastRole;
    move: ThinkingMoveSpec;
    phase: ThinkingPhase;
    thinkingSubphase: "move" | "dots";
    subphaseElapsed: number;
    clk: number;
    moveElapsed: number;
    phaseElapsed: number;
    /** Continuous hop clock so trailing dots fade out smoothly instead of dropping on phase exit. */
    hopClock: number;
    /** Continuous leaf spin angle so `G2` leaves never snap when interrupted or rotated. */
    spinAngle: number;
    /** Hysteresis latch keeping Elena `E3` clipped behind the floor edge until she finishes rising. */
    clipFloor: boolean;
    blinkTimer: number;
    rotationsCompleted: number;
    readonly random: () => number;
    readonly ch: Record<ChannelKey, SpringChannel>;
}
export interface ThinkingEyeFrame {
    readonly tx: number;
    readonly ty: number;
    readonly sx: number;
    readonly sy: number;
    readonly opacity: number;
}
export interface ThinkingDotFrame {
    readonly cx: number;
    readonly cy: number;
    readonly r: number;
    readonly visible: boolean;
}
/** Sampled render frame shared by Desktop DOM refs and Mobile `setNativeProps` matrices. */
export interface ThinkingFrame {
    readonly phase: ThinkingPhase;
    readonly visualPhase: ThinkingVisualPhase;
    readonly move: ThinkingMoveCode;
    readonly clipFloor: boolean;
    readonly bx: number;
    readonly by: number;
    readonly scale: number;
    readonly tilt: number;
    readonly rot: number;
    readonly squashX: number;
    readonly squashY: number;
    readonly hairShiftX: number;
    readonly hairRot: number;
    readonly hairScaleX: number;
    readonly hairScaleY: number;
    readonly hairOpacity: number;
    readonly bun1X: number;
    readonly bun1Y: number;
    readonly bun2X: number;
    readonly bun2Y: number;
    readonly leftEye: ThinkingEyeFrame;
    readonly rightEye: ThinkingEyeFrame;
    readonly happyOpacity: number;
    readonly happyTx: number;
    readonly happyTy: number;
    readonly dot2: ThinkingDotFrame;
    readonly dot3: ThinkingDotFrame;
    readonly dotSwap: number;
}
export interface CreateThinkingRigOptions {
    readonly phase?: ThinkingPhase;
    readonly initialMove?: ThinkingMoveCode;
    readonly seed?: number;
    readonly random?: () => number;
    readonly clockOffset?: number;
}
/** Prevents zero-scale singular matrices that trigger CoreGraphics warnings on iOS. */
export declare function nonSingularScale(v: number, eps?: number): number;
/** Deterministic Mulberry32 PRNG for staggered multi-bot slots and tests. */
export declare function createSeededRandom(seed: number): () => number;
/**
 * The 18 approved character thinking moves from Doop frame `xbipEt3s62`.
 * `M2` (Juggles) and `E2` (Follows a spark) are intentionally excluded.
 */
export declare const THINKING_MOVES: readonly ThinkingMoveSpec[];
export declare const THINKING_MOVE_BY_CODE: Readonly<Record<ThinkingMoveCode, ThinkingMoveSpec>>;
export declare const THINKING_MOVES_BY_ROLE: Readonly<Record<BotCastRole, readonly ThinkingMoveSpec[]>>;
/** Returns the approved moves belonging to `role`. */
export declare function getThinkingMovesForRole(role: BotCastRole): readonly ThinkingMoveSpec[];
/** True when a hairstyle uses Sam's twin space buns (`B3`) so buns can animate individually. */
export declare function isSpaceBunsStyle(style?: BotHairstyleCode | null): boolean;
/** Picks an initial calm move for `role` (never starts with rare `T2` or `G2`). */
export declare function pickInitialThinkingMove(role: BotCastRole, random?: () => number): ThinkingMoveSpec;
/** Weighted next-move picker avoiding immediate repeats and restricting rare moves (`T2`/`G2`). */
export declare function pickNextThinkingMove(role: BotCastRole, currentCode: ThinkingMoveCode, allowRare: boolean, random?: () => number): ThinkingMoveSpec;
/** Creates a fresh spring rig initialized to `options.phase` (`"thinking"` by default). */
export declare function createThinkingRig(role: BotCastRole, options?: CreateThinkingRigOptions): ThinkingRigState;
/** Switches a rig cleanly between `"thinking"`, `"typing"` (J swap), and `"done"` (happy settle). */
export declare function setThinkingRigPhase(rig: ThinkingRigState, nextPhase: ThinkingPhase): void;
/** Advances the rig springs by `rawDtSec` (clamped and substepped identically to `xbipEt3s62`). */
export declare function advanceThinkingRig(rig: ThinkingRigState, rawDtSec: number, options?: AdvanceThinkingRigOptions): void;
/** Smooth hopping wave for the three plain J-swap typing dots. */
export declare function dotHop(t: number, index: 0 | 1 | 2): number;
/** Samples the current render frame from `rig` (`keep = 0`, plain dots only). */
export declare function sampleThinkingFrame(rig: ThinkingRigState): ThinkingFrame;
/** Static frame used when Reduce Motion is active or for calm badge icons (`ThinkingSheet`). */
export declare function staticThinkingFrame(role: BotCastRole, phase: ThinkingPhase): ThinkingFrame;
/** Affine transform matrix for the character body + face rig. */
export declare function rigMatrix(frame: ThinkingFrame): Matrix2D;
/** Affine transform matrix for the hairstyle layer anchored at `(0, -29)`. */
export declare function hairMatrix(frame: ThinkingFrame): Matrix2D;
/** Affine transform matrix for one eye group. */
export declare function eyeMatrix(eye: ThinkingEyeFrame): Matrix2D;
/** Pure translation matrix (used for Sam's space buns). */
export declare function translateMatrix(tx: number, ty: number): Matrix2D;
/** Non-singular scale + translation matrix for J-swap trailing typing dots. */
export declare function dotMatrix(dot: ThinkingDotFrame): Matrix2D;
/** Formats a `Matrix2D` as an SVG `matrix(...)` transform string. */
export declare function formatMatrixSvg(m: Matrix2D): string;
/** Formats the SVG transform attribute for the character body + face rig. */
export declare function formatRigTransform(frame: ThinkingFrame): string;
/** Formats the SVG transform attribute for the hairstyle layer. */
export declare function formatHairTransform(frame: ThinkingFrame): string;
/** Formats the SVG transform attribute for one eye group. */
export declare function formatEyeTransform(eye: ThinkingEyeFrame): string;
export {};
