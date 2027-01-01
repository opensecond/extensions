import { describe, expect, it } from "vitest";
import type { AgentRow, ChatMsg, Issue, LivePlanItem, OpenSecondState, RoomRow, TaskProposal } from "@opensecond/api-types";
import { ASSISTANT, OWNER } from "../api.js";
import { TASKS_MESSAGE_BLOCK_KINDS } from "../model.js";
import * as Mobile from "./index.js";

function makeIssue(overrides: Partial<Issue> & { id: number; key: string; title: string }): Issue {
  return {
    owner: ASSISTANT,
    status: "todo",
    priority: 2,
    hard: false,
    today: false,
    tracked: false,
    ultra: false,
    updated: "2026-05-01T12:00:00Z",
    ...overrides,
  };
}

function makeRoom(overrides: Partial<RoomRow> & { id: number; name: string }): RoomRow {
  return {
    active: true,
    busy: false,
    kind: "group",
    ...overrides,
  } as RoomRow;
}

function makeMsg(overrides: Partial<ChatMsg> & { id: number; text: string }): ChatMsg {
  return {
    at: "2026-05-01T12:00:00Z",
    mine: false,
    ...overrides,
  } as ChatMsg;
}

function makeStubUiKit(): Mobile.TasksMobileUiKit {
  const noop = () => null;
  return {
    theme: { spacing: { xs: 4, sm: 8, md: 12 } },
    View: noop,
    Text: noop,
    Pressable: noop,
    ScrollView: noop,
    TextInput: noop,
    Screen: noop,
    Section: noop,
    ListRow: noop,
    Button: noop,
    Card: noop,
    Chip: noop,
    StageTag: noop,
    Segmented: noop,
    Sheet: noop,
    ActionSheet: noop,
    HoldToConfirmButton: noop,
    MintUndoStrip: noop,
    NeedsYouHeader: noop,
    Icon: noop,
  };
}

function makeStubHost(state?: OpenSecondState): Mobile.TasksMobileHostBridge {
  const noopHttp = {
    get: <T>() => Promise.resolve({} as T),
    post: <T>() => Promise.resolve({} as T),
    put: <T>() => Promise.resolve({} as T),
    patch: <T>() => Promise.resolve({} as T),
    delete: <T>() => Promise.resolve({} as T),
  };
  return {
    ui: makeStubUiKit(),
    state: state ?? null,
    http: noopHttp,
    navigation: {
      openRoute: () => undefined,
      openSettings: () => undefined,
    },
  };
}

describe("liveWork/agentWork", () => {
  it("sorts server executions with running first, then waiting, then finished", () => {
    const state = {
      rooms: [makeRoom({ id: 1, name: "Main" })],
      issues: [],
      executions: [
        { id: "task:1", task: 1, title: "Finished job", policy: "guarded", state: "finished", room: 1, updated: "2026-05-01T12:05:00Z" },
        { id: "task:2", task: 2, title: "Needs answer", policy: "guarded", state: "waiting", room: 1, updated: "2026-05-01T12:04:00Z" },
        { id: "task:3", task: 3, title: "Active run", policy: "coding", state: "running", room: 1, updated: "2026-05-01T12:03:00Z" },
      ],
    } as unknown as OpenSecondState;

    const work = Mobile.agentWork(state, new Date("2026-05-01T12:10:00Z"));
    expect(work.map((w) => w.id)).toEqual(["task:3", "task:2", "task:1"]);
  });

  it("synthesizes fallback agentWork from issues, resolves host room, and folds subtasks", () => {
    const rooms = [
      makeRoom({ id: 1, name: "Main" }),
      makeRoom({ id: 10, name: "Engineering" }),
      makeRoom({ id: 101, name: "Parent thread", task: 50, parent: 10 }),
    ];
    const parent = makeIssue({
      id: 50,
      key: "T-50",
      title: "Refactor auth",
      status: "working",
      section: "running",
      threadRoom: 101,
      live: { state: "running", doing: "Running tests" },
    });
    const child = makeIssue({
      id: 51,
      key: "T-51",
      title: "Subtask lint",
      parent: 50,
      status: "working",
      section: "running",
      live: { state: "running" },
    });
    const state = { rooms, issues: [parent, child] } as unknown as OpenSecondState;
    const work = Mobile.agentWork(state, new Date("2026-05-01T12:10:00Z"));
    expect(work).toHaveLength(1);
    expect(work[0]?.room).toBe(10);
    expect(work[0]?.threadRoom).toBe(101);
    expect(work[0]?.step).toBe("Running tests");

    const badge = Mobile.summarizeRoomAgentWork(work, 10);
    expect(badge.runningCount).toBe(1);
    expect(badge.tone).toBe("accent");
    expect(badge.label).toBe("1 working");
  });

  it("compresses ring states and generates arc segments without exceeding max", () => {
    const states: Mobile.RingIssueState[] = [
      "waiting",
      "moving",
      "needs",
      "paused",
      "waiting",
      "waiting",
      "moving",
      "moving",
      "needs",
      "needs",
      "paused",
      "waiting",
      "waiting",
      "moving",
    ];
    const compressed = Mobile.compressRingStates(states, 12);
    expect(compressed).toHaveLength(12);
    expect(compressed[0]).toBe("needs");
    expect(compressed.includes("paused")).toBe(true);

    const arcs = Mobile.ringArcSegments(compressed, 24);
    expect(arcs).toHaveLength(12);
    expect(arcs[0]?.state).toBe("needs");
  });
});

