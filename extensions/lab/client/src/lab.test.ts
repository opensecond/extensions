import {
  ManifestValidationError,
  createClientKernel,
  validateClientManifest,
  type HostHttpClient,
  type HostHttpOptions,
} from "@opensecond/client-kernel";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LAB_DESKTOP_UI_KIT,
  LabPage,
  LabReceiptCard,
  LabReplayView,
  LabScoreboardView,
  MathReceipt,
  promptOf as desktopPromptOf,
} from "./desktop/index.js";
import {
  LAB_API_PATHS,
  LAB_DESKTOP_ACTIVATION_EVENTS,
  LAB_DESKTOP_ROUTES,
  LAB_DESKTOP_ROUTE_IDS,
  LAB_PAGE_ROUTE_ID,
  LAB_PLUGIN_ID,
  PIPELINE,
  STAGE_LABEL,
  VERDICT_LABEL,
  count,
  createLabClient,
  createLabDesktopManifest,
  createLabExtension,
  createLabManifest,
  decisionLabel,
  decisionTone,
  fixed,
  formatAt,
  formatNumber,
  isUnit,
  numberLabel,
  pct,
  previewReplay,
  previewScoreboard,
  previewTrace,
  promptOf,
  verdictChoices,
  type LabChatMsgLike,
  type LabLabel,
  type LabLabels,
} from "./index.js";

function makeMockHttp() {
  const get = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const post = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const put = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const patch = vi.fn<(path: string, body?: unknown, options?: HostHttpOptions) => Promise<unknown>>();
  const del = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>();
  const http: HostHttpClient = {
    get: <T>(path: string, options?: HostHttpOptions) => (options === undefined ? get(path) : get(path, options)) as Promise<T>,
    post: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options === undefined ? post(path, body) : post(path, body, options)) as Promise<T>,
    put: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options === undefined ? put(path, body) : put(path, body, options)) as Promise<T>,
    patch: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options === undefined ? patch(path, body) : patch(path, body, options)) as Promise<T>,
    delete: <T>(path: string, options?: HostHttpOptions) => (options === undefined ? del(path) : del(path, options)) as Promise<T>,
  };
  return { http, get, post, put, patch, del };
}

describe("manifest", () => {
  it("builds valid default and Desktop manifests with canonical routes, aliases, and activation events", () => {
    const base = createLabManifest();
    expect(base.id).toBe(LAB_PLUGIN_ID);
    expect(base.name).toBe("Lab");
    expect(base.version).toBe("0.1.0");
    expect(base.serverManaged).toBe(true);
    expect(base.defaultEnabled).toBe(true);
    expect(base.capabilities).toEqual(["ui_slots", "lifecycle", "services", "routes"]);
    expect(() => validateClientManifest(base)).not.toThrow();

    expect(LAB_PAGE_ROUTE_ID).toBe("lab.page");
    expect(LAB_DESKTOP_ROUTE_IDS).toEqual({ page: "lab.page" });
    expect(LAB_DESKTOP_ROUTES).toEqual([{ routeId: "lab.page", title: "Lab", presentation: "screen", aliases: ["lab"] }]);
    expect(LAB_DESKTOP_ACTIVATION_EVENTS).toEqual(["onRoute:lab.page"]);

    const desktop = createLabDesktopManifest();
    expect(() => validateClientManifest(desktop)).not.toThrow();
    expect(desktop.platforms).toEqual(["desktop"]);
    expect(desktop.serverManaged).toBe(true);
    expect(desktop.defaultEnabled).toBe(true);
    expect(desktop.routes).toEqual(LAB_DESKTOP_ROUTES);
    expect(desktop.activationEvents).toEqual(["onRoute:lab.page"]);

    const overridden = createLabDesktopManifest({ defaultEnabled: false, activationEvents: ["onRoute:lab.page", "onBoot"] });
    expect(overridden.defaultEnabled).toBe(false);
    expect(overridden.activationEvents).toEqual(["onRoute:lab.page", "onBoot"]);
    expect(createLabDesktopManifest().defaultEnabled).toBe(true);

    expect(() =>
      createLabManifest({
        capabilities: ["lifecycle"],
        routes: LAB_DESKTOP_ROUTES,
      }),
    ).toThrow(ManifestValidationError);
  });
});

