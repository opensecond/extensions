import type { HealthTodaySnapshotView } from "@opensecond/api-types";
/** Formats today's step count against its target, matching Desktop's Health sidebar row. */
export declare function formatHealthStepsLabel(today: Pick<HealthTodaySnapshotView, "steps" | "stepsTarget">): string;
/** Formats today's exercise minutes and open walk task count, matching Desktop's Health sidebar row. */
export declare function formatHealthExerciseLabel(today: Pick<HealthTodaySnapshotView, "exerciseMin" | "openWalkTasks">): string;
/** Returns `true` when today has synced steps or at least one open walk task. */
export declare function hasTodayHealthActivity(today: Pick<HealthTodaySnapshotView, "steps" | "openWalkTasks">): boolean;
