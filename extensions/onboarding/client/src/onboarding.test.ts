import type { OnboardingOpenStepResponse, OnboardingSeedResponse, OnboardingStateResponse } from "@opensecond/api-types";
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
  ONBOARDING_DESKTOP_ACTIVATION_EVENTS,
  ONBOARDING_DESKTOP_ROUTES,
  ONBOARDING_DESKTOP_ROUTE_IDS,
  ONBOARDING_DESKTOP_UI_SLOTS,
  ONBOARDING_PAGE_ROUTE_ID,
  ONBOARDING_PLUGIN_ID,
  ONBOARDING_VIEW_ACTIONS,
  buildOnboardingView,
  canResetOnboardingStep,
  canSkipOnboardingStep,
  createOnboardingClient,
  createOnboardingDeclarativeViewProvider,
  createOnboardingDesktopManifest,
  createOnboardingExtension,
  createOnboardingManifest,
  createOnboardingStore,
  formatOnboardingProgressLabel,
  formatOnboardingStageSummary,
  getNextOnboardingStep,
  getOnboardingProgressPercent,
  getOnboardingStepTone,
  getRemainingOnboardingSteps,
} from "./index.js";

function makeOnboardingState(overrides?: Partial<OnboardingStateResponse>): OnboardingStateResponse {
  return {
    stage: "new",
    doneCount: 2,
    totalCount: 9,
    requiredDoneCount: 2,
    requiredTotalCount: 7,
    nextStepId: "first_task",
    dismissed: false,
    completed: false,
    steps: [
      {
        id: "connect_ai",
        title: "Connect AI",
        summary: "Choose an AI provider.",
        optional: false,
        status: "done",
        liveDone: true,
        detail: "Connected",
        canAck: false,
      },
      {
        id: "connect_apps",
        title: "Connect your apps",
        summary: "Link external tools.",
        optional: false,
        status: "done",
        liveDone: true,
        detail: "1 connected",
        canAck: false,
      },
      {
        id: "first_task",
        title: "Run your first task",
        summary: "Delegate a task.",
        optional: false,
        status: "todo",
        liveDone: false,
        detail: "No tasks yet",
        canAck: false,
      },
      {
        id: "meet_agents",
        title: "Meet your agents",
        summary: "Explore specialized agents.",
        optional: false,
        status: "todo",
        liveDone: false,
        detail: "Not reviewed yet",
        canAck: true,
      },
      {
        id: "spaces",
        title: "Create a Space",
        summary: "Optional context split.",
        optional: true,
        status: "skipped",
        liveDone: false,
        detail: "Skipped",
        canAck: false,
      },
    ],
    ...overrides,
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

describe("@opensecond/ext-onboarding", () => {
  it("produces a valid manifest with lazy slot activation events and canonical Desktop route metadata", () => {
    const manifest = createOnboardingManifest();
    expect(manifest.id).toBe(ONBOARDING_PLUGIN_ID);
    expect(manifest.activationEvents).toEqual(["onSlot:settings_panel", "onSlot:sidebar_section"]);
    expect(() => validateClientManifest(manifest)).not.toThrow();

    expect(ONBOARDING_PAGE_ROUTE_ID).toBe("onboarding.page");
    expect(ONBOARDING_DESKTOP_ROUTE_IDS).toEqual({ page: "onboarding.page" });
    expect(ONBOARDING_DESKTOP_ROUTES).toEqual([
      { routeId: "onboarding.page", title: "Setup Wizard", presentation: "screen", aliases: ["onboarding"] },
    ]);
    expect(ONBOARDING_DESKTOP_UI_SLOTS).toEqual([]);
    expect(ONBOARDING_DESKTOP_ACTIVATION_EVENTS).toEqual([
      "onSlot:settings_panel",
      "onSlot:sidebar_section",
      "onEvent:onboarding.*",
      "onRoute:onboarding.page",
    ]);

    const desktop = createOnboardingDesktopManifest();
    expect(desktop.platforms).toEqual(["desktop"]);
    expect(desktop.serverManaged).toBe(true);
    expect(desktop.defaultEnabled).toBe(true);
    expect(desktop.routes).toEqual(ONBOARDING_DESKTOP_ROUTES);
    expect(desktop.activationEvents).toEqual(ONBOARDING_DESKTOP_ACTIVATION_EVENTS);
    expect(() => validateClientManifest(desktop)).not.toThrow();
  });

  it("calls the real /api/onboarding/* routes", async () => {
    const { http, get, post } = createMockHttp();
    const state = makeOnboardingState();
    const seedReply: OnboardingSeedResponse = { seeded: true, state };
    const openReply: OnboardingOpenStepResponse = {
      stepId: "meet_agents",
      mode: "instant_block",
      assistantMessage: { id: 1, mine: false, text: "Hello", at: "2026-10-21T08:00:00.000Z", time: "now" },
      state,
    };
    get.mockResolvedValueOnce(state);
    post
      .mockResolvedValueOnce(seedReply)
      .mockResolvedValueOnce(openReply)
      .mockResolvedValueOnce(state)
      .mockResolvedValueOnce({
        ...state,
        dismissed: true,
      });

    const client = createOnboardingClient(http);
    expect(await client.getState()).toEqual(state);
    expect(await client.seed()).toEqual(seedReply);
    expect(await client.openStep("meet_agents")).toEqual(openReply);
    expect(await client.applyStepAction("first_task", "skip")).toEqual(state);
    expect(await client.dismiss()).toEqual({ ...state, dismissed: true });

    expect(get).toHaveBeenCalledWith("/api/onboarding");
    expect(post).toHaveBeenNthCalledWith(1, "/api/onboarding/seed", {});
    expect(post).toHaveBeenNthCalledWith(2, "/api/onboarding/steps/meet_agents/open", {});
    expect(post).toHaveBeenNthCalledWith(3, "/api/onboarding/steps/first_task", { action: "skip" });
    expect(post).toHaveBeenNthCalledWith(4, "/api/onboarding/dismiss", {});
  });

  it("computes progress, remaining steps, stage summaries, and action guards", () => {
    const state = makeOnboardingState();
    expect(getOnboardingProgressPercent(state)).toBe(29);
    expect(formatOnboardingProgressLabel(state)).toBe("2 / 7 required");
    expect(getRemainingOnboardingSteps(state).map((step) => step.id)).toEqual(["first_task", "meet_agents"]);
    expect(getNextOnboardingStep(state)?.id).toBe("first_task");
    expect(formatOnboardingStageSummary(state)).toBe("Getting started");
    expect(formatOnboardingStageSummary({ stage: "active", completed: true, dismissed: false })).toBe("Complete");
    expect(formatOnboardingStageSummary({ stage: "active", completed: false, dismissed: true })).toBe("Dismissed");
    expect(getOnboardingStepTone("done")).toBe("success");
    expect(getOnboardingStepTone("todo")).toBe("warn");
    expect(getOnboardingStepTone("skipped")).toBe("neutral");

    const todoStep = state.steps[2];
    const skippedStep = state.steps[4];
    if (!todoStep || !skippedStep) throw new Error("Expected step fixtures");
    expect(canSkipOnboardingStep(todoStep)).toBe(true);
    expect(canResetOnboardingStep(todoStep)).toBe(false);
    expect(canSkipOnboardingStep(skippedStep)).toBe(false);
    expect(canResetOnboardingStep(skippedStep)).toBe(true);
  });

  it("builds a valid declarative checklist view and dispatches skip/dismiss actions", async () => {
    const { http, get, post } = createMockHttp();
    const state = makeOnboardingState();
    const afterSkip = makeOnboardingState({
      nextStepId: "meet_agents",
      steps: state.steps.map((step) => (step.id === "first_task" ? { ...step, status: "skipped" as const } : step)),
    });
    const afterDismiss = { ...afterSkip, dismissed: true };
    get.mockResolvedValueOnce(state);
    post.mockResolvedValueOnce(afterSkip).mockResolvedValueOnce(afterDismiss);

    const store = createOnboardingStore();
    await store.refresh(http);

    const doc = buildOnboardingView(store.getSnapshot());
    expect(() => validateExtensionViewDocument(doc)).not.toThrow();
    expect(findNode(doc, "onboarding-next-step")).toBeDefined();
    expect(findNode(doc, "onboarding-step-first_task")).toBeDefined();

    const provider = createOnboardingDeclarativeViewProvider({ store, getHttp: () => http });
    await provider.onAction?.({ actionId: ONBOARDING_VIEW_ACTIONS.skipStep });
    expect(post).toHaveBeenNthCalledWith(1, "/api/onboarding/steps/first_task", { action: "skip" });
    expect(store.getSnapshot().state?.nextStepId).toBe("meet_agents");

    await provider.onAction?.({ actionId: ONBOARDING_VIEW_ACTIONS.dismiss });
    expect(post).toHaveBeenNthCalledWith(2, "/api/onboarding/dismiss", {});
    expect(store.getSnapshot().state?.dismissed).toBe(true);
    expect(findNode(provider.getDocument(), "onboarding-next-step")).toBeUndefined();
  });

  it("refreshes on onboarding_changed events and registers declared routes via client kernel", async () => {
    const { http, get } = createMockHttp();
    get.mockResolvedValue(makeOnboardingState());

    const wizardRoute = { name: "OnboardingWizardPage" };
    const store = createOnboardingStore();
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerService(HOST_HTTP_TOKEN, http);
    kernel.registerPlugin(
      createOnboardingExtension({
        manifest: createOnboardingDesktopManifest(),
        store,
        routeLoaders: {
          [ONBOARDING_PAGE_ROUTE_ID]: () => Promise.resolve({ default: wizardRoute }),
        },
      }),
    );

    const route = kernel.resolveRoute(ONBOARDING_PAGE_ROUTE_ID);
    expect(route?.declaration).toEqual(ONBOARDING_DESKTOP_ROUTES[0]);
    expect(await route?.loader()).toEqual({ default: wizardRoute });

    kernel.emitEvent({ topic: "onboarding_changed", pluginId: ONBOARDING_PLUGIN_ID });
    await Promise.resolve();
    await Promise.resolve();

    expect(get).toHaveBeenCalledWith("/api/onboarding");
    expect(store.getSnapshot().state).not.toBeNull();

    expect(kernel.unregisterPlugin(ONBOARDING_PLUGIN_ID)).toBe(true);
    expect(kernel.resolveRoute(ONBOARDING_PAGE_ROUTE_ID)).toBeUndefined();
  });
});
