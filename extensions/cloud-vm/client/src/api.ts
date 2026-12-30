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

/** Host-injected Live Screen session transport callbacks (canonical REST client lives in `@opensecond/ext-screen`). */
export interface LiveScreenTransportCallbacks {
  readonly createScreenSession?: (request: CreateScreenSessionRequest) => Promise<CreateScreenSessionResponse>;
  readonly sendScreenSignal?: (sessionId: string, request: ScreenSignalRequest) => Promise<ScreenSignalResponse>;
  readonly takeoverScreenSession?: (sessionId: string, request: ScreenControlActionRequest) => Promise<ScreenControlActionResponse>;
  readonly handbackScreenSession?: (sessionId: string, request: ScreenControlActionRequest) => Promise<ScreenControlActionResponse>;
  readonly closeScreenSession?: (sessionId: string) => Promise<CloseScreenSessionResponse>;
}
