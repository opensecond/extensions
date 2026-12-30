import type { ScheduledItem } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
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
/** Creates a deduplicating, generation-guarded store for scheduled routines and controls. */
export declare function createRoutinesStore(getHttp?: () => HostHttpClient | undefined): RoutinesStore;
