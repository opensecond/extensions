import type { ProactiveFeedbackOutcome, ProactiveStatusView, ProactiveTimelineEntry } from "./model.js";
/** Narrow host HTTP request adapter injected by Desktop or Mobile shells. */
export interface ProactiveApiTransport {
    request<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T>;
}
/** Typed API client for `/api/plugins/proactive/*`. */
export declare class ProactiveApiClient {
    #private;
    constructor(transport: ProactiveApiTransport);
    getStatus(space?: string): Promise<ProactiveStatusView>;
    setEnabled(enabled: boolean): Promise<{
        readonly proactive_enabled: boolean;
    }>;
    listTimeline(space?: string, limit?: number): Promise<{
        readonly entries: readonly ProactiveTimelineEntry[];
    }>;
    recordFeedback(dispatchId: string, outcome: ProactiveFeedbackOutcome, reason?: string): Promise<{
        readonly recorded: boolean;
    }>;
}
