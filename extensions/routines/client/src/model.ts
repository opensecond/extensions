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

const WEEKDAY_SHORT_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const HOUR_MINUTE_RE = /^(\d{1,2}):(\d{2})$/;

/** Parses an `HH:MM` 24-hour clock string into minutes since midnight, or `null` when invalid. */
export function parseClockMinutes(raw: string): number | null {
  const match = HOUR_MINUTE_RE.exec(raw.trim());
  if (!match) return null;
  const hourText = match[1];
  const minText = match[2];
  if (hourText === undefined || minText === undefined) return null;
  const hour = Number(hourText);
  const minute = Number(minText);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return hour * 60 + minute;
}

/** Formats a routine cadence matching backend wording (`daily 08:30`, `weekly, Sat 20:00`). */
export function formatRoutineCadence(routine: Pick<RoutineEntry, "at" | "day">): string {
  if (routine.day === undefined) {
    return `daily ${routine.at}`;
  }
  const dayLabel = WEEKDAY_SHORT_NAMES[routine.day];
  return dayLabel ? `weekly, ${dayLabel} ${routine.at}` : `weekly ${routine.at}`;
}

/** Formats a quiet-hours policy summary for headers and metric rows. */
export function formatQuietHoursSummary(quiet: QuietHoursWindow | null | undefined): string {
  if (!quiet || quiet.from.trim().length === 0 || quiet.to.trim().length === 0) {
    return "Off";
  }
  return `${quiet.from}–${quiet.to}`;
}

/** Evaluates whether a local `HH:MM` time falls inside a quiet-hours window (handles overnight spans). */
export function isWithinQuietHours(quiet: QuietHoursWindow | null | undefined, localTime: string): boolean {
  if (!quiet) return false;
  const from = parseClockMinutes(quiet.from);
  const to = parseClockMinutes(quiet.to);
  const now = parseClockMinutes(localTime);
  if (from === null || to === null || now === null || from === to) return false;
  if (from < to) {
    return now >= from && now < to;
  }
  return now >= from || now < to;
}

/** Filters `GET /api/scheduled` items to routines only. */
export function filterRoutineItems(items: readonly ScheduledItem[]): ScheduledItem[] {
  return items.filter((item) => item.kind === "routine");
}

/** Partitions `GET /api/scheduled` items by kind for structured rendering. */
export function partitionScheduledItems(items: readonly ScheduledItem[]): PartitionedScheduledItems {
  const routines: ScheduledItem[] = [];
  const watches: ScheduledItem[] = [];
  const checkins: ScheduledItem[] = [];
  const other: ScheduledItem[] = [];
  for (const item of items) {
    if (item.kind === "routine") {
      routines.push(item);
    } else if (item.kind === "watch") {
      watches.push(item);
    } else if (item.kind === "checkin") {
      checkins.push(item);
    } else {
      other.push(item);
    }
  }
  return { routines, watches, checkins, other };
}

/** Formats a scheduled item's cadence/next-run summary line. */
export function formatScheduledMeta(item: Pick<ScheduledItem, "repeat" | "nextAt">): string {
  if (item.repeat && item.nextAt) {
    return `${item.repeat} · next ${item.nextAt}`;
  }
  if (item.repeat) return item.repeat;
  if (item.nextAt) return `Next ${item.nextAt}`;
  return "No upcoming run";
}

/** Maps a scheduled item kind to its semantic badge tone. */
export function getScheduledKindTone(kind: string): RoutinesBadgeTone {
  if (kind === "routine") return "success";
  if (kind === "watch" || kind === "checkin") return "warn";
  return "neutral";
}
