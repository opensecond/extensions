import type { PerceiveAnalyzeRequest, PerceiveAnalyzeResponse, PerceiveCalibrationReloadRequest, PerceiveCalibrationReloadResponse, PerceiveConfigUpdateRequest, PerceiveConfigView, PerceiveDecisionsQuery, PerceiveDecisionsResponse, PerceiveFeedbackRequest, PerceiveFeedbackResponse, PerceiveGrammarResponse, PerceiveProbeResponse, PerceiveSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Perceive API client backed by the host-injected HTTP port. */
export declare function createPerceiveClient(http: HostHttpClient): {
    getSummary(signal?: AbortSignal): Promise<PerceiveSummaryResponse>;
    updateConfig(request: PerceiveConfigUpdateRequest): Promise<PerceiveConfigView>;
    probe(signal?: AbortSignal): Promise<PerceiveProbeResponse>;
    reloadCalibration(request?: PerceiveCalibrationReloadRequest): Promise<PerceiveCalibrationReloadResponse>;
    getDecisions(query?: PerceiveDecisionsQuery, signal?: AbortSignal): Promise<PerceiveDecisionsResponse>;
    analyze(request: PerceiveAnalyzeRequest): Promise<PerceiveAnalyzeResponse>;
    submitFeedback(request: PerceiveFeedbackRequest): Promise<PerceiveFeedbackResponse>;
    getGrammar(signal?: AbortSignal): Promise<PerceiveGrammarResponse>;
};
/** Typed Perceive API client returned by [`createPerceiveClient`]. */
export type PerceiveClient = ReturnType<typeof createPerceiveClient>;
