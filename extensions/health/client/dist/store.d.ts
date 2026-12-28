import type { HealthConfigView, HealthPluginSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`HealthSummaryStore`]. */
export interface HealthSummarySnapshot {
    readonly summary: HealthPluginSummaryResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Health plugin summary. */
export interface HealthSummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): HealthSummarySnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: HealthConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Health plugin summary. */
export declare function createHealthSummaryStore(getHttp?: () => HostHttpClient | undefined): HealthSummaryStore;
