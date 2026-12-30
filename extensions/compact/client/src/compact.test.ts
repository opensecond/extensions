import type { CompactReceiptsResponse, CompactSettings, CompactStats, CompactSummary } from "@opensecond/api-types";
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
  COMPACT_PLUGIN_ID,
  COMPACT_VIEW_ACTIONS,
  buildCompactSettingsView,
  createCompactClient,
  createCompactDeclarativeViewProvider,
  createCompactExtension,
  createCompactManifest,
  createCompactSummaryStore,
  formatCompactPercent,
  formatCompactSavingsLabel,
  formatCompactTokens,
  formatCompactUsd,
  formatShadowGateLabel,
  formatShadowGateSamplesLabel,
  getCompactModeTone,
  getCompactReceiptTone,
} from "./index.js";

function makeSummary(overrides?: Partial<CompactSummary>): CompactSummary {
  const zeroStats = {
    acted: 0,
    agentCompactions: 0,
    cacheHitRate: 0,
    cacheSurprises: 0,
    callsPerTurn: 0,
    contextTokensPerTurn: 0,
    fired: 0,
    freshSessions: 0,
    outputTokensPerTurn: 0,
    predictedSavingUsd: 0,
    predictedTokensSavedPerTurn: 0,
    promptTokensPerTurn: 0,
    scored: 0,
    turns: 0,
  };
  return {
    settings: {
      mode: "shadow",
      observationWindowTurns: 10,
      minMaskTokens: 200,
      checkpointTokens: 8000,
      defaultRemainingTurns: 6,
      hardTokenLimit: 96000,
      minNetSavingUsd: 0,
    },
    shadowGate: {
      ready: false,
      daysObserved: 3.5,
      requiredDays: 7,
      scoredTurns: 12,
      minScoredTurns: 20,
      cacheSurpriseRate: 0.05,
      maxCacheSurpriseRate: 0.15,
      reasons: ["observed 3.5 days of shadow data (need at least 7 days)"],
    },
    week: {
      days: 7,
      all: { ...zeroStats, turns: 20, promptTokensPerTurn: 48200, cacheHitRate: 0.84, fired: 4, acted: 1 },
      shadow: {
        ...zeroStats,
        turns: 15,
        promptTokensPerTurn: 50000,
        cacheHitRate: 0.8,
        fired: 3,
        predictedSavingUsd: 0.425,
        predictedTokensSavedPerTurn: 12400,
      },
      active: { ...zeroStats, turns: 5, promptTokensPerTurn: 36000, cacheHitRate: 0.91, fired: 1, acted: 1 },
    },
    ...overrides,
  };
}

