import type { WakeConfigUpdate, WakeConfigView, WakeFitApplyRequest, WakeFitApplyResponse, WakeFitResponse, WakeReceiptsResponse, WakeSummaryResponse, WakeWindowQuery } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Wake API client backed by the host-injected HTTP port. */
export declare function createWakeClient(http: HostHttpClient): {
    getSummary(query?: WakeWindowQuery, signal?: AbortSignal): Promise<WakeSummaryResponse>;
    getReceipts(query?: WakeWindowQuery, signal?: AbortSignal): Promise<WakeReceiptsResponse>;
    getFit(query?: WakeWindowQuery, signal?: AbortSignal): Promise<WakeFitResponse>;
    applyFit(request?: WakeFitApplyRequest): Promise<WakeFitApplyResponse>;
    updateConfig(request: WakeConfigUpdate): Promise<WakeConfigView>;
};
/** Typed Wake API client returned by [`createWakeClient`]. */
export type WakeClient = ReturnType<typeof createWakeClient>;
