function toWakeHttpOptions(query, signal) {
    const params = {};
    if (query?.days !== undefined) {
        params.days = query.days;
    }
    if (query?.limit !== undefined) {
        params.limit = query.limit;
    }
    const hasParams = Object.keys(params).length > 0;
    if (!hasParams && !signal) {
        return undefined;
    }
    return {
        ...(hasParams ? { query: params } : {}),
        ...(signal ? { signal } : {}),
    };
}
/** Creates a typed, zero-I/O Wake API client backed by the host-injected HTTP port. */
export function createWakeClient(http) {
    return {
        getSummary(query, signal) {
            const options = toWakeHttpOptions(query, signal);
            return options
                ? http.get("/api/plugins/wake/summary", options)
                : http.get("/api/plugins/wake/summary");
        },
        getReceipts(query, signal) {
            const options = toWakeHttpOptions(query, signal);
            return options
                ? http.get("/api/plugins/wake/receipts", options)
                : http.get("/api/plugins/wake/receipts");
        },
        getFit(query, signal) {
            const options = toWakeHttpOptions(query, signal);
            return options ? http.get("/api/plugins/wake/fit", options) : http.get("/api/plugins/wake/fit");
        },
        applyFit(request = {}) {
            return http.post("/api/plugins/wake/fit/apply", request);
        },
        updateConfig(request) {
            return http.post("/api/plugins/wake/config", request);
        },
    };
}
