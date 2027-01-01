import type { HostHttpClient, HostHttpOptions, HostQueryValue } from "@opensecond/client-kernel";
import { describe, expect, it, vi } from "vitest";
import {
  BUILDS_PROVENANCE_PATH,
  CALLER_SCOPE_HEADER,
  GOALS_COMPASS_PATH,
  ISSUES_BOARD_PATH,
  ISSUES_CHANNEL_PATH,
  ISSUES_CHECK_DUPLICATE_PATH,
  ISSUES_RESOLVE_DUPLICATE_PATH,
  ISSUES_TRACK_PATH,
  ISSUES_TRACK_TIMEOUT_MS,
  TASKS_PARSE_PATH,
  TASKS_PATH,
  TASKS_QUERY_PATH,
  TASKS_REQUEST_TIMEOUT_MS,
  TASKS_SUMMARY_PATH,
  TASK_VIEWS_PATH,
  WORK_ITEM_ERROR_CODES,
  adaptClientHttpToTasksHttp,
  artifactPath,
  artifactThumbPath,
  createGoalsAndProjectsEndpoints,
  createIssuesEndpoints,
  createTasksDomainApi,
  createTasksEndpoints,
  createWorkItemsEndpoints,
  dismissProposal,
  fileForSend,
  goalLinksPath,
  goalNudgeSnoozePath,
  goalPath,
  isWorkItemRefusalError,
  roomProposalPath,
  roomSteerPath,
  startProposal,
  taskMessagePath,
  taskPath,
  taskViewPath,
  threadPath,
  threadWorkAcceptPath,
  threadWorkAssignmentPath,
  threadWorkAssignmentsPath,
  threadWorkCheckPath,
  threadWorkChecksPath,
  threadWorkLinkPrPath,
  threadWorkPath,
  threadWorkRelationPath,
  threadWorkRelationsPath,
  threadWorkRevertBeforeShipPath,
  threadWorkStagePath,
  updateThreadWork,
  type LegacyClientHttp,
  type LegacyClientHttpOptions,
  type TasksHttpClient,
  type TasksHttpOptions,
} from "../api.js";

function createMockTasksHttp() {
  const get = vi.fn<(path: string, options?: TasksHttpOptions) => Promise<unknown>>();
  const post = vi.fn<(path: string, body?: unknown, options?: TasksHttpOptions) => Promise<unknown>>();
  const put = vi.fn<(path: string, body?: unknown, options?: TasksHttpOptions) => Promise<unknown>>();
  const patch = vi.fn<(path: string, body?: unknown, options?: TasksHttpOptions) => Promise<unknown>>();
  const del = vi.fn<(path: string, options?: TasksHttpOptions) => Promise<unknown>>();

  const http: TasksHttpClient = {
    get: <T>(path: string, options?: TasksHttpOptions) => (options !== undefined ? get(path, options) : get(path)) as Promise<T>,
    post: <T>(path: string, body?: unknown, options?: TasksHttpOptions) =>
      (options !== undefined ? post(path, body, options) : post(path, body)) as Promise<T>,
    put: <T>(path: string, body?: unknown, options?: TasksHttpOptions) =>
      (options !== undefined ? put(path, body, options) : put(path, body)) as Promise<T>,
    patch: <T>(path: string, body?: unknown, options?: TasksHttpOptions) =>
      (options !== undefined ? patch(path, body, options) : patch(path, body)) as Promise<T>,
    delete: <T>(path: string, options?: TasksHttpOptions) => (options !== undefined ? del(path, options) : del(path)) as Promise<T>,
  };

  return { http, get, post, put, patch, del };
}

