import type { Agent, AgentRow, ChatMsg, Live, OpenSecondState, Policy, RoomRow, SpaceView } from "@opensecond/api-types";
import { describe, expect, it, vi } from "vitest";
import {
  AGENTS_DESKTOP_ROUTE_IDS,
  DEFAULT_AGENTS_DESKTOP_UI_KIT,
  DEFAULT_STARTER_PICKS,
  FSI,
  NBSP,
  PDI,
  PERSONAL_SPACE_ID,
  STARTER_TEAMMATES,
  TEAMMATES_PAGE_ROUTE_ID,
  adjustTeammatePrompt,
  agentInitials,
  approvalNeedsFullReview,
  approvalsSummary,
  budgetAlertCounts,
  buildOrgTree,
  calmStatusOf,
  chiefOfStaffOf,
  clockLabel,
  collectLiveAgentWork,
  createAgentsDesktopManifest,
  cutMentionRange,
  deriveCastStrip,
  describeImportProblem,
  findMentionSpans,
  formatBudgetGauge,
  formatCompactUsd,
  formatRunningFor,
  formatUsdCents,
  formatWorkedFor,
  groupAgentsBySpace,
  groupLabel,
  helperIdentity,
  hitMentionBackward,
  hitMentionForward,
  humanRoleSummary,
  importStarterTeammates,
  initialsOf,
  isCalmHomeAgent,
  leadRollupCue,
  liveAgentOf,
  liveDetails,
  livePillLabel,
  liveTeammates,
  mentionDirection,
  monthlyLimitSummary,
  newTeammatePrompt,
  openOrCreateAgentDm,
  parseBotHatchedBlock,
  parseTeammateImport,
  phaseWord,
  prepareMentionTextForSend,
  recapLabel,
  resolveAgentSpaceId,
  snapSelectionOutsideMentions,
  splitLiveTurns,
  stackFaces,
  teammateIdFor,
  teammateNameFromSlug,
  tidyMentionText,
  toolHintFor,
  tuckedAgentsCount,
  typingCaption,
  userSpaces,
  waitingSummaryOf,
  workedDurationMs,
  workingNames,
} from "./index.js";

describe("desktop manifest & UI kit", () => {
  it("exports canonical desktop route ids and validated manifest", () => {
    expect(TEAMMATES_PAGE_ROUTE_ID).toBe("agents.teammates");
    expect(AGENTS_DESKTOP_ROUTE_IDS.teammates).toBe(TEAMMATES_PAGE_ROUTE_ID);
    const manifest = createAgentsDesktopManifest();
    expect(manifest.id).toBe("agents");
    expect(manifest.defaultEnabled).toBe(false);
    expect(manifest.platforms).toEqual(["desktop"]);
    expect(typeof DEFAULT_AGENTS_DESKTOP_UI_KIT.Button).toBe("function");
    expect(typeof DEFAULT_AGENTS_DESKTOP_UI_KIT.Dialog).toBe("function");
  });
});

describe("mentionTags", () => {
  const entries = [
    { id: "main", name: "Your assistant" },
    { id: "product-designer", name: "Product Designer" },
    { id: "coder", name: "Coder" },
  ];

  it("finds mention spans outside code spans and normalizes multi-word tags", () => {
    const text = "Hey @Product Designer check `@Coder` and @Coder please";
    const spans = findMentionSpans(text, entries);
    expect(spans.map((s) => s.entry.id)).toEqual(["product-designer", "coder"]);
    const tidied = tidyMentionText(text, entries, text.length);
    expect(tidied.text).toBe(`Hey @Product${NBSP}Designer check \`@Coder\` and @Coder please`);
    expect(tidied.caret).toBe(tidied.text.length);
  });

  it("wraps mentions in bidi isolates inside RTL text and detects direction", () => {
    const text = "مرحبا @Coder كيف الحال";
    const tidied = tidyMentionText(text, entries);
    expect(tidied.text).toContain(`${FSI}@Coder${PDI}`);
    const spans = findMentionSpans(tidied.text, entries);
    expect(mentionDirection(tidied.text, spans)).toBe("rtl");
  });

  it("supports backward/forward mention hit-testing, cutting, and snapping selection outside mentions", () => {
    const text = `Hi @Product${NBSP}Designer now`;
    const spans = findMentionSpans(text, entries);
    expect(spans).toHaveLength(1);
    const span = spans[0]!;
    expect(hitMentionBackward(text, span.end, spans)?.entry.id).toBe("product-designer");
    expect(hitMentionBackward(text, span.end + 1, spans)?.entry.id).toBe("product-designer");
    expect(hitMentionForward(span.start, spans)?.entry.id).toBe("product-designer");
    expect(cutMentionRange(text, span.start, span.end)).toEqual({ text: "Hi now", caret: 3 });

    const snapped = snapSelectionOutsideMentions(span.start + 4, span.start + 4, [span.start, span.start], spans);
    expect(snapped).toEqual({ start: span.end, end: span.end, snapped: true });
  });

  it("prepares wire mentions for send including dashed handles and @main", () => {
    const wire = prepareMentionTextForSend(`Ask @Your${NBSP}assistant and @Product${NBSP}Designer`, entries);
    expect(wire).toBe("Ask @main and @Product-Designer");
  });
});

