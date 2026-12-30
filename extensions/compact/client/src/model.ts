import type { CompactMode, CompactReceiptView, ShadowGateStatus, TurnStats } from "@opensecond/api-types";

/** Visual tone hints for Compact status and receipt badges. */
export type CompactBadgeTone = "neutral" | "success" | "warn";

/** Formats a ratio in `[0, 1]` as a rounded percentage. */
export function formatCompactPercent(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 100)}%` : "—";
}

/** Formats token counts using compact `k`/`M` suffixes. */
export function formatCompactTokens(tokens: number | null | undefined): string {
  if (typeof tokens !== "number" || !Number.isFinite(tokens)) return "—";
  if (Math.abs(tokens) >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (Math.abs(tokens) >= 1_000) return `${Math.round(tokens / 1_000)}k`;
  return String(Math.round(tokens));
}

/** Formats a USD saving estimate with three decimal places. */
export function formatCompactUsd(amount: number | null | undefined): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "—";
  return `$${amount.toFixed(3)}`;
}

/** Maps a Compact mode to its semantic badge tone. */
export function getCompactModeTone(mode: CompactMode): CompactBadgeTone {
  if (mode === "active") return "success";
  if (mode === "shadow") return "warn";
  return "neutral";
}

/** Summarizes the 1-week shadow gate readiness for display. */
export function formatShadowGateLabel(gate: Pick<ShadowGateStatus, "ready" | "daysObserved" | "requiredDays">): string {
  return gate.ready ? "Ready for active mode" : `${gate.daysObserved.toFixed(1)} / ${gate.requiredDays} days observed`;
}

/** Formats scored shadow turn progress against the gate floor. */
export function formatShadowGateSamplesLabel(gate: Pick<ShadowGateStatus, "scoredTurns" | "minScoredTurns">): string {
  return `${gate.scoredTurns} / ${gate.minScoredTurns} scored turns`;
}

/** Formats predicted tokens saved per turn and total USD savings for a stats group. */
export function formatCompactSavingsLabel(stats: Pick<TurnStats, "predictedTokensSavedPerTurn" | "predictedSavingUsd">): string {
  return `${formatCompactTokens(stats.predictedTokensSavedPerTurn)}/turn (${formatCompactUsd(stats.predictedSavingUsd)})`;
}

/** Maps a receipt decision/anomaly state to its badge tone. */
export function getCompactReceiptTone(view: Pick<CompactReceiptView, "receipt">): CompactBadgeTone {
  if (view.receipt.acted) return "success";
  if (view.receipt.anomaly || view.receipt.decision === "fire") return "warn";
  return "neutral";
}
