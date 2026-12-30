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
  TASKS_MESSAGE_BLOCK_KINDS,
  TASKS_PLUGIN_ID,
  TASKS_REFRESH_TOPICS,
  TASKS_VIEW_ACTIONS,
  buildTasksOverviewView,
  countOpenTasks,
  createTasksClient,
  createTasksDeclarativeViewProvider,
  createTasksExtension,
  createTasksManifest,
  createTasksSummaryStore,
  formatTaskStatusLabel,
  formatTasksSummaryBadge,
  getTaskStatusTone,
  isTasksMessageBlockKind,
  type TasksSummaryView,
} from "./index.js";

function makeSummary(overrides?: Partial<TasksSummaryView>): TasksSummaryView {
  return {
    activeCount: 3,
    waitingCount: 2,
    doneCount: 7,
    goalsCount: 4,
    issuesCount: 5,
    openProposalsCount: 1,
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
    get: <T>(path: string, options?: HostHttpOptions) => (options !== undefined ? get(path, options) : get(path)) as Promise<T>,
    post: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options !== undefined ? post(path, body, options) : post(path, body)) as Promise<T>,
    put: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options !== undefined ? put(path, body, options) : put(path, body)) as Promise<T>,
    patch: <T>(path: string, body?: unknown, options?: HostHttpOptions) =>
      (options !== undefined ? patch(path, body, options) : patch(path, body)) as Promise<T>,
    delete: <T>(path: string, options?: HostHttpOptions) => (options !== undefined ? del(path, options) : del(path)) as Promise<T>,
  };
  return { http, get, post, put, patch, del };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function expectValidRoundTrip(viewDoc: ExtensionViewDocument): ExtensionViewDocument {
  expect(() => validateExtensionViewDocument(viewDoc)).not.toThrow();
  const roundTripped = JSON.parse(JSON.stringify(viewDoc)) as ExtensionViewDocument;
  expect(roundTripped).toStrictEqual(viewDoc);
  expect(() => validateExtensionViewDocument(roundTripped)).not.toThrow();
  return roundTripped;
}

describe("manifest", () => {
  it("produces a valid lazy Tasks manifest and merges overrides without mutating defaults", () => {
    const manifest = createTasksManifest();
    expect(manifest).toEqual({
      id: TASKS_PLUGIN_ID,
      name: "Tasks",
      version: "0.1.0",
      description: "Tasks, goals compass, issues board, and room proposal workflows.",
      capabilities: ["ui_slots", "lifecycle", "services", "events"],
      serverManaged: false,
      defaultEnabled: true,
      activationEvents: ["onSlot:sidebar_section", "onSlot:settings_panel"],
    });
    expect(() => validateClientManifest(manifest)).not.toThrow();

    const customized = createTasksManifest({
      platforms: ["desktop"],
      defaultEnabled: false,
      activationEvents: ["onEvent:tasks.updated"],
      capabilities: ["ui_slots", "lifecycle", "services"],
    });
    expect(() => validateClientManifest(customized)).not.toThrow();
    expect(customized.platforms).toEqual(["desktop"]);
    expect(customized.defaultEnabled).toBe(false);
    expect(customized.activationEvents).toEqual(["onEvent:tasks.updated"]);

    expect(createTasksManifest().defaultEnabled).toBe(true);
    expect(createTasksManifest().activationEvents).toEqual(["onSlot:sidebar_section", "onSlot:settings_panel"]);
  });
});

describe("api", () => {
  it("calls expected HTTP methods and URLs across tasks, goals, issues, and proposals", async () => {
    const { http, get, post, patch } = createMockHttp();
    const summary = makeSummary();
    get
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({ id: 42, title: "Ship phase 4", status: "active" })
      .mockResolvedValueOnce({ goals: [] })
      .mockResolvedValueOnce({ issues: [] });
    post.mockResolvedValueOnce({ id: 43, title: "New task", status: "open" }).mockResolvedValueOnce({ ok: true, status: "approved" });
    patch.mockResolvedValueOnce({ id: 42, title: "Ship phase 4", status: "done" });

    const client = createTasksClient(http);
    const controller = new AbortController();

    await expect(client.getSummary(controller.signal)).resolves.toEqual(summary);
    await expect(client.listTasks({ status: "active", limit: 20 })).resolves.toEqual([]);
    await expect(client.getTask(42)).resolves.toEqual({ id: 42, title: "Ship phase 4", status: "active" });
    await expect(client.listGoals()).resolves.toEqual({ goals: [] });
    await expect(client.listIssuesBoard()).resolves.toEqual({ issues: [] });
    await expect(client.createTask({ title: "New task" })).resolves.toEqual({ id: 43, title: "New task", status: "open" });
    await expect(client.updateTask(42, { status: "done" })).resolves.toEqual({ id: 42, title: "Ship phase 4", status: "done" });
    await expect(client.actOnProposal(9, "prop-1", "approve")).resolves.toEqual({ ok: true, status: "approved" });

    expect(get).toHaveBeenNthCalledWith(1, "/api/plugins/tasks/summary", { signal: controller.signal });
    expect(get).toHaveBeenNthCalledWith(2, "/api/tasks", { query: { status: "active", limit: 20 } });
    expect(get).toHaveBeenNthCalledWith(3, "/api/tasks/42");
    expect(get).toHaveBeenNthCalledWith(4, "/api/goals/compass");
    expect(get).toHaveBeenNthCalledWith(5, "/api/issues/board");
    expect(post).toHaveBeenNthCalledWith(1, "/api/tasks", { title: "New task" });
    expect(patch).toHaveBeenNthCalledWith(1, "/api/tasks/42", { status: "done" });
    expect(post).toHaveBeenNthCalledWith(2, "/api/rooms/9/proposals/prop-1/approve", {});
  });
});

