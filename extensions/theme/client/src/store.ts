import type { ThemeChange, ThemePage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import { createThemeClient } from "./api.js";
import { toThemePage } from "./model.js";

/** Immutable snapshot emitted by [`ThemeStore`]. */
export interface ThemeSnapshot {
  readonly page: ThemePage | null;
  readonly loading: boolean;
  readonly saving: boolean;
  readonly error: string | null;
}

/** Framework-neutral external store caching the workspace Theme choice and presets. */
export interface ThemeStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ThemeSnapshot;
  shouldFetch(http: HostHttpClient): boolean;
  refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
  setTheme(change: ThemeChange, httpOverride?: HostHttpClient): Promise<ThemePage | null>;
  previewTheme(change: Omit<ThemeChange, "preview">, httpOverride?: HostHttpClient): Promise<ThemePage | null>;
  setPage(page: ThemePage): void;
  reset(): void;
}

const INITIAL_SNAPSHOT: ThemeSnapshot = Object.freeze({
  page: null,
  loading: false,
  saving: false,
  error: null,
});

const FALLBACK_LOAD_ERROR = "Failed to load theme";
const FALLBACK_SAVE_ERROR = "Failed to save theme";

/** Creates a deduplicating, generation-guarded store for `/api/theme`. */
export function createThemeStore(getHttp?: () => HostHttpClient | undefined): ThemeStore {
  let snapshot: ThemeSnapshot = INITIAL_SNAPSHOT;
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

  const getSnapshot = (): ThemeSnapshot => snapshot;

  const shouldFetch = (http: HostHttpClient): boolean => lastClient !== http || (!snapshot.page && !snapshot.loading && !snapshot.error);

  const reset = (): void => {
    generation += 1;
    lastClient = null;
    inFlight = null;
    snapshot = INITIAL_SNAPSHOT;
    emit();
  };

  const setPage = (page: ThemePage): void => {
    snapshot = { ...snapshot, page, error: null };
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

    let request: Promise<ThemePage>;
    try {
      request = createThemeClient(http).getTheme(signal);
    } catch (err: unknown) {
      request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_LOAD_ERROR));
    }

    const pending = request
      .then((data) => {
        if (requestGen !== generation) return;
        snapshot = { ...snapshot, page: data, loading: false, error: null };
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

  const setTheme = async (change: ThemeChange, httpOverride?: HostHttpClient): Promise<ThemePage | null> => {
    const http = httpOverride ?? getHttp?.();
    if (!http) return null;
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
    } catch (err: unknown) {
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

  const previewTheme = (change: Omit<ThemeChange, "preview">, httpOverride?: HostHttpClient): Promise<ThemePage | null> =>
    setTheme({ ...change, preview: true }, httpOverride);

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
