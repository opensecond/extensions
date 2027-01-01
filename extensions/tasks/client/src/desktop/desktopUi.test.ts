import { createElement, isValidElement } from "react";
import { describe, expect, it } from "vitest";
import type { ChatMsg, Issue, RoomRow } from "@opensecond/api-types";
import * as Desktop from "./index.js";

function sampleIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: 42,
    key: "T-42",
    title: "Ship vertical desktop UI",
    owner: "assistant",
    status: "waiting",
    priority: 1,
    today: true,
    updated: "2026-05-01T12:00:00Z",
    assigneeAgentId: "coder",
    agent: "Coder",
    action: "Should we merge now?",
    ...overrides,
  };
}

function sampleRollupMessage(overrides: Partial<ChatMsg> = {}): ChatMsg {
  return {
    id: 101,
    mine: false,
    text: 'Thread "Ship vertical desktop UI" finished: Done.',
    at: "2026-05-01T12:00:00Z",
    time: "12:00",
    rollup: {
      task: 42,
      room: 77,
      key: "T-42",
      title: "Ship vertical desktop UI",
      trigger: "done",
    },
    ...overrides,
  };
}

describe("Tasks Desktop exports", () => {
  it("preserves TasksSummaryCard and exports all vertical pages and chat surfaces", () => {
    expect(typeof Desktop.TasksSummaryCard).toBe("function");
    expect(Desktop.TASKS_DESKTOP_BLOCK_KINDS).toEqual(["issue_card", "issue_list", "issue_duplicate", "how_tasks_work"]);
    expect(typeof Desktop.TasksDesktopHostProvider).toBe("function");
    expect(typeof Desktop.useTasksDesktopHost).toBe("function");
    expect(typeof Desktop.TasksDesktopIcon).toBe("function");

    // Pages
    expect(typeof Desktop.TasksPage).toBe("function");
    expect(typeof Desktop.TaskDetailPage).toBe("function");
    expect(typeof Desktop.IssuesBoardView).toBe("function");
    expect(typeof Desktop.IssueDetailPanel).toBe("function");
    expect(typeof Desktop.OlderIssuesPanel).toBe("function");
    expect(typeof Desktop.ProjectsPage).toBe("function");
    expect(typeof Desktop.ProjectDetailPage).toBe("function");
    expect(typeof Desktop.GoalsPage).toBe("function");
    expect(typeof Desktop.GoalDetailPage).toBe("function");
    expect(typeof Desktop.WeeklyReportPage).toBe("function");
    expect(typeof Desktop.WeeklyTrendChart).toBe("function");
    expect(typeof Desktop.NeedsYouPage).toBe("function");
    expect(typeof Desktop.WorkingPage).toBe("function");
    expect(typeof Desktop.NewTabPage).toBe("function");
    expect(typeof Desktop.WorkStrip).toBe("function");
    expect(typeof Desktop.TaskSplitPane).toBe("function");
    expect(typeof Desktop.SessionPage).toBe("function");

    // Chat surfaces
    expect(typeof Desktop.ThreadUpdateRow).toBe("function");
    expect(typeof Desktop.ThreadUpdateFold).toBe("function");
    expect(typeof Desktop.BranchTaskDialog).toBe("function");
    expect(typeof Desktop.ProposalCards).toBe("function");
    expect(typeof Desktop.LivePlanDock).toBe("function");
    expect(typeof Desktop.IssueCardBlockView).toBe("function");
    expect(typeof Desktop.IssueListBlockView).toBe("function");
    expect(typeof Desktop.IssueDuplicateBlockView).toBe("function");
    expect(typeof Desktop.HowTasksWorkBlockView).toBe("function");
    expect(typeof Desktop.TeammateFaceRing).toBe("function");
    expect(typeof Desktop.TeammateIssuesPopover).toBe("function");
    expect(typeof Desktop.TaskLauncherModal).toBe("function");
    expect(typeof Desktop.HoldToConfirmButton).toBe("function");
    expect(typeof Desktop.UndoStrip).toBe("function");
  });
});

