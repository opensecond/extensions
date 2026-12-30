import type { HostHttpClient } from "@opensecond/client-kernel";
import { type TasksSummaryView } from "./api.js";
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
/** Creates a deduplicating, stale-client-safe store for the Tasks plugin summary. */
export declare function createTasksSummaryStore(getHttp?: () => HostHttpClient | undefined): TasksSummaryStore;
