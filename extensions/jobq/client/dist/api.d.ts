import type { HostHttpClient } from "@opensecond/client-kernel";
import type { JobLogResponse, JobPriority, JobRowDto, JobSubmitRequest, JobqStateResponse, LaneSummaryDto, MachineConfigPatch } from "./model.js";
/** Canonical server API endpoints owned by the Job Queue extension. */
export declare const JOBQ_API_PATHS: {
    readonly state: "/api/plugins/jobq/state";
    readonly events: "/api/plugins/jobq/events";
    readonly jobs: "/api/plugins/jobq/jobs";
    readonly job: (id: string) => string;
    readonly cancel: (id: string) => string;
    readonly priority: (id: string) => string;
    readonly log: (id: string) => string;
    readonly artifacts: (id: string) => string;
    readonly machine: (name: string) => string;
    readonly lane: (lane: string) => string;
};
/** Typed Job Queue API client backed by the host-injected HTTP transport. */
export interface JobqApiClient {
    getState(refresh?: boolean, signal?: AbortSignal): Promise<JobqStateResponse>;
    submitJob(request: JobSubmitRequest): Promise<JobRowDto>;
    getJob(id: string, signal?: AbortSignal): Promise<JobRowDto>;
    cancelJob(id: string): Promise<JobRowDto>;
    setPriority(id: string, priority: JobPriority): Promise<JobRowDto>;
    getLog(id: string, signal?: AbortSignal): Promise<JobLogResponse>;
    patchMachine(name: string, patch: MachineConfigPatch): Promise<unknown>;
    patchLane(lane: string, paused: boolean): Promise<LaneSummaryDto>;
}
/** Creates a framework-neutral Job Queue API client. */
export declare function createJobqClient(http: HostHttpClient): JobqApiClient;
