import type { PerceiveCalibrationReloadRequest, PerceiveCalibrationView, PerceiveGroundingStatusView, PerceiveSummaryResponse, PerceiveTelemetryView } from "@opensecond/api-types";
/** Visual tone hints for Perceive status badges. */
export type PerceiveBadgeTone = "accent" | "success" | "warn" | "neutral";
/** Serializable status badge descriptor matching Desktop's Perceive settings card. */
export interface PerceiveStatusBadge {
    readonly key: string;
    readonly label: string;
    readonly tone: PerceiveBadgeTone;
}
/** Raw form fields used to assemble a calibration reload request. */
export interface PerceiveReloadFormInput {
    readonly manifestPath?: string;
    readonly calibrationPath?: string;
    readonly modelPath?: string;
    readonly expectedSha256?: string;
    readonly resetOnlinePlatt?: boolean;
}
/** Formats conformal cutoff thresholds (`tauLow / tauHigh`), matching Desktop's Perceive KPI card. */
export declare function formatPerceiveCutoffsLabel(calibration: Pick<PerceiveCalibrationView, "tauLow" | "tauHigh">): string;
/** Formats accepted-local versus escalated decision counts. */
export declare function formatPerceiveDecisionsRatioLabel(telemetry: Pick<PerceiveTelemetryView, "acceptedLocal" | "escalated">): string;
/** Formats mutated versus quarantined claim counts. */
export declare function formatPerceiveClaimsRatioLabel(telemetry: Pick<PerceiveTelemetryView, "mutatedClaims" | "quarantinedClaims">): string;
/** Formats the live chat-grounding status badge label. */
export declare function formatPerceiveGroundingLabel(grounding: Pick<PerceiveGroundingStatusView, "active">): string;
/** Formats emitted versus delivered grounding packet counts. */
export declare function formatPerceiveGroundingPacketsLabel(grounding: Pick<PerceiveGroundingStatusView, "packetsEmitted" | "packetsDelivered">): string;
/** Trims and shortens a SHA-256 hex digest for compact display, returning `null` when empty. */
export declare function formatPerceiveShortSha(sha256: string | null | undefined, length?: number): string | null;
/** Formats backend probe latency in milliseconds, returning `null` for missing or non-finite values. */
export declare function formatPerceiveProbeLatency(latencyMs: number | null | undefined): string | null;
/** Derives the ordered status badges shown on Desktop's Perceive settings card. */
export declare function getPerceiveStatusBadges(summary: Pick<PerceiveSummaryResponse, "backend" | "calibration" | "artifact">): readonly PerceiveStatusBadge[];
/** Returns `true` when grounding is active with a configured backend and loaded calibration artifact. */
export declare function isPerceiveGroundingReady(summary: Pick<PerceiveSummaryResponse, "backend" | "calibration" | "grounding">): boolean;
/** Builds a calibration reload payload omitting blank path/digest fields. */
export declare function buildPerceiveReloadRequest(input: PerceiveReloadFormInput): PerceiveCalibrationReloadRequest;
