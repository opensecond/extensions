import type { DarkConfigView, DarkSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`DarkSummaryStore`]. */
export interface DarkSummarySnapshot {
    readonly summary: DarkSummaryResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Dark Room plugin summary. */
export interface DarkSummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): DarkSummarySnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: DarkConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Dark Room plugin summary. */
export declare function createDarkSummaryStore(getHttp?: () => HostHttpClient | undefined): DarkSummaryStore;
