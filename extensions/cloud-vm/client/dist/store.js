import { createCloudVmClient } from "./api.js";
const INITIAL_SNAPSHOT = Object.freeze({
    vms: Object.freeze([]),
    loaded: false,
    loading: false,
    error: null,
});
const FALLBACK_ERROR_MESSAGE = "Failed to load Cloud VMs";
function sortById(vms) {
    return [...vms].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
/** Creates a deduplicating, generation-guarded store for tracked Cloud VMs. */
export function createCloudVmStore(getHttp) {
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
    const upsertVm = (vm) => {
        dataVersion += 1;
        const exists = snapshot.vms.some((item) => item.id === vm.id);
        const updated = exists ? snapshot.vms.map((item) => (item.id === vm.id ? vm : item)) : [...snapshot.vms, vm];
        snapshot = {
            ...snapshot,
            vms: sortById(updated),
            loaded: true,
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
            request = createCloudVmClient(http).list(signal);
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
                snapshot = { vms: sortById(page.vms), loaded: true, loading: false, error: null };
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
        upsertVm,
        reset,
    };
}
