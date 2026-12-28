import type { WakeConfigView, WakeFitResponse, WakeMode, WakeScoreView } from "@opensecond/api-types";
/** Visual tone hints for Wake status and outcome badges. */
export type WakeBadgeTone = "success" | "neutral";
/** Formats a ratio in `[0, 1]` as a rounded percentage, matching Desktop's Wake panel. */
export declare function formatWakePercent(value: number | null | undefined): string;
/** Maps a Wake gate mode to its badge tone. */
export declare function getWakeModeTone(mode: WakeMode): WakeBadgeTone;
/** Formats precision and recall percentages for the Wake scoreboard KPI. */
export declare function formatWakePrecisionRecallLabel(score: Pick<WakeScoreView, "precision" | "recall">): string;
/** Formats verdict counters (`W / A / D / X`) for the Wake scoreboard KPI. */
export declare function formatWakeVerdictsLabel(score: Pick<WakeScoreView, "wouldWake" | "wouldAsk" | "wouldDefer" | "wouldDrop">): string;
/** Formats base and quiet-hours cost constants for the Wake scoreboard KPI. */
export declare function formatWakeCostPairLabel(config: Pick<WakeConfigView, "baseCost" | "quietHoursPenalty">): string;
/** Formats the Ask-outcome toggle label with active act/ask thresholds. */
export declare function formatWakeAskLabel(config: Pick<WakeConfigView, "actThreshold" | "askThreshold">): string;
/** Formats the forgetting & CUSUM toggle label. */
export declare function formatWakeForgettingLabel(config: Pick<WakeConfigView, "forgetting" | "forgettingHalfLifeSecs" | "cusumThreshold">): string;
/** Formats always-wake event kinds as a comma-separated input string. */
export declare function formatWakeAlwaysKinds(kinds: readonly string[]): string;
/** Parses a comma-separated list of always-wake event kinds, trimming whitespace and dropping empties. */
export declare function parseWakeAlwaysKinds(raw: string): string[];
/** Formats fitted sample progress against the minimum required sample floor. */
export declare function formatWakeFitSamplesLabel(fit: Pick<WakeFitResponse, "samples" | "minSamples">): string;
/** Formats current versus candidate fitted loss comparison. */
export declare function formatWakeFitLossLabel(fit: Pick<WakeFitResponse, "currentLoss" | "fittedLoss">): string;
/** Maps a receipt outcome string to its badge tone. */
export declare function getWakeReceiptOutcomeTone(outcome: string | null | undefined): WakeBadgeTone;
