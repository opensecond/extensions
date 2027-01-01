import type { HostHttpClient } from "@opensecond/client-kernel";
import type { LabLabel, LabLabelRequest, LabLabels, LabReplay, LabReplayRequest, LabScoreboard, LabTrace, LabTraceQuery } from "./model.js";
/** Canonical server API endpoints owned by the Lab extension. */
export declare const LAB_API_PATHS: {
    readonly trace: "/api/lab/trace";
    readonly labels: "/api/lab/labels";
    readonly scoreboard: "/api/lab/scoreboard";
    readonly replay: "/api/lab/replay";
};
/** Typed Lab API client surface consumed by host shells and desktop views. */
export interface LabApiClient {
    getTrace(query?: LabTraceQuery, signal?: AbortSignal): Promise<LabTrace>;
    listLabels(signal?: AbortSignal): Promise<LabLabels>;
    labelReceipt(request: LabLabelRequest): Promise<LabLabel>;
    getScoreboard(days?: number, signal?: AbortSignal): Promise<LabScoreboard>;
    replay(request: LabReplayRequest): Promise<LabReplay>;
}
/** Creates a typed, zero-I/O Lab API client backed by the host-injected HTTP port. */
export declare function createLabClient(http: HostHttpClient): LabApiClient;
