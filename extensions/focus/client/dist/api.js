/** Creates a typed HTTP client for `/api/plugins/focus/*` backed by a host-injected [`HostHttpClient`]. */
export function createFocusClient(http) {
    return {
        getState(room = 1, signal) {
            return http.get("/api/plugins/focus/state", signal ? { query: { room }, signal } : { query: { room } });
        },
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/focus/summary", { signal })
                : http.get("/api/plugins/focus/summary");
        },
        getConfig(signal) {
            return signal
                ? http.get("/api/plugins/focus/config", { signal })
                : http.get("/api/plugins/focus/config");
        },
        setConfig(update) {
            return http.put("/api/plugins/focus/config", update);
        },
        mutateFrame(request) {
            return http.post("/api/plugins/focus/frames", request);
        },
        mutateStep(request) {
            return http.post("/api/plugins/focus/steps", request);
        },
    };
}
