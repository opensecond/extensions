import type { CalendarEvent, CalendarPage, ScheduledPage } from "@opensecond/api-types";
import { createClientKernel, type HostHttpClient } from "@opensecond/client-kernel";
import { describe, expect, it, vi } from "vitest";
import {
  CALENDAR_API_PATH,
  CALENDAR_PLUGIN_ID,
  DEMO_CALENDAR_PAGE,
  SCHEDULED_API_PATH,
  TALK_API_PATH,
  buildCalendarRange,
  calendarColor,
  createCalendarApiClient,
  createCalendarExtension,
  createCalendarManifest,
  createCalendarStore,
  eventHue,
  formatAddEventPrompt,
  formatAddReminderPrompt,
  layoutDayEvents,
  liveCalendarAccounts,
  parseQuickAdd,
  quickAddWhen,
} from "./index.js";

function makeEvent(id: string, start: string, end: string, calendar = "Work"): CalendarEvent {
  return {
    id,
    title: id,
    calendar,
    start,
    end,
    allDay: false,
    people: 1,
    day: "2026-12-21",
    kind: "event",
    location: null,
    notes: null,
  };
}

describe("calendar model helpers", () => {
  it("parses quick-add lines and formats the preview chip", () => {
    const parsed = parseQuickAdd("Lunch with Sam Thursday 12:30 at Tilikum Place", new Date(2026, 11, 21));
    expect(parsed).toMatchObject({ title: "Lunch with Sam", day: "2026-12-24", start: "12:30", end: "13:30", place: "Tilikum Place" });
    expect(quickAddWhen(parsed)).toBe("Thu Dec 24 · 12:30–1:30 PM");

    const tomorrow = parseQuickAdd("Call Dana tomorrow 3pm", new Date(2026, 11, 21));
    expect(tomorrow).toMatchObject({ title: "Call Dana", day: "2026-12-22", start: "15:00", end: "16:00", place: null });
  });

  it("builds Monday-start ranges for day, week, and month modes", () => {
    const anchor = new Date(2026, 11, 23); // Wednesday
    const day = buildCalendarRange("day", anchor);
    expect(day.from).toBe("2026-12-23");
    expect(day.to).toBe("2026-12-23");
    expect(day.days).toHaveLength(1);

    const week = buildCalendarRange("week", anchor);
    expect(week.from).toBe("2026-12-21");
    expect(week.to).toBe("2026-12-27");
    expect(week.days).toHaveLength(7);

    const month = buildCalendarRange("month", anchor);
    expect(month.days.length % 7).toBe(0);
    expect(month.days.length).toBeGreaterThanOrEqual(28);
  });

  it("packs overlapping events into columns and flags conflicts", () => {
    const day = new Date(2026, 11, 21);
    const placed = layoutDayEvents(
      [
        makeEvent("a", new Date(2026, 11, 21, 9, 0).toISOString(), new Date(2026, 11, 21, 10, 0).toISOString()),
        makeEvent("b", new Date(2026, 11, 21, 9, 30).toISOString(), new Date(2026, 11, 21, 10, 30).toISOString()),
        makeEvent("c", new Date(2026, 11, 21, 13, 0).toISOString(), new Date(2026, 11, 21, 14, 0).toISOString()),
      ],
      day,
    );
    const a = placed.find((p) => p.event.id === "a");
    const b = placed.find((p) => p.event.id === "b");
    const c = placed.find((p) => p.event.id === "c");
    expect(a?.hasConflict).toBe(true);
    expect(b?.hasConflict).toBe(true);
    expect(a?.columns).toBe(2);
    expect(c?.hasConflict).toBe(false);
  });

  it("groups live calendar accounts and assigns deterministic colors", () => {
    const accounts = liveCalendarAccounts(DEMO_CALENDAR_PAGE.events);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.calendars.map((c) => c.name)).toEqual(["Northstar", "Personal", "Calico", "Family"]);
    expect(calendarColor(eventHue(accounts, "Northstar"))).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe("calendar API, store, and plugin", () => {
  it("dispatches canonical API routes and formats talk prompts", async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce(DEMO_CALENDAR_PAGE)
      .mockResolvedValueOnce({ items: [] } satisfies ScheduledPage);
    const post = vi.fn().mockResolvedValue({});
    const http: HostHttpClient = { get, post, put: vi.fn(), patch: vi.fn(), delete: vi.fn() };

    const api = createCalendarApiClient(http);
    await api.getCalendar("2026-12-21", "2026-12-27");
    await api.listScheduled();
    await api.requestAddEvent({
      title: "Sync",
      day: "2026-12-22",
      start: "10:00",
      end: "11:00",
      allDay: false,
      calendar: "Work",
      location: "Room A",
      notes: "",
    });
    await api.requestAddReminder({ title: "Ping", day: "2026-12-22", time: "09:00", notes: "Check CI" });

    expect(get).toHaveBeenNthCalledWith(1, CALENDAR_API_PATH, { query: { from: "2026-12-21", to: "2026-12-27" } });
    expect(get).toHaveBeenNthCalledWith(2, SCHEDULED_API_PATH, undefined);
    expect(post).toHaveBeenNthCalledWith(1, TALK_API_PATH, {
      room: 1,
      text: formatAddEventPrompt({
        title: "Sync",
        day: "2026-12-22",
        start: "10:00",
        end: "11:00",
        allDay: false,
        calendar: "Work",
        location: "Room A",
        notes: "",
      }),
      files: [],
    });
    expect(post).toHaveBeenNthCalledWith(2, TALK_API_PATH, {
      room: 1,
      text: formatAddReminderPrompt({ title: "Ping", day: "2026-12-22", time: "09:00", notes: "Check CI" }),
      files: [],
    });
  });

  it("refreshes store state, guards stale responses, and resets on sign_out", async () => {
    const store = createCalendarStore(() => 1234);
    let resolveFirst!: (page: CalendarPage) => void;
    const firstPromise = new Promise<CalendarPage>((resolve) => {
      resolveFirst = resolve;
    });
    const get = vi
      .fn()
      .mockImplementationOnce(() => firstPromise)
      .mockResolvedValueOnce({ items: [] } satisfies ScheduledPage)
      .mockResolvedValueOnce(DEMO_CALENDAR_PAGE)
      .mockResolvedValueOnce({ items: [] } satisfies ScheduledPage);
    const http: HostHttpClient = { get, post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };

    const p1 = store.refresh(http, "2026-12-01", "2026-12-07");
    const p2 = store.refresh(http, "2026-12-21", "2026-12-27");
    await p2;
    resolveFirst({ ...DEMO_CALENDAR_PAGE, events: [] });
    await p1;

    expect(store.getState().page?.from).toBe("2026-12-21");
    expect(store.getState().lastUpdatedAt).toBe(1234);

    const kernel = createClientKernel({ platform: "desktop" });
    const manifest = createCalendarManifest();
    expect(manifest.id).toBe(CALENDAR_PLUGIN_ID);
    kernel.registerPlugin(createCalendarExtension({ store }));
    await kernel.dispatchLifecycle({ type: "sign_out", previousServerId: "s1" });
    expect(store.getState().page).toBeNull();
  });
});
