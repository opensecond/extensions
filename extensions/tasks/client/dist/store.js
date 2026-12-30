import { createTasksClient } from "./api.js";
const INITIAL_SNAPSHOT = Object.freeze({
    summary: null,
    loading: false,
    error: null,
});
const FALLBACK_ERROR_MESSAGE = "Failed to load Tasks summary";
/** Creates a deduplicating, stale-client-safe store for the Tasks plugin summary. */
export function createTasksSummaryStore(getHttp) {
    let snapshot = INITIAL_SNAPSHOT;
    let lastClient = null;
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
    const shouldFetch = (http) => lastClient !== http || (!snapshot.summary && !snapshot.loading && !snapshot.error);
    const reset = () => {
        generation += 1;
        lastClient = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const setSummary = (summary) => {
        generation += 1;
        inFlight = null;
        snapshot = { summary: { ...summary }, loading: false, error: null };
        emit();
    };
    const applyOptimisticUpdate = (updater) => {
        const previous = snapshot.summary;
        if (!previous) {
            return () => undefined;
        }
        const baseGeneration = generation;
        const next = { ...updater(previous) };
        snapshot = { ...snapshot, summary: next };
        emit();
        let reverted = false;
        return () => {
            if (reverted || generation !== baseGeneration)
                return;
            reverted = true;
            snapshot = { ...snapshot, summary: previous };
            emit();
        };
    };
    const refresh = (httpOverride, signal) => {
        const http = httpOverride ?? getHttp?.();
        if (!http) {
            return Promise.resolve();
        }
        if (lastClient !== http) {
            generation += 1;
            lastClient = http;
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
            request = createTasksClient(http).getSummary(signal);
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
        applyOptimisticUpdate,
        setSummary,
        reset,
    };
}
