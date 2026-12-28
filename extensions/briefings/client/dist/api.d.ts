import type { BriefingsConfigUpdateRequest, BriefingsConfigView, BriefingsDigestGenerateRequest, BriefingsDigestResponse, BriefingsSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Briefings API client backed by the host-injected HTTP port. */
export declare function createBriefingsClient(http: HostHttpClient): {
    getSummary(signal?: AbortSignal): Promise<BriefingsSummaryResponse>;
    updateConfig(request: BriefingsConfigUpdateRequest): Promise<BriefingsConfigView>;
    generateDigest(request: BriefingsDigestGenerateRequest): Promise<BriefingsDigestResponse>;
};
/** Typed Briefings API client returned by [`createBriefingsClient`]. */
export type BriefingsClient = ReturnType<typeof createBriefingsClient>;
