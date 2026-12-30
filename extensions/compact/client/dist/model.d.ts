import type { CompactMode, CompactReceiptView, ShadowGateStatus, TurnStats } from "@opensecond/api-types";
/** Visual tone hints for Compact status and receipt badges. */
export type CompactBadgeTone = "neutral" | "success" | "warn";
/** Formats a ratio in `[0, 1]` as a rounded percentage. */
export declare function formatCompactPercent(value: number | null | undefined): string;
/** Formats token counts using compact `k`/`M` suffixes. */
export declare function formatCompactTokens(tokens: number | null | undefined): string;
/** Formats a USD saving estimate with three decimal places. */
export declare function formatCompactUsd(amount: number | null | undefined): string;
/** Maps a Compact mode to its semantic badge tone. */
export declare function getCompactModeTone(mode: CompactMode): CompactBadgeTone;
/** Summarizes the 1-week shadow gate readiness for display. */
export declare function formatShadowGateLabel(gate: Pick<ShadowGateStatus, "ready" | "daysObserved" | "requiredDays">): string;
/** Formats scored shadow turn progress against the gate floor. */
export declare function formatShadowGateSamplesLabel(gate: Pick<ShadowGateStatus, "scoredTurns" | "minScoredTurns">): string;
/** Formats predicted tokens saved per turn and total USD savings for a stats group. */
export declare function formatCompactSavingsLabel(stats: Pick<TurnStats, "predictedTokensSavedPerTurn" | "predictedSavingUsd">): string;
/** Maps a receipt decision/anomaly state to its badge tone. */
export declare function getCompactReceiptTone(view: Pick<CompactReceiptView, "receipt">): CompactBadgeTone;
