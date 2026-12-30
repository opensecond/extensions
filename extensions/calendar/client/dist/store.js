import { createCalendarApiClient } from "./api.js";
const INITIAL_STATE = Object.freeze({
    page: null,
    reminders: Object.freeze([]),
    loading: false,
    error: null,
    lastUpdatedAt: null,
});
/** Creates a framework-neutral generation-guarded calendar store. */
export function createCalendarStore(now = Date.now, defaultHost) {
    let state = INITIAL_STATE;
    let generation = 0;
    const listeners = new Set();
    const emit = (next) => {
        state = next;
        for (const listener of listeners) {
            listener();
        }
    };
    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        async refresh(http, from, to, signal, host) {
            const gen = generation + 1;
            generation = gen;
            emit({ ...state, loading: true, error: null });
            const client = createCalendarApiClient(http, host ?? defaultHost);
            try {
                const [page, scheduled] = await Promise.all([client.getCalendar(from, to, signal), client.listScheduled(signal)]);
                if (gen !== generation)
                    return;
                emit({
                    page,
                    reminders: scheduled.items,
                    loading: false,
                    error: null,
                    lastUpdatedAt: now(),
                });
            }
            catch (err) {
                if (gen !== generation)
                    return;
                emit({
                    ...state,
                    loading: false,
                    error: err instanceof Error ? err.message : "Failed to load calendar",
                });
            }
        },
        reset() {
            generation += 1;
            emit(INITIAL_STATE);
        },
    };
}
