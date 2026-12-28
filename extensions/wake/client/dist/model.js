/** Formats a ratio in `[0, 1]` as a rounded percentage, matching Desktop's Wake panel. */
export function formatWakePercent(value) {
    return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 100)}%` : "—";
}
/** Maps a Wake gate mode to its badge tone. */
export function getWakeModeTone(mode) {
    return mode === "active" ? "success" : "neutral";
}
/** Formats precision and recall percentages for the Wake scoreboard KPI. */
export function formatWakePrecisionRecallLabel(score) {
    return `${formatWakePercent(score.precision)} / ${formatWakePercent(score.recall)}`;
}
/** Formats verdict counters (`W / A / D / X`) for the Wake scoreboard KPI. */
export function formatWakeVerdictsLabel(score) {
    return `${score.wouldWake} / ${score.wouldAsk} / ${score.wouldDefer} / ${score.wouldDrop}`;
}
/** Formats base and quiet-hours cost constants for the Wake scoreboard KPI. */
export function formatWakeCostPairLabel(config) {
    return `${config.baseCost} / ${config.quietHoursPenalty}`;
}
/** Formats the Ask-outcome toggle label with active act/ask thresholds. */
export function formatWakeAskLabel(config) {
    return `Ask outcome (act ${formatWakePercent(config.actThreshold)}, ask ${formatWakePercent(config.askThreshold)})`;
}
/** Formats the forgetting & CUSUM toggle label. */
export function formatWakeForgettingLabel(config) {
    return `Forgetting & CUSUM (${config.forgetting ? `${Math.round(config.forgettingHalfLifeSecs / 86_400)}d · ${config.cusumThreshold.toFixed(1)} nats` : "off"})`;
}
/** Formats always-wake event kinds as a comma-separated input string. */
export function formatWakeAlwaysKinds(kinds) {
    return kinds.join(", ");
}
/** Parses a comma-separated list of always-wake event kinds, trimming whitespace and dropping empties. */
export function parseWakeAlwaysKinds(raw) {
    return raw
        .split(",")
        .map((kind) => kind.trim())
        .filter((kind) => kind.length > 0);
}
/** Formats fitted sample progress against the minimum required sample floor. */
export function formatWakeFitSamplesLabel(fit) {
    return `${fit.samples} / ${fit.minSamples} samples`;
}
/** Formats current versus candidate fitted loss comparison. */
export function formatWakeFitLossLabel(fit) {
    return `loss ${fit.currentLoss.toFixed(2)} → ${fit.fittedLoss.toFixed(2)}`;
}
/** Maps a receipt outcome string to its badge tone. */
export function getWakeReceiptOutcomeTone(outcome) {
    return outcome === "no_reply" || !outcome ? "neutral" : "success";
}
