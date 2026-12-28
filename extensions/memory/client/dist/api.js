function buildGetOptions(query, signal) {
    let cleanQuery;
    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value !== undefined) {
                if (!cleanQuery) {
                    cleanQuery = {};
                }
                cleanQuery[key] = value;
            }
        }
    }
    if (!cleanQuery && !signal) {
        return undefined;
    }
    return {
        ...(cleanQuery ? { query: cleanQuery } : {}),
        ...(signal ? { signal } : {}),
    };
}
/** Creates a typed, zero-I/O Memory API client backed by the host-injected HTTP port. */
export function createMemoryClient(http) {
    return {
        getSummary(signal) {
            return signal
                ? http.get("/api/plugins/memory/summary", { signal })
                : http.get("/api/plugins/memory/summary");
        },
        getProfile(params, signal) {
            const options = buildGetOptions(params ? { ...params } : undefined, signal);
            return options
                ? http.get("/api/plugins/memory/profile", options)
                : http.get("/api/plugins/memory/profile");
        },
        updateConfig(request) {
            return http.post("/api/plugins/memory/config", request);
        },
        searchRecall(request, signal) {
            return signal
                ? http.post("/api/plugins/memory/search", request, { signal })
                : http.post("/api/plugins/memory/search", request);
        },
        mutateCue(request) {
            return http.post("/api/plugins/memory/cues", request);
        },
        getObservations(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options
                ? http.get("/api/plugins/memory/observations", options)
                : http.get("/api/plugins/memory/observations");
        },
        getGrounding(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options
                ? http.get("/api/plugins/memory/grounding", options)
                : http.get("/api/plugins/memory/grounding");
        },
        getRevisions(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options
                ? http.get("/api/plugins/memory/revisions", options)
                : http.get("/api/plugins/memory/revisions");
        },
        resolveConflict(request) {
            return http.post("/api/plugins/memory/conflicts/resolve", request);
        },
        getGraph(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options
                ? http.get("/api/plugins/memory/graph", options)
                : http.get("/api/plugins/memory/graph");
        },
        upsertGraphLink(request) {
            return http.post("/api/plugins/memory/graph/links", request);
        },
        getRetention(query, signal) {
            const options = buildGetOptions(query ? { ...query } : undefined, signal);
            return options
                ? http.get("/api/plugins/memory/retention", options)
                : http.get("/api/plugins/memory/retention");
        },
        reviewRetention(itemId, request) {
            return http.post(`/api/plugins/memory/retention/${encodeURIComponent(itemId)}/review`, request);
        },
    };
}
