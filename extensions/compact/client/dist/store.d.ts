import type { CompactSettings, CompactSummary } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`CompactSummaryStore`]. */
export interface CompactSummarySnapshot {
    readonly summary: CompactSummary | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Compact plugin summary. */
export interface CompactSummaryStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): CompactSummarySnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setSettings(settings: CompactSettings): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Compact plugin summary. */
export declare function createCompactSummaryStore(getHttp?: () => HostHttpClient | undefined): CompactSummaryStore;
