import type { CompactConfigUpdate, CompactReceiptsResponse, CompactSettings, CompactStats, CompactSummary } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Window query parameters accepted by `/api/plugins/compact/stats` and `/api/plugins/compact/receipts`. */
export interface CompactWindowQuery {
    readonly days?: number;
    readonly limit?: number;
}
/** Creates a typed, zero-I/O Compact API client backed by the host-injected HTTP port. */
export declare function createCompactClient(http: HostHttpClient): {
    getSummary(signal?: AbortSignal): Promise<CompactSummary>;
    getStats(query?: CompactWindowQuery, signal?: AbortSignal): Promise<CompactStats>;
    getReceipts(query?: CompactWindowQuery, signal?: AbortSignal): Promise<CompactReceiptsResponse>;
    updateConfig(request: CompactConfigUpdate): Promise<CompactSettings>;
};
/** Typed Compact API client returned by [`createCompactClient`]. */
export type CompactClient = ReturnType<typeof createCompactClient>;
