import type { WakeConfigView, WakeSummaryResponse, WakeWindowQuery } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Default range query passed when refreshing the Wake summary store. */
export declare const DEFAULT_WAKE_SUMMARY_QUERY: Readonly<WakeWindowQuery>;
/** Immutable snapshot emitted by [`WakeSummaryStore`]. */
export interface WakeSummarySnapshot {
    readonly summary: WakeSummaryResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Wake plugin summary. */
export interface WakeSummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): WakeSummarySnapshot;
    shouldFetch(http: HostHttpClient, queryOverride?: WakeWindowQuery): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal, queryOverride?: WakeWindowQuery): Promise<void>;
    setConfig(config: WakeConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Wake plugin summary. */
export declare function createWakeSummaryStore(getHttp?: () => HostHttpClient | undefined, defaultQuery?: WakeWindowQuery): WakeSummaryStore;
