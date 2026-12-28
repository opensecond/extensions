import type { JisrConfigView, JisrStatusResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`JisrStatusStore`]. */
export interface JisrStatusSnapshot {
    readonly status: JisrStatusResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Jisr plugin status. */
export interface JisrStatusStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): JisrStatusSnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: JisrConfigView): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Jisr plugin status. */
export declare function createJisrStatusStore(getHttp?: () => HostHttpClient | undefined): JisrStatusStore;
