import type { BrowserInfo, BrowserInput, BrowserSession } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Builds the cache-busted relative path for the latest browser frame JPEG. */
export declare function browserFramePath(t: number): string;
/** Creates a typed, zero-I/O Browser API client backed by the host-injected HTTP port. */
export declare function createBrowserClient(http: HostHttpClient): {
    session(device: string, signal?: AbortSignal): Promise<BrowserSession>;
    input(input: BrowserInput): Promise<BrowserInfo>;
    framePath(t: number): string;
};
/** Typed Browser API client returned by [`createBrowserClient`]. */
export type BrowserClient = ReturnType<typeof createBrowserClient>;
