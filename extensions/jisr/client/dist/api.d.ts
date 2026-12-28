import type { JisrConfigUpdateRequest, JisrConfigView, JisrStatusResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Jisr API client backed by the host-injected HTTP port. */
export declare function createJisrClient(http: HostHttpClient): {
    getStatus(signal?: AbortSignal): Promise<JisrStatusResponse>;
    updateConfig(request: JisrConfigUpdateRequest): Promise<JisrConfigView>;
};
/** Typed Jisr API client returned by [`createJisrClient`]. */
export type JisrClient = ReturnType<typeof createJisrClient>;
