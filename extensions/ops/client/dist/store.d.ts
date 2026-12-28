import type { OpsConfigResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`OpsConfigStore`]. */
export interface OpsConfigSnapshot {
    readonly config: OpsConfigResponse | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace Ops plugin configuration. */
export interface OpsConfigStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): OpsConfigSnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    setConfig(config: OpsConfigResponse): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for the Ops plugin configuration. */
export declare function createOpsConfigStore(getHttp?: () => HostHttpClient | undefined): OpsConfigStore;
