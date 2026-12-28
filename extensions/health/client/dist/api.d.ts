import type { HealthConfigUpdateRequest, HealthConfigView, HealthPluginSummaryResponse, HealthSaved, HealthUpload } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Health API client backed by the host-injected HTTP port. */
export declare function createHealthClient(http: HostHttpClient): {
    getSummary(signal?: AbortSignal): Promise<HealthPluginSummaryResponse>;
    updateConfig(request: HealthConfigUpdateRequest): Promise<HealthConfigView>;
    uploadDaily(upload: HealthUpload): Promise<HealthSaved>;
};
/** Typed Health API client returned by [`createHealthClient`]. */
export type HealthClient = ReturnType<typeof createHealthClient>;
