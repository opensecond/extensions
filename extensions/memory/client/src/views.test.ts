import type { MemorySummaryResponse, SpaceView } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel/host";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MEMORY_PAGE_UI_KIT,
  GROUNDING_OPTIONS,
  HEALTH_OPTIONS,
  INITIAL_LINK_FORM,
  LINK_KINDS,
  MEMORY_DESKTOP_ACTIVATION_EVENTS,
  MEMORY_DESKTOP_ROUTES,
  MEMORY_DESKTOP_ROUTE_IDS,
  MEMORY_DESKTOP_UI_SLOTS,
  MEMORY_PAGE_ROUTE_ID,
  MemoryCognitionPanel,
  MemoryPage,
  MemorySettingsPanel,
  MemorySidebarSection,
  REVIEW_OUTCOMES,
  REVISION_OPTIONS,
  W3_DEMO_MEMORY,
  buildMemoryGraphLinkPayload,
  buildMemorySettingsBadges,
  buildMemorySettingsKpis,
  buildMemorySpaceOptions,
  clampMemoryLinkWeight,
  createMemoryDesktopManifest,
  deriveMemorySidebarModel,
  getNonAgentSpaces,
  isHostHttpClient,
  latestMemoryEventKey,
  pluginHealthTone,
  resolveMemoryClient,
  trialDays,
} from "./desktop/index.js";
import { AboutYouScreen, FactScreen } from "./mobile/index.js";

function makeSpaces(): SpaceView[] {
  return [
    { id: 1, name: "Personal", slug: "personal", kind: "personal", personal: true, createdAt: "2026-12-20T00:00:00Z" },
    { id: 2, name: "Engineering", slug: "eng", kind: "shared", personal: false, createdAt: "2026-12-20T00:00:00Z" },
    { id: 3, name: "Agent Scratch", slug: "agent", kind: "agent", personal: false, createdAt: "2026-12-20T00:00:00Z" },
  ];
}

