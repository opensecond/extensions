import type { MemoryConfigView, MemorySummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`MemorySummaryStore`]. */
export interface MemorySummarySnapshot {
    readonly summary: MemorySummaryResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Memory plugin summary. */
export interface MemorySummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): MemorySummarySnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: MemoryConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Memory plugin summary. */
export declare function createMemorySummaryStore(getHttp?: () => HostHttpClient | undefined): MemorySummaryStore;
