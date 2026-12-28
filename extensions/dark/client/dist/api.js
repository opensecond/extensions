/** Creates a typed, zero-I/O Dark Room API client backed by the host-injected HTTP port. */
export function createDarkClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/dark/summary", { signal })
                : http.get("/api/plugins/dark/summary");
        },
        updateConfig(request) {
            return http.post("/api/plugins/dark/config", request);
        },
    };
}
