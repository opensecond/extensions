import type { CalendarPage, ScheduledItem } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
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
    refresh(http: HostHttpClient, from: string, to: string, signal?: AbortSignal): Promise<void>;
    reset(): void;
}
/** Creates a framework-neutral generation-guarded calendar store. */
export declare function createCalendarStore(now?: () => number): CalendarStore;
