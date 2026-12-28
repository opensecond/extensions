import type { IncidentLinkedWork, IncidentReportBlock, IncidentRuntimeMeta, IncidentSourceMeta, MessageBlock, OpsClientTelemetry, OpsConfigResponse, OpsPreviewMismatchPayload, OpsPreviewMismatchReason, OpsReportListItem, OpsReportReceiptBlock, OpsReportStatus } from "@opensecond/api-types";
/** Fixed digest schema version used when computing Ops report payload digests. */
export declare const OPS_REPORT_DIGEST_VERSION = 1;
/** Maximum Unicode scalar length allowed for the optional Ops report owner note. */
export declare const OPS_REPORT_NOTE_MAX_CHARS = 280;
/** Semantic display tone for an Ops incident report status badge. */
export type OpsStatusTone = "info" | "warning" | "done" | "muted";
/** Reason a locally queued or submitted Ops report requires user review before sending. */
export type OpsReviewReason = OpsPreviewMismatchReason | "message_deleted";
/** Delivery state of an Ops report held in a client's offline outbox. */
export type OpsOutboxStatus = "pending" | "sending" | "failed" | "review";
/** Platform-neutral payload stored in Desktop or Mobile Ops outbox queues. */
export interface OpsOutboxPayload {
    readonly roomId: number;
    readonly messageId: number;
    readonly targetRoomName?: string;
    readonly note?: string;
    readonly includeContext: boolean;
    readonly digestVersion: number;
    readonly previewDigest: string;
    readonly excerptDigest?: string;
    readonly clientReportId: string;
    readonly clientReportedAt: string;
    readonly previousReportId?: number;
    readonly reporterName?: string;
    readonly telemetry?: OpsClientTelemetry;
    readonly reviewReason?: OpsReviewReason;
    readonly reviewMessage?: string;
    readonly reviewPayload?: unknown;
}
/** Platform-neutral offline outbox entry for a queued or paused Ops report. */
export interface OpsOutboxEntry {
    readonly clientId: string;
    readonly status: OpsOutboxStatus;
    readonly lastError: string | null;
    readonly payload: OpsOutboxPayload;
}
/** Single context line passed to [`OpsDigestBridge.computeOpsReportDigest`]. */
export interface OpsDigestContextItem {
    readonly id: number;
    readonly text: string;
}
/** Input accepted by [`OpsDigestBridge.computeOpsReportDigest`]. */
export interface OpsDigestInput {
    readonly listVersion: number;
    readonly authorKind: "agent" | "human";
    readonly messageId: number;
    readonly messageExcerpt: string;
    readonly note: string | null;
    readonly includeContext: boolean;
    readonly context: readonly OpsDigestContextItem[];
}
/** Host-injected digest and text-normalization bridge keeping `ext-ops` free of crypto dependencies. */
export interface OpsDigestBridge {
    readonly digestVersion?: number;
    readonly noteMaxChars?: number;
    clipUnicodeChars(input: string, maxChars: number): string;
    trimOpsWhitespace(input: string): string;
    opsDigestAuthorKindFromSource(authorKind: string): "agent" | "human";
    computeOpsReportDigest(input: OpsDigestInput): string;
    computeOpsExcerptDigest(excerpt: string): string;
}
/** Single labeled detail entry displayed inside an expanded Ops metadata chip. */
export interface OpsDetailRow {
    readonly label: string;
    readonly value: string;
}
/** Expandable metadata chip rendered in the Report to Ops dialog/sheet. */
export interface OpsDetailChip {
    readonly id: "room" | "task" | "model" | "run" | "app" | "network";
    readonly label: string;
    readonly rows: OpsDetailRow[];
}
/** Menu item descriptor for reporting or revisiting a message's Ops report. */
export interface OpsMenuDescriptor {
    readonly kind: "new" | "open" | "investigating" | "report_again" | "sending" | "pending" | "failed" | "review";
    readonly label: string;
    readonly subtitle: string;
    readonly icon: "bug";
    readonly disabled?: boolean;
}
/** Formats an Ops report status into a short human-readable label. */
export declare function formatOpsReportStatusLabel(status: OpsReportStatus): string;
/** Returns the display label used in Ops preview/status badges (`Open`, `Investigating`, or `Resolved`). */
export declare function opsStatusLabel(status: OpsReportStatus): string;
/** Maps an Ops report status to a platform-neutral badge tone. */
export declare function opsReportStatusTone(status: OpsReportStatus): OpsStatusTone;
/** Returns `true` when the incident report has not yet been resolved. */
export declare function isActiveOpsReportStatus(status: OpsReportStatus): boolean;
/** Formats the resolved destination channel label with a single leading `#`. */
export declare function formatOpsTargetLabel(config: Pick<OpsConfigResponse, "targetRoomName"> | null | undefined, fallback?: string): string;
/** Returns `true` when the Ops config resolves to a concrete destination room id. */
export declare function hasOpsTargetRoom(config: Pick<OpsConfigResponse, "targetRoomId"> | null | undefined): boolean;
/** Returns the title and explanation shown when a report submission hits a 409 preview mismatch. */
export declare function describeOpsMismatchReason(reason: OpsPreviewMismatchReason): {
    readonly title: string;
    readonly body: string;
};
/** Returns the title and explanation for any Ops review reason, including deleted messages. */
export declare function opsMismatchParts(reason: OpsReviewReason): {
    title: string;
    body: string;
};
/** Joins an Ops review reason's title and optional body into a single banner string. */
export declare function opsMismatchBanner(reason: OpsReviewReason): string;
/** Formats a compact one-line summary for an incident report receipt pill. */
export declare function summarizeOpsReportReceipt(receipt: Pick<OpsReportReceiptBlock, "status" | "targetRoomName" | "resolution">): string;
/** Counts Ops reports by lifecycle status. */
export declare function countOpsReportsByStatus(reports: readonly Pick<OpsReportListItem, "status">[]): {
    readonly total: number;
    readonly open: number;
    readonly investigating: number;
    readonly resolved: number;
};
/** Returns the first `incident_report` block attached to a message, if present. */
export declare function getIncidentReportBlock(blocks?: readonly MessageBlock[] | null): IncidentReportBlock | null;
/** Returns the first `ops_report_receipt` block attached to a message, if present. */
export declare function getOpsReportReceiptBlock(blocks?: readonly MessageBlock[] | null): OpsReportReceiptBlock | null;
/** Returns `true` when a message carries an `incident_report` card (standalone and non-reportable). */
export declare function hasIncidentReportBlock(blocks?: readonly MessageBlock[] | null): boolean;
/** Generates a client idempotency key for safe offline Ops report retries. */
export declare function createClientReportId(): string;
/** Formats an ISO timestamp using the device locale and clock style. */
export declare function formatOpsTime(iso?: string | null): string;
/** Truncates a target channel name by Unicode scalar values with an ellipsis. */
export declare function truncateOpsTarget(name: string, max?: number): string;
/** Formats a telemetry network state code into plain human-readable copy. */
export declare function formatOpsNetworkState(state?: string | null): string;
/** Formats a telemetry transport code into plain human-readable copy. */
export declare function formatOpsTransport(transport?: string | null): string;
/** Formats a platform identifier into plain human-readable copy. */
export declare function formatOpsPlatform(platform?: string | null): string;
/** Formats app version and platform into a compact label such as `0.1.0 on iOS`. */
export declare function formatOpsAppLabel(appVersion?: string | null, platform?: string | null): string;
/** Builds expandable metadata chips summarizing what accompanies an Ops report. */
export declare function buildOpsDetailChips(input: {
    source?: Partial<IncidentSourceMeta> | null;
    roomName?: string | null;
    spaceName?: string | null;
    messageId?: number | null;
    messageAt?: string | null;
    runtime?: IncidentRuntimeMeta | null;
    linked?: IncidentLinkedWork | null;
    telemetry?: OpsClientTelemetry | null;
}): OpsDetailChip[];
/** Builds the message-menu action descriptor reflecting local outbox state or an existing receipt. */
export declare function buildOpsMenuDescriptor(receipt?: OpsReportReceiptBlock | null, localEntry?: OpsOutboxEntry | null): OpsMenuDescriptor;
/** Extracts structural HTTP status, error code, and mismatch payload from any host API error shape. */
export declare function extractOpsErrorInfo(err: unknown): {
    readonly status: number | null;
    readonly code: string | null;
    readonly mismatch: OpsPreviewMismatchPayload | null;
    readonly message: string;
};
