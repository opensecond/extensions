import type { CalendarEvent, CalendarPage, ScheduledItem, ScheduledPage } from "@opensecond/api-types";
import { createClientKernel, type HostHttpClient } from "@opensecond/client-kernel";
import { validateExtensionViewDocument, type ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import { describe, expect, it, vi } from "vitest";
import {
  CALENDAR_API_PATH,
  CALENDAR_DESKTOP_ACTIVATION_EVENTS,
  CALENDAR_DESKTOP_ROUTES,
  CALENDAR_DESKTOP_ROUTE_IDS,
  CALENDAR_PAGE_ROUTE_ID,
  CALENDAR_PLUGIN_ID,
  CALENDAR_VIEW_ACTIONS,
  DEMO_CALENDAR_PAGE,
  buildCalendarDeclarativeView,
  buildCalendarRange,
  calendarColor,
  createCalendarApiClient,
  createCalendarDeclarativeViewProvider,
  createCalendarDesktopManifest,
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
  it("calls only /api/calendar on HTTP and delegates scheduled/prompt actions to injected host callbacks", async () => {
    const get = vi.fn().mockResolvedValueOnce(DEMO_CALENDAR_PAGE);
    const post = vi.fn().mockResolvedValue({});
    const http: HostHttpClient = { get, post, put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    const listScheduled = vi.fn().mockResolvedValue({ items: [] } satisfies ScheduledPage);
    const sendPrompt = vi.fn().mockResolvedValue({});

    const eventDraft = {
      title: "Sync",
      day: "2026-12-22",
      start: "10:00",
      end: "11:00",
      allDay: false,
      calendar: "Work",
      location: "Room A",
      notes: "",
    };
    const reminderDraft = { title: "Ping", day: "2026-12-22", time: "09:00", notes: "Check CI" };

    const api = createCalendarApiClient(http, { listScheduled, sendPrompt });
    await api.getCalendar("2026-12-21", "2026-12-27");
    await api.listScheduled();
    await api.requestAddEvent(eventDraft);
    await api.requestAddReminder(reminderDraft);

    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith(CALENDAR_API_PATH, { query: { from: "2026-12-21", to: "2026-12-27" } });
    expect(post).not.toHaveBeenCalled();
    expect(listScheduled).toHaveBeenCalledTimes(1);
    expect(sendPrompt).toHaveBeenNthCalledWith(1, 1, formatAddEventPrompt(eventDraft));
    expect(sendPrompt).toHaveBeenNthCalledWith(2, 1, formatAddReminderPrompt(reminderDraft));

    const bareApi = createCalendarApiClient(http);
    await expect(bareApi.listScheduled()).resolves.toEqual({ items: [] });
    await expect(bareApi.requestAddEvent(eventDraft)).rejects.toThrow("Calendar host prompt capability is not configured");
    await expect(bareApi.requestAddReminder(reminderDraft)).rejects.toThrow("Calendar host prompt capability is not configured");
    expect(post).not.toHaveBeenCalled();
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
      .mockResolvedValueOnce(DEMO_CALENDAR_PAGE);
    const http: HostHttpClient = { get, post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    const listScheduled = vi.fn().mockResolvedValue({ items: [] } satisfies ScheduledPage);

    const p1 = store.refresh(http, "2026-12-01", "2026-12-07", undefined, { listScheduled });
    const p2 = store.refresh(http, "2026-12-21", "2026-12-27", undefined, { listScheduled });
    await p2;
    resolveFirst({ ...DEMO_CALENDAR_PAGE, events: [] });
    await p1;

    expect(store.getState().page?.from).toBe("2026-12-21");
    expect(store.getState().lastUpdatedAt).toBe(1234);
    expect(listScheduled).toHaveBeenCalledTimes(2);

    const kernel = createClientKernel({ platform: "desktop" });
    const manifest = createCalendarManifest();
    expect(manifest.id).toBe(CALENDAR_PLUGIN_ID);
    kernel.registerPlugin(createCalendarExtension({ store }));
    await kernel.dispatchLifecycle({ type: "sign_out", previousServerId: "s1" });
    expect(store.getState().page).toBeNull();
  });

  it("exports canonical Desktop route ID and deep-link alias and registers calendar.page route loader", async () => {
    expect(CALENDAR_DESKTOP_ROUTE_IDS).toEqual({ page: "calendar.page" });
    expect(CALENDAR_PAGE_ROUTE_ID).toBe("calendar.page");
    expect(CALENDAR_DESKTOP_ROUTES).toEqual([
      { routeId: "calendar.page", title: "Calendar", presentation: "screen", aliases: ["calendar"] },
    ]);
    expect(CALENDAR_DESKTOP_ACTIVATION_EVENTS).toEqual(["onRoute:calendar.page"]);

    const manifest = createCalendarDesktopManifest();
    expect(manifest.platforms).toEqual(["desktop"]);
    expect(manifest.serverManaged).toBe(true);
    expect(manifest.routes).toEqual(CALENDAR_DESKTOP_ROUTES);

    const pageView = { name: "DesktopCalendarPage" };
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerPlugin(
      createCalendarExtension({
        manifest,
        routeLoaders: {
          [CALENDAR_PAGE_ROUTE_ID]: () => Promise.resolve({ default: pageView }),
        },
      }),
    );

    expect(await kernel.resolveRoute(CALENDAR_PAGE_ROUTE_ID)?.loader()).toEqual({ default: pageView });
  });
});

function expectValidRoundTrip(viewDoc: ExtensionViewDocument): ExtensionViewDocument {
  expect(() => validateExtensionViewDocument(viewDoc)).not.toThrow();
  const roundTripped = JSON.parse(JSON.stringify(viewDoc)) as ExtensionViewDocument;
  expect(roundTripped).toStrictEqual(viewDoc);
  expect(() => validateExtensionViewDocument(roundTripped)).not.toThrow();
  return roundTripped;
}

describe("calendar declarative view", () => {
  it("builds valid JSON-serializable documents across idle, loading, empty, error, and populated states", () => {
    const idle = expectValidRoundTrip(
      buildCalendarDeclarativeView({ page: null, reminders: [], loading: false, error: null, lastUpdatedAt: null }),
    );
    expect(idle.id).toBe("calendar.overview");
    expect(idle.nodes.some((n) => n.kind === "section" && n.id === "calendar-upcoming-events")).toBe(true);
    const idleEvents = idle.nodes.find((n) => n.kind === "section" && n.id === "calendar-upcoming-events");
    expect(idleEvents?.kind === "section" && idleEvents.children.some((c) => c.kind === "notice" && c.id === "calendar-events-idle")).toBe(
      true,
    );

    const loadingDoc = expectValidRoundTrip(
      buildCalendarDeclarativeView({ page: null, reminders: [], loading: true, error: null, lastUpdatedAt: null }),
    );
    expect(loadingDoc.nodes.some((n) => n.kind === "notice" && n.id === "calendar-loading")).toBe(true);

    const errorDoc = expectValidRoundTrip(
      buildCalendarDeclarativeView({ page: null, reminders: [], loading: false, error: "Network error", lastUpdatedAt: null }),
    );
    const errorNotice = errorDoc.nodes.find((n) => n.kind === "notice" && n.id === "calendar-error");
    expect(errorNotice).toMatchObject({
      kind: "notice",
      tone: "danger",
      body: "Network error",
      action: { id: CALENDAR_VIEW_ACTIONS.refresh },
    });

    const emptyDoc = expectValidRoundTrip(
      buildCalendarDeclarativeView({
        page: { ...DEMO_CALENDAR_PAGE, events: [], items: [] },
        reminders: [],
        loading: false,
        error: null,
        lastUpdatedAt: 1000,
      }),
    );
    const emptyEvents = emptyDoc.nodes.find((n) => n.kind === "section" && n.id === "calendar-upcoming-events");
    expect(
      emptyEvents?.kind === "section" && emptyEvents.children.some((c) => c.kind === "notice" && c.id === "calendar-events-empty"),
    ).toBe(true);
    expect(emptyDoc.nodes.some((n) => n.kind === "section" && n.id === "calendar-reminders")).toBe(false);

    const reminder: ScheduledItem = {
      id: "checkin:1",
      kind: "checkin",
      room: 1,
      title: "Review launch checklist",
      repeat: "daily 09:00",
      note: "Main room",
      tasks: [],
    };
    const populated = expectValidRoundTrip(
      buildCalendarDeclarativeView({
        page: {
          ...DEMO_CALENDAR_PAGE,
          note: "Offline snapshot",
          items: [{ day: "2026-12-22", hard: true, kind: "deadline", title: "Ship release" }],
        },
        reminders: [reminder],
        loading: false,
        error: null,
        lastUpdatedAt: 2000,
        disabled: true,
      }),
    );
    expect(populated.nodes.some((n) => n.kind === "notice" && n.id === "calendar-source-note" && n.tone === "warn")).toBe(true);

    const overview = populated.nodes.find((n) => n.kind === "section" && n.id === "calendar-overview");
    expect(overview?.kind).toBe("section");
    if (overview?.kind === "section") {
      const kpis = overview.children.find((c) => c.kind === "kpi_grid");
      expect(kpis?.kind).toBe("kpi_grid");
      if (kpis?.kind === "kpi_grid") {
        expect(kpis.items.find((item) => item.id === "calendar-events")?.value).toBe(String(DEMO_CALENDAR_PAGE.events.length));
        expect(kpis.items.find((item) => item.id === "calendar-reminders-count")?.value).toBe("1");
        expect(kpis.items.find((item) => item.id === "calendar-deadlines")?.tone).toBe("warn");
      }
      const actionRow = overview.children.find((c) => c.kind === "action_row");
      expect(actionRow?.kind === "action_row" && actionRow.actions[0]?.id).toBe(CALENDAR_VIEW_ACTIONS.refresh);
      expect(actionRow?.kind === "action_row" && actionRow.actions[0]?.disabled).toBe(true);
    }

    const upcoming = populated.nodes.find((n) => n.kind === "section" && n.id === "calendar-upcoming-events");
    expect(upcoming?.kind).toBe("section");
    if (upcoming?.kind === "section") {
      const allDayRow = upcoming.children.find((c) => c.kind === "list_row" && c.id === "event-d-xmas");
      expect(allDayRow).toMatchObject({ kind: "list_row", title: "Christmas Day", badge: "All day" });
      const suggestedRow = upcoming.children.find((c) => c.kind === "list_row" && c.id === "event-d-study");
      expect(suggestedRow).toMatchObject({ kind: "list_row", badge: "suggested", tone: "warn" });
      const newRow = upcoming.children.find((c) => c.kind === "list_row" && c.id === "event-d-lunch");
      expect(newRow).toMatchObject({ kind: "list_row", badge: "new", tone: "success" });
    }

    const remindersSection = populated.nodes.find((n) => n.kind === "section" && n.id === "calendar-reminders");
    expect(remindersSection).toMatchObject({ kind: "section", badge: "1" });
  });

  it("caps visible events at 12 and emits an overflow notice", () => {
    const manyEvents = Array.from({ length: 14 }, (_, idx) =>
      makeEvent(
        `ev-${idx}`,
        new Date(2026, 11, 21, 8 + (idx % 10), 0).toISOString(),
        new Date(2026, 11, 21, 9 + (idx % 10), 0).toISOString(),
      ),
    );
    const doc = expectValidRoundTrip(
      buildCalendarDeclarativeView({
        page: { ...DEMO_CALENDAR_PAGE, events: manyEvents },
        reminders: [],
        loading: false,
        error: null,
        lastUpdatedAt: 3000,
      }),
    );
    const upcoming = doc.nodes.find((n) => n.kind === "section" && n.id === "calendar-upcoming-events");
    expect(upcoming?.kind).toBe("section");
    if (upcoming?.kind === "section") {
      const rows = upcoming.children.filter((c) => c.kind === "list_row");
      expect(rows).toHaveLength(12);
      expect(upcoming.children.some((c) => c.kind === "notice" && c.id === "calendar-events-overflow")).toBe(true);
    }
  });

  it("memoizes documents, notifies subscribers, and handles refresh actions", async () => {
    const store = createCalendarStore(() => 4567);
    const get = vi.fn().mockResolvedValueOnce(DEMO_CALENDAR_PAGE);
    const http: HostHttpClient = { get, post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    const anchor = new Date(2026, 11, 21, 9, 30);
    const provider = createCalendarDeclarativeViewProvider({
      store,
      getHttp: () => http,
      now: () => anchor,
    });

    const listener = vi.fn();
    const unsubscribe = provider.subscribe(listener);

    const initial = provider.getDocument();
    expect(provider.getDocument()).toBe(initial);
    expectValidRoundTrip(initial);

    await provider.onAction?.({ actionId: "unknown" });
    expect(get).not.toHaveBeenCalled();

    await provider.onAction?.({ actionId: CALENDAR_VIEW_ACTIONS.refresh });
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith(CALENDAR_API_PATH, { query: { from: "2026-12-21", to: "2026-12-27" } });
    expect(listener).toHaveBeenCalled();

    const loaded = provider.getDocument();
    expect(loaded).not.toBe(initial);
    expect(provider.getDocument()).toBe(loaded);
    expectValidRoundTrip(loaded);

    unsubscribe();

    const customRefresh = vi.fn(() => Promise.resolve());
    const customProvider = createCalendarDeclarativeViewProvider({ store, onRefresh: customRefresh });
    await customProvider.onAction?.({ actionId: CALENDAR_VIEW_ACTIONS.refresh });
    expect(customRefresh).toHaveBeenCalledTimes(1);

    const bareProvider = createCalendarDeclarativeViewProvider({ store });
    await bareProvider.onAction?.({ actionId: CALENDAR_VIEW_ACTIONS.refresh });
    expect(get).toHaveBeenCalledTimes(1);
  });
});
