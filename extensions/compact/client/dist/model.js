/** Formats a ratio in `[0, 1]` as a rounded percentage. */
export function formatCompactPercent(value) {
    return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 100)}%` : "—";
}
/** Formats token counts using compact `k`/`M` suffixes. */
export function formatCompactTokens(tokens) {
    if (typeof tokens !== "number" || !Number.isFinite(tokens))
        return "—";
    if (Math.abs(tokens) >= 1_000_000)
        return `${(tokens / 1_000_000).toFixed(1)}M`;
    if (Math.abs(tokens) >= 1_000)
        return `${Math.round(tokens / 1_000)}k`;
    return String(Math.round(tokens));
}
/** Formats a USD saving estimate with three decimal places. */
export function formatCompactUsd(amount) {
    if (typeof amount !== "number" || !Number.isFinite(amount))
        return "—";
    return `$${amount.toFixed(3)}`;
}
/** Maps a Compact mode to its semantic badge tone. */
export function getCompactModeTone(mode) {
    if (mode === "active")
        return "success";
    if (mode === "shadow")
        return "warn";
    return "neutral";
}
/** Summarizes the 1-week shadow gate readiness for display. */
export function formatShadowGateLabel(gate) {
    return gate.ready ? "Ready for active mode" : `${gate.daysObserved.toFixed(1)} / ${gate.requiredDays} days observed`;
}
/** Formats scored shadow turn progress against the gate floor. */
export function formatShadowGateSamplesLabel(gate) {
    return `${gate.scoredTurns} / ${gate.minScoredTurns} scored turns`;
}
/** Formats predicted tokens saved per turn and total USD savings for a stats group. */
export function formatCompactSavingsLabel(stats) {
    return `${formatCompactTokens(stats.predictedTokensSavedPerTurn)}/turn (${formatCompactUsd(stats.predictedSavingUsd)})`;
}
/** Maps a receipt decision/anomaly state to its badge tone. */
export function getCompactReceiptTone(view) {
    if (view.receipt.acted)
        return "success";
    if (view.receipt.anomaly || view.receipt.decision === "fire")
        return "warn";
    return "neutral";
}
