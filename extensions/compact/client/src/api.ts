import type { CompactConfigUpdate, CompactReceiptsResponse, CompactSettings, CompactStats, CompactSummary } from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";

/** Window query parameters accepted by `/api/plugins/compact/stats` and `/api/plugins/compact/receipts`. */
export interface CompactWindowQuery {
  readonly days?: number;
  readonly limit?: number;
}

function toCompactHttpOptions(query?: CompactWindowQuery, signal?: AbortSignal): HostHttpOptions | undefined {
  const params: Record<string, HostQueryValue> = {};
  if (query?.days !== undefined) {
    params.days = query.days;
  }
  if (query?.limit !== undefined) {
    params.limit = query.limit;
  }
  const hasParams = Object.keys(params).length > 0;
  if (!hasParams && !signal) {
    return undefined;
  }
  return {
    ...(hasParams ? { query: params } : {}),
    ...(signal ? { signal } : {}),
  };
}

/** Creates a typed, zero-I/O Compact API client backed by the host-injected HTTP port. */
export function createCompactClient(http: HostHttpClient) {
  return {
    getSummary(signal?: AbortSignal): Promise<CompactSummary> {
      return signal
        ? http.get<CompactSummary>("/api/plugins/compact/summary", { signal })
        : http.get<CompactSummary>("/api/plugins/compact/summary");
    },
    getStats(query?: CompactWindowQuery, signal?: AbortSignal): Promise<CompactStats> {
      const options = toCompactHttpOptions(query, signal);
      return options ? http.get<CompactStats>("/api/plugins/compact/stats", options) : http.get<CompactStats>("/api/plugins/compact/stats");
    },
    getReceipts(query?: CompactWindowQuery, signal?: AbortSignal): Promise<CompactReceiptsResponse> {
      const options = toCompactHttpOptions(query, signal);
      return options
        ? http.get<CompactReceiptsResponse>("/api/plugins/compact/receipts", options)
        : http.get<CompactReceiptsResponse>("/api/plugins/compact/receipts");
    },
    updateConfig(request: CompactConfigUpdate): Promise<CompactSettings> {
      return http.post<CompactSettings>("/api/plugins/compact/config", request);
    },
  };
}

/** Typed Compact API client returned by [`createCompactClient`]. */
export type CompactClient = ReturnType<typeof createCompactClient>;
