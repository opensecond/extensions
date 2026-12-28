/** Creates a typed, zero-I/O Briefings API client backed by the host-injected HTTP port. */
export function createBriefingsClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/briefings/summary", { signal })
                : http.get("/api/plugins/briefings/summary");
        },
        updateConfig(request) {
            return http.post("/api/plugins/briefings/config", request);
        },
        generateDigest(request) {
            return http.post("/api/plugins/briefings/digests", request);
        },
    };
}
