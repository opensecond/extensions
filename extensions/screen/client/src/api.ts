import type {
  CloseScreenSessionResponse,
  CreateScreenSessionRequest,
  CreateScreenSessionResponse,
  ScreenControlActionRequest,
  ScreenControlActionResponse,
  ScreenSignalRequest,
  ScreenSignalResponse,
} from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/** Creates a typed, zero-I/O Live Screen session API client backed by the host-injected HTTP port. */
export function createScreenSessionClient(http: HostHttpClient) {
  return {
    createScreenSession(request: CreateScreenSessionRequest): Promise<CreateScreenSessionResponse> {
      return http.post<CreateScreenSessionResponse>("/api/screen/sessions", request);
    },
    sendScreenSignal(sessionId: string, request: ScreenSignalRequest): Promise<ScreenSignalResponse> {
      return http.post<ScreenSignalResponse>(`/api/screen/sessions/${encodeURIComponent(sessionId)}/signal`, request);
    },
    takeoverScreenSession(sessionId: string, request: ScreenControlActionRequest): Promise<ScreenControlActionResponse> {
      return http.post<ScreenControlActionResponse>(`/api/screen/sessions/${encodeURIComponent(sessionId)}/takeover`, request);
    },
    handbackScreenSession(sessionId: string, request: ScreenControlActionRequest): Promise<ScreenControlActionResponse> {
      return http.post<ScreenControlActionResponse>(`/api/screen/sessions/${encodeURIComponent(sessionId)}/handback`, request);
    },
    closeScreenSession(sessionId: string): Promise<CloseScreenSessionResponse> {
      return http.delete<CloseScreenSessionResponse>(`/api/screen/sessions/${encodeURIComponent(sessionId)}`);
    },
  };
}

/** Typed Live Screen session API client returned by [`createScreenSessionClient`]. */
export type ScreenSessionClient = ReturnType<typeof createScreenSessionClient>;

/** Optional host-provided overrides for Live Screen session transport operations. */
export type LiveScreenTransportCallbacks = Partial<ScreenSessionClient>;
