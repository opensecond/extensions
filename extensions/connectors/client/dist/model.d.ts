import type { JisrConfigView, JisrConnectorSummaryView, JisrStatusResponse, JisrStorageMode, JisrTelemetryView } from "@opensecond/api-types";
/** Visual tone hints for Jisr status badges. */
export type JisrBadgeTone = "accent" | "success" | "warn" | "neutral";
/** Serializable status badge descriptor matching Desktop's Jisr settings card. */
export interface JisrStatusBadge {
    readonly key: string;
    readonly label: string;
    readonly tone: JisrBadgeTone;
}
/** Formats the active/disabled mode KPI label for Jisr. */
export declare function formatJisrModeLabel(config: Pick<JisrConfigView, "enabled">): string;
/** Formats enabled versus configured connector counts. */
export declare function formatJisrConnectorsRatioLabel(connectors: Pick<JisrConnectorSummaryView, "enabledCount" | "configuredCount">): string;
/** Formats received versus rejected webhook counts. */
export declare function formatJisrWebhooksRatioLabel(telemetry: Pick<JisrTelemetryView, "webhooksReceived" | "webhooksRejected">): string;
/** Formats the active Jisr storage backend badge label. */
export declare function formatJisrStorageModeLabel(storageMode: JisrStorageMode): string;
/** Formats a connector identifier into its human-readable display name. */
export declare function formatJisrConnectorName(connectorId: string): string;
/** Derives the ordered status badges shown on Desktop's Jisr settings card. */
export declare function getJisrStatusBadges(status: Pick<JisrStatusResponse, "inboundOnly" | "storageMode" | "availableConnectors">): readonly JisrStatusBadge[];
/** Returns `true` when any configured connector reports warning or down health. */
export declare function hasDegradedJisrConnectors(connectors: Pick<JisrConnectorSummaryView, "warnCount" | "downCount">): boolean;