describe("spaceTeammates", () => {
  const spaces: SpaceView[] = [
    { id: 2, name: "Work", slug: "work", kind: "shared", personal: false, createdAt: "" },
    { id: 9, name: "Hidden", slug: "hidden", kind: "agent", personal: false, createdAt: "" },
    { id: 1, name: "Personal", slug: "personal", kind: "personal", personal: true, createdAt: "" },
  ];
  const rooms: RoomRow[] = [
    { id: 1, name: "Main", unread: 0, needs: 0, busy: false, active: true, space: 1 },
    { id: 20, name: "Scout DM", unread: 0, needs: 2, ask: "Approve quote?", busy: false, active: true, space: 2 },
  ];
  const agents: Agent[] = [
    { id: "main", name: "Ember", principal: "owner", room: 1, enabled: true, homeSpace: 1 },
    { id: "scout", name: "Scout", principal: "agent:scout", room: 20, dmRoomId: 20, enabled: true, homeSpace: 2, pendingApprovals: 1 },
    {
      id: "guard",
      name: "Guard",
      principal: "agent:guard",
      room: 21,
      enabled: false,
      homeSpace: 1,
      persona: "# Heading\nWatches logins and alerts on risky changes. Extra details.",
    },
  ];

  it("sorts userSpaces Personal first and excludes agent pseudo-spaces", () => {
    expect(userSpaces(spaces).map((s) => s.id)).toEqual([1, 2]);
  });

  it("groups teammates by Space with main pinned first in Personal", () => {
    const groups = groupAgentsBySpace(agents, spaces, rooms);
    expect(groups.map((g) => g.spaceId)).toEqual([1, 2]);
    expect(groups[0]?.teammates.map((a) => a.id)).toEqual(["main", "guard"]);
    expect(groups[1]?.teammates.map((a) => a.id)).toEqual(["scout"]);
    expect(resolveAgentSpaceId(agents[0]!, rooms)).toBe(PERSONAL_SPACE_ID);
  });

  it("formats role summaries, calm statuses, waiting banners, budgets, and approval summaries", () => {
    expect(humanRoleSummary(agents[2]!)).toBe("Watches logins and alerts on risky changes.");
    expect(calmStatusOf(agents[2]!)).toEqual({ tone: "paused", label: "Paused" });
    expect(calmStatusOf(agents[1]!, rooms[1])).toEqual({ tone: "needs", label: "2 waiting for your OK" });
    expect(waitingSummaryOf(agents[1]!, rooms[1])).toEqual({ label: "2 waiting for your OK", detail: "Approve quote?" });
    expect(formatCompactUsd(1250)).toBe("$12.50");
    expect(formatCompactUsd(2500)).toBe("$25");
    expect(monthlyLimitSummary({ budgetLimitCents: 2500, budgetSpentCents: 0 })).toBe("$25/mo · Pause if reached");
    const policies: Policy[] = [{ kind: "post", approver: "none", approvers: ["none"] }];
    expect(approvalsSummary({ id: "coder", pendingApprovals: 0 }, policies)).toContain("Asks before");
    expect(chiefOfStaffOf({ emberName: { name: "Nova", custom: true }, agents, rooms }).name).toBe("Nova");
    expect(adjustTeammatePrompt({ id: "scout", name: "Scout" })).toBe("Adjust Scout: ");
    expect(newTeammatePrompt("Work")).toBe("Create a new teammate in Work: ");
  });
});

