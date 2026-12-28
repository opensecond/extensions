/** Creates a typed, zero-I/O Health API client backed by the host-injected HTTP port. */
export function createHealthClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/health/summary", { signal })
                : http.get("/api/plugins/health/summary");
        },
        updateConfig(request) {
            return http.post("/api/plugins/health/config", request);
        },
        uploadDaily(upload) {
            return http.post("/api/health", upload);
        },
    };
}
