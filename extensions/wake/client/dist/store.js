import { createWakeClient } from "./api.js";
/** Default range query passed when refreshing the Wake summary store. */
export const DEFAULT_WAKE_SUMMARY_QUERY = Object.freeze({ days: 7 });
const INITIAL_SNAPSHOT = Object.freeze({
    summary: null,
    loading: false,
    error: null,
});
const FALLBACK_ERROR_MESSAGE = "Failed to load Wake summary";
function toQueryKey(query) {
    return `${query.days ?? ""}:${query.limit ?? ""}`;
}
function cloneQuery(query) {
    return {
        ...(query.days !== undefined ? { days: query.days } : {}),
        ...(query.limit !== undefined ? { limit: query.limit } : {}),
    };
}
/** Creates a deduplicating, generation-guarded store for the Wake plugin summary. */
export function createWakeSummaryStore(getHttp, defaultQuery = DEFAULT_WAKE_SUMMARY_QUERY) {
    const baseQuery = cloneQuery(defaultQuery);
    let snapshot = INITIAL_SNAPSHOT;
    let lastClient = null;
    let lastQueryKey = null;
    let inFlight = null;
    let generation = 0;
    const listeners = new Set();
    const emit = () => {
        for (const listener of [...listeners]) {
            listener();
        }
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };
    const getSnapshot = () => snapshot;
    const resolveQuery = (queryOverride) => (queryOverride ? cloneQuery(queryOverride) : baseQuery);
    const shouldFetch = (http, queryOverride) => {
        const queryKey = toQueryKey(resolveQuery(queryOverride));
        return lastClient !== http || lastQueryKey !== queryKey || (!snapshot.summary && !snapshot.loading && !snapshot.error);
    };
    const reset = () => {
        generation += 1;
        lastClient = null;
        lastQueryKey = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const setConfig = (config) => {
        if (!snapshot.summary)
            return;
        snapshot = {
            ...snapshot,
            summary: {
                ...snapshot.summary,
                config: {
                    ...config,
                    alwaysWakeKinds: [...config.alwaysWakeKinds],
                },
            },
        };
        emit();
    };
    const refresh = (httpOverride, signal, queryOverride) => {
        const http = httpOverride ?? getHttp?.();
        if (!http) {
            return Promise.resolve();
        }
        const effectiveQuery = resolveQuery(queryOverride);
        const queryKey = toQueryKey(effectiveQuery);
        if (lastClient !== http || lastQueryKey !== queryKey) {
            generation += 1;
            lastClient = http;
            lastQueryKey = queryKey;
            inFlight = null;
        }
        if (inFlight) {
            return inFlight;
        }
        generation += 1;
        const requestGen = generation;
        snapshot = { ...snapshot, loading: true, error: null };
        emit();
        let request;
        try {
            request = createWakeClient(http).getSummary(effectiveQuery, signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
        }
        const pending = request
            .then((data) => {
            if (requestGen !== generation)
                return;
            snapshot = { summary: data, loading: false, error: null };
            inFlight = null;
            emit();
        })
            .catch((err) => {
            if (requestGen !== generation)
                return;
            snapshot = {
                ...snapshot,
                loading: false,
                error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_ERROR_MESSAGE,
            };
            inFlight = null;
            emit();
        });
        inFlight = pending;
        return pending;
    };
    return {
        subscribe,
        getSnapshot,
        shouldFetch,
        refresh,
        setConfig,
        reset,
    };
}
