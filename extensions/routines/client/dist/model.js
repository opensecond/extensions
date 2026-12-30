const WEEKDAY_SHORT_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_MINUTE_RE = /^(\d{1,2}):(\d{2})$/;
/** Parses an `HH:MM` 24-hour clock string into minutes since midnight, or `null` when invalid. */
export function parseClockMinutes(raw) {
    const match = HOUR_MINUTE_RE.exec(raw.trim());
    if (!match)
        return null;
    const hourText = match[1];
    const minText = match[2];
    if (hourText === undefined || minText === undefined)
        return null;
    const hour = Number(hourText);
    const minute = Number(minText);
    if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
        return null;
    }
    return hour * 60 + minute;
}
/** Formats a routine cadence matching backend wording (`daily 08:30`, `weekly, Sat 20:00`). */
export function formatRoutineCadence(routine) {
    if (routine.day === undefined) {
        return `daily ${routine.at}`;
    }
    const dayLabel = WEEKDAY_SHORT_NAMES[routine.day];
    return dayLabel ? `weekly, ${dayLabel} ${routine.at}` : `weekly ${routine.at}`;
}
/** Formats a quiet-hours policy summary for headers and metric rows. */
export function formatQuietHoursSummary(quiet) {
    if (!quiet || quiet.from.trim().length === 0 || quiet.to.trim().length === 0) {
        return "Off";
    }
    return `${quiet.from}–${quiet.to}`;
}
/** Evaluates whether a local `HH:MM` time falls inside a quiet-hours window (handles overnight spans). */
export function isWithinQuietHours(quiet, localTime) {
    if (!quiet)
        return false;
    const from = parseClockMinutes(quiet.from);
    const to = parseClockMinutes(quiet.to);
    const now = parseClockMinutes(localTime);
    if (from === null || to === null || now === null || from === to)
        return false;
    if (from < to) {
        return now >= from && now < to;
    }
    return now >= from || now < to;
}
/** Filters `GET /api/scheduled` items to routines only. */
export function filterRoutineItems(items) {
    return items.filter((item) => item.kind === "routine");
}
/** Partitions `GET /api/scheduled` items by kind for structured rendering. */
export function partitionScheduledItems(items) {
    const routines = [];
    const watches = [];
    const checkins = [];
    const other = [];
    for (const item of items) {
        if (item.kind === "routine") {
            routines.push(item);
        }
        else if (item.kind === "watch") {
            watches.push(item);
        }
        else if (item.kind === "checkin") {
            checkins.push(item);
        }
        else {
            other.push(item);
        }
    }
    return { routines, watches, checkins, other };
}
/** Formats a scheduled item's cadence/next-run summary line. */
export function formatScheduledMeta(item) {
    if (item.repeat && item.nextAt) {
        return `${item.repeat} · next ${item.nextAt}`;
    }
    if (item.repeat)
        return item.repeat;
    if (item.nextAt)
        return `Next ${item.nextAt}`;
    return "No upcoming run";
}
/** Maps a scheduled item kind to its semantic badge tone. */
export function getScheduledKindTone(kind) {
    if (kind === "routine")
        return "success";
    if (kind === "watch" || kind === "checkin")
        return "warn";
    return "neutral";
}