describe("model", () => {
  it("formats counts, badges, statuses, tones, and message block kinds", () => {
    expect(countOpenTasks({ activeCount: 3, waitingCount: 2 })).toBe(5);
    expect(countOpenTasks({ activeCount: -1, waitingCount: 2 })).toBe(2);
    expect(formatTasksSummaryBadge(null)).toBeNull();
    expect(formatTasksSummaryBadge({ activeCount: 0, waitingCount: 0 })).toBeNull();
    expect(formatTasksSummaryBadge({ activeCount: 2, waitingCount: 1 })).toBe("3");

    expect(formatTaskStatusLabel("in_progress")).toBe("In progress");
    expect(formatTaskStatusLabel("waiting_on_user")).toBe("Needs you");
    expect(formatTaskStatusLabel("custom_state")).toBe("Custom state");
    expect(formatTaskStatusLabel("   ")).toBe("Unknown");

    expect(getTaskStatusTone("active")).toBe("accent");
    expect(getTaskStatusTone("waiting")).toBe("warn");
    expect(getTaskStatusTone("blocked")).toBe("danger");
    expect(getTaskStatusTone("done")).toBe("success");
    expect(getTaskStatusTone("something_else")).toBe("neutral");

    expect(TASKS_MESSAGE_BLOCK_KINDS).toEqual(["issue_card", "issue_list", "issue_duplicate", "how_tasks_work"]);
    expect(isTasksMessageBlockKind("issue_card")).toBe(true);
    expect(isTasksMessageBlockKind("how_tasks_work")).toBe(true);
    expect(isTasksMessageBlockKind("unknown")).toBe(false);
  });
});

describe("store", () => {
  it("deduplicates concurrent refreshes, protects against stale clients, and supports optimistic rollback", async () => {
    const first = createMockHttp();
    const second = createMockHttp();
    const req1 = deferred<TasksSummaryView>();
    const req2 = deferred<TasksSummaryView>();
    first.get.mockReturnValueOnce(req1.promise);
    second.get.mockReturnValueOnce(req2.promise);

    const store = createTasksSummaryStore();
    expect(store.shouldFetch(first.http)).toBe(true);

    const p1 = store.refresh(first.http);
    const p2 = store.refresh(first.http);
    expect(first.get).toHaveBeenCalledTimes(1);
    expect(p1).toBe(p2);

    const p3 = store.refresh(second.http);
    expect(second.get).toHaveBeenCalledTimes(1);

    req1.resolve(makeSummary({ activeCount: 99 }));
    await p1;
    expect(store.getSnapshot().summary).toBeNull();

    const loaded = makeSummary({ activeCount: 4, waitingCount: 1 });
    req2.resolve(loaded);
    await p3;
    expect(store.getSnapshot().summary).toEqual(loaded);

    const rollback = store.applyOptimisticUpdate((current) => ({ ...current, activeCount: current.activeCount + 1 }));
    expect(store.getSnapshot().summary?.activeCount).toBe(5);
    rollback();
    expect(store.getSnapshot().summary?.activeCount).toBe(4);

    store.reset();
    expect(store.getSnapshot()).toEqual({ summary: null, loading: false, error: null });
  });

  it("captures errors cleanly on failed refreshes", async () => {
    const { http, get } = createMockHttp();
    get.mockRejectedValueOnce(new Error("boom"));

    const store = createTasksSummaryStore(() => http);
    await store.refresh();
    expect(store.getSnapshot()).toEqual({ summary: null, loading: false, error: "boom" });
  });
});