describe("agentSupervision", () => {
  const rows: AgentRow[] = [
    {
      id: "main",
      name: "Ember",
      principal: "owner",
      room: 1,
      enabled: true,
      budget: { ownSpentCents: 400, subtreeSpentCents: 850, limitCents: 1000, utilizationPct: 85, brake: "soft_warn" },
      workSummary: { directReports: 2, descendants: 2, active: 1, escalated: 0, homeDirect: 1, needsYou: 0, teamDrawer: 1 },
    },
    {
      id: "coder",
      name: "Coder",
      principal: "agent:coder",
      room: 2,
      enabled: true,
      reportsTo: "main",
      surface: "team_drawer",
      budget: { ownSpentCents: 1000, subtreeSpentCents: 1000, limitCents: 1000, utilizationPct: 100, brake: "hard_brake" },
    },
    {
      id: "scout",
      name: "Scout",
      principal: "agent:scout",
      room: 3,
      enabled: true,
      reportsTo: "coder",
    },
  ];

  it("builds cycle-safe org trees and excludes descendants from managerCandidates", () => {
    const tree = buildOrgTree(rows);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.agent.id).toBe("main");
    expect(tree[0]?.managerCandidates).toHaveLength(0);
    const coderNode = tree[0]?.children[0];
    expect(coderNode?.agent.id).toBe("coder");
    expect(coderNode?.managerCandidates.map((c) => c.id)).toEqual(["main"]);
    expect(coderNode?.children[0]?.agent.id).toBe("scout");
  });

  it("computes calm home visibility, budget gauges, alert counts, and lead cues", () => {
    expect(isCalmHomeAgent(rows[0]!)).toBe(true);
    expect(isCalmHomeAgent(rows[1]!)).toBe(false);
    expect(tuckedAgentsCount(rows)).toBe(2);
    expect(budgetAlertCounts(rows)).toEqual({ warnings: 1, brakes: 1 });
    expect(formatUsdCents(1250)).toBe("$12.50");
    expect(formatBudgetGauge(rows[1]!)).toEqual({ label: "$10.00 / $10.00 (100%)", pct: 100, tone: "brake" });
    expect(leadRollupCue(rows[0]!, rows)).toBe("2 reports · 1 active · 85% budget");
  });
});

describe("workingGroup & agentSurfaces", () => {
  const baseLive: Live = {
    text: "",
    doing: "Searching PRs…",
    steps: [
      { id: "st-1", kind: "thinking", label: "Thinking", status: "done" },
      { id: "st-2", kind: "tool", label: "Checking CI status", status: "running" },
    ],
    groups: [],
  };

  it("splits live turns by channel delivery policy and formats labels", () => {
    const turns = [
      { live: { ...baseLive, text: "Draft reply" }, agent: { id: "coder", name: "Coder" } },
      { live: { ...baseLive, text: "" }, agent: { id: "scout", name: "Scout" } },
    ];
    expect(splitLiveTurns(turns, { streamLive: false }).working).toHaveLength(2);
    const direct = splitLiveTurns(turns, { streamLive: true });
    expect(direct.streaming).toHaveLength(1);
    expect(direct.working).toHaveLength(1);

    expect(stackFaces(["a", "b", "c", "d"], 3)).toEqual({ shown: ["a", "b", "c"], more: 1 });
    expect(workingNames(["Coder", "Scout", "Guard"])).toBe("Coder, Scout +1");
    expect(typingCaption(["Coder", "Scout", "Guard"])).toBe("Coder, Scout, and 1 other are typing…");
    expect(groupLabel([{ agent: { name: "Coder" }, ...baseLive }])).toBe("Coder · Searching PRs");
    expect(toolHintFor(baseLive)).toBe("searching PRs…");
    expect(toolHintFor({ doing: "Thinking..." })).toBeNull();
    expect(liveDetails(baseLive).count).toBe(1);
  });

  it("computes phaseWord, workedDurationMs, helperIdentity, and approval review policy", () => {
    expect(phaseWord(baseLive)).toBe("Searching PRs");
    expect(formatWorkedFor(64_000)).toBe("1m 4s");
    expect(recapLabel(64_000, 3)).toBe("Worked for 1m 4s");
    expect(recapLabel(null, 1)).toBe("Worked through 1 step");
    const messages: ChatMsg[] = [
      { id: 1, mine: true, text: "check", time: "10:00", at: "2026-01-01T10:00:00Z" },
      {
        id: 2,
        mine: false,
        text: "done",
        time: "10:01",
        at: "2026-01-01T10:01:04Z",
        trace: { steps: 1, files: 0, commands: 0, added: 0, removed: 0 },
      },
    ];
    expect(workedDurationMs(messages, 1)).toBe(64_000);
    expect(helperIdentity("h-1")).toEqual(helperIdentity("h-1"));
    expect(approvalNeedsFullReview({ kind: "payment", amountCents: 0 })).toBe(true);
    expect(approvalNeedsFullReview({ kind: "post", amountCents: 0 })).toBe(false);
  });
});

