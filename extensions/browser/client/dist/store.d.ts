import type { BrowserSession } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Storage key used to persist this device's stable browser control identifier. */
export declare const BROWSER_DEVICE_STORAGE_KEY = "opensecond.browserDevice";
/** Minimal async key-value storage contract used to persist a browser device identifier. */
export interface BrowserDeviceStorage {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
}
/**
 * Creates a memoized async resolver returning this device's persisted browser identifier,
 * generating and persisting a new UUID on first access when absent.
 */
export declare function createBrowserDeviceIdResolver(storage: BrowserDeviceStorage, generateUuid: () => string, key?: string): () => Promise<string>;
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
