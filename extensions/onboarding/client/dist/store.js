import { createOnboardingClient } from "./api.js";
const INITIAL_SNAPSHOT = Object.freeze({
    state: null,
    loading: false,
    mutating: false,
    error: null,
});
const FALLBACK_LOAD_ERROR = "Failed to load onboarding state";
const FALLBACK_MUTATE_ERROR = "Failed to update onboarding state";
/** Creates a deduplicating, generation-guarded store for `/api/onboarding/*`. */
export function createOnboardingStore(getHttp) {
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
    const shouldFetch = (http) => lastClient !== http || (!snapshot.state && !snapshot.loading && !snapshot.error);
    const reset = () => {
        generation += 1;
        lastClient = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const setState = (state) => {
        snapshot = { ...snapshot, state, error: null };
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
            request = createOnboardingClient(http).getState(signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_LOAD_ERROR));
        }
        const pending = request
            .then((data) => {
            if (requestGen !== generation)
                return;
            snapshot = { ...snapshot, state: data, loading: false, error: null };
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
    const runMutation = async (httpOverride, exec) => {
        const http = httpOverride ?? getHttp?.();
        if (!http)
            return null;
        generation += 1;
        const requestGen = generation;
        snapshot = { ...snapshot, mutating: true, error: null };
        emit();
        try {
            const { result, state } = await exec(http);
            if (requestGen === generation) {
                snapshot = { ...snapshot, state, mutating: false, error: null };
                emit();
            }
            return result;
        }
        catch (err) {
            if (requestGen === generation) {
                snapshot = {
                    ...snapshot,
                    mutating: false,
                    error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_MUTATE_ERROR,
                };
                emit();
            }
            return null;
        }
    };
    const applyStepAction = (stepId, action, httpOverride) => runMutation(httpOverride, async (http) => {
        const state = await createOnboardingClient(http).applyStepAction(stepId, action);
        return { result: state, state };
    });
    const skipStep = (stepId, httpOverride) => applyStepAction(stepId, "skip", httpOverride);
    const ackStep = (stepId, httpOverride) => applyStepAction(stepId, "ack", httpOverride);
    const resetStep = (stepId, httpOverride) => applyStepAction(stepId, "reset", httpOverride);
    const openStep = (stepId, httpOverride) => runMutation(httpOverride, async (http) => {
        const response = await createOnboardingClient(http).openStep(stepId);
        return { result: response, state: response.state };
    });
    const seed = (httpOverride) => runMutation(httpOverride, async (http) => {
        const response = await createOnboardingClient(http).seed();
        return { result: response, state: response.state };
    });
    const dismiss = (httpOverride) => runMutation(httpOverride, async (http) => {
        const state = await createOnboardingClient(http).dismiss();
        return { result: state, state };
    });
    return {
        subscribe,
        getSnapshot,
        shouldFetch,
        refresh,
        applyStepAction,
        skipStep,
        ackStep,
        resetStep,
        openStep,
        seed,
        dismiss,
        setState,
        reset,
    };
}
