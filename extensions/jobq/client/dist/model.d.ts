/** Priority tier for queued batch jobs. */
export type JobPriority = "top" | "high" | "normal" | "background";
/** Coarse job category. */
export type JobKind = "check" | "unit" | "spec" | "build" | "measure" | "gate" | "mobile" | "custom";
/** Lifecycle state of a job. */
export type JobState = "queued" | "running" | "done" | "failed" | "cancelled" | "lost";
/** Single-source diagnostic explaining why a machine did not start a waiting job now. */
export interface MachineBlocker {
    readonly machine: string;
    readonly code: string;
    readonly reason: string;
    readonly clearsAtMs?: number | null;
    readonly coresHere?: number | null;
}
/** Detailed host capability probe state. */
export interface CapabilityDetailDto {
    readonly ok: boolean;
    readonly why: string;
    readonly checkedAtMs: number;
    readonly lostSinceMs?: number | null;
}
/** Live machine tile in `GET /api/plugins/jobq/state`. */
export interface MachineTileDto {
    readonly machine: string;
    readonly place: string;
    readonly enabled: boolean;
    readonly online: boolean;
    readonly lastSeenMs?: number | null;
    readonly os?: string | null;
    readonly arch?: string | null;
    readonly coreBudget: number;
    readonly coresHeld: number;
    readonly threadsBusy?: number | null;
    readonly loadMax?: number | null;
    readonly browsersUsed: number;
    readonly browserMax: number;
    readonly gpuPagesUsed: number;
    readonly gpuPagesMax: number;
    readonly drainingForJobId?: string | null;
    readonly drainBoundMs?: number | null;
    readonly memoryPressureBlocked: boolean;
    readonly memoryPressureUntilMs?: number | null;
    readonly memoryPressureReason?: string | null;
    readonly pace: number;
    readonly paceSource: string;
    readonly likelyNext: number;
    readonly capabilities: readonly string[];
    readonly capabilityDetails: Readonly<Record<string, CapabilityDetailDto>>;
    readonly neverCaps: readonly string[];
    readonly diskFreeBytes?: number | null;
    readonly ramAvailableBytes?: number | null;
    readonly ramTotalBytes?: number | null;
}
/** Unified running, waiting, or finished job row. */
export interface JobRowDto {
    readonly id: string;
    readonly title: string;
    readonly command: string;
    readonly lane: string;
    readonly priority: JobPriority;
    readonly kind: JobKind;
    readonly state: JobState;
    readonly coresAsk: number;
    readonly coresReserved: number;
    readonly coresSource: string;
    readonly minutesAsk: number;
    readonly estP90Ms: number;
    readonly timeSource: string;
    readonly machine?: string | null;
    readonly plannedStartMs?: number | null;
    readonly plannedEndMs?: number | null;
    readonly startedAtMs?: number | null;
    readonly endedAtMs?: number | null;
    readonly createdAtMs: number;
    readonly exitCode?: number | null;
    readonly outcomeReason?: string | null;
    readonly needs: readonly string[];
    readonly prefers: readonly string[];
    readonly gpuGranted: boolean;
    readonly gpuPages?: number | null;
    readonly exclusive: boolean;
    readonly pinMachine?: string | null;
    readonly afterJobId?: string | null;
    readonly afterEndJobId?: string | null;
    readonly sameMachineAs?: string | null;
    readonly cpuCores?: number | null;
    readonly peakCores?: number | null;
    readonly noCpuSinceMs?: number | null;
    readonly artifactReady: boolean;
    readonly whyNotNow?: string | null;
    readonly whyNotElsewhere: readonly MachineBlocker[];
}
/** Top summary counters and alert pills. */
export interface QueueSummaryDto {
    readonly running: number;
    readonly waiting: number;
    readonly overTime: number;
    readonly likelyHung: number;
    readonly alerts: readonly string[];
    readonly paceReference?: string | null;
}
/** Fairness lane chip state. */
export interface LaneSummaryDto {
    readonly lane: string;
    readonly paused: boolean;
    readonly running: number;
    readonly waiting: number;
}
/** Unified live queue state returned by `GET /api/plugins/jobq/state`. */
export interface JobqStateResponse {
    readonly generatedAtMs: number;
    readonly summary: QueueSummaryDto;
    readonly machines: readonly MachineTileDto[];
    readonly running: readonly JobRowDto[];
    readonly waiting: readonly JobRowDto[];
    readonly lanes: readonly LaneSummaryDto[];
    readonly history: readonly JobRowDto[];
}
/** Request payload for `POST /api/plugins/jobq/jobs`. */
export interface JobSubmitRequest {
    readonly lane?: string;
    readonly priority?: JobPriority;
    readonly kind?: JobKind;
    readonly mode?: "clean_commit" | "workspace_snapshot";
    readonly repo?: string;
    readonly commitSha?: string;
    readonly refHint?: string;
    readonly workspacePath?: string;
    readonly patchBase64?: string;
    readonly command: string;
    readonly needs?: readonly string[];
    readonly prefers?: readonly string[];
    readonly cores: number;
    readonly minutes: number;
    readonly maxMinutes?: number;
    readonly gpuPages?: number;
    readonly exclusive?: boolean;
    readonly pinMachine?: string;
    readonly afterJobId?: string;
    readonly afterEndJobId?: string;
    readonly sameMachineAs?: string;
    readonly replaceKey?: string;
    readonly keepGlobs?: readonly string[];
}
/** Patch payload for `PATCH /api/plugins/jobq/machines/{name}`. */
export interface MachineConfigPatch {
    readonly enabled?: boolean;
    readonly coreBudget?: number;
    readonly loadMax?: number;
    readonly browserMax?: number;
    readonly gpuPages?: number;
    readonly overbookAfterSecs?: number;
    readonly overbookExtraCores?: number;
    readonly neverCaps?: readonly string[];
    readonly speedSeed?: number;
}
/** Response from `GET /api/plugins/jobq/jobs/{id}/log`. */
export interface JobLogResponse {
    readonly id: string;
    readonly log: string;
}
