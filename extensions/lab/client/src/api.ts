import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";
import type { LabLabel, LabLabelRequest, LabLabels, LabReplay, LabReplayRequest, LabScoreboard, LabTrace, LabTraceQuery } from "./model.js";

/** Canonical server API endpoints owned by the Lab extension. */
export const LAB_API_PATHS = {
  trace: "/api/lab/trace",
  labels: "/api/lab/labels",
  scoreboard: "/api/lab/scoreboard",
  replay: "/api/lab/replay",
} as const;

/** Typed Lab API client surface consumed by host shells and desktop views. */
export interface LabApiClient {
  getTrace(query?: LabTraceQuery, signal?: AbortSignal): Promise<LabTrace>;
  listLabels(signal?: AbortSignal): Promise<LabLabels>;
  labelReceipt(request: LabLabelRequest): Promise<LabLabel>;
  getScoreboard(days?: number, signal?: AbortSignal): Promise<LabScoreboard>;
  replay(request: LabReplayRequest): Promise<LabReplay>;
}

function toTraceHttpOptions(query?: LabTraceQuery, signal?: AbortSignal): HostHttpOptions | undefined {
  const params: Record<string, HostQueryValue> = {};
  if (query?.stage !== undefined) params.stage = query.stage;
  if (query?.q !== undefined) params.q = query.q;
  if (query?.anomalies !== undefined) params.anomalies = query.anomalies;
  if (query?.unlabeled !== undefined) params.unlabeled = query.unlabeled;
  if (query?.decisions !== undefined) params.decisions = query.decisions;
  if (query?.message !== undefined) params.message = query.message;
  if (query?.days !== undefined) params.days = query.days;
  if (query?.limit !== undefined) params.limit = query.limit;

  const hasParams = Object.keys(params).length > 0;
  if (!hasParams && !signal) return undefined;
  return {
    ...(hasParams ? { query: params } : {}),
    ...(signal ? { signal } : {}),
  };
}

function toScoreboardHttpOptions(days?: number, signal?: AbortSignal): HostHttpOptions | undefined {
  const hasDays = days !== undefined;
  if (!hasDays && !signal) return undefined;
  return {
    ...(hasDays ? { query: { days } } : {}),
    ...(signal ? { signal } : {}),
  };
}

/** Creates a typed, zero-I/O Lab API client backed by the host-injected HTTP port. */
export function createLabClient(http: HostHttpClient): LabApiClient {
  return {
    getTrace(query?: LabTraceQuery, signal?: AbortSignal): Promise<LabTrace> {
      const options = toTraceHttpOptions(query, signal);
      return options ? http.get<LabTrace>(LAB_API_PATHS.trace, options) : http.get<LabTrace>(LAB_API_PATHS.trace);
    },
    listLabels(signal?: AbortSignal): Promise<LabLabels> {
      return signal ? http.get<LabLabels>(LAB_API_PATHS.labels, { signal }) : http.get<LabLabels>(LAB_API_PATHS.labels);
    },
    labelReceipt(request: LabLabelRequest): Promise<LabLabel> {
      return http.post<LabLabel>(LAB_API_PATHS.labels, request);
    },
    getScoreboard(days?: number, signal?: AbortSignal): Promise<LabScoreboard> {
      const options = toScoreboardHttpOptions(days, signal);
      return options ? http.get<LabScoreboard>(LAB_API_PATHS.scoreboard, options) : http.get<LabScoreboard>(LAB_API_PATHS.scoreboard);
    },
    replay(request: LabReplayRequest): Promise<LabReplay> {
      return http.post<LabReplay>(LAB_API_PATHS.replay, request);
    },
  };
}
