import type { ThreadSummary, WorkAssignment, WorkItemDetail, WorkItemSummary } from "@opensecond/api-types";
import { describe, expect, it } from "vitest";
import { TASKS_MIRROR_ENTITY_KINDS, createMemoryTasksEntityCache, createTasksMirrorStore } from "./mirror.js";

function makeAssignment(overrides: Partial<WorkAssignment> = {}): WorkAssignment {
  return {
    id: 1,
    principalKind: "agent",
    agentId: "agent-lead",
    displayName: "Lead Bot",
    role: "lead",
    assignedAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

function makeSummary(overrides: Partial<WorkItemSummary> = {}): WorkItemSummary {
  return {
    threadId: 100,
    key: "OS-100",
    workKind: "issue",
    stage: "working",
    childRequired: true,
    closureKind: null,
    firstDoneAt: null,
    needsYou: false,
    needsDecision: false,
    needsDecisionReason: null,
    blocked: false,
    blockedReason: null,
    blockedSince: null,
    buildTrackingEnabled: false,
    buildLabel: null,
    shippedLabel: null,
    regressionFound: false,
    regressions: [],
    regressionOf: null,
    lead: makeAssignment(),
    helpers: [makeAssignment({ id: 2, agentId: "agent-rev", displayName: "Reviewer", role: "reviewer" })],
    proofSummary: {
      requiredTotal: 1,
      requiredPassed: 0,
      requiredFailed: 0,
      requiredWaived: 0,
      childrenRequiredTotal: 0,
      childrenDone: 0,
      childrenCanceled: 0,
      nextMissingProof: null,
    },
    startsAfter: [
      {
        id: 50,
        kind: "depends_on",
        threadId: 99,
        key: "OS-99",
        title: "Prerequisite",
        stage: "done",
        createdAt: "2026-12-20T09:00:00.000Z",
      },
    ],
    blocks: [],
    latestStatusEvent: {
      id: 10,
      kind: "status_changed",
      fromStatus: "todo",
      toStatus: "working",
      actor: { kind: "agent", id: "agent-lead", displayName: "Lead Bot" },
      at: "2026-12-25T10:00:00.000Z",
    },
    statusLine: "Working",
    ...overrides,
  };
}

function makeDetail(overrides: Partial<WorkItemDetail> = {}): WorkItemDetail {
  return {
    ...makeSummary(),
    children: [],
    proofChecks: [
      { id: 1, kind: "custom", label: "QA pass", required: true, status: "pending" },
      { id: 2, kind: "owner_accepted", label: "Accepted by you", required: true, status: "pending" },
    ],
    evidence: [
      {
        id: 7,
        kind: "pr",
        externalUri: "https://github.com/org/repo/pull/12",
        externalId: "github:org/repo#12",
        state: "open",
        trustLevel: "verified_external",
        sourcePlugin: "github",
        observedAt: "2026-12-25T11:00:00.000Z",
        updatedAt: "2026-12-25T11:00:00.000Z",
      },
    ],
    regressionLinks: [],
    statusHistory: [
      {
        id: 10,
        kind: "status_changed",
        fromStatus: "todo",
        toStatus: "working",
        actor: { kind: "agent", id: "agent-lead", displayName: "Lead Bot" },
        at: "2026-12-25T10:00:00.000Z",
      },
      {
        id: 11,
        kind: "status_changed",
        fromStatus: "working",
        toStatus: "in_review",
        actor: { kind: "agent", id: "agent-lead", displayName: "Lead Bot" },
        at: "2026-12-25T12:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

function makeThread(threadId: number, workItem: WorkItemSummary | null, overrides: Partial<ThreadSummary> = {}): ThreadSummary {
  return {
    id: threadId,
    handle: `thread-${threadId}`,
    title: `Thread ${threadId}`,
    status: "working",
    statusLabel: "Working",
    statusSummary: "",
    surface: "silent",
    threadGroup: "working",
    threadState: "working",
    activity: "idle",
    channelId: 5,
    parentThreadId: null,
    spaceId: 1,
    createdAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-25T10:00:00.000Z",
    ...(workItem ? { workItem } : {}),
    ...overrides,
  };
}

describe("tasks generic-cache mirror store", () => {
  it("persists threads and work items under tasks:* keys and supports filtered queries and agent lookups", () => {
    const cache = createMemoryTasksEntityCache(() => "2026-12-26T12:00:00.000Z");
    const store = createTasksMirrorStore(cache, { now: () => "2026-12-26T12:00:00.000Z" });

    store.upsertThreads("srv-1", [
      makeThread(100, makeSummary({ threadId: 100, key: "OS-100", stage: "working", needsYou: false })),
      makeThread(
        101,
        makeSummary({
          threadId: 101,
          key: "OS-101",
          stage: "in_review",
          needsYou: true,
          blocked: true,
          lead: makeAssignment({ id: 3, agentId: "agent-2", displayName: "Agent Two" }),
          helpers: [],
        }),
        { spaceId: 2, updatedAt: "2026-12-26T09:00:00.000Z" },
      ),
    ]);

    // Verify all keys stored in entities_cache use the tasks:* namespace
    const allCached = cache.listEntitiesByKind("srv-1");
    expect(allCached.length).toBeGreaterThan(0);
    expect(allCached.every((rec) => rec.kind.startsWith("tasks:"))).toBe(true);

    // needsYou threads sort first
    const threads = store.listThreads("srv-1");
    expect(threads.map((t) => t.id)).toEqual([101, 100]);
    expect(store.getThread("srv-1", 100)?.workStage).toBe("working");

    // Filtered work item queries
    expect(store.listWorkItems("srv-1", { spaceId: 1 }).map((t) => t.id)).toEqual([100]);
    expect(store.listWorkItems("srv-1", { stages: ["in_review"], needsYouOnly: true, blockedOnly: true }).map((t) => t.id)).toEqual([101]);
    expect(store.listWorkItems("srv-1", { leadAgentId: "agent-2" }).map((t) => t.id)).toEqual([101]);
    expect(store.listWorkItems("srv-1", { stages: [] })).toEqual([]);

    // Assignment & agent lookups
    expect(store.listWorkItemAssignments("srv-1", 100).map((a) => a.role)).toEqual(["lead", "reviewer"]);
    expect(store.listWorkItemsForAgent("srv-1", "agent-rev", "reviewer").map((a) => a.threadId)).toEqual([100]);
    expect(store.listWorkItemRelations("srv-1", 100).map((r) => r.relatedKey)).toEqual(["OS-99"]);
    expect(store.listWorkItemEvents("srv-1", 100).map((e) => e.id)).toEqual([10]);
  });

  it("syncs work-item detail, checks, evidence, events, thread projection, and cleans up on delete", () => {
    const cache = createMemoryTasksEntityCache(() => "2026-12-26T12:00:00.000Z");
    const store = createTasksMirrorStore(cache, { now: () => "2026-12-26T12:00:00.000Z" });

    store.upsertThreads("srv-1", [makeThread(100, makeSummary({ threadId: 100, stage: "working" }))]);
    store.saveThreadDetail("srv-1", 100, { id: 100, title: "Thread 100" }, "etag-1");

    const detail = makeDetail({
      threadId: 100,
      stage: "in_review",
      needsYou: true,
      shippedLabel: "In build 5",
    });
    store.saveWorkItemDetail("srv-1", detail, "etag-2");

    expect(store.getWorkItemDetail("srv-1", 100)?.stage).toBe("in_review");
    expect(store.getThread("srv-1", 100)?.workStage).toBe("in_review");
    expect(store.getThread("srv-1", 100)?.needsYou).toBe(true);
    expect(store.getThread("srv-1", 100)?.shippedLabel).toBe("In build 5");
    expect(store.listWorkItemChecks("srv-1", 100).map((c) => c.label)).toEqual(["QA pass", "Accepted by you"]);
    expect(store.listWorkItemEvidence("srv-1", 100).map((e) => e.externalId)).toEqual(["github:org/repo#12"]);
    expect(store.listWorkItemEvents("srv-1", 100).map((e) => e.id)).toEqual([10, 11]);

    // Deleting thread removes thread and all associated work-item cache entries
    store.deleteThread("srv-1", 100);
    expect(store.getThread("srv-1", 100)).toBeNull();
    expect(store.getWorkItemDetail("srv-1", 100)).toBeNull();
    expect(store.listWorkItemAssignments("srv-1", 100)).toEqual([]);
    expect(store.listWorkItemChecks("srv-1", 100)).toEqual([]);
    expect(store.listWorkItemEvidence("srv-1", 100)).toEqual([]);
    expect(store.listWorkItemRelations("srv-1", 100)).toEqual([]);
    expect(store.listWorkItemEvents("srv-1", 100)).toEqual([]);
    expect(cache.getEntity("srv-1", TASKS_MIRROR_ENTITY_KINDS.THREAD, "100")).toBeNull();
  });

  it("caches and retrieves goals compass, task views, and issues board snapshots", () => {
    const cache = createMemoryTasksEntityCache(() => "2026-12-26T12:00:00.000Z");
    const store = createTasksMirrorStore(cache);

    expect(store.getGoalsCompass("srv-1")).toBeNull();
    expect(store.getTaskViews("srv-1")).toBeNull();
    expect(store.getIssuesBoard("srv-1", 1)).toBeNull();

    store.saveGoalsCompass("srv-1", { goals: [], nudges: [], weekStart: "2026-12-21T00:00:00Z" }, "etag-g");
    store.saveTaskViews("srv-1", { views: [] }, "etag-v");
    store.saveIssuesBoard(
      "srv-1",
      1,
      {
        spaceId: 1,
        doneWindowDays: 14,
        needsYou: [],
        columns: { backlog: [], todo: [], working: [], inReview: [], done: [] },
        olderDoneCount: 0,
        canceledCount: 0,
        syncSeq: 1,
      },
      "etag-b",
    );

    expect(store.getGoalsCompass("srv-1")).toEqual({ goals: [], nudges: [], weekStart: "2026-12-21T00:00:00Z" });
    expect(store.getTaskViews("srv-1")).toEqual({ views: [] });
    expect(store.getIssuesBoard("srv-1", 1)?.spaceId).toBe(1);
    expect(cache.getEntity("srv-1", TASKS_MIRROR_ENTITY_KINDS.GOALS_COMPASS, "compass")?.etag).toBe("etag-g");
  });
});
