function toCompactHttpOptions(query, signal) {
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
/** Creates a typed, zero-I/O Compact API client backed by the host-injected HTTP port. */
export function createCompactClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/compact/summary", { signal })
                : http.get("/api/plugins/compact/summary");
        },
        getStats(query, signal) {
            const options = toCompactHttpOptions(query, signal);
            return options ? http.get("/api/plugins/compact/stats", options) : http.get("/api/plugins/compact/stats");
        },
        getReceipts(query, signal) {
            const options = toCompactHttpOptions(query, signal);
            return options
                ? http.get("/api/plugins/compact/receipts", options)
                : http.get("/api/plugins/compact/receipts");
        },
        updateConfig(request) {
            return http.post("/api/plugins/compact/config", request);
        },
    };
}
