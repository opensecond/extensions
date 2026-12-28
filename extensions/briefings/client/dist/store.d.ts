import type { BriefingsConfigView, BriefingsSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`BriefingsSummaryStore`]. */
export interface BriefingsSummarySnapshot {
    readonly summary: BriefingsSummaryResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Briefings plugin summary. */
export interface BriefingsSummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): BriefingsSummarySnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: BriefingsConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Briefings plugin summary. */
export declare function createBriefingsSummaryStore(getHttp?: () => HostHttpClient | undefined): BriefingsSummaryStore;
