import type { DarkConfigView, DarkIsolationGuaranteesView, DarkSummaryResponse, DarkTelemetryView } from "@opensecond/api-types";
/** Visual tone hints for Dark Room status badges. */
export type DarkBadgeTone = "accent" | "success" | "warn" | "neutral";
/** Serializable status badge descriptor derived from a Dark Room summary. */
export interface DarkStatusBadge {
    readonly key: string;
    readonly label: string;
    readonly tone: DarkBadgeTone;
}
/** Returns `true` when all core Dark Room isolation invariants hold. */
export declare function areDarkIsolationGuaranteesIntact(isolation: Pick<DarkIsolationGuaranteesView, "excludedFromBackups" | "zeroAssistantTools" | "zeroTurnHooks">): boolean;
/** Formats the active routing policy and resolved model target label. */
export declare function formatDarkRoutingLabel(summary: Pick<DarkSummaryResponse, "config" | "routing">): string;
/** Formats local replies versus cloud fallback counts. */
export declare function formatDarkRepliesRatioLabel(telemetry: Pick<DarkTelemetryView, "localReplies" | "cloudFallbacks">): string;
/** Formats local model sampling parameters into a compact summary string. */
export declare function formatDarkSamplingLabel(config: Pick<DarkConfigView, "localTemperature" | "localTopK" | "localRepeatPenalty" | "localMaxTokens">): string;
/** Derives ordered status badges summarizing Dark Room isolation, routing, fallback, and store state. */
export declare function getDarkStatusBadges(summary: Pick<DarkSummaryResponse, "config" | "isolation" | "routing">): readonly DarkStatusBadge[];
