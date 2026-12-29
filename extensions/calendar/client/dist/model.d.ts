import type { CalendarEvent, CalendarPage } from "@opensecond/api-types";
export declare const HOUR_HEIGHT_PX = 58;
export declare const WEEKDAYS_MON_START: readonly ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export type CalendarMode = "day" | "week" | "month";
export type CalendarHue = "lead" | "coder" | "scout" | "everyday" | "guard";
/** Signature disc colors for each calendar hue (kept pure with zero `@opensecond/design-tokens` runtime dependency). */
export declare const CALENDAR_HUE_COLORS: Readonly<Record<CalendarHue, string>>;
/** One calendar in the Calendars column. */
export interface CalendarSource {
    readonly name: string;
    readonly hue: CalendarHue;
    readonly meta?: string;
    readonly hiddenByDefault?: boolean;
}
/** An account and the calendars it brings. */
export interface CalendarAccount {
    readonly id: string;
    readonly label: string;
    readonly provider?: string;
    readonly icon: "globe" | "calendar" | "message";
    readonly calendars: readonly CalendarSource[];
}
/** Per-calendar rules shown in the rules card. Only `show` is active in live mode today. */
export interface CalendarRules {
    readonly show: boolean;
    readonly busy: boolean;
    readonly defaultTarget: boolean;
    readonly suggest: boolean;
    readonly workingHours: boolean;
    readonly fridayFree: boolean;
}
/** Default rules applied to calendars with no overrides. */
export declare const DEFAULT_CALENDAR_RULES: CalendarRules;
/** Placed event geometry and conflict flag for day/week grid rendering. */
export interface PlacedEvent {
    readonly event: CalendarEvent;
    readonly startHour: number;
    readonly endHour: number;
    readonly column: number;
    readonly columns: number;
    readonly hasConflict: boolean;
    readonly topPx: number;
    readonly heightPx: number;
    readonly leftPct: number;
    readonly widthPct: number;
}
/** Parsed result of a natural-language quick-add line. */
export interface QuickAddParse {
    readonly title: string;
    readonly day: string | null;
    readonly start: string | null;
    readonly end: string | null;
    readonly place: string | null;
}
/** Formats a local `Date` as `YYYY-MM-DD`. */
export declare function formatIsoDay(d: Date): string;
/** Parses a `YYYY-MM-DD` string into a local midnight `Date`. */
export declare function parseIsoDay(iso: string): Date;
/** Returns a local midnight `Date` shifted by `delta` calendar days. */
export declare function addDays(d: Date, delta: number): Date;
/** Shifts a `Date` by `delta` months, clamping to the target month's last valid day. */
export declare function addMonthsClamped(d: Date, delta: number): Date;
/** Computes Monday-start day arrays for day, week, and month calendar views. */
export declare function buildCalendarRange(mode: CalendarMode, anchor: Date): {
    days: Date[];
    from: string;
    to: string;
    title: string;
};
/** DST-safe local wall-clock hour placement on `[day 00:00, nextDay 00:00)`. */
export declare function wallClockBoundsForDay(event: CalendarEvent, day: Date): {
    startHour: number;
    endHour: number;
} | null;
/** Greedy interval column packing, returning conflict flags per overlapping cluster. */
export declare function layoutDayEvents(events: readonly CalendarEvent[], day: Date): PlacedEvent[];
/** Reads a natural-language quick-add line into title, optional day, time, and place. */
export declare function parseQuickAdd(text: string, from: Date): QuickAddParse;
/** Formats the parsed quick-add day/time chip (e.g. `"Thu Dec 24 · 12:30–1:30 PM"`). */
export declare function quickAddWhen(parse: QuickAddParse): string | null;
/** Returns the display hex color for a calendar hue. */
export declare function calendarColor(hue: CalendarHue): string;
/** Groups a live workspace's calendars under a single group (until server metadata exposes accounts). */
export declare function liveCalendarAccounts(events: readonly CalendarEvent[]): CalendarAccount[];
/** Looks up the display hue assigned to a calendar name. */
export declare function eventHue(accounts: readonly CalendarAccount[], calendar: string): CalendarHue;
/** Demo calendar accounts matching the W5.1 reference frame. */
export declare const DEMO_CALENDAR_ACCOUNTS: readonly CalendarAccount[];
/** The demo opens on the week of Monday, December 21, 2026. */
export declare const DEMO_CALENDAR_ANCHOR: Date;
/** Demo calendar page matching the W5.1 reference frame. */
export declare const DEMO_CALENDAR_PAGE: CalendarPage;
/** Demo rules shown on the Northstar calendar. */
export declare const DEMO_RULES: CalendarRules;
/** Demo quick-add line matching the W5.1 reference frame. */
export declare const DEMO_QUICK_ADD = "Lunch with Sam Thursday 12:30 at Tilikum Place";
