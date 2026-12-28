/** Creates a typed, zero-I/O Cloud VM API client backed by the host-injected HTTP port. */
export function createCloudVmClient(http) {
    return {
        list(signal) {
            return signal ? http.get("/api/cloud/vms", { signal }) : http.get("/api/cloud/vms");
        },
        wake(id, request = {}) {
            return http.post(`/api/cloud/vms/${encodeURIComponent(id)}/wake`, request);
        },
        sleep(id, request = {}) {
            return http.post(`/api/cloud/vms/${encodeURIComponent(id)}/sleep`, request);
        },
    };
}
/** Creates a typed, zero-I/O Live Screen session API client backed by the host-injected HTTP port. */
export function createScreenSessionClient(http) {
    return {
        createScreenSession(request) {
            return http.post("/api/screen/sessions", request);
        },
        sendScreenSignal(sessionId, request) {
            return http.post(`/api/screen/sessions/${encodeURIComponent(sessionId)}/signal`, request);
        },
        takeoverScreenSession(sessionId, request) {
            return http.post(`/api/screen/sessions/${encodeURIComponent(sessionId)}/takeover`, request);
        },
        handbackScreenSession(sessionId, request) {
            return http.post(`/api/screen/sessions/${encodeURIComponent(sessionId)}/handback`, request);
        },
        closeScreenSession(sessionId) {
            return http.delete(`/api/screen/sessions/${encodeURIComponent(sessionId)}`);
        },
    };
}
