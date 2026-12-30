import type { CalendarPage, ScheduledItem } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import { createCalendarApiClient, type CalendarHostCallbacks } from "./api.js";

/** Immutable snapshot emitted by [`CalendarStore`]. */
export interface CalendarStoreState {
  readonly page: CalendarPage | null;
  readonly reminders: readonly ScheduledItem[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly lastUpdatedAt: number | null;
}

/** Generation-guarded external store caching calendar pages and reminders. */
export interface CalendarStore {
  getState(): CalendarStoreState;
  subscribe(listener: () => void): () => void;
  refresh(http: HostHttpClient, from: string, to: string, signal?: AbortSignal, host?: CalendarHostCallbacks): Promise<void>;
  reset(): void;
}

const INITIAL_STATE: CalendarStoreState = Object.freeze({
  page: null,
  reminders: Object.freeze([]),
  loading: false,
  error: null,
  lastUpdatedAt: null,
});

/** Creates a framework-neutral generation-guarded calendar store. */
export function createCalendarStore(now: () => number = Date.now, defaultHost?: CalendarHostCallbacks): CalendarStore {
  let state: CalendarStoreState = INITIAL_STATE;
  let generation = 0;
  const listeners = new Set<() => void>();

  const emit = (next: CalendarStoreState): void => {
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
        if (gen !== generation) return;
        emit({
          page,
          reminders: scheduled.items,
          loading: false,
          error: null,
          lastUpdatedAt: now(),
        });
      } catch (err) {
        if (gen !== generation) return;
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
