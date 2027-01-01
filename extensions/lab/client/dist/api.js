/** Canonical server API endpoints owned by the Lab extension. */
export const LAB_API_PATHS = {
    trace: "/api/lab/trace",
    labels: "/api/lab/labels",
    scoreboard: "/api/lab/scoreboard",
    replay: "/api/lab/replay",
};
function toTraceHttpOptions(query, signal) {
    const params = {};
    if (query?.stage !== undefined)
        params.stage = query.stage;
    if (query?.q !== undefined)
        params.q = query.q;
    if (query?.anomalies !== undefined)
        params.anomalies = query.anomalies;
    if (query?.unlabeled !== undefined)
        params.unlabeled = query.unlabeled;
    if (query?.decisions !== undefined)
        params.decisions = query.decisions;
    if (query?.message !== undefined)
        params.message = query.message;
    if (query?.days !== undefined)
        params.days = query.days;
    if (query?.limit !== undefined)
        params.limit = query.limit;
    const hasParams = Object.keys(params).length > 0;
    if (!hasParams && !signal)
        return undefined;
    return {
        ...(hasParams ? { query: params } : {}),
        ...(signal ? { signal } : {}),
    };
}
function toScoreboardHttpOptions(days, signal) {
    const hasDays = days !== undefined;
    if (!hasDays && !signal)
        return undefined;
    return {
        ...(hasDays ? { query: { days } } : {}),
        ...(signal ? { signal } : {}),
    };
}
/** Creates a typed, zero-I/O Lab API client backed by the host-injected HTTP port. */
export function createLabClient(http) {
    return {
        getTrace(query, signal) {
            const options = toTraceHttpOptions(query, signal);
            return options ? http.get(LAB_API_PATHS.trace, options) : http.get(LAB_API_PATHS.trace);
        },
        listLabels(signal) {
            return signal ? http.get(LAB_API_PATHS.labels, { signal }) : http.get(LAB_API_PATHS.labels);
        },
        labelReceipt(request) {
            return http.post(LAB_API_PATHS.labels, request);
        },
        getScoreboard(days, signal) {
            const options = toScoreboardHttpOptions(days, signal);
            return options ? http.get(LAB_API_PATHS.scoreboard, options) : http.get(LAB_API_PATHS.scoreboard);
        },
        replay(request) {
            return http.post(LAB_API_PATHS.replay, request);
        },
    };
}
