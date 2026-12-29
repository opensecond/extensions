import type { CalendarEvent, CalendarPage } from "@opensecond/api-types";

export const HOUR_HEIGHT_PX = 58;
export const WEEKDAYS_MON_START = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export type CalendarMode = "day" | "week" | "month";

export type CalendarHue = "lead" | "coder" | "scout" | "everyday" | "guard";

/** Signature disc colors for each calendar hue (kept pure with zero `@opensecond/design-tokens` runtime dependency). */
export const CALENDAR_HUE_COLORS: Readonly<Record<CalendarHue, string>> = Object.freeze({
  lead: "#FFB84D",
  coder: "#7CC4F8",
  scout: "#B9A7F8",
  everyday: "#FF8D7A",
  guard: "#7FD9AE",
});

const HUES: readonly CalendarHue[] = ["coder", "lead", "everyday", "guard", "scout"];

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
export const DEFAULT_CALENDAR_RULES: CalendarRules = Object.freeze({
  show: true,
  busy: true,
  defaultTarget: false,
  suggest: false,
  workingHours: false,
  fridayFree: false,
});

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

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const DAY_RE = /\b(today|tomorrow|sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i;
const TIME_RE = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(?:at\s+)?(\d{1,2}):(\d{2})\b/i;
const PLACE_RE = /\s+at\s+([A-Z][^,]*)$/;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** Formats a local `Date` as `YYYY-MM-DD`. */
export function formatIsoDay(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Parses a `YYYY-MM-DD` string into a local midnight `Date`. */
export function parseIsoDay(iso: string): Date {
  const parts = iso.split("-").map((n) => Number.parseInt(n, 10));
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (y === undefined || m === undefined || d === undefined || !Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return new Date();
  }
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** Returns a local midnight `Date` shifted by `delta` calendar days. */
export function addDays(d: Date, delta: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  copy.setDate(copy.getDate() + delta);
  return copy;
}

/** Shifts a `Date` by `delta` months, clamping to the target month's last valid day. */
export function addMonthsClamped(d: Date, delta: number): Date {
  const first = new Date(d.getFullYear(), d.getMonth() + delta, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), lastDay), 0, 0, 0, 0);
}

/** Computes Monday-start day arrays for day, week, and month calendar views. */
export function buildCalendarRange(mode: CalendarMode, anchor: Date): { days: Date[]; from: string; to: string; title: string } {
  const base = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0);
  if (mode === "day") {
    const iso = formatIsoDay(base);
    return {
      days: [base],
      from: iso,
      to: iso,
      title: base.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }),
    };
  }

  if (mode === "week") {
    const monOffset = (base.getDay() + 6) % 7;
    const monday = addDays(base, -monOffset);
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    const first = days[0]!;
    const sunday = days[6]!;
    const sameMonth = monday.getMonth() === sunday.getMonth() && monday.getFullYear() === sunday.getFullYear();
    const title = sameMonth
      ? monday.toLocaleDateString(undefined, { month: "long", year: "numeric" })
      : `${monday.toLocaleDateString(undefined, { month: "short" })} – ${sunday.toLocaleDateString(undefined, { month: "short", year: "numeric" })}`;
    return { days, from: formatIsoDay(first), to: formatIsoDay(sunday), title };
  }

  const firstOfMonth = new Date(base.getFullYear(), base.getMonth(), 1);
  const lastOfMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0);
  const lead = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = addDays(firstOfMonth, -lead);
  const rows = Math.ceil((lead + lastOfMonth.getDate()) / 7);
  const days = Array.from({ length: rows * 7 }, (_, i) => addDays(gridStart, i));
  return {
    days,
    from: formatIsoDay(days[0]!),
    to: formatIsoDay(days[days.length - 1]!),
    title: firstOfMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
  };
}

