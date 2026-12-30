import type { MemoryCueView, MemoryObservationView, MemorySummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient, HostHttpOptions } from "@opensecond/client-kernel";
import { validateExtensionViewDocument, type ExtensionViewDocument, type ExtensionViewSectionNode } from "@opensecond/client-kernel/ui";
import { describe, expect, it, vi } from "vitest";
import {
  MEMORY_PLUGIN_ID,
  MEMORY_VIEW_ACTIONS,
  buildMemoryDeclarativeView,
  createMemoryDeclarativeViewProvider,
  createMemorySummaryStore,
} from "./index.js";

function makeCue(overrides?: Partial<MemoryCueView>): MemoryCueView {
  return {
    cueId: "cue-1",
    title: "Release checklist",
    content: "Always check migrations.",
    source: "manual",
    includeInContext: true,
    priority: 1,
    factId: null,
    roomId: null,
    spaceId: null,
    shared: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeObservation(overrides?: Partial<MemoryObservationView>): MemoryObservationView {
  return {
    observationId: "obs-1",
    kind: "turn_observed",
    summary: "User prefers concise diffs.",
    roomId: 4,
    taskId: null,
    createdAt: 1200,
    ...overrides,
  };
}

function makeSummary(overrides?: Partial<MemorySummaryResponse>): MemorySummaryResponse {
  return {
    pluginId: MEMORY_PLUGIN_ID,
    config: {
      turnContextEnabled: true,
      afterTurnLearningEnabled: true,
      signalObservationEnabled: true,
      autoMatchFacts: true,
      autoMatchEpisodes: true,
      contextTokenBudget: 600,
    },
    facts: {
      confirmed: 12,
      hidden: 1,
      pending: 2,
      pinned: 3,
      sensitive: 0,
      superseded: 1,
      tombstones: 0,
      total: 15,
    },
    learning: {
      activeTrials: 2,
      lessons: 4,
      recentCorrections: 1,
      untriagedCandidates: 0,
    },
    recall: {
      embeddedDocs: 40,
      embedModel: "text-embed",
      hasEmbedder: true,
      indexedDocs: 50,
    },
    profile: {
      day: "2026-12-28",
      eligibleFacts: 12,
      estimatedTokens: 180,
      markdown: "# Profile",
    },
    cognition: {
      activeClaims: 10,
      contestedClaims: 1,
      groundingReceipts: 8,
      heldClaims: 0,
      lowTrustFacts: 1,
      openConflicts: 2,
      rejectedByEntrenchment: 0,
      revisionReceipts: 3,
      supersededClaims: 1,
    },
    mnemonic: {
      belowThresholdItems: 2,
      concepts: 6,
      dueItems: 3,
      hasPrerequisiteCycle: false,
      links: 5,
      retentionItems: 9,
      reviewsRecorded: 14,
    },
    activeCues: [makeCue()],
    cuesCount: 1,
    contextFramesServed: 7,
    episodesPushed: 2,
    observationsCount: 4,
    recentObservations: [makeObservation()],
    searchesObserved: 3,
    signalEventsObserved: 5,
    taskEventsObserved: 2,
    turnsObserved: 11,
    ...overrides,
  };
}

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

function expectValidRoundTrip(viewDoc: ExtensionViewDocument): ExtensionViewDocument {
  expect(() => validateExtensionViewDocument(viewDoc)).not.toThrow();
  const roundTripped = JSON.parse(JSON.stringify(viewDoc)) as ExtensionViewDocument;
  expect(roundTripped).toStrictEqual(viewDoc);
  expect(() => validateExtensionViewDocument(roundTripped)).not.toThrow();
  return roundTripped;
}

function findSection(doc: ExtensionViewDocument, id: string): ExtensionViewSectionNode | undefined {
  return doc.nodes.find((node): node is ExtensionViewSectionNode => node.kind === "section" && node.id === id);
}

describe("memory declarative view", () => {
  it("builds valid JSON-serializable documents across idle, loading, and error states", () => {
    const idleDoc = expectValidRoundTrip(buildMemoryDeclarativeView({ summary: null, loading: false, error: null }));
    expect(idleDoc.id).toBe("memory.overview");
    expect(idleDoc.nodes[0]).toMatchObject({
      kind: "notice",
      id: "memory-empty",
      tone: "neutral",
      title: "Memory summary not loaded yet.",
    });
    const idleOverview = findSection(idleDoc, "memory-overview");
    expect(idleOverview?.children[0]).toMatchObject({
      kind: "kpi_grid",
      items: [
        { id: "memory-facts", value: "—" },
        { id: "memory-cues", value: "—" },
        { id: "memory-observations", value: "—" },
        { id: "memory-learning", value: "—" },
      ],
    });
    expect(idleOverview?.children[1]).toMatchObject({
      kind: "action_row",
      actions: [{ id: MEMORY_VIEW_ACTIONS.refresh, label: "Refresh memory" }],
    });

    const loadingDoc = expectValidRoundTrip(buildMemoryDeclarativeView({ summary: null, loading: true, error: null }));
    expect(loadingDoc.nodes[0]).toMatchObject({
      kind: "notice",
      id: "memory-loading",
      tone: "neutral",
      title: "Loading Memory summary…",
    });

    const errorDoc = expectValidRoundTrip(
      buildMemoryDeclarativeView({ summary: null, loading: false, error: "Network down", disabled: true }),
    );
    expect(errorDoc.nodes[0]).toMatchObject({
      kind: "notice",
      id: "memory-error",
      tone: "danger",
      body: "Network down",
      action: { id: MEMORY_VIEW_ACTIONS.refresh, label: "Retry", disabled: true },
    });
    expect(findSection(errorDoc, "memory-overview")?.action?.disabled).toBe(true);
  });

  it("renders KPIs, alerts, capped pinned cues, and recent observations for populated summaries", () => {
    const manyCues = Array.from({ length: 7 }, (_, i) =>
      makeCue({
        cueId: `cue-${i}`,
        title: `Cue ${i}`,
        shared: i === 0,
        includeInContext: i !== 1,
        factId: i === 0 ? "pref/theme" : null,
        roomId: i === 1 ? 9 : null,
      }),
    );
    const manyObservations = Array.from({ length: 7 }, (_, i) =>
      makeObservation({
        observationId: `obs-${i}`,
        kind: i === 0 ? "task_event" : i === 1 ? "___" : "turn_learning",
        summary: `Observation ${i}`,
        roomId: i === 0 ? 3 : null,
        taskId: i === 0 ? 12 : null,
      }),
    );

    const doc = expectValidRoundTrip(
      buildMemoryDeclarativeView({
        summary: makeSummary({ activeCues: manyCues, cuesCount: 7, recentObservations: manyObservations, observationsCount: 7 }),
        loading: false,
        error: null,
      }),
    );

    const overview = findSection(doc, "memory-overview");
    expect(overview?.badge).toBe("600 tok");
    expect(overview?.children[0]).toMatchObject({
      kind: "kpi_grid",
      items: [
        { id: "memory-facts", label: "Confirmed Facts", value: "12 / 15" },
        { id: "memory-cues", label: "Active Cues", value: "7 (7 served)" },
        { id: "memory-observations", label: "Observations", value: "7" },
        { id: "memory-learning", label: "Learning Rules", value: "4 + 2" },
      ],
    });

    const alerts = findSection(doc, "memory-alerts");
    expect(alerts?.children).toEqual([
      { kind: "metric_row", id: "memory-open-conflicts", label: "Revision conflicts", value: "2 open conflicts", tone: "warn" },
      { kind: "metric_row", id: "memory-retention-alerts", label: "FSRS-5 retention", value: "3 due · 2 fading", tone: "warn" },
      { kind: "metric_row", id: "memory-superseded-facts", label: "Superseded facts", value: "1", tone: "warn" },
    ]);

    const cuesSection = findSection(doc, "memory-cues-section");
    expect(cuesSection?.badge).toBe("7");
    expect(cuesSection?.children).toHaveLength(5);
    expect(cuesSection?.children[0]).toMatchObject({
      kind: "list_row",
      id: "cue-cue-0",
      title: "Cue 0",
      subtitle: "fact: pref/theme",
      badge: "shared",
      tone: "neutral",
    });
    expect(cuesSection?.children[1]).toMatchObject({
      kind: "list_row",
      id: "cue-cue-1",
      subtitle: "room #9",
      tone: "warn",
    });

    const obsSection = findSection(doc, "memory-observations-section");
    expect(obsSection?.badge).toBe("7");
    expect(obsSection?.children).toHaveLength(5);
    expect(obsSection?.children[0]).toMatchObject({
      kind: "list_row",
      id: "obs-obs-0",
      title: "Observation 0",
      subtitle: "task event · room #3 · task #12",
      badge: "task event",
      tone: "neutral",
    });
    expect(obsSection?.children[1]).toMatchObject({
      kind: "list_row",
      id: "obs-obs-1",
      subtitle: "observation",
      badge: "observation",
    });
  });

  it("renders empty cue and observation notices and omits alerts when summary is clean", () => {
    const cleanSummary = makeSummary({
      activeCues: [],
      cuesCount: 0,
      recentObservations: [],
      observationsCount: 0,
      facts: { ...makeSummary().facts, superseded: 0 },
      cognition: { ...makeSummary().cognition!, openConflicts: 0 },
      mnemonic: { ...makeSummary().mnemonic!, dueItems: 0, belowThresholdItems: 0 },
    });

    const doc = expectValidRoundTrip(buildMemoryDeclarativeView({ summary: cleanSummary, loading: false, error: null }));
    expect(findSection(doc, "memory-alerts")).toBeUndefined();
    expect(findSection(doc, "memory-cues-section")?.children).toEqual([
      { kind: "notice", id: "memory-cues-empty", tone: "neutral", title: "12 remembered facts · no pinned cues" },
    ]);
    expect(findSection(doc, "memory-observations-section")?.children).toEqual([
      { kind: "notice", id: "memory-observations-empty", tone: "neutral", title: "No recent observations yet." },
    ]);
  });

  it("memoizes documents, notifies subscribers, and routes refresh actions", async () => {
    const summary = makeSummary();
    const { http, get } = makeMockHttp();
    get.mockResolvedValueOnce(summary);

    const store = createMemorySummaryStore(() => http);
    const onRefresh = vi.fn(() => Promise.resolve());
    const provider = createMemoryDeclarativeViewProvider({ store, onRefresh });

    const listener = vi.fn();
    const unsub = provider.subscribe(listener);

    const initial = provider.getDocument();
    expect(provider.getDocument()).toBe(initial);
    expectValidRoundTrip(initial);

    await store.refresh();
    const loaded = provider.getDocument();
    expect(loaded).not.toBe(initial);
    expect(provider.getDocument()).toBe(loaded);
    expectValidRoundTrip(loaded);

    await provider.onAction?.({ actionId: MEMORY_VIEW_ACTIONS.refresh });
    await provider.onAction?.({ actionId: "unknown_action" });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    const beforeUnsub = listener.mock.calls.length;
    unsub();
    store.reset();
    expect(listener).toHaveBeenCalledTimes(beforeUnsub);
  });

  it("falls back to getHttp for refresh and handles missing handlers safely", async () => {
    const summary = makeSummary();
    const { http, get } = makeMockHttp();
    get.mockResolvedValueOnce(summary);

    const store = createMemorySummaryStore();
    const providerWithHttp = createMemoryDeclarativeViewProvider({ store, getHttp: () => http });
    await providerWithHttp.onAction?.({ actionId: MEMORY_VIEW_ACTIONS.refresh });
    expect(get).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().summary).toEqual(summary);

    const noopProvider = createMemoryDeclarativeViewProvider({ store });
    expect(noopProvider.onAction?.({ actionId: MEMORY_VIEW_ACTIONS.refresh })).toBeUndefined();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
