import type { OpsConfigResponse, OpsPreviewMismatchReason, OpsReportListItem, OpsReportReceiptBlock, OpsReportStatus } from "@opensecond/api-types";
/** Semantic display tone for an Ops incident report status badge. */
export type OpsStatusTone = "info" | "warning" | "done" | "muted";
/** Formats an Ops report status into a short human-readable label. */
export declare function formatOpsReportStatusLabel(status: OpsReportStatus): string;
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
/** Formats a compact one-line summary for an incident report receipt pill. */
export declare function summarizeOpsReportReceipt(receipt: Pick<OpsReportReceiptBlock, "status" | "targetRoomName" | "resolution">): string;
/** Counts Ops reports by lifecycle status. */
export declare function countOpsReportsByStatus(reports: readonly Pick<OpsReportListItem, "status">[]): {
    readonly total: number;
    readonly open: number;
    readonly investigating: number;
    readonly resolved: number;
};