describe("threadUpdateDetect & resolveThreadUpdate", () => {
  it("detects rollup messages, strips legacy wrappers, and marks bare finished updates as foldable", () => {
    const msg = sampleRollupMessage();
    expect(Desktop.isThreadUpdate(msg)).toBe(true);
    expect(Desktop.isFoldableFinishedUpdate(msg)).toBe(true);

    const parsed = Desktop.parseLegacyRollupText('Thread "Build cache" is blocked: Waiting for credentials');
    expect(parsed.parsedTitle).toBe("Build cache");
    expect(parsed.parsedVerb).toBe("is blocked");
    expect(parsed.realWords).toBe("Waiting for credentials");
    expect(Desktop.inferTriggerFromVerb(parsed.parsedVerb)).toBe("blocked");
  });

  it("ignores user messages and incident_report blocks", () => {
    const mine = sampleRollupMessage({ mine: true });
    expect(Desktop.isThreadUpdate(mine)).toBe(false);

    const incident = sampleRollupMessage({
      blocks: [{ kind: "incident_report", payload: { reportId: "r-1" } }] as ChatMsg["blocks"],
    });
    expect(Desktop.isThreadUpdate(incident)).toBe(false);
  });

  it("resolves ask updates with options and tracks latest ask per thread", () => {
    const ask1 = sampleRollupMessage({
      id: 201,
      text: "Should we deploy today?",
      rollup: { task: 42, room: 77, key: "T-42", title: "Release", trigger: "ask" },
    });
    const ask2 = sampleRollupMessage({
      id: 202,
      text: "Confirm rollout region? Needed for staging.",
      rollup: { task: 42, room: 77, key: "T-42", title: "Release", trigger: "ask" },
    });

    const latest = Desktop.latestAskIdByThread([ask1, ask2]);
    expect(Desktop.isLatestAskInTimeline(ask1, latest)).toBe(false);
    expect(Desktop.isLatestAskInTimeline(ask2, latest)).toBe(true);

    const resolved = Desktop.resolveThreadUpdate({
      message: ask2,
      issues: [
        sampleIssue({
          decision: { kind: "choose", question: "Confirm region?", options: ["us-east", "eu-west"], recommend: 0 },
        }),
      ],
      agents: [
        { id: "coder", name: "Coder", enabled: true } as unknown as NonNullable<Desktop.TasksDesktopStateSnapshot["agents"]>[number],
      ],
      isLatestAskForThread: true,
    });
    expect(resolved.kind).toBe("ask");
    expect(resolved.question).toBe("Confirm region?");
    expect(resolved.options.length).toBe(2);
    expect(resolved.options[0]?.recommended).toBe(true);
    expect(resolved.agentName).toBe("Coder");
  });
});

describe("ringsModel & NewTab search", () => {
  it("builds teammate ring summaries and arc paths", () => {
    const host = Desktop.createNoopTasksDesktopHost({
      state: {
        agents: [
          { id: "main", name: "Maya", enabled: true, dmRoomId: 1 } as unknown as NonNullable<
            Desktop.TasksDesktopStateSnapshot["agents"]
          >[number],
          { id: "coder", name: "Coder", enabled: true, dmRoomId: 2 } as unknown as NonNullable<
            Desktop.TasksDesktopStateSnapshot["agents"]
          >[number],
        ],
        rooms: [
          { id: 1, name: "Maya", kind: "direct" } as unknown as RoomRow,
          { id: 2, name: "Coder", kind: "direct" } as unknown as RoomRow,
        ],
        issues: [sampleIssue()],
      },
    });

    const rings = Desktop.buildTeammateRings(host.state);
    const coderRing = rings.get("coder");
    expect(coderRing?.needsCount).toBe(1);
    expect(coderRing?.countsText).toBe("1 needs you");
    expect(Desktop.ringArcPaths(["needs", "moving"]).length).toBe(2);
    expect(Desktop.nextTeammateNeedingYou("main", ["main", "coder"], rings)).toBe("coder");
  });

  it("ranks NewTab task matches by key, title, and builds shortcut groups", () => {
    const t1 = sampleIssue({ id: 10, key: "T-10", title: "Fix login timeout", status: "waiting" });
    const t2 = sampleIssue({ id: 11, key: "T-11", title: "Refactor cache", status: "working" });
    const tasks = [
      { issue: t1, here: true },
      { issue: t2, here: false },
    ];
    expect(Desktop.matchNewTabScore(t1, "T-10")).toBe(100);
    expect(Desktop.searchNewTabTasks(tasks, "login")[0]?.issue.id).toBe(10);
    const groups = Desktop.buildNewTabShortcutGroups(tasks, [11]);
    expect(groups.map((g) => g.id)).toEqual(["needs", "working"]);
  });
});

