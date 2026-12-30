import type { ScheduledItem, ScheduledPage, SettingsReply } from "@opensecond/api-types";
import {
  HOST_HTTP_TOKEN,
  createClientKernel,
  validateClientManifest,
  type HostHttpClient,
  type HostHttpOptions,
} from "@opensecond/client-kernel";
import { validateExtensionViewDocument, type ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import { describe, expect, it, vi } from "vitest";
import {
  ROUTINES_PLUGIN_ID,
  ROUTINES_VIEW_ACTIONS,
  buildRoutinesView,
  createRoutinesClient,
  createRoutinesDeclarativeViewProvider,
  createRoutinesExtension,
  createRoutinesManifest,
  createRoutinesStore,
  filterRoutineItems,
  formatQuietHoursSummary,
  formatRoutineCadence,
  formatScheduledMeta,
  getScheduledKindTone,
  isWithinQuietHours,
  parseClockMinutes,
  partitionScheduledItems,
} from "./index.js";

function makeScheduledItems(): ScheduledItem[] {
  return [
    {
      id: "routine::08:30",
      kind: "routine",
      title: "Morning brief",
      nextAt: "2026-10-22T08:30:00.000Z",
      repeat: "daily 08:30",
      room: 1,
      note: "Morning brief: quick summary.",
      noteAt: null,
      tasks: [],
      watch: null,
      checkin: null,
    },
    {
      id: "watch:7",
      kind: "watch",
      title: "Deploy watch",
      nextAt: "2026-10-21T10:15:00.000Z",
      repeat: "every 15 min",
      room: 1,
      note: "all green",
      noteAt: null,
      tasks: [],
      watch: 7,
      checkin: null,
    },
    {
      id: "checkin:2026-10-21T12:00:00.000Z",
      kind: "checkin",
      title: "Release checklist",
      nextAt: "2026-10-21T12:00:00.000Z",
      repeat: null,
      room: 1,
      note: null,
      noteAt: null,
      tasks: [],
      watch: null,
      checkin: "2026-10-21T12:00:00.000Z",
    },
  ];
}

function createMockHttp() {
  const get = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const post = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const put = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const patch = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const del = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const http: HostHttpClient = {
    get: (path, options) => (options !== undefined ? get(path, options) : get(path)) as Promise<never>,
    post: (path, body, options) => (options !== undefined ? post(path, body, options) : post(path, body)) as Promise<never>,
    put: (path, body, options) => (options !== undefined ? put(path, body, options) : put(path, body)) as Promise<never>,
    patch: (path, body, options) => (options !== undefined ? patch(path, body, options) : patch(path, body)) as Promise<never>,
    delete: (path, options) => (options !== undefined ? del(path, options) : del(path)) as Promise<never>,
  };
  return { http, get, post };
}

function findNode(doc: ExtensionViewDocument, id: string): unknown {
  const walk = (nodes: readonly unknown[]): unknown => {
    for (const node of nodes) {
      if (typeof node !== "object" || node === null) continue;
      const record = node as { readonly id?: string; readonly children?: readonly unknown[] };
      if (record.id === id) return record;
      if (Array.isArray(record.children)) {
        const hit = walk(record.children);
        if (hit !== undefined) return hit;
      }
    }
    return undefined;
  };
  return walk(doc.nodes);
}

describe("@opensecond/ext-routines", () => {
  it("produces a valid manifest with lazy settings_panel activation", () => {
    const manifest = createRoutinesManifest();
    expect(manifest.id).toBe(ROUTINES_PLUGIN_ID);
    expect(manifest.activationEvents).toEqual(["onSlot:settings_panel"]);
    expect(() => validateClientManifest(manifest)).not.toThrow();
  });

  it("reads GET /api/scheduled and cancels watches/check-ins via POST /api/settings", async () => {
    const { http, get, post } = createMockHttp();
    const page: ScheduledPage = { items: makeScheduledItems() };
    const reply = { ok: true } as SettingsReply;
    get.mockResolvedValueOnce(page);
    post.mockResolvedValueOnce(reply).mockResolvedValueOnce(reply);

    const client = createRoutinesClient(http);
    expect(await client.getScheduled()).toEqual(page);
    await client.stopWatch(7);
    await client.cancelCheckin("2026-10-21T12:00:00.000Z");

    expect(get).toHaveBeenCalledWith("/api/scheduled");
    expect(post).toHaveBeenNthCalledWith(1, "/api/settings", { stopWatch: 7 });
    expect(post).toHaveBeenNthCalledWith(2, "/api/settings", { cancelCheckin: "2026-10-21T12:00:00.000Z" });
  });

  it("formats cadences, evaluates quiet hours across midnight, and partitions items", () => {
    expect(parseClockMinutes("08:30")).toBe(510);
    expect(parseClockMinutes("25:00")).toBeNull();
    expect(formatRoutineCadence({ at: "08:30" })).toBe("daily 08:30");
    expect(formatRoutineCadence({ at: "20:00", day: 6 })).toBe("weekly, Sat 20:00");
    expect(formatQuietHoursSummary(null)).toBe("Off");
    expect(formatQuietHoursSummary({ from: "23:00", to: "07:00" })).toBe("23:00–07:00");
    expect(isWithinQuietHours({ from: "23:00", to: "07:00" }, "23:30")).toBe(true);
    expect(isWithinQuietHours({ from: "23:00", to: "07:00" }, "06:15")).toBe(true);
    expect(isWithinQuietHours({ from: "23:00", to: "07:00" }, "12:00")).toBe(false);
    expect(isWithinQuietHours({ from: "09:00", to: "17:00" }, "10:00")).toBe(true);
    expect(getScheduledKindTone("routine")).toBe("success");
    expect(getScheduledKindTone("watch")).toBe("warn");
    expect(getScheduledKindTone("unit")).toBe("neutral");

    const items = makeScheduledItems();
    expect(filterRoutineItems(items)).toHaveLength(1);
    const groups = partitionScheduledItems(items);
    expect(groups.routines).toHaveLength(1);
    expect(groups.watches).toHaveLength(1);
    expect(groups.checkins).toHaveLength(1);
    const first = items[0];
    if (!first) throw new Error("Expected scheduled fixture");
    expect(formatScheduledMeta(first)).toBe("daily 08:30 · next 2026-10-22T08:30:00.000Z");
  });

  it("caches scheduled state, stops watches, and cancels check-ins", async () => {
    const { http, get, post } = createMockHttp();
    const page: ScheduledPage = { items: makeScheduledItems() };
    get.mockResolvedValueOnce(page);
    post.mockResolvedValue({ ok: true });

    const store = createRoutinesStore();
    await store.refresh(http);
    expect(store.getSnapshot().items).toHaveLength(3);

    expect(await store.stopWatch(7, http)).toBe(true);
    expect(store.getSnapshot().items).toHaveLength(2);

    expect(await store.cancelCheckin("2026-10-21T12:00:00.000Z", http)).toBe(true);
    expect(store.getSnapshot().items).toHaveLength(1);

    store.setQuietHours({ from: "22:30", to: "06:30" });
    expect(store.getSnapshot().quietHours).toEqual({ from: "22:30", to: "06:30" });

    store.reset();
    expect(store.getSnapshot().loaded).toBe(false);
    expect(store.getSnapshot().items).toHaveLength(0);
  });

  it("builds a valid declarative JSON view and invokes run/toggle/stop actions", async () => {
    const { http, get, post } = createMockHttp();
    get.mockResolvedValueOnce({ items: makeScheduledItems() });
    post.mockResolvedValue({ ok: true });

    const store = createRoutinesStore();
    await store.refresh(http);
    store.setQuietHours({ from: "23:00", to: "07:00" });

    const doc = buildRoutinesView({ ...store.getSnapshot(), toggleable: true, runnable: true });
    expect(() => validateExtensionViewDocument(doc)).not.toThrow();
    expect(findNode(doc, "routine-toggle-routine::08:30")).toBeDefined();
    expect(findNode(doc, "watch-watch:7")).toBeDefined();
    expect(findNode(doc, "checkin-checkin:2026-10-21T12:00:00.000Z")).toBeDefined();

    const onRunRoutine = vi.fn();
    const onToggleRoutine = vi.fn();
    const provider = createRoutinesDeclarativeViewProvider({
      store,
      getHttp: () => http,
      onRunRoutine,
      onToggleRoutine,
    });
    expect(() => validateExtensionViewDocument(provider.getDocument())).not.toThrow();

    await provider.onAction?.({ actionId: `${ROUTINES_VIEW_ACTIONS.runRoutine}:routine::08:30` });
    expect(onRunRoutine).toHaveBeenCalledWith("routine::08:30");

    await provider.onAction?.({ actionId: `${ROUTINES_VIEW_ACTIONS.toggleRoutine}:routine::08:30`, value: false });
    expect(onToggleRoutine).toHaveBeenCalledWith("routine::08:30", false);

    await provider.onAction?.({ actionId: `${ROUTINES_VIEW_ACTIONS.stopWatch}:7` });
    expect(post).toHaveBeenCalledWith("/api/settings", { stopWatch: 7 });
  });

  it("refreshes on routines plugin events via client kernel", async () => {
    const { http, get } = createMockHttp();
    get.mockResolvedValue({ items: makeScheduledItems() });

    const store = createRoutinesStore();
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerService(HOST_HTTP_TOKEN, http);
    kernel.registerPlugin(createRoutinesExtension({ store }));

    kernel.emitEvent({ topic: "routine_fired", pluginId: ROUTINES_PLUGIN_ID });
    await Promise.resolve();
    await Promise.resolve();

    expect(get).toHaveBeenCalledWith("/api/scheduled");
    expect(store.getSnapshot().items).toHaveLength(3);
  });
});
