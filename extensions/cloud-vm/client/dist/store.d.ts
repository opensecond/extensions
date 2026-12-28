import type { CloudVmSnapshot } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`CloudVmStore`]. */
export interface CloudVmStoreSnapshot {
    readonly vms: readonly CloudVmSnapshot[];
    readonly loaded: boolean;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching tracked Cloud VMs. */
export interface CloudVmStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): CloudVmStoreSnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    upsertVm(vm: CloudVmSnapshot): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for tracked Cloud VMs. */
export declare function createCloudVmStore(getHttp?: () => HostHttpClient | undefined): CloudVmStore;
