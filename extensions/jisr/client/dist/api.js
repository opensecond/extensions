/** Creates a typed, zero-I/O Jisr API client backed by the host-injected HTTP port. */
export function createJisrClient(http) {
    return {
        getStatus(signal) {
            return signal
                ? http.get("/api/plugins/jisr/status", { signal })
                : http.get("/api/plugins/jisr/status");
        },
        updateConfig(request) {
            return http.post("/api/plugins/jisr/config", request);
        },
    };
}
