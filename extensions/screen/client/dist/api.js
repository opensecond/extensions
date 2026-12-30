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