describe("chat/issuesChannel", () => {
  it("identifies # issues channels and rejects DMs and task threads", () => {
    expect(Mobile.isIssuesChannel({ name: "issues", kind: "group", task: null })).toBe(true);
    expect(Mobile.isIssuesChannel({ name: " Issues ", kind: "group", task: undefined })).toBe(true);
    expect(Mobile.isIssuesChannel({ name: "issues", kind: "direct", task: null })).toBe(false);
    expect(Mobile.isIssuesChannel({ name: "issues", kind: "group", task: 42 })).toBe(false);
    expect(Mobile.isIssuesChannel({ name: "general", kind: "group", task: null })).toBe(false);
  });

  it("computes live summary counts, quick chips, and local duplicate matches", () => {
    const issues = [
      makeIssue({ id: 1, key: "T-1", title: "Login OAuth timeout on mobile", status: "waiting", spaceId: 5 }),
      makeIssue({ id: 2, key: "T-2", title: "Billing invoice PDF broken", status: "working", spaceId: 5 }),
      makeIssue({ id: 3, key: "T-3", title: "Closed item", status: "done", spaceId: 5 }),
    ];
    const summary = Mobile.issuesChannelSummary(issues, new Set(), 5);
    expect(summary).toEqual({ openCount: 2, needsCount: 1, preview: "1 needs you, 2 open" });

    const agents = [
      { id: "main", name: "Main", enabled: true },
      { id: "builder", name: "Atlas", enabled: true },
    ] as unknown as AgentRow[];
    expect(Mobile.issueQuickChips(agents)).toEqual(["What is open?", "What needs me?", "What shipped?", "What is Atlas on?"]);

    const dups = Mobile.findLocalDuplicates("Mobile OAuth login keeps timing out", issues, 5);
    expect(dups.length).toBeGreaterThan(0);
    expect(dups[0]?.key).toBe("T-1");
  });
});