describe("teammatesModel & liveAgents & liveAgentWork", () => {
  it("builds teammate cards and ids cleanly", () => {
    const state: Pick<OpenSecondState, "agents" | "emberName" | "rooms"> = {
      emberName: { name: "Ember", custom: true },
      rooms: [
        { id: 1, name: "Main", unread: 0, needs: 0, busy: true, last: "Drafting brief", active: true },
        { id: 11, name: "Coder", unread: 0, needs: 1, ask: "Merge PR?", busy: false, active: true },
      ],
      agents: [{ id: "coder", name: "Coder", principal: "agent:coder", room: 11, enabled: true, pendingApprovals: 1 }],
    };
    const cards = liveTeammates(state);
    expect(cards.map((c) => c.id)).toEqual(["main", "coder"]);
    expect(cards[0]?.status).toEqual({ tone: "ok", text: "Drafting brief" });
    expect(cards[1]?.status).toEqual({ tone: "sun", text: "Merge PR?" });
    expect(teammateIdFor("Product Friend!")).toBe("product-friend");
    expect(agentInitials("Research Analyst")).toBe("RA");
    expect(initialsOf("Alex Chen")).toBe("AC");
    expect(liveAgentOf({ agentId: "coder" }, state, 11)).toEqual({ id: "coder", name: "Coder" });
  });

  it("collects live agent work and formats running labels", () => {
    const work = collectLiveAgentWork({
      issues: [],
      sessions: [
        {
          id: "s-1",
          title: "Fix tests",
          status: "running",
          room: 1,
          tasks: [],
          direct: false,
          machine: "local",
          place: "local",
          project: "main",
          doing: "Running: vitest",
          updatedAt: "2026-01-01T10:00:00Z",
        },
      ],
      rooms: [{ id: 1, name: "Main", unread: 0, needs: 0, busy: true, active: true }],
    });
    expect(work).toHaveLength(1);
    expect(livePillLabel(work)).toBe("1 working · vitest");
    expect(formatRunningFor("2026-01-01T09:48:00Z", Date.parse("2026-01-01T10:00:00Z"))).toBe("12m");
  });
});

describe("starterTeammates, import helpers, hatch parser & openOrCreateAgentDm", () => {
  it("imports selected starters in canonical order and handles 404 unsupported gracefully", async () => {
    expect(STARTER_TEAMMATES).toHaveLength(4);
    expect(DEFAULT_STARTER_PICKS).toEqual(["brief", "renewals", "releases"]);

    const importTeammate = vi.fn().mockResolvedValue({});
    const updateBriefingsConfig = vi.fn().mockResolvedValue({});
    const ok = await importStarterTeammates({ importTeammate, updateBriefingsConfig }, ["releases", "brief"]);
    expect(ok).toEqual({ added: ["brief", "releases"], failed: [], unsupported: false });
    expect(updateBriefingsConfig).toHaveBeenCalledWith({ reportDigestEnabled: true, meetingPrepEnabled: true });
    expect(importTeammate).toHaveBeenCalledWith("stale-pr-ci-unblocker");

    const unsupported = await importStarterTeammates(
      {
        importTeammate: vi.fn().mockRejectedValue({ status: 404 }),
        updateBriefingsConfig: vi.fn().mockResolvedValue({}),
      },
      ["scout"],
    );
    expect(unsupported.unsupported).toBe(true);
    expect(unsupported.failed).toHaveLength(0);
  });

  it("parses teammate import links, codes, problems, hatch blocks, and W6 helpers", async () => {
    expect(parseTeammateImport("opensecond://import/teammate/product-friend?src=web")).toBe("product-friend");
    expect(parseTeammateImport("opensecond:teammate/code-reviewer")).toBe("code-reviewer");
    expect(parseTeammateImport("bare-slug", { allowBareSlug: true })).toBe("bare-slug");
    expect(teammateNameFromSlug("product-friend")).toBe("Product Friend");
    expect(describeImportProblem({ status: 404, body: { code: "unknown_teammate" } }, "Scout").kind).toBe("unknown");
    expect(describeImportProblem({ status: 404 }, "Scout").kind).toBe("outdated");

    const hatched = parseBotHatchedBlock({
      kind: "bot_hatched",
      payload: { agentId: "churn-watch", name: "Churn Watch", purpose: "Watch Stripe", dmRoomId: 42 },
    });
    expect(hatched?.dmRoomId).toBe(42);
    expect(clockLabel("22:00")).toContain("10:00");
    expect(deriveCastStrip([{ id: "coder", name: "Coder", principal: "agent:coder", room: 2, enabled: true }])).toHaveLength(2);

    const openRoom = vi.fn();
    const res = await openOrCreateAgentDm({ openRoom }, { id: "coder", name: "Coder", dmRoomId: 11, room: 11 });
    expect(res).toEqual({ agentId: "coder", dmRoomId: 11, created: false });
    expect(openRoom).toHaveBeenCalledWith(11);
  });
});
