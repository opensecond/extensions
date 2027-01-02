import type { HostHttpClient } from "@opensecond/client-kernel";
import type {
  JobLogResponse,
  JobPriority,
  JobRowDto,
  JobSubmitRequest,
  JobqStateResponse,
  LaneSummaryDto,
  MachineConfigPatch,
} from "./model.js";

/** Canonical server API endpoints owned by the Job Queue extension. */
export const JOBQ_API_PATHS = {
  state: "/api/plugins/jobq/state",
  events: "/api/plugins/jobq/events",
  jobs: "/api/plugins/jobq/jobs",
  job: (id: string) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}`,
  cancel: (id: string) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/cancel`,
  priority: (id: string) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/priority`,
  log: (id: string) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/log`,
  artifacts: (id: string) => `/api/plugins/jobq/jobs/${encodeURIComponent(id)}/artifacts`,
  machine: (name: string) => `/api/plugins/jobq/machines/${encodeURIComponent(name)}`,
  lane: (lane: string) => `/api/plugins/jobq/lanes/${encodeURIComponent(lane)}`,
} as const;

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
export function createJobqClient(http: HostHttpClient): JobqApiClient {
  return {
    getState(refresh?: boolean, signal?: AbortSignal): Promise<JobqStateResponse> {
      const hasQuery = refresh === true;
      if (!hasQuery && !signal) {
        return http.get<JobqStateResponse>(JOBQ_API_PATHS.state);
      }
      return http.get<JobqStateResponse>(JOBQ_API_PATHS.state, {
        ...(hasQuery ? { query: { refresh: "1" } } : {}),
        ...(signal ? { signal } : {}),
      });
    },
    submitJob(request: JobSubmitRequest): Promise<JobRowDto> {
      return http.post<JobRowDto>(JOBQ_API_PATHS.jobs, request);
    },
    getJob(id: string, signal?: AbortSignal): Promise<JobRowDto> {
      return signal ? http.get<JobRowDto>(JOBQ_API_PATHS.job(id), { signal }) : http.get<JobRowDto>(JOBQ_API_PATHS.job(id));
    },
    cancelJob(id: string): Promise<JobRowDto> {
      return http.post<JobRowDto>(JOBQ_API_PATHS.cancel(id), {});
    },
    setPriority(id: string, priority: JobPriority): Promise<JobRowDto> {
      return http.post<JobRowDto>(JOBQ_API_PATHS.priority(id), { priority });
    },
    getLog(id: string, signal?: AbortSignal): Promise<JobLogResponse> {
      return signal ? http.get<JobLogResponse>(JOBQ_API_PATHS.log(id), { signal }) : http.get<JobLogResponse>(JOBQ_API_PATHS.log(id));
    },
    patchMachine(name: string, patch: MachineConfigPatch): Promise<unknown> {
      return http.patch<unknown>(JOBQ_API_PATHS.machine(name), patch);
    },
    patchLane(lane: string, paused: boolean): Promise<LaneSummaryDto> {
      return http.patch<LaneSummaryDto>(JOBQ_API_PATHS.lane(lane), { paused });
    },
  };
}
