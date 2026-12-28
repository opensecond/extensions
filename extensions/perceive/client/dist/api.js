function toDecisionsHttpOptions(query, signal) {
    const params = {};
    if (query?.roomId !== undefined) {
        params.roomId = query.roomId;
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
/** Creates a typed, zero-I/O Perceive API client backed by the host-injected HTTP port. */
export function createPerceiveClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/perceive/summary", { signal })
                : http.get("/api/plugins/perceive/summary");
        },
        updateConfig(request) {
            return http.post("/api/plugins/perceive/config", request);
        },
        probe(signal) {
            return signal
                ? http.get("/api/plugins/perceive/probe", { signal })
                : http.get("/api/plugins/perceive/probe");
        },
        reloadCalibration(request = {}) {
            return http.post("/api/plugins/perceive/calibration/reload", request);
        },
        getDecisions(query, signal) {
            const options = toDecisionsHttpOptions(query, signal);
            return options
                ? http.get("/api/plugins/perceive/decisions", options)
                : http.get("/api/plugins/perceive/decisions");
        },
        analyze(request) {
            return http.post("/api/plugins/perceive/analyze", request);
        },
        submitFeedback(request) {
            return http.post("/api/plugins/perceive/feedback", request);
        },
        getGrammar(signal) {
            return signal
                ? http.get("/api/plugins/perceive/grammar", { signal })
                : http.get("/api/plugins/perceive/grammar");
        },
    };
}