function makeSummary(overrides: Partial<MemorySummaryResponse> = {}): MemorySummaryResponse {
  return {
    pluginId: "memory",
    config: {
      turnContextEnabled: true,
      afterTurnLearningEnabled: true,
      signalObservationEnabled: true,
      autoMatchFacts: true,
      autoMatchEpisodes: true,
      contextTokenBudget: 640,
    },
    facts: { total: 8, confirmed: 6, pending: 2, pinned: 1, hidden: 0, sensitive: 0, tombstones: 1, superseded: 1 },
    learning: { lessons: 3, activeTrials: 1, recentCorrections: 0, untriagedCandidates: 0 },
    recall: { indexedDocs: 42, embeddedDocs: 42, hasEmbedder: true, embedModel: "embed-v1" },
    profile: { day: "2026-12-28", estimatedTokens: 64, eligibleFacts: 6, markdown: "OK" },
    cognition: {
      activeClaims: 6,
      supersededClaims: 1,
      heldClaims: 0,
      contestedClaims: 1,
      openConflicts: 1,
      lowTrustFacts: 0,
      groundingReceipts: 8,
      revisionReceipts: 2,
      rejectedByEntrenchment: 0,
    },
    mnemonic: {
      concepts: 4,
      links: 3,
      retentionItems: 5,
      dueItems: 2,
      belowThresholdItems: 1,
      reviewsRecorded: 9,
      hasPrerequisiteCycle: true,
    },
    cuesCount: 2,
    observationsCount: 0,
    contextFramesServed: 5,
    turnsObserved: 4,
    taskEventsObserved: 0,
    signalEventsObserved: 0,
    searchesObserved: 0,
    episodesPushed: 0,
    activeCues: [
      {
        cueId: "c1",
        title: "Personal cue",
        content: "body",
        spaceId: 1,
        priority: 80,
        includeInContext: true,
        source: "manual",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        cueId: "c2",
        title: "Shared cue",
        content: "body",
        spaceId: 2,
        shared: true,
        priority: 70,
        includeInContext: true,
        source: "manual",
        createdAt: 1,
        updatedAt: 1,
      },
      {
        cueId: "c3",
        title: "Hidden other space cue",
        content: "body",
        spaceId: 2,
        priority: 60,
        includeInContext: true,
        source: "manual",
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    recentObservations: [],
    ...overrides,
  };
}

describe("memory desktop view exports and helpers", () => {
  it("exports all desktop view components, mobile screens, desktop manifest metadata, and inspector option lists", () => {
    expect(typeof MemoryPage).toBe("function");
    expect(typeof MemorySettingsPanel).toBe("function");
    expect(typeof MemorySidebarSection).toBe("function");
    expect(typeof MemoryCognitionPanel).toBe("function");
    expect(typeof AboutYouScreen).toBe("function");
    expect(typeof FactScreen).toBe("function");
    expect(typeof DEFAULT_MEMORY_PAGE_UI_KIT.WarmPage).toBe("function");
    expect(typeof DEFAULT_MEMORY_PAGE_UI_KIT.WorkHeader).toBe("function");
    expect(W3_DEMO_MEMORY.confirm).toHaveLength(2);
    expect(W3_DEMO_MEMORY.always).toHaveLength(4);
    expect(W3_DEMO_MEMORY.learned).toHaveLength(2);
    expect(MEMORY_PAGE_ROUTE_ID).toBe("memory.page");
    expect(MEMORY_DESKTOP_ROUTE_IDS.page).toBe("memory.page");
    expect(MEMORY_DESKTOP_ROUTES[0]?.aliases).toEqual(["memory"]);
    expect(MEMORY_DESKTOP_UI_SLOTS).toHaveLength(2);
    expect(MEMORY_DESKTOP_ACTIVATION_EVENTS).toContain("onRoute:memory.page");
    expect(createMemoryDesktopManifest().routes).toEqual(MEMORY_DESKTOP_ROUTES);
    expect(trialDays({ at: "2026-11-10T00:00:00Z", ends: "2026-11-24T00:00:00Z" }, Date.parse("2026-11-15T12:00:00Z"))).toEqual({
      day: 6,
      total: 14,
    });
    expect(LINK_KINDS.map((k) => k.value)).toEqual(["requires", "solves", "contrasts_with", "part_of", "extends"]);
    expect(REVIEW_OUTCOMES.map((o) => o.value)).toEqual(["boost", "easy", "good", "hard", "again", "ignore"]);
    expect(GROUNDING_OPTIONS[0]).toEqual({ value: "", label: "All statuses" });
    expect(REVISION_OPTIONS[0]).toEqual({ value: "", label: "All outcomes" });
    expect(HEALTH_OPTIONS[0]).toEqual({ value: "", label: "All" });
  });

  it("distinguishes raw HostHttpClient from MemoryClient and reads latest Memory event key", () => {
    const http: HostHttpClient = {
      get: vi.fn() as HostHttpClient["get"],
      post: vi.fn() as HostHttpClient["post"],
      put: vi.fn() as HostHttpClient["put"],
      patch: vi.fn() as HostHttpClient["patch"],
      delete: vi.fn() as HostHttpClient["delete"],
    };
    expect(isHostHttpClient(http)).toBe(true);
    const client = resolveMemoryClient(http);
    expect(client).not.toBeNull();
    expect(isHostHttpClient(client)).toBe(false);
    expect(resolveMemoryClient(client)).toBe(client);
    expect(resolveMemoryClient(null)).toBeNull();

    expect(pluginHealthTone("healthy")).toBe("success");
    expect(pluginHealthTone("degraded")).toBe("warn");
    expect(pluginHealthTone("error")).toBe("danger");
    expect(pluginHealthTone("disabled")).toBe("neutral");

    expect(
      latestMemoryEventKey([
        { pluginId: "memory", topic: "cue_upserted", emittedAt: "t1" },
        { pluginId: "focus", topic: "updated", emittedAt: "t2" },
      ]),
    ).toBe("t1:cue_upserted:0");
  });

  it("builds Space options, KPI tiles, and footer badges accurately", () => {
    const spaces = makeSpaces();
    expect(getNonAgentSpaces(spaces).map((s) => s.id)).toEqual([2]);
    expect(buildMemorySpaceOptions(spaces)).toEqual([
      { value: "", label: "All Spaces" },
      { value: "1", label: "Personal Space" },
      { value: "2", label: "Engineering" },
    ]);

    const summary = makeSummary();
    expect(buildMemorySettingsKpis(summary)).toEqual([
      { label: "Confirmed Facts", value: "6 / 8" },
      { label: "Learning Rules", value: "3 + 1" },
      { label: "Recall Index", value: 42 },
      { label: "Active Cues", value: "2 (5 served)" },
    ]);
    expect(buildMemorySettingsBadges(summary).map((b) => b.label)).toEqual([
      "Budget: 640 tok",
      "Pending facts: 2",
      "Forgotten: 1",
      "Superseded: 1",
      "Open conflicts: 1",
      "Concepts: 4 · Links: 3",
      "FSRS-5 due: 2",
      "Prerequisite cycle",
    ]);
    expect(buildMemorySettingsBadges(null)).toEqual([]);
  });

  it("derives Memory sidebar model scoped to the active Space and capped at 4 cues", () => {
    const summary = makeSummary();
    const model = deriveMemorySidebarModel(summary, 1);
    expect(model.visibleCues.map((c) => c.cueId)).toEqual(["c1", "c2"]);
    expect(model.totalBadge).toBe(2);
    expect(model.openConflicts).toBe(1);
    expect(model.dueItems).toBe(2);
    expect(model.belowItems).toBe(1);
    expect(model.superseded).toBe(1);
    expect(model.hasAlerts).toBe(true);

    const manyCues = Array.from({ length: 6 }, (_, i) => ({ ...summary.activeCues[0]!, cueId: `cue-${i}` }));
    const capped = deriveMemorySidebarModel(makeSummary({ activeCues: manyCues }), 1);
    expect(capped.visibleCues).toHaveLength(4);
    expect(capped.totalBadge).toBe(6);

    const empty = deriveMemorySidebarModel(null, 1);
    expect(empty.visibleCues).toEqual([]);
    expect(empty.totalBadge).toBeUndefined();
    expect(empty.hasAlerts).toBe(false);
    expect(empty.emptyLabel).toBe("Checking memory…");
  });

  it("clamps concept graph weights and builds normalized link upsert payloads", () => {
    expect(clampMemoryLinkWeight("0.01")).toBe(0.1);
    expect(clampMemoryLinkWeight("5")).toBe(2);
    expect(clampMemoryLinkWeight("invalid")).toBe(1);

    expect(buildMemoryGraphLinkPayload({ form: INITIAL_LINK_FORM, kind: "requires", shared: false, spaceId: 2 })).toBeNull();
    expect(
      buildMemoryGraphLinkPayload({
        form: {
          fromConcept: " systems/raft ",
          fromTitle: " Raft ",
          toConcept: " systems/quorums ",
          toTitle: "",
          weight: "1.4",
          rationale: " needs majority ",
        },
        kind: "requires",
        shared: false,
        spaceId: 2,
      }),
    ).toEqual({
      fromConceptId: "systems/raft",
      toConceptId: "systems/quorums",
      kind: "requires",
      weight: 1.4,
      rationale: "needs majority",
      spaceId: 2,
      fromTitle: "Raft",
    });
    expect(
      buildMemoryGraphLinkPayload({
        form: { ...INITIAL_LINK_FORM, fromConcept: "a", toConcept: "b" },
        kind: "extends",
        shared: true,
        spaceId: 2,
      }),
    ).toEqual({
      fromConceptId: "a",
      toConceptId: "b",
      kind: "extends",
      weight: 1,
      shared: true,
    });
  });
});