describe("tasks domain API endpoints", () => {
  it("builds canonical path helpers and excludes /api/scheduled", () => {
    expect(taskPath(42)).toBe("/api/tasks/42");
    expect(taskMessagePath(42)).toBe("/api/tasks/42/message");
    expect(taskViewPath("my-view")).toBe("/api/task-views/my-view");
    expect(artifactPath(9)).toBe("/api/artifacts/9");
    expect(artifactThumbPath(9)).toBe("/api/artifacts/9/thumb");
    expect(roomSteerPath(12)).toBe("/api/rooms/12/steer");
    expect(roomProposalPath(12, 9, "start")).toBe("/api/rooms/12/proposals/9/start");
    expect(roomProposalPath(12, 9, "dismiss")).toBe("/api/rooms/12/proposals/9/dismiss");
    expect(threadPath(7)).toBe("/api/threads/7");
    expect(threadPath("task:42")).toBe("/api/threads/task%3A42");
    expect(threadWorkPath(7)).toBe("/api/threads/7/work");
    expect(threadWorkStagePath(7)).toBe("/api/threads/7/work/stage");
    expect(threadWorkAcceptPath(7)).toBe("/api/threads/7/work/accept");
    expect(threadWorkChecksPath(7)).toBe("/api/threads/7/work/checks");
    expect(threadWorkCheckPath(7, 3)).toBe("/api/threads/7/work/checks/3");
    expect(threadWorkAssignmentsPath(7)).toBe("/api/threads/7/work/assignments");
    expect(threadWorkAssignmentPath(7, 4)).toBe("/api/threads/7/work/assignments/4");
    expect(threadWorkRelationsPath(7)).toBe("/api/threads/7/work/relations");
    expect(threadWorkRelationPath(7, 5)).toBe("/api/threads/7/work/relations/5");
    expect(threadWorkRevertBeforeShipPath(7)).toBe("/api/threads/7/work/revert-before-ship");
    expect(threadWorkLinkPrPath(7)).toBe("/api/threads/7/work/evidence/link-pr");
    expect(goalPath(3)).toBe("/api/goals/3");
    expect(goalLinksPath(3)).toBe("/api/goals/3/links");
    expect(goalNudgeSnoozePath(3)).toBe("/api/goals/3/nudge/snooze");

    const { http } = createMockTasksHttp();
    const tasks = createTasksEndpoints(http);
    expect("listScheduled" in tasks).toBe(false);
  });

  it("covers tasks, views, parse, query, rename/message fallback, proposals, steering, and thread work", async () => {
    const { http, get, post, patch, del } = createMockTasksHttp();
    const controller = new AbortController();
    const tasks = createTasksEndpoints(http);

    get
      .mockResolvedValueOnce({ tasks: [{ id: 1, key: "T-1", title: "Ship" }] })
      .mockResolvedValueOnce({ task: { id: 1 } })
      .mockResolvedValueOnce({ views: [{ id: 10, name: "Mine" }] });
    post
      .mockResolvedValueOnce({ id: 2, key: "T-2" })
      .mockResolvedValueOnce({ tasks: [], counts: {} })
      .mockResolvedValueOnce({ filter: {} })
      .mockResolvedValueOnce({ filter: {} })
      .mockResolvedValueOnce({ id: 11, name: "Saved" })
      .mockRejectedValueOnce({ status: 404, message: "Not Found" })
      .mockResolvedValueOnce({ ok: true, to: "assistant" })
      .mockResolvedValueOnce({ ok: true, delivery: "worker", sessionId: "sess-1", queued: true })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true });
    patch
      .mockResolvedValueOnce({ id: 1, title: "Patched" })
      .mockRejectedValueOnce({ status: 405, message: "Method Not Allowed" })
      .mockResolvedValueOnce({ id: 1, title: "Renamed fallback" })
      .mockResolvedValueOnce({
        id: 99,
        handle: "thread-99",
        title: "Canonical",
        status: "working",
        updatedAt: "2026-12-26T00:00:00Z",
        spaceId: 1,
        channelId: 2,
        work: { taskId: 1, key: "T-1", taskStatus: "working" },
      })
      .mockResolvedValueOnce({ id: 11, name: "Updated View" })
      .mockResolvedValueOnce({ id: 99, title: "Work updated" });
    del.mockResolvedValueOnce({ ok: true });

    const list = await tasks.list({ q: "ship", status: ["working", "waiting"], closed: true, limit: 10 }, controller.signal);
    expect(list).toHaveLength(1);
    expect(get).toHaveBeenNthCalledWith(1, TASKS_PATH, {
      query: { q: "ship", limit: 10, closed: 1, status: "working,waiting" },
      signal: controller.signal,
    });

    await tasks.get(1, controller.signal);
    expect(get).toHaveBeenNthCalledWith(2, "/api/tasks/1", { signal: controller.signal });

    const views = await tasks.listViews(controller.signal);
    expect(views).toHaveLength(1);
    expect(get).toHaveBeenNthCalledWith(3, TASK_VIEWS_PATH, { signal: controller.signal });

    await tasks.create({ title: "New" });
    expect(post).toHaveBeenNthCalledWith(1, TASKS_PATH, { title: "New" });

    await tasks.query({ filter: {} }, controller.signal);
    expect(post).toHaveBeenNthCalledWith(2, TASKS_QUERY_PATH, { filter: {} }, { signal: controller.signal });

    await tasks.parse("urgent", true);
    expect(post).toHaveBeenNthCalledWith(3, TASKS_PARSE_PATH, { text: "urgent", quick: true });

    await tasks.parse("urgent", false, controller.signal);
    expect(post).toHaveBeenNthCalledWith(
      4,
      TASKS_PARSE_PATH,
      { text: "urgent", quick: false },
      { signal: controller.signal, timeoutMs: TASKS_REQUEST_TIMEOUT_MS },
    );

    await tasks.createView({ name: "Saved", filter: {} });
    expect(post).toHaveBeenNthCalledWith(5, TASK_VIEWS_PATH, { name: "Saved", filter: {} });

    const normalized = fileForSend({ name: "a.png", url: "/u/1", kind: "image", width: 800, height: 600, thumbhash: "abc" });
    expect(normalized).toEqual({ name: "a.png", url: "/u/1", kind: "image", path: "", width: 800, height: 600, thumbhash: "abc" });

    const fallbackMsg = await tasks.message(1, { text: "hello", files: [{ name: "a.png", url: "/u/1", kind: "image" }] });
    expect(fallbackMsg).toEqual({ ok: true, to: "assistant" });
    expect(post).toHaveBeenNthCalledWith(
      6,
      "/api/threads/task%3A1/messages",
      { text: "hello", files: [{ name: "a.png", url: "/u/1", kind: "image", path: "" }] },
      { timeoutMs: TASKS_REQUEST_TIMEOUT_MS },
    );
    expect(post).toHaveBeenNthCalledWith(
      7,
      "/api/tasks/1/message",
      { text: "hello", files: [{ name: "a.png", url: "/u/1", kind: "image", path: "" }] },
      { timeoutMs: TASKS_REQUEST_TIMEOUT_MS },
    );

    const canonicalMsg = await tasks.message(1, { text: "hi" }, 99);
    expect(canonicalMsg).toEqual({ ok: true, to: "worker", session: "sess-1", queued: true });
    expect(post).toHaveBeenNthCalledWith(8, "/api/threads/99/messages", { text: "hi", files: [] }, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });

    await tasks.steerThread(99, { text: "focus" });
    expect(post).toHaveBeenNthCalledWith(9, "/api/rooms/99/steer", { text: "focus", files: [] }, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });

    await startProposal(http, 12, 9);
    expect(post).toHaveBeenNthCalledWith(10, "/api/rooms/12/proposals/9/start", {}, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });

    await dismissProposal(http, 12, 9);
    expect(post).toHaveBeenNthCalledWith(11, "/api/rooms/12/proposals/9/dismiss", {}, { timeoutMs: TASKS_REQUEST_TIMEOUT_MS });

    await tasks.patch(1, { title: "Patched" });
    expect(patch).toHaveBeenNthCalledWith(1, "/api/tasks/1", { title: "Patched" });

    const renamedFallback = await tasks.rename(1, "Renamed fallback");
    expect(renamedFallback.title).toBe("Renamed fallback");
    expect(patch).toHaveBeenNthCalledWith(2, "/api/threads/task%3A1", { title: "Renamed fallback" });
    expect(patch).toHaveBeenNthCalledWith(3, "/api/tasks/1", { title: "Renamed fallback" });

    const renamedCanonical = await tasks.rename(1, "Canonical", 99);
    expect(renamedCanonical.id).toBe(1);
    expect(renamedCanonical.threadRoom).toBe(99);
    expect(patch).toHaveBeenNthCalledWith(4, "/api/threads/99", { title: "Canonical" });

    await tasks.updateView(11, { name: "Updated View" });
    expect(patch).toHaveBeenNthCalledWith(5, "/api/task-views/11", { name: "Updated View" });

    await updateThreadWork(http, 99, { priority: 2 });
    expect(patch).toHaveBeenNthCalledWith(6, "/api/threads/99/work", { priority: 2 });

    await tasks.deleteView(11);
    expect(del).toHaveBeenNthCalledWith(1, "/api/task-views/11");
  });

  it("covers issues, workItems (including callerScope header and refusal codes), and goals endpoints", async () => {
    const { http, get, post, put, patch, del } = createMockTasksHttp();
    const controller = new AbortController();

    const issues = createIssuesEndpoints(http);
    const workItems = createWorkItemsEndpoints(http);
    const goals = createGoalsAndProjectsEndpoints(http);

    get.mockResolvedValue({});
    post.mockResolvedValue({});
    put.mockResolvedValue({});
    patch.mockResolvedValue({});
    del.mockResolvedValue({});

    await issues.ensureChannel({ spaceId: 1 });
    await issues.checkDuplicate({ text: "bug" }, controller.signal);
    await issues.track({ text: "bug" });
    await issues.resolveDuplicate({ messageId: 10, action: "create_new" });
    await issues.getBoard({ spaceId: 1, includeBacklog: false, doneWindowDays: 14 });

    expect(post).toHaveBeenNthCalledWith(1, ISSUES_CHANNEL_PATH, { spaceId: 1 });
    expect(post).toHaveBeenNthCalledWith(2, ISSUES_CHECK_DUPLICATE_PATH, { text: "bug" }, { signal: controller.signal });
    expect(post).toHaveBeenNthCalledWith(3, ISSUES_TRACK_PATH, { text: "bug" }, { timeoutMs: ISSUES_TRACK_TIMEOUT_MS });
    expect(post).toHaveBeenNthCalledWith(
      4,
      ISSUES_RESOLVE_DUPLICATE_PATH,
      { messageId: 10, action: "create_new" },
      { timeoutMs: ISSUES_TRACK_TIMEOUT_MS },
    );
    expect(get).toHaveBeenNthCalledWith(1, ISSUES_BOARD_PATH, {
      query: { spaceId: 1, includeBacklog: false, doneWindowDays: 14 },
    });

    await workItems.getThread(42, { callerScope: 5, signal: controller.signal });
    await workItems.transitionStage(42, { stage: "in_review" }, { callerScope: 5 });
    await workItems.accept(42, { note: "LGTM" });
    await workItems.addCheck(42, { kind: "custom", label: "QA", required: true });
    await workItems.updateCheck(42, 7, { status: "passed" });
    await workItems.deleteCheck(42, 7);
    await workItems.upsertAssignment(42, { principalKind: "agent", agentId: "a1", role: "lead" });
    await workItems.removeAssignment(42, 8);
    await workItems.addRelation(42, { kind: "blocks", toThreadId: 43 });
    await workItems.removeRelation(42, 9);
    await workItems.revertBeforeShip(42, { reason: "regression" });
    await workItems.linkPr(42, { repo: "org/repo", number: 12 });
    await workItems.recordBuildProvenance({
      repo: "org/repo",
      commitSha: "abc123",
      buildNumber: "1",
      platform: "server",
      publishedAt: "2026-12-26T00:00:00Z",
    });

    expect(get).toHaveBeenNthCalledWith(2, "/api/threads/42", {
      signal: controller.signal,
      headers: { [CALLER_SCOPE_HEADER]: "5" },
    });
    expect(post).toHaveBeenCalledWith("/api/threads/42/work/stage", { stage: "in_review" }, { headers: { [CALLER_SCOPE_HEADER]: "5" } });
    expect(post).toHaveBeenCalledWith(BUILDS_PROVENANCE_PATH, {
      repo: "org/repo",
      commitSha: "abc123",
      buildNumber: "1",
      platform: "server",
      publishedAt: "2026-12-26T00:00:00Z",
    });
    expect(patch).toHaveBeenCalledWith("/api/threads/42/work/checks/7", { status: "passed" });
    expect(del).toHaveBeenCalledWith("/api/threads/42/work/checks/7");
    expect(del).toHaveBeenCalledWith("/api/threads/42/work/assignments/8");
    expect(del).toHaveBeenCalledWith("/api/threads/42/work/relations/9");

    expect(isWorkItemRefusalError({ status: 409, body: { code: WORK_ITEM_ERROR_CODES.UNMET_CHECKS } })).toBe(true);
    expect(isWorkItemRefusalError({ status: 409, body: { code: WORK_ITEM_ERROR_CODES.UNMET_CHECKS } }, "unmet_checks")).toBe(true);
    expect(isWorkItemRefusalError({ status: 409, body: { code: "unrelated_code" } })).toBe(false);

    await goals.getGoalsCompass(controller.signal);
    await goals.patchGoal(3, { title: "Ship v1" });
    await goals.getGoalLinks(3, controller.signal);
    await goals.putGoalLinks(3, [{ targetKind: "space", targetId: "2" }]);
    await goals.addGoalLink(3, { targetKind: "channel", targetId: "5" });
    await goals.deleteGoalLink(3, { targetKind: "task", targetId: "7" });
    await goals.snoozeGoalNudge(3, { until: "2027-01-04" });

    expect(get).toHaveBeenCalledWith(GOALS_COMPASS_PATH, { signal: controller.signal });
    expect(patch).toHaveBeenCalledWith("/api/goals/3", { title: "Ship v1" });
    expect(get).toHaveBeenCalledWith("/api/goals/3/links", { signal: controller.signal });
    expect(put).toHaveBeenCalledWith("/api/goals/3/links", { links: [{ targetKind: "space", targetId: "2" }] });
    expect(post).toHaveBeenCalledWith("/api/goals/3/links", { targetKind: "channel", targetId: "5" });
    expect(del).toHaveBeenCalledWith("/api/goals/3/links", { query: { targetKind: "task", targetId: "7" } });
    expect(post).toHaveBeenCalledWith("/api/goals/3/nudge/snooze", { until: "2027-01-04" });
  });

  it("works seamlessly with HostHttpClient, createTasksDomainApi, and adaptClientHttpToTasksHttp", async () => {
    // Verify direct assignability of HostHttpClient -> createTasksDomainApi
    const getHost = vi.fn<(path: string, options?: HostHttpOptions) => Promise<unknown>>().mockResolvedValue({
      activeCount: 1,
      waitingCount: 0,
      doneCount: 2,
      goalsCount: 1,
      issuesCount: 1,
      openProposalsCount: 0,
    });
    const hostHttp: HostHttpClient = {
      get: <T>(path: string, options?: HostHttpOptions) => getHost(path, options) as Promise<T>,
      post: <T>() => Promise.resolve({} as T),
      put: <T>() => Promise.resolve({} as T),
      patch: <T>() => Promise.resolve({} as T),
      delete: <T>() => Promise.resolve({} as T),
    };

    const domainApi = createTasksDomainApi(hostHttp);
    const summary = await domainApi.getSummary();
    expect(summary.activeCount).toBe(1);
    expect(getHost).toHaveBeenCalledWith(TASKS_SUMMARY_PATH, undefined);

    // Verify adaptClientHttpToTasksHttp bridges legacy (path, query, options) HTTP clients
    const legacyGet = vi
      .fn<(path: string, query?: Record<string, HostQueryValue>, options?: LegacyClientHttpOptions) => Promise<unknown>>()
      .mockResolvedValue({
        spaceId: 1,
        doneWindowDays: 14,
        needsYou: [],
        columns: { backlog: [], todo: [], working: [], inReview: [], done: [] },
        olderDoneCount: 0,
      });
    const legacyPost = vi.fn<(path: string, body?: unknown, options?: LegacyClientHttpOptions) => Promise<unknown>>().mockResolvedValue({});
    const legacy: LegacyClientHttp = {
      get: <T>(path: string, query?: Record<string, HostQueryValue>, options?: LegacyClientHttpOptions) =>
        legacyGet(path, query, options) as Promise<T>,
      post: <T>(path: string, body?: unknown, options?: LegacyClientHttpOptions) => legacyPost(path, body, options) as Promise<T>,
      put: <T>() => Promise.resolve({} as T),
      patch: <T>() => Promise.resolve({} as T),
      delete: <T>() => Promise.resolve({} as T),
    };

    const adapted = adaptClientHttpToTasksHttp(legacy);
    const workItems = createWorkItemsEndpoints(adapted);
    await workItems.getBoard({ spaceId: 1 }, { callerScope: 9 });
    expect(legacyGet).toHaveBeenCalledWith(ISSUES_BOARD_PATH, { spaceId: 1 }, { headers: { [CALLER_SCOPE_HEADER]: "9" } });
  });
});
