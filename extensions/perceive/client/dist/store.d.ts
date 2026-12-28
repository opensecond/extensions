import type { PerceiveConfigView, PerceiveSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`PerceiveSummaryStore`]. */
export interface PerceiveSummarySnapshot {
    readonly summary: PerceiveSummaryResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Perceive plugin summary. */
export interface PerceiveSummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): PerceiveSummarySnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: PerceiveConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Perceive plugin summary. */
export declare function createPerceiveSummaryStore(getHttp?: () => HostHttpClient | undefined): PerceiveSummaryStore;