/** DST-safe local wall-clock hour placement on `[day 00:00, nextDay 00:00)`. */
export function wallClockBoundsForDay(event: CalendarEvent, day: Date): { startHour: number; endHour: number } | null {
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
  const dayEnd = addDays(dayStart, 1);
  const start = new Date(event.start);
  const rawEnd = new Date(event.end);
  const end = rawEnd.getTime() < start.getTime() ? start : rawEnd;

  if (start.getTime() >= dayEnd.getTime() || end.getTime() <= dayStart.getTime()) {
    return null;
  }

  const wallHour = (d: Date): number => (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 3600;
  const startHour = start.getTime() <= dayStart.getTime() ? 0 : Math.max(0, Math.min(24, wallHour(start)));
  const endHour = end.getTime() >= dayEnd.getTime() ? 24 : Math.max(startHour + 0.1, Math.min(24, wallHour(end)));
  return { startHour, endHour };
}

/** Greedy interval column packing, returning conflict flags per overlapping cluster. */
export function layoutDayEvents(events: readonly CalendarEvent[], day: Date): PlacedEvent[] {
  const timed: Array<{ event: CalendarEvent; startHour: number; endHour: number }> = [];
  for (const event of events) {
    if (event.allDay) continue;
    const bounds = wallClockBoundsForDay(event, day);
    if (bounds) timed.push({ event, ...bounds });
  }
  timed.sort((a, b) => a.startHour - b.startHour || b.endHour - a.endHour);

  const clusters: Array<typeof timed> = [];
  let current: typeof timed = [];
  let clusterEnd = -1;

  for (const item of timed) {
    if (current.length > 0 && item.startHour >= clusterEnd) {
      clusters.push(current);
      current = [];
      clusterEnd = -1;
    }
    current.push(item);
    clusterEnd = Math.max(clusterEnd, item.endHour);
  }
  if (current.length > 0) clusters.push(current);

  const placed: PlacedEvent[] = [];
  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const assigned: Array<{ item: (typeof timed)[number]; col: number }> = [];
    for (const item of cluster) {
      let col = colEnds.findIndex((endH) => endH <= item.startHour);
      if (col < 0) {
        col = colEnds.length;
        colEnds.push(item.endHour);
      } else {
        colEnds[col] = item.endHour;
      }
      assigned.push({ item, col });
    }
    const cols = Math.max(1, colEnds.length);
    const hasConflict = cols > 1;
    for (const { item, col } of assigned) {
      placed.push({
        event: item.event,
        startHour: item.startHour,
        endHour: item.endHour,
        column: col,
        columns: cols,
        hasConflict,
        topPx: item.startHour * HOUR_HEIGHT_PX,
        heightPx: Math.max(18, (item.endHour - item.startHour) * HOUR_HEIGHT_PX),
        leftPct: (col / cols) * 100,
        widthPct: (1 / cols) * 100,
      });
    }
  }
  return placed;
}

/** Reads a natural-language quick-add line into title, optional day, time, and place. */
export function parseQuickAdd(text: string, from: Date): QuickAddParse {
  let rest = ` ${text.trim()} `;
  let day: string | null = null;
  let start: string | null = null;
  let place: string | null = null;

  const placeMatch = PLACE_RE.exec(rest.trimEnd());
  if (placeMatch?.[1] && !/^\d/.test(placeMatch[1])) {
    place = placeMatch[1].trim();
    rest = `${rest.trimEnd().slice(0, placeMatch.index)} `;
  }

  const timeMatch = TIME_RE.exec(rest);
  if (timeMatch) {
    const meridiem = timeMatch[3]?.toLowerCase();
    let hour = Number.parseInt(timeMatch[1] ?? timeMatch[4] ?? "0", 10);
    const minute = Number.parseInt(timeMatch[2] ?? timeMatch[5] ?? "0", 10);
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    if (!meridiem && hour >= 1 && hour <= 7) hour += 12;
    if (hour <= 23 && minute <= 59) {
      start = `${pad2(hour)}:${pad2(minute)}`;
      rest = rest.replace(timeMatch[0], " ");
    }
  }

  const dayMatch = DAY_RE.exec(rest);
  if (dayMatch?.[1]) {
    const word = dayMatch[1].toLowerCase();
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    if (word === "today") day = formatIsoDay(base);
    else if (word === "tomorrow") day = formatIsoDay(addDays(base, 1));
    else {
      const target = WEEKDAYS.findIndex((w) => w.startsWith(word.slice(0, 3)));
      const delta = (target - base.getDay() + 7) % 7;
      day = formatIsoDay(addDays(base, delta));
    }
    rest = rest.replace(dayMatch[0], " ");
  }

  const end = start ? `${pad2((Number.parseInt(start.slice(0, 2), 10) + 1) % 24)}:${start.slice(3)}` : null;
  const title = rest.replace(/\s+/g, " ").trim();
  return { title, day, start, end, place };
}

/** Formats the parsed quick-add day/time chip (e.g. `"Thu Dec 24 · 12:30–1:30 PM"`). */
export function quickAddWhen(parse: QuickAddParse): string | null {
  if (!parse.day) return null;
  const [y, m, d] = parse.day.split("-").map((n) => Number.parseInt(n, 10));
  const date = new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1);
  const dayLabel = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
  if (!parse.start || !parse.end) return dayLabel;
  const fmt = (hm: string, withMeridiem: boolean): string => {
    const h = Number.parseInt(hm.slice(0, 2), 10);
    const label = `${h % 12 === 0 ? 12 : h % 12}:${hm.slice(3)}`;
    return withMeridiem ? `${label} ${h < 12 ? "AM" : "PM"}` : label;
  };
  const sameHalf = Number.parseInt(parse.start, 10) < 12 === Number.parseInt(parse.end, 10) < 12;
  return `${dayLabel} · ${fmt(parse.start, !sameHalf)}–${fmt(parse.end, true)}`;
}