describe("createTasksDesktopContributions", () => {
  it("registers roomViewOverrides, avatarDecorators, messageDecorators, routes, and all 4 block renderers", () => {
    const host = Desktop.createNoopTasksDesktopHost({
      state: {
        agents: [
          { id: "coder", name: "Coder", enabled: true, dmRoomId: 2 } as unknown as NonNullable<
            Desktop.TasksDesktopStateSnapshot["agents"]
          >[number],
        ],
        rooms: [
          { id: 1, name: "general", kind: "channel" } as unknown as RoomRow,
          { id: 2, name: "Coder", kind: "direct" } as unknown as RoomRow,
          { id: 3, name: "# issues", kind: "channel" } as unknown as RoomRow,
        ],
        issues: [sampleIssue()],
      },
    });

    const contrib = Desktop.createTasksDesktopContributions(host);
    expect(contrib.routes.length).toBeGreaterThanOrEqual(12);
    expect(contrib.routeIds.tasks).toBe("tasks.list");

    // Room view override matches `# issues` and renders IssuesBoardView in board mode
    const issuesOverride = contrib.roomViewOverrides[0]!;
    expect(issuesOverride.id).toBe("tasks.issues-board");
    expect(issuesOverride.matches({ roomId: 3, room: host.state.rooms![2] })).toBe(true);
    expect(issuesOverride.matches({ roomId: 1, room: host.state.rooms![0] })).toBe(false);
    expect(issuesOverride.renderBody({ roomId: 3, room: host.state.rooms![2] }, "chat")).toBeNull();
    expect(isValidElement(issuesOverride.renderBody({ roomId: 3, room: host.state.rooms![2] }, "board"))).toBe(true);

    // Avatar decorator produces badge, ring, and popover for teammate
    const avatarDec = contrib.avatarDecorators[0]!;
    const avatarCtx = { roomId: 2, room: host.state.rooms![1]!, agentId: "coder", label: "Coder", surface: "sidebar" as const };
    expect(avatarDec.matches(avatarCtx)).toBe(true);
    expect(avatarDec.getBadge?.(avatarCtx)?.count).toBe(1);
    expect(isValidElement(avatarDec.renderRing?.(avatarCtx))).toBe(true);
    expect(isValidElement(avatarDec.renderPopover?.(avatarCtx))).toBe(true);

    // Message decorators match thread updates & proposals
    const threadDec = contrib.messageDecorators.find((d) => d.id === "tasks.thread-update-row")!;
    const proposalDec = contrib.messageDecorators.find((d) => d.id === "tasks.proposal-cards")!;
    const rollupMsg = sampleRollupMessage();
    expect(
      threadDec.matches({
        message: rollupMsg,
        roomId: 1,
        isPinned: false,
        isHighlighted: false,
        authorLabel: "Coder",
        isDirectDm: false,
      }),
    ).toBe(true);
    expect(
      proposalDec.matches({
        message: { ...rollupMsg, proposals: [{ id: 1, title: "Follow up", state: "proposed", kind: "task" }] } as unknown as ChatMsg,
        roomId: 1,
        isPinned: false,
        isHighlighted: false,
        authorLabel: "Coder",
        isDirectDm: false,
      }),
    ).toBe(true);

    // Message block renderers cover all 4 Tasks block kinds
    expect(Object.keys(contrib.messageBlockRenderers).sort()).toEqual(["how_tasks_work", "issue_card", "issue_duplicate", "issue_list"]);
    const cardEl = contrib.messageBlockRenderers.issue_card(
      { taskId: 42, key: "T-42", title: "Ship UI", status: "waiting" },
      { roomId: 3 },
    );
    expect(isValidElement(cardEl)).toBe(true);

    // Smoke-check React element creation with TasksDesktopHostProvider
    const tree = createElement(
      Desktop.TasksDesktopHostProvider,
      { bridge: host },
      createElement(Desktop.TasksPage),
      createElement(Desktop.IssuesBoardView),
      createElement(Desktop.ProjectsPage),
      createElement(Desktop.GoalsPage),
      createElement(Desktop.WeeklyReportPage),
      createElement(Desktop.NeedsYouPage),
      createElement(Desktop.WorkingPage),
      createElement(Desktop.NewTabPage, { roomId: 1 }),
      createElement(Desktop.SessionPage, { sessionId: "sess-1" }),
    );
    expect(isValidElement(tree)).toBe(true);
  });
});
