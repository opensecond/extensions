import { createDiaryClient } from "./api.js";
import { sortDiaryNotesNewestFirst } from "./model.js";
const INITIAL_SNAPSHOT = Object.freeze({
    notes: Object.freeze([]),
    loaded: false,
    loading: false,
    error: null,
});
const FALLBACK_ERROR_MESSAGE = "Failed to load Diary notes";
/** Creates a deduplicating, generation-guarded store for Diary notes. */
export function createDiaryNotesStore(getHttp) {
    let snapshot = INITIAL_SNAPSHOT;
    let lastClient = null;
    let inFlight = null;
    let generation = 0;
    let dataVersion = 0;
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
    const shouldFetch = (http) => lastClient !== http || (!snapshot.loaded && !snapshot.loading && !snapshot.error);
    const reset = () => {
        generation += 1;
        dataVersion += 1;
        lastClient = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const upsertNote = (note) => {
        dataVersion += 1;
        const exists = snapshot.notes.some((item) => item.uid === note.uid);
        const updated = exists ? snapshot.notes.map((item) => (item.uid === note.uid ? note : item)) : [note, ...snapshot.notes];
        snapshot = {
            ...snapshot,
            notes: sortDiaryNotesNewestFirst(updated),
            loaded: true,
        };
        emit();
    };
    const removeNote = (uid) => {
        if (!snapshot.notes.some((item) => item.uid === uid))
            return;
        dataVersion += 1;
        snapshot = {
            ...snapshot,
            notes: snapshot.notes.filter((item) => item.uid !== uid),
        };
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
        const requestDataVersion = dataVersion;
        snapshot = { ...snapshot, loading: true, error: null };
        emit();
        let request;
        try {
            request = createDiaryClient(http).list(signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
        }
        const pending = request
            .then((page) => {
            if (requestGen !== generation)
                return;
            inFlight = null;
            if (requestDataVersion !== dataVersion) {
                snapshot = { ...snapshot, loading: false, error: null };
            }
            else {
                snapshot = { notes: sortDiaryNotesNewestFirst(page.notes), loaded: true, loading: false, error: null };
            }
            emit();
        })
            .catch((err) => {
            if (requestGen !== generation)
                return;
            inFlight = null;
            snapshot = {
                ...snapshot,
                loading: false,
                error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_ERROR_MESSAGE,
            };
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
        upsertNote,
        removeNote,
        reset,
    };
}