describe("api", () => {
  it("dispatches all Lab endpoints with query params, bodies, and abort signals", async () => {
    const trace = previewTrace({});
    const scoreboard = previewScoreboard(7);
    const replay = previewReplay({ days: 7, tauHigh: 0.7 });
    const label: LabLabel = { receiptId: "perceive:preview-0", verdict: "right", at: 1_760_000_000 };
    const labels: LabLabels = { labels: [label] };

    const { http, get, post } = makeMockHttp();
    get
      .mockResolvedValueOnce(trace)
      .mockResolvedValueOnce(trace)
      .mockResolvedValueOnce(labels)
      .mockResolvedValueOnce(labels)
      .mockResolvedValueOnce(scoreboard)
      .mockResolvedValueOnce(scoreboard);
    post.mockResolvedValueOnce(label).mockResolvedValueOnce(replay);

    const client = createLabClient(http);
    const controller = new AbortController();

    await expect(client.getTrace()).resolves.toEqual(trace);
    await expect(
      client.getTrace(
        { stage: "compact", q: "save", anomalies: true, unlabeled: true, decisions: true, message: 420, days: 30, limit: 20 },
        controller.signal,
      ),
    ).resolves.toEqual(trace);
    await expect(client.listLabels()).resolves.toEqual(labels);
    await expect(client.listLabels(controller.signal)).resolves.toEqual(labels);
    await expect(client.labelReceipt({ receiptId: label.receiptId, verdict: "right" })).resolves.toEqual(label);
    await expect(client.getScoreboard()).resolves.toEqual(scoreboard);
    await expect(client.getScoreboard(30, controller.signal)).resolves.toEqual(scoreboard);
    await expect(client.replay({ days: 7, tauHigh: 0.7 })).resolves.toEqual(replay);

    expect(get).toHaveBeenNthCalledWith(1, LAB_API_PATHS.trace);
    expect(get).toHaveBeenNthCalledWith(2, LAB_API_PATHS.trace, {
      query: { stage: "compact", q: "save", anomalies: true, unlabeled: true, decisions: true, message: 420, days: 30, limit: 20 },
      signal: controller.signal,
    });
    expect(get).toHaveBeenNthCalledWith(3, LAB_API_PATHS.labels);
    expect(get).toHaveBeenNthCalledWith(4, LAB_API_PATHS.labels, { signal: controller.signal });
    expect(get).toHaveBeenNthCalledWith(5, LAB_API_PATHS.scoreboard);
    expect(get).toHaveBeenNthCalledWith(6, LAB_API_PATHS.scoreboard, { query: { days: 30 }, signal: controller.signal });
    expect(post).toHaveBeenNthCalledWith(1, LAB_API_PATHS.labels, { receiptId: label.receiptId, verdict: "right" });
    expect(post).toHaveBeenNthCalledWith(2, LAB_API_PATHS.replay, { days: 7, tauHigh: 0.7 });
  });
});

