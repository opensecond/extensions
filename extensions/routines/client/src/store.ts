import type { ScheduledItem, ScheduledPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import { createRoutinesClient } from "./api.js";
import type { QuietHoursWindow } from "./model.js";

/** Immutable snapshot emitted by [`RoutinesStore`]. */
export interface RoutinesSnapshot {
  readonly items: readonly ScheduledItem[];
  readonly loaded: boolean;
  readonly loading: boolean;
  readonly mutating: boolean;
  readonly error: string | null;
  readonly quietHours: QuietHoursWindow | null;
}

/** Framework-neutral external store caching scheduled routines, watches, check-ins, and quiet hours. */
export interface RoutinesStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): RoutinesSnapshot;
  shouldFetch(http: HostHttpClient): boolean;
  refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
  stopWatch(watchId: number, httpOverride?: HostHttpClient): Promise<boolean>;
  cancelCheckin(at: string, httpOverride?: HostHttpClient): Promise<boolean>;
  setItems(items: readonly ScheduledItem[]): void;
  setQuietHours(quietHours: QuietHoursWindow | null): void;
  reset(): void;
}

const INITIAL_SNAPSHOT: RoutinesSnapshot = Object.freeze({
  items: Object.freeze([]),
  loaded: false,
  loading: false,
  mutating: false,
  error: null,
  quietHours: null,
});

const FALLBACK_LOAD_ERROR = "Failed to load routines and schedule";
const FALLBACK_MUTATE_ERROR = "Failed to update scheduled item";

/** Creates a deduplicating, generation-guarded store for scheduled routines and controls. */
export function createRoutinesStore(getHttp?: () => HostHttpClient | undefined): RoutinesStore {
  let snapshot: RoutinesSnapshot = INITIAL_SNAPSHOT;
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

  const getSnapshot = (): RoutinesSnapshot => snapshot;

  const shouldFetch = (http: HostHttpClient): boolean => lastClient !== http || (!snapshot.loaded && !snapshot.loading && !snapshot.error);

  const reset = (): void => {
    generation += 1;
    lastClient = null;
    inFlight = null;
    snapshot = INITIAL_SNAPSHOT;
    emit();
  };

  const setItems = (items: readonly ScheduledItem[]): void => {
    snapshot = { ...snapshot, items: [...items], loaded: true, error: null };
    emit();
  };

  const setQuietHours = (quietHours: QuietHoursWindow | null): void => {
    snapshot = { ...snapshot, quietHours: quietHours ? { ...quietHours } : null };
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

    let request: Promise<ScheduledPage>;
    try {
      request = createRoutinesClient(http).getScheduled(signal);
    } catch (err: unknown) {
      request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_LOAD_ERROR));
    }

    const pending = request
      .then((page) => {
        if (requestGen !== generation) return;
        snapshot = { ...snapshot, items: page.items, loaded: true, loading: false, error: null };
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

  const stopWatch = async (watchId: number, httpOverride?: HostHttpClient): Promise<boolean> => {
    const http = httpOverride ?? getHttp?.();
    if (!http) return false;
    generation += 1;
    const requestGen = generation;
    snapshot = { ...snapshot, mutating: true, error: null };
    emit();
    try {
      await createRoutinesClient(http).stopWatch(watchId);
      if (requestGen === generation) {
        snapshot = {
          ...snapshot,
          items: snapshot.items.filter((item) => item.watch !== watchId),
          mutating: false,
          error: null,
        };
        emit();
      }
      return true;
    } catch (err: unknown) {
      if (requestGen === generation) {
        snapshot = {
          ...snapshot,
          mutating: false,
          error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_MUTATE_ERROR,
        };
        emit();
      }
      return false;
    }
  };

  const cancelCheckin = async (at: string, httpOverride?: HostHttpClient): Promise<boolean> => {
    const http = httpOverride ?? getHttp?.();
    if (!http) return false;
    generation += 1;
    const requestGen = generation;
    snapshot = { ...snapshot, mutating: true, error: null };
    emit();
    try {
      await createRoutinesClient(http).cancelCheckin(at);
      if (requestGen === generation) {
        snapshot = {
          ...snapshot,
          items: snapshot.items.filter((item) => item.checkin !== at),
          mutating: false,
          error: null,
        };
        emit();
      }
      return true;
    } catch (err: unknown) {
      if (requestGen === generation) {
        snapshot = {
          ...snapshot,
          mutating: false,
          error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_MUTATE_ERROR,
        };
        emit();
      }
      return false;
    }
  };

  return {
    subscribe,
    getSnapshot,
    shouldFetch,
    refresh,
    stopWatch,
    cancelCheckin,
    setItems,
    setQuietHours,
    reset,
  };
}
