import type { MemoryConceptLinkView, MemoryConfigUpdateRequest, MemoryConfigView, MemoryConflictResolveRequest, MemoryCueActionRequest, MemoryGraphLinkRequest, MemoryGraphQuery, MemoryGraphResponse, MemoryGroundingQuery, MemoryGroundingResponse, MemoryObservationsQuery, MemoryObservationsResponse, MemoryProfileQuery, MemoryProfileResponse, MemoryRecallSearchRequest, MemoryRecallSearchResponse, MemoryRetentionQuery, MemoryRetentionResponse, MemoryRetentionReviewRequest, MemoryRetentionReviewResponse, MemoryRevisionReceiptView, MemoryRevisionsQuery, MemoryRevisionsResponse, MemorySummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Memory API client backed by the host-injected HTTP port. */
export declare function createMemoryClient(http: HostHttpClient): {
    getSummary(signal?: AbortSignal): Promise<MemorySummaryResponse>;
    getProfile(params?: MemoryProfileQuery, signal?: AbortSignal): Promise<MemoryProfileResponse>;
    updateConfig(request: MemoryConfigUpdateRequest): Promise<MemoryConfigView>;
    searchRecall(request: MemoryRecallSearchRequest, signal?: AbortSignal): Promise<MemoryRecallSearchResponse>;
    mutateCue(request: MemoryCueActionRequest): Promise<MemorySummaryResponse>;
    getObservations(query?: MemoryObservationsQuery, signal?: AbortSignal): Promise<MemoryObservationsResponse>;
    getGrounding(query?: MemoryGroundingQuery, signal?: AbortSignal): Promise<MemoryGroundingResponse>;
    getRevisions(query?: MemoryRevisionsQuery, signal?: AbortSignal): Promise<MemoryRevisionsResponse>;
    resolveConflict(request: MemoryConflictResolveRequest): Promise<MemoryRevisionReceiptView>;
    getGraph(query?: MemoryGraphQuery, signal?: AbortSignal): Promise<MemoryGraphResponse>;
    upsertGraphLink(request: MemoryGraphLinkRequest): Promise<MemoryConceptLinkView>;
    getRetention(query?: MemoryRetentionQuery, signal?: AbortSignal): Promise<MemoryRetentionResponse>;
    reviewRetention(itemId: string, request: MemoryRetentionReviewRequest): Promise<MemoryRetentionReviewResponse>;
};
/** Typed Memory API client returned by [`createMemoryClient`]. */
export type MemoryClient = ReturnType<typeof createMemoryClient>;
