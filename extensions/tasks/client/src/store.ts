import type { HostHttpClient } from "@opensecond/client-kernel";
import { createTasksClient, type TasksSummaryView } from "./api.js";

/** Immutable snapshot emitted by [`TasksSummaryStore`]. */
export interface TasksSummarySnapshot {
  readonly summary: TasksSummaryView | null;
  readonly loading: boolean;
  readonly error: string | null;
}

/** Function updating a [`TasksSummaryView`] optimistically. */
export type TasksSummaryUpdater = (current: TasksSummaryView) => TasksSummaryView;

/** Framework-neutral external store caching the workspace Tasks summary. */
export interface TasksSummaryStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): TasksSummarySnapshot;
  shouldFetch(http: HostHttpClient): boolean;
  refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
  applyOptimisticUpdate(updater: TasksSummaryUpdater): () => void;
  setSummary(summary: TasksSummaryView): void;
  reset(): void;
}

const INITIAL_SNAPSHOT: TasksSummarySnapshot = Object.freeze({
  summary: null,
  loading: false,
  error: null,
});

const FALLBACK_ERROR_MESSAGE = "Failed to load Tasks summary";

/** Creates a deduplicating, stale-client-safe store for the Tasks plugin summary. */
export function createTasksSummaryStore(getHttp?: () => HostHttpClient | undefined): TasksSummaryStore {
  let snapshot: TasksSummarySnapshot = INITIAL_SNAPSHOT;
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

  const getSnapshot = (): TasksSummarySnapshot => snapshot;

  const shouldFetch = (http: HostHttpClient): boolean => lastClient !== http || (!snapshot.summary && !snapshot.loading && !snapshot.error);

  const reset = (): void => {
    generation += 1;
    lastClient = null;
    inFlight = null;
    snapshot = INITIAL_SNAPSHOT;
    emit();
  };

  const setSummary = (summary: TasksSummaryView): void => {
    generation += 1;
    inFlight = null;
    snapshot = { summary: { ...summary }, loading: false, error: null };
    emit();
  };

  const applyOptimisticUpdate = (updater: TasksSummaryUpdater): (() => void) => {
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
      if (reverted || generation !== baseGeneration) return;
      reverted = true;
      snapshot = { ...snapshot, summary: previous };
      emit();
    };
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

    let request: Promise<TasksSummaryView>;
    try {
      request = createTasksClient(http).getSummary(signal);
    } catch (err: unknown) {
      request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
    }

    const pending = request
      .then((data) => {
        if (requestGen !== generation) return;
        snapshot = { summary: data, loading: false, error: null };
        inFlight = null;
        emit();
      })
      .catch((err: unknown) => {
        if (requestGen !== generation) return;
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
