/** Route for reading or updating the configured `#ops` destination room (`GET` / `PUT /api/plugins/ops/config`). */
export const OPS_CONFIG_PATH = "/api/plugins/ops/config";
/** Route for listing or submitting Ops incident reports (`GET` / `POST /api/plugins/ops/reports`). */
export const OPS_REPORTS_PATH = "/api/plugins/ops/reports";
/** Path helper for `GET /api/plugins/ops/preview/{message_id}`. */
export function opsPreviewPath(messageId) {
    return `/api/plugins/ops/preview/${encodeURIComponent(String(messageId))}`;
}
/** Path helper for `PATCH /api/plugins/ops/reports/{report_id}`. */
export function opsReportPath(reportId) {
    return `/api/plugins/ops/reports/${encodeURIComponent(String(reportId))}`;
}
function buildOpsReportsQuery(query) {
    if (!query)
        return undefined;
    const params = {};
    if (query.limit !== undefined)
        params.limit = query.limit;
    if (query.messageId !== undefined)
        params.messageId = query.messageId;
    return Object.keys(params).length > 0 ? params : undefined;
}
/** Creates a typed, zero-I/O Ops extension API client backed by the host-injected HTTP port. */
export function createOpsExtensionClient(http) {
    return {
        getConfig(signal) {
            return signal ? http.get(OPS_CONFIG_PATH, { signal }) : http.get(OPS_CONFIG_PATH);
        },
        setConfig(request, options) {
            return options
                ? http.put(OPS_CONFIG_PATH, request, options)
                : http.put(OPS_CONFIG_PATH, request);
        },
        listReports(query, signal) {
            const params = buildOpsReportsQuery(query);
            if (params && signal) {
                return http.get(OPS_REPORTS_PATH, { query: params, signal });
            }
            if (params) {
                return http.get(OPS_REPORTS_PATH, { query: params });
            }
            if (signal) {
                return http.get(OPS_REPORTS_PATH, { signal });
            }
            return http.get(OPS_REPORTS_PATH);
        },
        previewReport(messageId, signal) {
            const path = opsPreviewPath(messageId);
            return signal ? http.get(path, { signal }) : http.get(path);
        },
        createReport(request, options) {
            return options
                ? http.post(OPS_REPORTS_PATH, request, options)
                : http.post(OPS_REPORTS_PATH, request);
        },
        updateReportStatus(reportId, request, options) {
            const path = opsReportPath(reportId);
            return options
                ? http.patch(path, request, options)
                : http.patch(path, request);
        },
    };
}