/** Returns the display hex color for a calendar hue. */
export function calendarColor(hue: CalendarHue): string {
  return CALENDAR_HUE_COLORS[hue];
}

function hueFor(name: string): CalendarHue {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length] ?? "coder";
}

/** Groups a live workspace's calendars under a single group (until server metadata exposes accounts). */
export function liveCalendarAccounts(events: readonly CalendarEvent[]): CalendarAccount[] {
  const names = [...new Set(events.map((e) => e.calendar).filter(Boolean))];
  if (names.length === 0) return [];
  return [{ id: "all", label: "Your calendars", icon: "calendar", calendars: names.map((name) => ({ name, hue: hueFor(name) })) }];
}

/** Looks up the display hue assigned to a calendar name. */
export function eventHue(accounts: readonly CalendarAccount[], calendar: string): CalendarHue {
  for (const a of accounts) {
    const found = a.calendars.find((c) => c.name === calendar);
    if (found) return found.hue;
  }
  return hueFor(calendar);
}

const at = (day: number, h: number, m = 0): string => new Date(2026, 11, day, h, m).toISOString();
const ev = (
  id: string,
  title: string,
  calendar: string,
  day: number,
  start: readonly [number, number],
  end: readonly [number, number],
  kind = "event",
  notes: string | null = null,
): CalendarEvent => ({
  id,
  title,
  calendar,
  start: at(day, start[0], start[1]),
  end: at(day, end[0], end[1]),
  allDay: false,
  people: 1,
  day: `2026-12-${pad2(day)}`,
  kind,
  location: null,
  notes,
});

/** Demo calendar accounts matching the W5.1 reference frame. */
export const DEMO_CALENDAR_ACCOUNTS: readonly CalendarAccount[] = [
  {
    id: "northstar",
    label: "alex@northstar.example.com",
    provider: "Google",
    icon: "globe",
    calendars: [
      { name: "Northstar", hue: "coder", meta: "default" },
      { name: "Team offsite", hue: "lead" },
    ],
  },
  {
    id: "icloud",
    label: "iCloud",
    provider: "Personal",
    icon: "calendar",
    calendars: [
      { name: "Personal", hue: "everyday" },
      { name: "Family", hue: "guard", meta: "shared" },
      { name: "Birthdays", hue: "scout", hiddenByDefault: true },
    ],
  },
  {
    id: "calico",
    label: "alex@calico.example.com",
    provider: "Outlook",
    icon: "message",
    calendars: [{ name: "Calico", hue: "scout" }],
  },
];

/** The demo opens on the week of Monday, December 21, 2026. */
export const DEMO_CALENDAR_ANCHOR = new Date(2026, 11, 21);

/** Demo calendar page matching the W5.1 reference frame. */
export const DEMO_CALENDAR_PAGE: CalendarPage = {
  from: "2026-12-21",
  to: "2026-12-27",
  at: at(21, 8),
  note: null,
  items: [],
  events: [
    ev("d-standup", "Standup + planning", "Northstar", 21, [9, 0], [9, 55]),
    ev("d-billing", "Billing launch review", "Northstar", 21, [15, 0], [15, 55]),
    ev("d-run", "Run · 5 miles", "Personal", 21, [17, 0], [17, 55]),
    ev("d-maya", "1:1 with Maya", "Northstar", 22, [10, 0], [10, 55]),
    ev("d-sync", "Calico design sync", "Calico", 22, [14, 0], [14, 55]),
    ev("d-dana", "Walkthrough with Dana", "Family", 23, [11, 0], [11, 55]),
    ev("d-study", "Study · CPA FAR", "Personal", 23, [15, 30], [16, 55], "suggested", "Suggested by Everyday · yes?"),
    ev("d-roadmap", "Roadmap review", "Northstar", 24, [10, 0], [10, 55]),
    ev("d-lunch", "Lunch with Sam", "Personal", 24, [12, 30], [13, 25], "new", "12:30 PM · new"),
    {
      id: "d-xmas",
      title: "Christmas Day",
      calendar: "Family",
      start: at(25, 0),
      end: at(26, 0),
      allDay: true,
      people: 0,
      day: "2026-12-25",
      kind: "holiday",
    },
  ],
};

/** Demo rules shown on the Northstar calendar. */
export const DEMO_RULES: CalendarRules = {
  show: true,
  busy: true,
  defaultTarget: true,
  suggest: true,
  workingHours: true,
  fridayFree: false,
};

/** Demo quick-add line matching the W5.1 reference frame. */
export const DEMO_QUICK_ADD = "Lunch with Sam Thursday 12:30 at Tilikum Place";
