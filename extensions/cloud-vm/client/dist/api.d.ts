import type { CloudVmActionResponse, CloudVmSleepRequest, CloudVmWakeRequest, CloudVmsPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Cloud VM API client backed by the host-injected HTTP port. */
export declare function createCloudVmClient(http: HostHttpClient): {
    list(signal?: AbortSignal): Promise<CloudVmsPage>;
    wake(id: string, request?: CloudVmWakeRequest): Promise<CloudVmActionResponse>;
    sleep(id: string, request?: CloudVmSleepRequest): Promise<CloudVmActionResponse>;
};
/** Typed Cloud VM API client returned by [`createCloudVmClient`]. */
export type CloudVmClient = ReturnType<typeof createCloudVmClient>;
