import type { FocusRoomStateResponse, FocusSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient, HostNavigation } from "@opensecond/client-kernel/host";
import { describe, expect, it, vi } from "vitest";
import {
  FOCUS_RAIL_OPEN_EVENT,
  FocusCommandPalette,
  FocusRightRail,
  FocusSettingsPanel,
  FocusTaskBadge,
  buildFocusPaletteCommands,
  createFocusSummaryStore,
  deriveFocusTaskBadge,
  dispatchFocusRailOpen,
  getActiveFocusSteps,
  getPausedFocusFrames,
  latestFocusEventKey,
  latestFocusRoomEventKey,
  pluginHealthTone,
  resolveFocusClient,
} from "./desktop/index.js";
import { FocusScreen, FocusSettingsRow, navigateFocusMobile } from "./mobile/index.js";
import { previewFocusState } from "./model.js";

function makeSummary(overrides: Partial<FocusSummaryResponse> = {}): FocusSummaryResponse {
  return {
    initialized: true,
    scopes: [
      {
        scopeId: "room:4",
        roomId: 4,
        activeFrameId: "hotfix",
        activeFrameTitle: "Hotfix latency",
        frameCount: 2,
        candidateCount: 0,
        updatedAt: 100,
      },
    ],
    taskFrontiers: [
      {
        taskId: 10,
        roomId: 4,
        frameId: "t10",
        title: "Active task",
        status: "active",
        isActiveOnStack: true,
        progress: 0.65,
        readyStepCount: 1,
        blockedStepCount: 0,
      },
      {
        taskId: 11,
        roomId: 4,
        frameId: "t11",
        title: "Blocked task",
        status: "active",
        isActiveOnStack: false,
        progress: 0.3,
        readyStepCount: 0,
        blockedStepCount: 2,
      },
      {
        taskId: 12,
        roomId: 4,
        frameId: "t12",
        title: "Completed task",
        status: "completed",
        isActiveOnStack: false,
        progress: 1,
        readyStepCount: 0,
        blockedStepCount: 0,
      },
      {
        taskId: 13,
        roomId: 4,
        frameId: "t13",
        title: "Queued task",
        status: "suspended",
        isActiveOnStack: false,
        progress: 0.2,
        readyStepCount: 1,
        blockedStepCount: 0,
      },
    ],
    totalFrames: 3,
    activeFrames: 1,
    totalCandidates: 1,
    routedTurns: 5,
    signalsScored: 2,
    taskSyncs: 1,
    lastRouteDecision: "attach",
    extraction: {
      enabled: true,
      mode: "auto_lite",
      label: "Ember Lite",
      perceiveReady: false,
      structuredConfigured: false,
      abstainedTurns: 0,
    },
    ...overrides,
  };
}

function makeMockHttp(summary: FocusSummaryResponse): HostHttpClient {
  return {
    get: vi.fn(() => Promise.resolve(summary)) as HostHttpClient["get"],
    post: vi.fn(() => Promise.reject(new Error("unused"))),
    put: vi.fn(() => Promise.reject(new Error("unused"))),
    patch: vi.fn(() => Promise.reject(new Error("unused"))),
    delete: vi.fn(() => Promise.reject(new Error("unused"))),
  };
}