describe("createLabExtension + createClientKernel", () => {
  it("registers routes, resolves route aliases, registers slots, forwards lifecycle hooks, and cleans up on unregister", async () => {
    const kernel = createClientKernel({ platform: "desktop" });
    const lifecycle: string[] = [];

    const plugin = createLabExtension({
      manifest: createLabDesktopManifest({
        uiSlots: [{ slot: "settings_panel", slotId: "lab-settings", title: "Lab", priority: 20 }],
      }),
      slots: [{ slotId: "lab-settings", loader: () => Promise.resolve({ default: "lab-slot" }) }],
      routeLoaders: {
        [LAB_PAGE_ROUTE_ID]: () => Promise.resolve({ default: LabPage }),
      },
      onBoot: () => {
        lifecycle.push("boot");
      },
      onForeground: () => {
        lifecycle.push("foreground");
      },
      onBackground: () => {
        lifecycle.push("background");
      },
      onNetworkChange: () => {
        lifecycle.push("network");
      },
      onServerChange: () => {
        lifecycle.push("server_change");
      },
      onSignOut: () => {
        lifecycle.push("sign_out");
      },
    });

    expect(kernel.registerPlugin(plugin)).toBe(true);
    const route = kernel.resolveRoute(LAB_PAGE_ROUTE_ID);
    expect(route?.declaration.title).toBe("Lab");
    expect((route?.declaration as { readonly aliases?: readonly string[] } | undefined)?.aliases).toEqual(["lab"]);
    expect(await route?.loader()).toEqual({ default: LabPage });
    expect(kernel.resolveSlots("settings_panel").map((s) => s.declaration.slotId)).toEqual(["lab-settings"]);

    await kernel.dispatchLifecycle({ type: "boot", serverId: "srv-1" });
    await kernel.dispatchLifecycle({ type: "foreground" });
    await kernel.dispatchLifecycle({ type: "background" });
    await kernel.dispatchLifecycle({ type: "network_change", online: true, link: "wifi" });
    await kernel.dispatchLifecycle({ type: "server_change", previousServerId: "srv-1", serverId: "srv-2" });
    await kernel.dispatchLifecycle({ type: "sign_out", previousServerId: "srv-2" });
    expect(lifecycle).toEqual(["boot", "foreground", "background", "network", "server_change", "sign_out"]);

    expect(kernel.unregisterPlugin(LAB_PLUGIN_ID)).toBe(true);
    expect(kernel.resolveRoute(LAB_PAGE_ROUTE_ID)).toBeUndefined();
    expect(kernel.resolveSlots("settings_panel")).toHaveLength(0);
  });
});

describe("format", () => {
  it("formats stage labels, decisions, tones, numbers, percentages, relative times, and verdict choices", () => {
    expect(PIPELINE).toEqual(["perceive", "ground", "revision", "focus", "wake", "compact"]);
    expect(STAGE_LABEL.compact).toBe("Compact");
    expect(VERDICT_LABEL.wrong_revision).toBe("Wrong revision");

    expect(decisionLabel("accept_local")).toBe("Accept");
    expect(decisionLabel("create_candidate")).toBe("New topic");
    expect(decisionLabel("custom_gate_usd")).toBe("Custom gate");

    expect(decisionTone({ decision: "escalate", acted: false, anomaly: true })).toBe("warn");
    expect(decisionTone({ decision: "accept_local", acted: true, anomaly: false })).toBe("success");
    expect(decisionTone({ decision: "abstain", acted: false, anomaly: true })).toBe("info");
    expect(decisionTone({ decision: "swept", acted: false, anomaly: false })).toBe("neutral");

    expect(numberLabel("posterior:task-12")).toBe("P(task-12)");
    expect(numberLabel("tau_low")).toBe("τ low (abstain below)");
    expect(numberLabel("calibrated_confidence")).toBe("Calibrated confidence");

    expect(isUnit({ key: "calibrated_confidence", value: 0.4 })).toBe(true);
    expect(isUnit({ key: "actual_cache_hit_rate", value: 0.89 })).toBe(true);
    expect(isUnit({ key: "stickiness_kappa", value: 0.4 })).toBe(false);
    expect(isUnit({ key: "net_saving_usd", value: 0.48 })).toBe(false);
    expect(isUnit({ key: "mutated_claims", value: 1 })).toBe(false);

    expect(formatNumber({ key: "latency_ms", value: 212.4 })).toBe("212 ms");
    expect(formatNumber({ key: "latency_ms", value: 4.25 })).toBe("4.3 ms");
    expect(formatNumber({ key: "idle_secs", value: 45.6 })).toBe("46 s");
    expect(formatNumber({ key: "break_even_turns", value: 3.24 })).toBe("3.2");
    expect(formatNumber({ key: "net_saving_usd", value: -0.05 })).toBe("-$0.050");
    expect(formatNumber({ key: "tokens_before", value: 142_000 })).toBe("142,000");
    expect(formatNumber({ key: "mutated_claims", value: 2 })).toBe("2");
    expect(formatNumber({ key: "posterior", value: 0.71 })).toBe("0.710");

    expect(pct(0.75)).toBe("75%");
    expect(pct(0.754, 1)).toBe("75.4%");
    expect(pct(null)).toBe("—");
    expect(fixed(0.5)).toBe("0.500");
    expect(fixed(undefined)).toBe("—");
    expect(count(12_345)).toBe("12,345");

    const nowMs = 1_760_000_000_000;
    expect(formatAt(1_760_000_000 - 30, nowMs)).toBe("just now");
    expect(formatAt(1_760_000_000 - 300, nowMs)).toBe("5 min ago");
    expect(formatAt(1_760_000_000 - 7200, nowMs)).toBe("2 h ago");

    expect(verdictChoices("perceive").map((c) => c.verdict)).toEqual(["right", "wrong_should_wake", "wrong_stay_quiet"]);
    expect(verdictChoices("focus").map((c) => c.verdict)).toEqual(["right", "wrong_should_wake", "wrong_stay_quiet", "wrong_cluster"]);
    expect(verdictChoices("revision").map((c) => c.verdict)).toEqual([
      "right",
      "wrong_should_wake",
      "wrong_stay_quiet",
      "wrong_cluster",
      "wrong_revision",
    ]);
  });
});

