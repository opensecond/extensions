import type { CreateOpsReportRequest, CreateOpsReportResponse, OpsConfigResponse, OpsConfigUpdateRequest, OpsReportListResponse, OpsReportPreviewResponse, UpdateOpsReportStatusRequest, UpdateOpsReportStatusResponse } from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions } from "@opensecond/client-kernel";
/** Route for reading or updating the configured `#ops` destination room (`GET` / `PUT /api/plugins/ops/config`). */
export declare const OPS_CONFIG_PATH = "/api/plugins/ops/config";
/** Route for listing or submitting Ops incident reports (`GET` / `POST /api/plugins/ops/reports`). */
export declare const OPS_REPORTS_PATH = "/api/plugins/ops/reports";
/** Path helper for `GET /api/plugins/ops/preview/{message_id}`. */
export declare function opsPreviewPath(messageId: number): string;
/** Path helper for `PATCH /api/plugins/ops/reports/{report_id}`. */
export declare function opsReportPath(reportId: number): string;
/** Optional query filters for listing Ops incident reports (`GET /api/plugins/ops/reports`). */
export interface OpsReportsQuery {
    readonly limit?: number;
    readonly messageId?: number;
}
/** Optional per-request transport overrides accepted by mutating Ops endpoints. */
export type OpsRequestOptions = Pick<HostHttpOptions, "signal" | "timeoutMs">;
/** Creates a typed, zero-I/O Ops extension API client backed by the host-injected HTTP port. */
export declare function createOpsExtensionClient(http: HostHttpClient): {
    getConfig(signal?: AbortSignal): Promise<OpsConfigResponse>;
    setConfig(request: OpsConfigUpdateRequest, options?: OpsRequestOptions): Promise<OpsConfigResponse>;
    listReports(query?: OpsReportsQuery, signal?: AbortSignal): Promise<OpsReportListResponse>;
    previewReport(messageId: number, signal?: AbortSignal): Promise<OpsReportPreviewResponse>;
    createReport(request: CreateOpsReportRequest, options?: OpsRequestOptions): Promise<CreateOpsReportResponse>;
    updateReportStatus(reportId: number, request: UpdateOpsReportStatusRequest, options?: OpsRequestOptions): Promise<UpdateOpsReportStatusResponse>;
};
/** Typed Ops extension API client returned by [`createOpsExtensionClient`]. */
export type OpsExtensionClient = ReturnType<typeof createOpsExtensionClient>;
