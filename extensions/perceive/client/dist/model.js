/** Formats conformal cutoff thresholds (`tauLow / tauHigh`), matching Desktop's Perceive KPI card. */
export function formatPerceiveCutoffsLabel(calibration) {
    return `${calibration.tauLow.toFixed(2)} / ${calibration.tauHigh.toFixed(2)}`;
}
/** Formats accepted-local versus escalated decision counts. */
export function formatPerceiveDecisionsRatioLabel(telemetry) {
    return `${telemetry.acceptedLocal} / ${telemetry.escalated}`;
}
/** Formats mutated versus quarantined claim counts. */
export function formatPerceiveClaimsRatioLabel(telemetry) {
    return `${telemetry.mutatedClaims} / ${telemetry.quarantinedClaims}`;
}
/** Formats the live chat-grounding status badge label. */
export function formatPerceiveGroundingLabel(grounding) {
    return grounding.active ? "Chat grounding: Active" : "Chat grounding: Inactive";
}
/** Formats emitted versus delivered grounding packet counts. */
export function formatPerceiveGroundingPacketsLabel(grounding) {
    return `${grounding.packetsEmitted} emitted / ${grounding.packetsDelivered} delivered`;
}
/** Trims and shortens a SHA-256 hex digest for compact display, returning `null` when empty. */
export function formatPerceiveShortSha(sha256, length = 12) {
    if (!sha256)
        return null;
    const trimmed = sha256.trim();
    return trimmed.length > 0 ? trimmed.slice(0, length) : null;
}
/** Formats backend probe latency in milliseconds, returning `null` for missing or non-finite values. */
export function formatPerceiveProbeLatency(latencyMs) {
    return typeof latencyMs === "number" && Number.isFinite(latencyMs) ? `${latencyMs.toFixed(1)} ms` : null;
}
/** Derives the ordered status badges shown on Desktop's Perceive settings card. */
export function getPerceiveStatusBadges(summary) {
    return [
        { key: "mode", label: summary.backend.kind, tone: summary.backend.configured ? "accent" : "neutral" },
        {
            key: "cal",
            label: summary.calibration.loaded ? "calibration.json" : "Default cutoffs",
            tone: summary.calibration.loaded ? "success" : "neutral",
        },
        {
            key: "sha",
            label: summary.artifact.verified ? "SHA-256 verified" : "Weights unverified",
            tone: summary.artifact.verified ? "success" : "neutral",
        },
        { key: "w", label: "No bundled weights", tone: "neutral" },
    ];
}
/** Returns `true` when grounding is active with a configured backend and loaded calibration artifact. */
export function isPerceiveGroundingReady(summary) {
    return summary.grounding.active && summary.backend.configured && summary.calibration.loaded;
}
/** Builds a calibration reload payload omitting blank path/digest fields. */
export function buildPerceiveReloadRequest(input) {
    const manifestPath = input.manifestPath?.trim();
    const calibrationPath = input.calibrationPath?.trim();
    const modelPath = input.modelPath?.trim();
    const expectedSha256 = input.expectedSha256?.trim();
    return {
        ...(manifestPath ? { manifestPath } : {}),
        ...(calibrationPath ? { calibrationPath } : {}),
        ...(modelPath ? { modelPath } : {}),
        ...(expectedSha256 ? { expectedSha256 } : {}),
        resetOnlinePlatt: Boolean(input.resetOnlinePlatt),
    };
}
