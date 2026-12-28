import type {
  CloseScreenSessionResponse,
  CloudVmActionResponse,
  CloudVmSleepRequest,
  CloudVmWakeRequest,
  CloudVmsPage,
  CreateScreenSessionRequest,
  CreateScreenSessionResponse,
  ScreenControlActionRequest,
  ScreenControlActionResponse,
  ScreenSignalRequest,
  ScreenSignalResponse,
} from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/** Creates a typed, zero-I/O Cloud VM API client backed by the host-injected HTTP port. */
export function createCloudVmClient(http: HostHttpClient) {
  return {
    list(signal?: AbortSignal): Promise<CloudVmsPage> {
      return signal ? http.get<CloudVmsPage>("/api/cloud/vms", { signal }) : http.get<CloudVmsPage>("/api/cloud/vms");
    },
    wake(id: string, request: CloudVmWakeRequest = {}): Promise<CloudVmActionResponse> {
      return http.post<CloudVmActionResponse>(`/api/cloud/vms/${encodeURIComponent(id)}/wake`, request);
    },
    sleep(id: string, request: CloudVmSleepRequest = {}): Promise<CloudVmActionResponse> {
      return http.post<CloudVmActionResponse>(`/api/cloud/vms/${encodeURIComponent(id)}/sleep`, request);
    },
  };
}

/** Typed Cloud VM API client returned by [`createCloudVmClient`]. */
export type CloudVmClient = ReturnType<typeof createCloudVmClient>;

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