describe("preview", () => {
  it("filters preview trace, builds scoreboard, and replays candidate thresholds", () => {
    const all = previewTrace();
    expect(all.days).toBe(7);
    expect(all.total).toBe(7);
    expect(all.sources).toHaveLength(6);
    expect(all.sources.find((s) => s.stage === "ground")?.live).toBe(false);

    const compactOnly = previewTrace({ stage: "compact" });
    expect(compactOnly.receipts).toHaveLength(1);
    expect(compactOnly.receipts[0]?.id).toBe("compact:preview-c1");

    const byMsg = previewTrace({ message: 412 });
    expect(byMsg.receipts).toHaveLength(1);
    expect(byMsg.receipts[0]?.id).toBe("focus:preview-1");

    const anomalies = previewTrace({ anomalies: true });
    expect(anomalies.receipts.every((r) => r.anomaly)).toBe(true);
    expect(anomalies.receipts.length).toBeGreaterThan(0);

    const search = previewTrace({ q: "android" });
    expect(search.receipts.map((r) => r.id)).toEqual(["beliefs:preview-b2"]);

    const board = previewScoreboard(30);
    expect(board.days).toBe(30);
    expect(board.compact?.predictedSavingUsd).toBe(0.84);
    expect(board.baseline.gatePrecision).toBe(0.75);

    const noChange = previewReplay({ days: 7 });
    expect(noChange.changed).toBe(0);
    expect(noChange.flips).toEqual([]);
    expect(noChange.precisionAfter).toBe(0.75);

    const lowered = previewReplay({ days: 7, tauHigh: 0.6 });
    expect(lowered.changed).toBeGreaterThan(0);
    expect(lowered.flips.some((f) => f.before === "escalate" && f.after === "accept_local")).toBe(true);
    expect(lowered.after.accept).toBeGreaterThan(lowered.before.accept);
  });
});

describe("promptOf and desktop exports", () => {
  it("finds the message a reply answered and exposes desktop views", () => {
    const chat: readonly LabChatMsgLike[] = [
      { id: 1, mine: true },
      { id: 2, mine: false },
      { id: 3, event: { kind: "calendar" } },
      { id: 4, mine: false },
      { id: 5, mine: true },
      { id: 6, mine: false },
    ];
    expect(promptOf(chat, 6)).toBe(5);
    expect(promptOf(chat, 4)).toBe(3);
    expect(promptOf(chat, 2)).toBe(1);
    expect(promptOf(chat, 1)).toBeNull();
    expect(promptOf(undefined, 4)).toBeNull();
    expect(desktopPromptOf).toBe(promptOf);

    expect(typeof LabPage).toBe("function");
    expect(typeof LabReceiptCard).toBe("function");
    expect(typeof LabReplayView).toBe("function");
    expect(typeof LabScoreboardView).toBe("function");
    expect(typeof MathReceipt).toBe("function");
    expect(typeof DEFAULT_LAB_DESKTOP_UI_KIT.Badge).toBe("function");
  });
});
