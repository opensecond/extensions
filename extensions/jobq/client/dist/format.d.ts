import type { JobRowDto, MachineTileDto, QueueSummaryDto } from "./model.js";
/** Formats a duration in milliseconds concisely (`45s`, `3m`, `1h 12m`). */
export declare function formatDurationMs(ms: number): string;
/** Formats an absolute timestamp as `HH:MM` in UTC or local time string. */
export declare function formatClockHm(tsMs: number): string;
/** Formats the top one-line health summary bar. */
export declare function formatSummaryLine(summary: QueueSummaryDto): string;
/** Formats a machine's cores-held status line (amber when past budget). */
export declare function formatCoresHeld(machine: MachineTileDto): {
    readonly label: string;
    readonly over: boolean;
};
/** Formats a machine's real-load (`threads busy`) status line. */
export declare function formatThreadsBusy(machine: MachineTileDto): {
    readonly label: string;
    readonly over: boolean;
};
/** Returns missing capabilities offered by at least one peer machine in the fleet. */
export declare function missingPeerCapabilities(machine: MachineTileDto, allMachines: readonly MachineTileDto[]): readonly {
    readonly name: string;
    readonly why: string;
}[];
/** Returns capabilities that drifted from healthy to unhealthy (`lostSinceMs` set). */
export declare function lostCapabilities(machine: MachineTileDto): readonly {
    readonly name: string;
    readonly lostAt: string;
    readonly why: string;
}[];
/** Formats a running job's elapsed vs expected p90 timing line. */
export declare function formatRunningTiming(job: JobRowDto, nowMs: number): {
    readonly label: string;
    readonly overTime: boolean;
};
/** Formats a waiting job's likely placement and ETA line. */
export declare function formatWaitingPlan(job: JobRowDto): string;
/** Formats a terminal job's outcome pill label and tone. */
export declare function formatOutcome(job: JobRowDto): {
    readonly label: string;
    readonly tone: "ok" | "warn" | "error" | "muted";
};