describe("focus desktop and mobile view exports and contracts", () => {
  it("exports desktop and mobile components and constant names", () => {
    expect(typeof FocusSettingsPanel).toBe("function");
    expect(typeof FocusTaskBadge).toBe("function");
    expect(typeof FocusCommandPalette).toBe("function");
    expect(typeof FocusRightRail).toBe("function");
    expect(typeof FocusScreen).toBe("function");
    expect(typeof FocusSettingsRow).toBe("function");
    expect(FOCUS_RAIL_OPEN_EVENT).toBe("opensecond:focus-rail-open");
  });

  it("derives task badges for active, blocked, completed, neutral, and missing tasks", () => {
    const summary = makeSummary();
    expect(deriveFocusTaskBadge(10, summary)).toEqual({
      testId: "focus-task-badge-10",
      tone: "accent",
      label: "Active Focus · 65%",
    });
    expect(deriveFocusTaskBadge(11, summary)).toEqual({
      testId: "focus-task-badge-11",
      tone: "warn",
      label: "Focus Blocked (2)",
    });
    expect(deriveFocusTaskBadge(12, summary)).toEqual({
      testId: "focus-task-badge-12",
      tone: "success",
      label: "Focus · 100%",
    });
    expect(deriveFocusTaskBadge(13, summary)).toEqual({
      testId: "focus-task-badge-13",
      tone: "neutral",
      label: "Focus · 20%",
    });
    expect(deriveFocusTaskBadge(999, summary)).toBeNull();
    expect(deriveFocusTaskBadge(null, summary)).toBeNull();
    expect(deriveFocusTaskBadge(10, null)).toBeNull();
  });

  it("builds and filters Focus command palette entries including active scopes", () => {
    const summary = makeSummary();
    const all = buildFocusPaletteCommands({ activeRoom: 3, summary });
    expect(all.map((cmd) => cmd.id)).toEqual(["focus:open-rail", "focus:new-frame", "focus:settings-health", "focus:jump:room:4"]);
    expect(all[1]?.railOpen).toEqual({ roomId: 3, openCreate: true });
    expect(all[2]?.target).toEqual({ kind: "settings", pane: "connections", pluginId: "focus" });

    const filtered = buildFocusPaletteCommands({ activeRoom: 3, query: "hotfix", summary });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.label).toBe("Jump to Focus: Hotfix latency");

    expect(buildFocusPaletteCommands({ activeRoom: 3, query: "does-not-exist", summary })).toEqual([]);
  });

  it("orders active frame steps numerically and paused frames by return stack", () => {
    const base = previewFocusState(2);
    const active = base.frames[0]!;
    const roomState: FocusRoomStateResponse = {
      ...base,
      frames: [
        active,
        { ...active, id: "other", title: "Other open", status: "suspended" },
        { ...active, id: "done-f", title: "Done frame", status: "completed" },
        { ...active, id: "arch-f", title: "Archived frame", status: "archived" },
        { ...active, id: "top-paused", title: "Top paused", status: "suspended" },
      ],
      returnStack: [
        { frameId: "top-paused", title: "Top paused", status: "suspended", progress: 0, readyStepCount: 0, blockedStepCount: 0 },
      ],
      steps: [
        { ...base.steps[0]!, id: "s10", frameId: active.id, title: "Ten" },
        { ...base.steps[0]!, id: "s2", frameId: active.id, title: "Two" },
        { ...base.steps[0]!, id: "other-s", frameId: "other", title: "Other" },
      ],
    };

    expect(getActiveFocusSteps(roomState, active.id).map((s) => s.id)).toEqual(["s2", "s10"]);
    expect(getPausedFocusFrames(roomState, active).map((f) => f.id)).toEqual(["top-paused", "other"]);
  });

  it("tracks Focus summary store state, resolves clients, filters event keys, and dispatches navigation helpers", async () => {
    const summary = makeSummary();
    const http = makeMockHttp(summary);
    const resolved = resolveFocusClient(http);
    expect(resolved).not.toBeNull();
    expect(resolveFocusClient(resolved)).toBe(resolved);
    expect(resolveFocusClient(null)).toBeNull();

    const store = createFocusSummaryStore();
    await store.refresh(http);
    expect(store.getSnapshot()).toEqual({ summary, loading: false, error: null });
    store.reset?.();
    expect(store.getSnapshot()).toEqual({ summary: null, loading: false, error: null });

    expect(pluginHealthTone("healthy")).toBe("success");
    expect(pluginHealthTone("degraded")).toBe("warn");
    expect(pluginHealthTone("error")).toBe("danger");
    expect(pluginHealthTone("disabled")).toBe("neutral");

    const events = [
      { pluginId: "focus", topic: "updated", payload: { roomId: 2 }, emittedAt: "t1" },
      { pluginId: "memory", topic: "updated", payload: { roomId: 4 }, emittedAt: "t2" },
      { pluginId: "focus", topic: "updated", payload: { roomId: 4 }, emittedAt: "t3" },
    ];
    expect(latestFocusEventKey(events)).toBe("t3:updated:2");
    expect(latestFocusRoomEventKey(events, 2)).toBe("t1:updated:0");
    expect(latestFocusRoomEventKey(events, 99)).toBe("");

    const dispatch = vi.fn();
    dispatchFocusRailOpen({ roomId: 4, openCreate: true }, dispatch);
    expect(dispatch).toHaveBeenCalledWith({ roomId: 4, openCreate: true });

    const openRoute = vi.fn();
    const openSettings = vi.fn();
    const nav: HostNavigation = {
      openRoute,
      openSettings,
    };
    navigateFocusMobile({ kind: "account" }, undefined, nav);
    navigateFocusMobile({ kind: "focus" }, undefined, nav);
    navigateFocusMobile({ kind: "settingsGroup", group: "privacy", focus: "builtin-ai" }, undefined, nav);
    expect(openRoute).toHaveBeenNthCalledWith(1, "Account");
    expect(openRoute).toHaveBeenNthCalledWith(2, "Focus");
    expect(openSettings).toHaveBeenCalledWith({ pane: "privacy", section: "builtin-ai" });
  });
});
