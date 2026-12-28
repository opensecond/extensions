import type { BrowserSession } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable per-device snapshot emitted by [`BrowserSessionStore`]. */
export interface BrowserDeviceSessionSnapshot {
    readonly device: string;
    readonly session: BrowserSession | null;
    readonly loading: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching remote Browser sessions keyed by device id. */
export interface BrowserSessionStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(device: string): BrowserDeviceSessionSnapshot;
    shouldFetch(device: string, http: HostHttpClient): boolean;
    refresh(device: string, httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<BrowserSession | null>;
    refreshAllLoaded(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    getLoadedDevices(): readonly string[];
    setSession(device: string, session: BrowserSession | null): void;
    reset(): void;
}
/** Creates a per-device deduplicating, generation-guarded store for remote Browser sessions. */
export declare function createBrowserSessionStore(getHttp?: () => HostHttpClient | undefined): BrowserSessionStore;
