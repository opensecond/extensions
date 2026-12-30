import type { ScheduledItem } from "@opensecond/api-types";
/** Visual tone hints for scheduled routine and quiet-hours badges. */
export type RoutinesBadgeTone = "success" | "warn" | "neutral";
/** Client-side representation of a daily or weekly routine matching the backend `Routine` struct. */
export interface RoutineEntry {
    readonly at: string;
    readonly what: string;
    /** Weekday (`0` = Sunday .. `6` = Saturday); omitted for daily routines. */
    readonly day?: number;
    readonly enabled?: boolean;
}
/** Quiet-hours window matching the backend `Quiet` struct (`HH:MM` local times). */
export interface QuietHoursWindow {
    readonly from: string;
    readonly to: string;
}
/** Grouped view of items returned by `GET /api/scheduled`. */
export interface PartitionedScheduledItems {
    readonly routines: readonly ScheduledItem[];
    readonly watches: readonly ScheduledItem[];
    readonly checkins: readonly ScheduledItem[];
    readonly other: readonly ScheduledItem[];
}
/** Parses an `HH:MM` 24-hour clock string into minutes since midnight, or `null` when invalid. */
export declare function parseClockMinutes(raw: string): number | null;
/** Formats a routine cadence matching backend wording (`daily 08:30`, `weekly, Sat 20:00`). */
export declare function formatRoutineCadence(routine: Pick<RoutineEntry, "at" | "day">): string;
/** Formats a quiet-hours policy summary for headers and metric rows. */
export declare function formatQuietHoursSummary(quiet: QuietHoursWindow | null | undefined): string;
/** Evaluates whether a local `HH:MM` time falls inside a quiet-hours window (handles overnight spans). */
export declare function isWithinQuietHours(quiet: QuietHoursWindow | null | undefined, localTime: string): boolean;
/** Filters `GET /api/scheduled` items to routines only. */
export declare function filterRoutineItems(items: readonly ScheduledItem[]): ScheduledItem[];
/** Partitions `GET /api/scheduled` items by kind for structured rendering. */
export declare function partitionScheduledItems(items: readonly ScheduledItem[]): PartitionedScheduledItems;
/** Formats a scheduled item's cadence/next-run summary line. */
export declare function formatScheduledMeta(item: Pick<ScheduledItem, "repeat" | "nextAt">): string;
/** Maps a scheduled item kind to its semantic badge tone. */
export declare function getScheduledKindTone(kind: string): RoutinesBadgeTone;