describe("chat/proposals & chat/threadUpdates", () => {
  it("formats proposal copy cleanly", () => {
    const routine = {
      id: 1,
      title: "Morning digest",
      summary: "Daily summary",
      scope: "Summarize open bugs every weekday",
      kind: "routine",
      eta: "5m",
      state: "open",
    } as unknown as TaskProposal;
    expect(Mobile.proposalLine(routine)).toBe("Summarize open bugs every weekday");
    expect(Mobile.proposalLabel(routine)).toBe("PROPOSED ROUTINE");
    expect(Mobile.proposalSubtitle(routine)).toBe("Proposed routine · 5m");
  });

  it("parses legacy rollups, resolves ask/done updates, and tracks latest ask in timeline", () => {
    const parsed = Mobile.parseLegacyRollupText('Thread "Ship release" finished: Uploaded build artifacts.', "Ship release", "T-9");
    expect(parsed.parsedTitle).toBe("Ship release");
    expect(parsed.parsedVerb).toBe("finished");
    expect(parsed.realWords).toBe("Uploaded build artifacts.");

    const bareDone = makeMsg({
      id: 10,
      text: "Done.",
      rollup: { task: 9, room: 99, key: "T-9", title: "Ship release", trigger: "done" },
    });
    expect(Mobile.isThreadUpdate(bareDone)).toBe(true);
    expect(Mobile.isFoldableFinishedUpdate(bareDone)).toBe(true);

    const askOld = makeMsg({
      id: 11,
      text: "Should we enable flag A?",
      rollup: { task: 9, room: 99, key: "T-9", title: "Ship release", trigger: "ask" },
    });
    const askNew = makeMsg({
      id: 12,
      text: "Ready to deploy now?",
      rollup: { task: 9, room: 99, key: "T-9", title: "Ship release", trigger: "ask" },
      blocks: [
        {
          kind: "decision",
          payload: { question: "Ready to deploy now?", options: ["Deploy", "Wait"], recommend: 0 },
        },
      ],
    });

    const latest = Mobile.latestAskIdByThread([bareDone, askOld, askNew]);
    expect(Mobile.isLatestAskInTimeline(askOld, latest)).toBe(false);
    expect(Mobile.isLatestAskInTimeline(askNew, latest)).toBe(true);

    const resolved = Mobile.resolveThreadUpdate({ message: askNew, isLatestAskForThread: true });
    expect(resolved.kind).toBe("ask");
    expect(resolved.question).toBe("Ready to deploy now?");
    expect(resolved.options).toHaveLength(2);
    expect(resolved.options[0]?.recommended).toBe(true);
  });
});

describe("personal tasks, LivePlanDock & BranchSheet helpers", () => {
  it("buckets personal tasks into Today, Upcoming, and Anytime", () => {
    const now = new Date(2026, 4, 10, 9, 0, 0); // May 10, 2026
    const open = [
      makeIssue({ id: 1, key: "T-1", title: "Overdue bill", owner: OWNER, deadline: "2026-05-08" }),
      makeIssue({ id: 2, key: "T-2", title: "Pinned today", owner: OWNER, today: true }),
      makeIssue({ id: 3, key: "T-3", title: "Tomorrow call", owner: OWNER, deadline: "2026-05-11" }),
      makeIssue({ id: 4, key: "T-4", title: "Someday idea", owner: OWNER, size: "XL" }),
    ];
    const lists = Mobile.personalLists(open, now);
    expect(lists.today.map((t) => t.id)).toEqual([1, 2]);
    expect(lists.upcoming).toHaveLength(1);
    expect(lists.upcoming[0]?.label).toBe("Tomorrow");
    expect(lists.anytime.map((t) => t.id)).toEqual([4]);
    expect(Mobile.deadlinePill(open[0]!, now)).toEqual({ label: "2d late", tone: "warm" });
    expect(Mobile.effortOf(open[3]!)).toBe("L");
  });

  it("summarizes live plan steps and derives branch titles", () => {
    const items: LivePlanItem[] = [
      { id: "1", title: "Inspect logs", status: "done" },
      { id: "2", title: "Patch race condition", activeLabel: "Patching race condition", status: "in_progress" },
      { id: "3", title: "Run test suite", status: "pending" },
    ];
    const summary = Mobile.summarizePlanDock(items);
    expect(summary).toEqual({ done: 1, total: 3, activeLabel: "Patching race condition", allDone: false });
    expect(Mobile.planHeading(summary!)).toBe("Plan · 1 of 3 steps");
    expect(Mobile.planRowMeta({ status: "failed" })).toBe("Stopped");
    expect(Mobile.branchTitleFromText("## Fix flaky sync test\nMore details")).toBe("Fix flaky sync test");
  });
});

