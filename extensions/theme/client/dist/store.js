import { createThemeClient } from "./api.js";
import { toThemePage } from "./model.js";
const INITIAL_SNAPSHOT = Object.freeze({
    page: null,
    loading: false,
    saving: false,
    error: null,
});
const FALLBACK_LOAD_ERROR = "Failed to load theme";
const FALLBACK_SAVE_ERROR = "Failed to save theme";
/** Creates a deduplicating, generation-guarded store for `/api/theme`. */
export function createThemeStore(getHttp) {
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
    const shouldFetch = (http) => lastClient !== http || (!snapshot.page && !snapshot.loading && !snapshot.error);
    const reset = () => {
        generation += 1;
        lastClient = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const setPage = (page) => {
        snapshot = { ...snapshot, page, error: null };
        emit();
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
            request = createThemeClient(http).getTheme(signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_LOAD_ERROR));
        }
        const pending = request
            .then((data) => {
            if (requestGen !== generation)
                return;
            snapshot = { ...snapshot, page: data, loading: false, error: null };
            inFlight = null;
            emit();
        })
            .catch((err) => {
            if (requestGen !== generation)
                return;
            snapshot = {
                ...snapshot,
                loading: false,
                error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_LOAD_ERROR,
            };
            inFlight = null;
            emit();
        });
        inFlight = pending;
        return pending;
    };
    const setTheme = async (change, httpOverride) => {
        const http = httpOverride ?? getHttp?.();
        if (!http)
            return null;
        generation += 1;
        const requestGen = generation;
        snapshot = { ...snapshot, saving: true, error: null };
        emit();
        try {
            const reply = await createThemeClient(http).setTheme(change);
            const nextPage = toThemePage(reply);
            if (requestGen === generation) {
                snapshot = {
                    ...snapshot,
                    page: change.preview ? snapshot.page : nextPage,
                    saving: false,
                    error: null,
                };
                emit();
            }
            return nextPage;
        }
        catch (err) {
            if (requestGen === generation) {
                snapshot = {
                    ...snapshot,
                    saving: false,
                    error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_SAVE_ERROR,
                };
                emit();
            }
            return null;
        }
    };
    const previewTheme = (change, httpOverride) => setTheme({ ...change, preview: true }, httpOverride);
    return {
        subscribe,
        getSnapshot,
        shouldFetch,
        refresh,
        setTheme,
        previewTheme,
        setPage,
        reset,
    };
}