function makeReceipts(): CompactReceiptsResponse {
  return {
    receipts: [
      {
        id: "compact:1:10",
        roomId: 1,
        messageId: 10,
        at: 1730000000,
        turnIndex: 8,
        mode: "shadow",
        receipt: {
          decision: "fire",
          acted: false,
          summary: "Would start fresh from a checkpoint: 180k -> 28k tokens",
          anomaly: true,
          numbers: [],
          facts: [],
        },
      },
    ],
  };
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

describe("@opensecond/ext-compact", () => {
  it("produces a valid manifest with lazy settings_panel activation", () => {
    const manifest = createCompactManifest();
    expect(manifest.id).toBe(COMPACT_PLUGIN_ID);
    expect(manifest.activationEvents).toEqual(["onSlot:settings_panel"]);
    expect(() => validateClientManifest(manifest)).not.toThrow();
  });

  it("calls the real /api/plugins/compact/* routes", async () => {
    const { http, get, post } = createMockHttp();
    const summary = makeSummary();
    const stats: CompactStats = summary.week;
    const receipts = makeReceipts();
    get.mockResolvedValueOnce(summary).mockResolvedValueOnce(stats).mockResolvedValueOnce(receipts);
    post.mockResolvedValueOnce({ ...summary.settings, mode: "active" } satisfies CompactSettings);

    const client = createCompactClient(http);
    expect(await client.getSummary()).toEqual(summary);
    expect(await client.getStats({ days: 14 })).toEqual(stats);
    expect(await client.getReceipts({ days: 7, limit: 15 })).toEqual(receipts);
    expect(await client.updateConfig({ mode: "active", forceActive: true })).toEqual({ ...summary.settings, mode: "active" });

    expect(get).toHaveBeenNthCalledWith(1, "/api/plugins/compact/summary");
    expect(get).toHaveBeenNthCalledWith(2, "/api/plugins/compact/stats", { query: { days: 14 } });
    expect(get).toHaveBeenNthCalledWith(3, "/api/plugins/compact/receipts", { query: { days: 7, limit: 15 } });
    expect(post).toHaveBeenCalledWith("/api/plugins/compact/config", { mode: "active", forceActive: true });
  });

  it("formats token savings, percentages, shadow gate readiness, and receipt tones", () => {
    const summary = makeSummary();
    expect(formatCompactPercent(0.844)).toBe("84%");
    expect(formatCompactPercent(null)).toBe("—");
    expect(formatCompactTokens(48200)).toBe("48k");
    expect(formatCompactTokens(1_500_000)).toBe("1.5M");
    expect(formatCompactTokens(320)).toBe("320");
    expect(formatCompactUsd(0.4256)).toBe("$0.426");
    expect(getCompactModeTone("active")).toBe("success");
    expect(getCompactModeTone("shadow")).toBe("warn");
    expect(getCompactModeTone("off")).toBe("neutral");
    expect(formatShadowGateLabel(summary.shadowGate)).toBe("3.5 / 7 days observed");
    expect(formatShadowGateLabel({ ...summary.shadowGate, ready: true })).toBe("Ready for active mode");
    expect(formatShadowGateSamplesLabel(summary.shadowGate)).toBe("12 / 20 scored turns");
    expect(formatCompactSavingsLabel(summary.week.shadow)).toBe("12k/turn ($0.425)");
    const firstReceipt = makeReceipts().receipts[0];
    if (!firstReceipt) throw new Error("Expected receipt fixture");
    expect(getCompactReceiptTone(firstReceipt)).toBe("warn");
    expect(getCompactReceiptTone({ receipt: { ...firstReceipt.receipt, acted: true } })).toBe("success");
  });

  it("caches summary state, updates settings optimistically, and resets on server change", async () => {
    const { http, get } = createMockHttp();
    const summary = makeSummary();
    get.mockResolvedValue(summary);

    const store = createCompactSummaryStore();
    const listener = vi.fn();
    store.subscribe(listener);

    expect(store.shouldFetch(http)).toBe(true);
    await store.refresh(http);
    expect(store.getSnapshot().summary).toEqual(summary);
    expect(store.shouldFetch(http)).toBe(false);

    store.setSettings({ ...summary.settings, observationWindowTurns: 14 });
    expect(store.getSnapshot().summary?.settings.observationWindowTurns).toBe(14);

    store.reset();
    expect(store.getSnapshot()).toEqual({ summary: null, loading: false, error: null });
    expect(listener).toHaveBeenCalled();
  });

  it("builds a valid declarative JSON view and handles mode/save/receipt actions", async () => {
    const { http, get, post } = createMockHttp();
    const summary = makeSummary();
    const updatedSettings: CompactSettings = { ...summary.settings, mode: "active", checkpointTokens: 12000 };
    get.mockResolvedValueOnce(summary).mockResolvedValueOnce(makeReceipts());
    post.mockResolvedValueOnce(updatedSettings);

    const store = createCompactSummaryStore();
    await store.refresh(http);

    const doc = buildCompactSettingsView({ ...store.getSnapshot(), receipts: makeReceipts().receipts });
    expect(() => validateExtensionViewDocument(doc)).not.toThrow();
    expect(findNode(doc, "compact-shadow-gate")).toBeDefined();
    expect(findNode(doc, "compact-receipt-compact:1:10")).toBeDefined();

    const provider = createCompactDeclarativeViewProvider({ store, getHttp: () => http });
    expect(() => validateExtensionViewDocument(provider.getDocument())).not.toThrow();

    await provider.onAction?.({ actionId: COMPACT_VIEW_ACTIONS.setCheckpointTokens, value: 12000 });
    await provider.onAction?.({ actionId: COMPACT_VIEW_ACTIONS.activateOverride });
    expect(post).toHaveBeenCalledWith("/api/plugins/compact/config", { mode: "active", forceActive: true });
    expect(store.getSnapshot().summary?.settings.mode).toBe("active");

    await provider.onAction?.({ actionId: COMPACT_VIEW_ACTIONS.loadReceipts });
    expect(findNode(provider.getDocument(), "compact-receipt-compact:1:10")).toBeDefined();
  });

  it("refreshes on compact plugin events via client kernel", async () => {
    const { http, get } = createMockHttp();
    get.mockResolvedValue(makeSummary());

    const store = createCompactSummaryStore();
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerService(HOST_HTTP_TOKEN, http);
    kernel.registerPlugin(createCompactExtension({ store }));

    kernel.emitEvent({ topic: "compact_changed", pluginId: COMPACT_PLUGIN_ID });
    await Promise.resolve();
    await Promise.resolve();

    expect(get).toHaveBeenCalledWith("/api/plugins/compact/summary");
    expect(store.getSnapshot().summary).not.toBeNull();
  });
});
