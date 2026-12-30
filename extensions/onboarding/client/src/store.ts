import type {
  OnboardingOpenStepResponse,
  OnboardingSeedResponse,
  OnboardingStateResponse,
  OnboardingStepAction,
  OnboardingStepId,
} from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import { createOnboardingClient } from "./api.js";

/** Immutable snapshot emitted by [`OnboardingStore`]. */
export interface OnboardingSnapshot {
  readonly state: OnboardingStateResponse | null;
  readonly loading: boolean;
  readonly mutating: boolean;
  readonly error: string | null;
}

/** Framework-neutral external store caching the workspace First Steps onboarding checklist. */
export interface OnboardingStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): OnboardingSnapshot;
  shouldFetch(http: HostHttpClient): boolean;
  refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
  applyStepAction(
    stepId: OnboardingStepId,
    action: OnboardingStepAction,
    httpOverride?: HostHttpClient,
  ): Promise<OnboardingStateResponse | null>;
  skipStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
  ackStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
  resetStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
  openStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingOpenStepResponse | null>;
  seed(httpOverride?: HostHttpClient): Promise<OnboardingSeedResponse | null>;
  dismiss(httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
  setState(state: OnboardingStateResponse): void;
  reset(): void;
}

const INITIAL_SNAPSHOT: OnboardingSnapshot = Object.freeze({
  state: null,
  loading: false,
  mutating: false,
  error: null,
});

const FALLBACK_LOAD_ERROR = "Failed to load onboarding state";
const FALLBACK_MUTATE_ERROR = "Failed to update onboarding state";

/** Creates a deduplicating, generation-guarded store for `/api/onboarding/*`. */
export function createOnboardingStore(getHttp?: () => HostHttpClient | undefined): OnboardingStore {
  let snapshot: OnboardingSnapshot = INITIAL_SNAPSHOT;
  let lastClient: HostHttpClient | null = null;
  let inFlight: Promise<void> | null = null;
  let generation = 0;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of [...listeners]) {
      listener();
    }
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const getSnapshot = (): OnboardingSnapshot => snapshot;

  const shouldFetch = (http: HostHttpClient): boolean => lastClient !== http || (!snapshot.state && !snapshot.loading && !snapshot.error);

  const reset = (): void => {
    generation += 1;
    lastClient = null;
    inFlight = null;
    snapshot = INITIAL_SNAPSHOT;
    emit();
  };

  const setState = (state: OnboardingStateResponse): void => {
    snapshot = { ...snapshot, state, error: null };
    emit();
  };

  const refresh = (httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void> => {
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

    let request: Promise<OnboardingStateResponse>;
    try {
      request = createOnboardingClient(http).getState(signal);
    } catch (err: unknown) {
      request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_LOAD_ERROR));
    }

    const pending = request
      .then((data) => {
        if (requestGen !== generation) return;
        snapshot = { ...snapshot, state: data, loading: false, error: null };
        inFlight = null;
        emit();
      })
      .catch((err: unknown) => {
        if (requestGen !== generation) return;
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

  const runMutation = async <TResult>(
    httpOverride: HostHttpClient | undefined,
    exec: (http: HostHttpClient) => Promise<{ result: TResult; state: OnboardingStateResponse }>,
  ): Promise<TResult | null> => {
    const http = httpOverride ?? getHttp?.();
    if (!http) return null;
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
    } catch (err: unknown) {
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

  const applyStepAction = (
    stepId: OnboardingStepId,
    action: OnboardingStepAction,
    httpOverride?: HostHttpClient,
  ): Promise<OnboardingStateResponse | null> =>
    runMutation(httpOverride, async (http) => {
      const state = await createOnboardingClient(http).applyStepAction(stepId, action);
      return { result: state, state };
    });

  const skipStep = (stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null> =>
    applyStepAction(stepId, "skip", httpOverride);

  const ackStep = (stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null> =>
    applyStepAction(stepId, "ack", httpOverride);

  const resetStep = (stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null> =>
    applyStepAction(stepId, "reset", httpOverride);

  const openStep = (stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingOpenStepResponse | null> =>
    runMutation(httpOverride, async (http) => {
      const response = await createOnboardingClient(http).openStep(stepId);
      return { result: response, state: response.state };
    });

  const seed = (httpOverride?: HostHttpClient): Promise<OnboardingSeedResponse | null> =>
    runMutation(httpOverride, async (http) => {
      const response = await createOnboardingClient(http).seed();
      return { result: response, state: response.state };
    });

  const dismiss = (httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null> =>
    runMutation(httpOverride, async (http) => {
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
