import type { CloseScreenSessionResponse, CreateScreenSessionRequest, CreateScreenSessionResponse, ScreenControlActionRequest, ScreenControlActionResponse, ScreenSignalRequest, ScreenSignalResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Live Screen session API client backed by the host-injected HTTP port. */
export declare function createScreenSessionClient(http: HostHttpClient): {
    createScreenSession(request: CreateScreenSessionRequest): Promise<CreateScreenSessionResponse>;
    sendScreenSignal(sessionId: string, request: ScreenSignalRequest): Promise<ScreenSignalResponse>;
    takeoverScreenSession(sessionId: string, request: ScreenControlActionRequest): Promise<ScreenControlActionResponse>;
    handbackScreenSession(sessionId: string, request: ScreenControlActionRequest): Promise<ScreenControlActionResponse>;
    closeScreenSession(sessionId: string): Promise<CloseScreenSessionResponse>;
};
/** Typed Live Screen session API client returned by [`createScreenSessionClient`]. */
export type ScreenSessionClient = ReturnType<typeof createScreenSessionClient>;
/** Optional host-provided overrides for Live Screen session transport operations. */
export type LiveScreenTransportCallbacks = Partial<ScreenSessionClient>;
