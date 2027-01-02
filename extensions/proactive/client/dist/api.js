/** Typed API client for `/api/plugins/proactive/*`. */
export class ProactiveApiClient {
    #transport;
    constructor(transport) {
        this.#transport = transport;
    }
    getStatus(space = "personal") {
        return this.#transport.request("GET", `/api/plugins/proactive/status?space=${encodeURIComponent(space)}`);
    }
    setEnabled(enabled) {
        return this.#transport.request("POST", "/api/plugins/proactive/toggle", { enabled });
    }
    listTimeline(space = "personal", limit = 40) {
        return this.#transport.request("GET", `/api/plugins/proactive/timeline?space=${encodeURIComponent(space)}&limit=${String(limit)}`);
    }
    recordFeedback(dispatchId, outcome, reason) {
        return this.#transport.request("POST", "/api/plugins/proactive/feedback", {
            dispatch_id: dispatchId,
            outcome,
            ...(reason ? { reason } : {}),
        });
    }
}
