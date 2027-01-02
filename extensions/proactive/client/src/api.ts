import type { ProactiveFeedbackOutcome, ProactiveStatusView, ProactiveTimelineEntry } from "./model.js";

/** Narrow host HTTP request adapter injected by Desktop or Mobile shells. */
export interface ProactiveApiTransport {
  request<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T>;
}

/** Typed API client for `/api/plugins/proactive/*`. */
export class ProactiveApiClient {
  readonly #transport: ProactiveApiTransport;

  constructor(transport: ProactiveApiTransport) {
    this.#transport = transport;
  }

  getStatus(space = "personal"): Promise<ProactiveStatusView> {
    return this.#transport.request("GET", `/api/plugins/proactive/status?space=${encodeURIComponent(space)}`);
  }

  setEnabled(enabled: boolean): Promise<{ readonly proactive_enabled: boolean }> {
    return this.#transport.request("POST", "/api/plugins/proactive/toggle", { enabled });
  }

  listTimeline(space = "personal", limit = 40): Promise<{ readonly entries: readonly ProactiveTimelineEntry[] }> {
    return this.#transport.request(
      "GET",
      `/api/plugins/proactive/timeline?space=${encodeURIComponent(space)}&limit=${String(limit)}`,
    );
  }

  recordFeedback(dispatchId: string, outcome: ProactiveFeedbackOutcome, reason?: string): Promise<{ readonly recorded: boolean }> {
    return this.#transport.request("POST", "/api/plugins/proactive/feedback", {
      dispatch_id: dispatchId,
      outcome,
      ...(reason ? { reason } : {}),
    });
  }
}