describe("createTasksMobileContributions & export integrity", () => {
  it("provides roomViewOverrides, avatarDecorators, messageDecorators, and all 4 block renderers", () => {
    const state = {
      rooms: [makeRoom({ id: 7, name: "issues" }), makeRoom({ id: 2, name: "Engineering" })],
      issues: [],
      executions: [
        { id: "task:77", task: 77, title: "Build release", policy: "coding", state: "running", room: 2, updated: "2026-05-01T12:00:00Z" },
      ],
    } as unknown as OpenSecondState;

    const host = makeStubHost(state);
    const contrib = Mobile.createTasksMobileContributions({ getHost: () => host });

    // roomViewOverrides
    expect(contrib.roomViewOverrides).toHaveLength(1);
    const boardOverride = contrib.roomViewOverrides[0]!;
    expect(boardOverride.defaultMode).toBe("board");
    expect(boardOverride.matches({ roomId: 7, room: state.rooms?.[0], spaceId: 1 })).toBe(true);
    expect(boardOverride.matches({ roomId: 2, room: state.rooms?.[1], spaceId: 1 })).toBe(false);
    expect(boardOverride.renderBody({ roomId: 7, room: state.rooms?.[0], spaceId: 1 }, "chat")).toBeNull();
    expect(boardOverride.renderBody({ roomId: 7, room: state.rooms?.[0], spaceId: 1 }, "board")).not.toBeNull();

    // avatarDecorators
    expect(contrib.avatarDecorators).toHaveLength(1);
    const avatarDec = contrib.avatarDecorators[0]!;
    expect(avatarDec.matches({ roomId: 2 })).toBe(true);
    expect(avatarDec.matches({ roomId: 7 })).toBe(false);
    expect(avatarDec.getBadge?.({ roomId: 2 })).toEqual({
      count: 1,
      label: "1 working",
      tone: "accent",
      active: true,
    });

    // messageDecorators
    expect(contrib.messageDecorators).toHaveLength(2);
    const threadMsg = makeMsg({
      id: 20,
      text: "Done",
      rollup: { task: 1, room: 100, key: "T-1", title: "Demo", trigger: "done" },
    });
    expect(contrib.messageDecorators[0]?.matches({ text: "Done", mine: false, message: threadMsg })).toBe(true);

    const proposalMsg = makeMsg({
      id: 21,
      text: "Here is a plan",
      proposals: [{ id: 5, title: "Follow up", summary: "Details", kind: "task", state: "open" }],
    });
    expect(contrib.messageDecorators[1]?.matches({ roomId: 2, text: "Here is a plan", mine: false, message: proposalMsg })).toBe(true);

    // messageBlockRenderers cover all 4 canonical Tasks block kinds
    for (const kind of TASKS_MESSAGE_BLOCK_KINDS) {
      expect(typeof contrib.messageBlockRenderers[kind]).toBe("function");
    }
    const renderedHow = contrib.messageBlockRenderers.how_tasks_work({}, { ui: host.ui });
    expect(renderedHow).not.toBeNull();
  });

  it("exports TasksSummaryCard and all Mobile screens, chat components, and route constants", () => {
    expect(typeof Mobile.TasksSummaryCard).toBe("function");
    expect(typeof Mobile.TasksMobileHostProvider).toBe("function");
    expect(typeof Mobile.useTasksMobileHost).toBe("function");
    expect(typeof Mobile.TasksScreen).toBe("function");
    expect(typeof Mobile.TaskDetailScreen).toBe("function");
    expect(typeof Mobile.IssuesBoardScreen).toBe("function");
    expect(typeof Mobile.IssuesBoardView).toBe("function");
    expect(typeof Mobile.OlderIssuesScreen).toBe("function");
    expect(typeof Mobile.IssueDetailScreen).toBe("function");
    expect(typeof Mobile.NeedsYouScreen).toBe("function");
    expect(typeof Mobile.ProjectsScreen).toBe("function");
    expect(typeof Mobile.ProjectDetailScreen).toBe("function");
    expect(typeof Mobile.GoalsScreen).toBe("function");
    expect(typeof Mobile.GoalDetailScreen).toBe("function");
    expect(typeof Mobile.WeeklyReportScreen).toBe("function");
    expect(typeof Mobile.IssueCardBlockView).toBe("function");
    expect(typeof Mobile.IssueListBlockView).toBe("function");
    expect(typeof Mobile.IssueDuplicateBlockView).toBe("function");
    expect(typeof Mobile.HowTasksWorkBlockView).toBe("function");
    expect(typeof Mobile.ProposalCards).toBe("function");
    expect(typeof Mobile.ThreadUpdateRow).toBe("function");
    expect(typeof Mobile.ThreadUpdateFold).toBe("function");
    expect(typeof Mobile.LivePlanDock).toBe("function");
    expect(typeof Mobile.BranchSheet).toBe("function");
    expect(typeof Mobile.TrackIssueSheet).toBe("function");
    expect(typeof Mobile.IssueQuickChips).toBe("function");
    expect(typeof Mobile.createTasksMobileContributions).toBe("function");
    expect(Object.keys(Mobile.TASKS_MOBILE_ROUTE_IDS)).toHaveLength(11);
  });
});
