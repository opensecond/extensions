import type { DarkConfigUpdateRequest, DarkConfigView, DarkSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Dark Room API client backed by the host-injected HTTP port. */
export declare function createDarkClient(http: HostHttpClient): {
    getSummary(signal?: AbortSignal): Promise<DarkSummaryResponse>;
    updateConfig(request: DarkConfigUpdateRequest): Promise<DarkConfigView>;
};
/** Typed Dark Room API client returned by [`createDarkClient`]. */
export type DarkClient = ReturnType<typeof createDarkClient>;