describe("plugin", () => {
  it("registers slots, refreshes on task topics, and resets on server_change and sign_out", async () => {
    const { http, get } = createMockHttp();
    const summary1 = makeSummary({ activeCount: 2 });
    const summary2 = makeSummary({ activeCount: 6 });
    const summary3 = makeSummary({ activeCount: 1 });
    get.mockResolvedValueOnce(summary1).mockResolvedValueOnce(summary2).mockResolvedValueOnce(summary3);

    const store = createTasksSummaryStore();
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerService(HOST_HTTP_TOKEN, http);
    kernel.registerPlugin(
      createTasksExtension({
        manifest: {
          uiSlots: [{ slot: "sidebar_section", slotId: "tasks-sidebar", title: "Tasks", priority: 20 }],
        },
        store,
        slots: [{ slotId: "tasks-sidebar", loader: () => Promise.resolve({ default: () => null }) }],
      }),
    );

    expect(kernel.emitEvent({ pluginId: TASKS_PLUGIN_ID, topic: "unrelated_topic" })).toBe(1);
    await flushMicrotasks();
    expect(get).toHaveBeenCalledTimes(0);

    for (const [index, expected] of [summary1, summary2, summary3].entries()) {
      const topic = TASKS_REFRESH_TOPICS[index] ?? "tasks_changed";
      expect(kernel.emitEvent({ pluginId: TASKS_PLUGIN_ID, topic })).toBe(1);
      await flushMicrotasks();
      expect(store.getSnapshot().summary).toEqual(expected);
    }
    expect(get).toHaveBeenCalledTimes(3);

    await kernel.dispatchLifecycle({ type: "server_change", previousServerId: "srv-1", serverId: "srv-2" });
    expect(store.getSnapshot()).toEqual({ summary: null, loading: false, error: null });

    store.setSummary(summary1);
    expect(store.getSnapshot().summary).toEqual(summary1);
    await kernel.dispatchLifecycle({ type: "sign_out", previousServerId: "srv-2" });
    expect(store.getSnapshot()).toEqual({ summary: null, loading: false, error: null });

    expect(kernel.unregisterPlugin(TASKS_PLUGIN_ID)).toBe(true);
    expect(kernel.emitEvent({ pluginId: TASKS_PLUGIN_ID, topic: "tasks_changed" })).toBe(0);
  });
});

describe("view", () => {
  it("builds valid JSON-serializable overview views across states", () => {
    expectValidRoundTrip(buildTasksOverviewView({ summary: null, loading: false, error: null }));
    expectValidRoundTrip(buildTasksOverviewView({ summary: null, loading: true, error: null }));
    expectValidRoundTrip(buildTasksOverviewView({ summary: null, loading: false, error: "Network error" }));
    const populated = expectValidRoundTrip(buildTasksOverviewView({ summary: makeSummary(), loading: false, error: null }));
    expect(populated.id).toBe("tasks.overview");
    expect(populated.nodes.some((node) => node.kind === "section" && node.id === "tasks-breakdown")).toBe(true);
  });

  it("memoizes documents and routes declarative view actions", async () => {
    const { http, get } = createMockHttp();
    get.mockResolvedValueOnce(makeSummary());

    const store = createTasksSummaryStore(() => http);
    const onRefresh = vi.fn(() => Promise.resolve());
    const onOpenTasks = vi.fn();
    const onOpenGoals = vi.fn();
    const onOpenIssues = vi.fn();
    const onOpenProposals = vi.fn();

    const provider = createTasksDeclarativeViewProvider({
      store,
      onRefresh,
      onOpenTasks,
      onOpenGoals,
      onOpenIssues,
      onOpenProposals,
    });

    const initial = provider.getDocument();
    expect(provider.getDocument()).toBe(initial);
    expectValidRoundTrip(initial);

    await store.refresh();
    const loaded = provider.getDocument();
    expect(loaded).not.toBe(initial);
    expect(provider.getDocument()).toBe(loaded);

    await provider.onAction?.({ actionId: TASKS_VIEW_ACTIONS.refresh });
    await provider.onAction?.({ actionId: TASKS_VIEW_ACTIONS.openTasks });
    await provider.onAction?.({ actionId: TASKS_VIEW_ACTIONS.openGoals });
    await provider.onAction?.({ actionId: TASKS_VIEW_ACTIONS.openIssues });
    await provider.onAction?.({ actionId: TASKS_VIEW_ACTIONS.openProposals });
    await provider.onAction?.({ actionId: "unknown" });

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onOpenTasks).toHaveBeenCalledTimes(1);
    expect(onOpenGoals).toHaveBeenCalledTimes(1);
    expect(onOpenIssues).toHaveBeenCalledTimes(1);
    expect(onOpenProposals).toHaveBeenCalledTimes(1);
  });
});
