import { describe, expect, it } from "vitest";
import type {
  Agent,
  AgentBrainView,
  AgentRow,
  Approval,
  ChatMsg,
  ExternalConnection,
  PickerInstance,
  Policy,
  ProviderInstance,
  RoomRow,
  ScopeAgent,
  SpaceComputeView,
  SpaceView,
  TrustedRequester,
} from "@opensecond/api-types";
import {
  AGENTS_MOBILE_ROUTE_IDS,
  FSI,
  NBSP,
  PDI,
  PERSONAL_SPACE_ID,
  accountKey,
  accountsPermittedInSpace,
  adjustTeammateContext,
  adjustTeammatePrompt,
  agentInitial,
  applyMentionTextChange,
  approvalNeedsFullReview,
  approvalsSummary,
  availabilityLabel,
  avatarTileBg,
  brakeLabel,
  brandForDriver,
  buildDialBrainWrite,
  buildOrgTree,
  buildRoleBrainWrite,
  buildSpaceAccountView,
  calmStatus,
  chiefOfStaffOf,
  createAgentsMobileManifest,
  defaultJoinOptions,
  deriveDialStateFromBrain,
  dialProviderForDriver,
  driverForDialProvider,
  engineNameForDriver,
  extractMentions,
  findMentionSpans,
  formatBrainSummaryForRow,
  formatCompactUsd,
  formatModelName,
  formatMonthlyLimitSummary,
  formatRoomLeft,
  formatUsdFromCents,
  formatWorkedFor,
  friendlyAccountName,
  groupPickerEngines,
  groupTeammatesBySpace,
  helperHueColor,
  helperIdentity,
  helperStatusWord,
  humanRoleSummary,
  insertMention,
  isFixedCoreKind,
  liveAgentKey,
  liveAgentLabel,
  liveRowText,
  mentionAt,
  mentionCandidates,
  mentionDirection,
  modeBadgeLabel,
  monthlyLimitSummary,
  newTeammateContext,
  newTeammatePrompt,
  parseBotHatchedBlock,
  parseRoleSelection,
  phaseWord,
  policyTarget,
  prepareMentionTextForSend,
  recapLabel,
  removeAgentRequester,
  removeMentionHandle,
  replyingTo,
  requestersForAgent,
  resolveAgentsMobileTheme,
  resolveDialCatalog,
  roomApprovalAsk,
  setPolicyMode,
  snapSelectionOutsideMentions,
  splitModelLevel,
  teammateImportSlug,
  teammateLinkFor,
  teammateSlug,
  teammateSlugFromName,
  thinkingLabelFor,
  tidyMentionText,
  togglePolicyApprover,
  trailingMentionToken,
  upsertAgentRequester,
  upsertPreferredAccount,
  userSpaces,
  workedDurationMs,
  workingAgentsAnywhere,
  workingFirst,
  workingRosterIds,
  type MentionCandidate,
} from "./index.js";

describe("mobile manifest & theme resolution", () => {
  it("exports canonical mobile route ids and manifest factory", () => {
    expect(AGENTS_MOBILE_ROUTE_IDS.agents).toBe("Agents");
    expect(AGENTS_MOBILE_ROUTE_IDS.agentDetail).toBe("AgentDetail");
    expect(AGENTS_MOBILE_ROUTE_IDS.agentInfo).toBe("AgentInfo");
    expect(AGENTS_MOBILE_ROUTE_IDS.agentThinking).toBe("AgentThinking");
    expect(AGENTS_MOBILE_ROUTE_IDS.importTeammate).toBe("ImportTeammate");

    const manifest = createAgentsMobileManifest();
    expect(manifest.id).toBe("agents");
    expect(manifest.platforms).toEqual(["mobile"]);
    expect(manifest.defaultEnabled).toBe(false);
    expect(manifest.serverManaged).toBe(true);
  });

  it("resolves partial light and dark themes safely", () => {
    const light = resolveAgentsMobileTheme({ spacing: { xs: 4, sm: 8, md: 12 } });
    expect(light.scheme).toBe("light");
    expect(light.spacing.lg).toBe(16);
    expect(light.radii.pill).toBe(999);
    expect(light.minTap).toBe(44);

    const dark = resolveAgentsMobileTheme({ scheme: "dark", spacing: { xs: 4, sm: 8, md: 12 } });
    expect(dark.scheme).toBe("dark");
    expect(dark.colors.background).not.toBe(light.colors.background);
  });
});

describe("mentions model", () => {
  const candidates: MentionCandidate[] = [
    { id: "main", name: "Your assistant", kind: "agent", here: true, handle: "main" },
    { id: "pd", name: "Product Designer", kind: "agent", here: true, handle: "Product-Designer" },
    { id: "scout", name: "Scout", kind: "agent", here: false, handle: "Scout" },
  ];

  it("finds active mention query while ignoring emails and code spans", () => {
    expect(mentionAt("Hello @Sc")).toEqual({ start: 6, query: "Sc" });
    expect(mentionAt("email user@example.com")).toBeNull();
    expect(mentionAt("in code `@Scout`")).toBeNull();
    expect(mentionAt("Ask @Product Des", undefined, candidates)).toEqual({ start: 4, query: "Product Des" });
  });

  it("formats, tidies, and prepares wire mentions cleanly", () => {
    const inserted = insertMention("Ask @Pro", 4, `Product${NBSP}Designer`);
    expect(inserted).toBe(`Ask @Product${NBSP}Designer `);

    const tidied = tidyMentionText("Ping @Product-Designer please", candidates);
    expect(tidied.text).toBe(`Ping @Product${NBSP}Designer please`);

    const wire = prepareMentionTextForSend(`Hey @Product${NBSP}Designer and @Your${NBSP}assistant`, candidates);
    expect(wire).toBe("Hey @Product-Designer and @main");
  });

  it("handles atomic Backspace deletion and punctuation compaction", () => {
    const prev = `Hi @Product${NBSP}Designer `;
    const afterBackspace = prev.slice(0, -1);
    const res = applyMentionTextChange(prev, afterBackspace, candidates, null);
    expect(res.text).toBe("Hi ");
    expect(res.removedNames).toEqual(["Product Designer"]);

    const punct = applyMentionTextChange(`Hi @Scout `, `Hi @Scout ,`, candidates, 10);
    expect(punct.text).toBe("Hi @Scout,");
    expect(punct.changedOutOfBand).toBe(true);
  });

  it("handles RTL isolation, selection snapping, extraction, removal, and trailing tokens", () => {
    const rtlText = `مرحبا ${FSI}@Scout${PDI} كيف حالك`;
    const spans = findMentionSpans(rtlText, candidates);
    expect(spans).toHaveLength(1);
    expect(mentionDirection(rtlText, spans)).toBe("rtl");

    const snapped = snapSelectionOutsideMentions(8, 8, [6, 6], [{ start: 6, end: 14 }]);
    expect(snapped).toEqual({ start: 14, end: 14, snapped: true });

    expect(extractMentions("Ask @Scout and @Scout and @Product-Designer", candidates).map((c) => c.id)).toEqual(["scout", "pd"]);
    expect(removeMentionHandle("Ask @Scout about this", "Scout")).toBe("Ask about this");
    expect(trailingMentionToken("Check @Product-Designer ", ["Product-Designer", "Scout"])).toEqual({
      handle: "Product-Designer",
      start: 6,
      end: 24,
    });
  });

  it("builds candidate lists and detects replyingTo", () => {
    const roster: ScopeAgent[] = [
      { agent: "coder", name: "Coder", mode: "active", role: "member", lanePolicy: "serial", joinedAt: "2026-01-01T00:00:00Z" },
    ];
    const guests: ExternalConnection[] = [
      { id: 1, address: "alex@example.com", name: "Alex", room: 1, role: "guest", createdAt: "2026-01-01T00:00:00Z" },
    ];
    const agents: AgentRow[] = [
      { id: "coder", name: "Coder", enabled: true, principal: "agent:coder" },
      { id: "scout", name: "Scout", enabled: true, principal: "agent:scout" },
      { id: "disabled", name: "Sleepy", enabled: false, principal: "agent:disabled" },
    ];
    const list = mentionCandidates("", roster, guests, agents, "Ember");
    expect(list.map((c) => `${c.kind}:${c.id}:${c.here}`)).toEqual([
      "agent:coder:true",
      "person:alex@example.com:true",
      "agent:main:false",
      "agent:scout:false",
    ]);

    const messages: ChatMsg[] = [
      { id: 1, mine: true, text: "Hey @Coder check tests", time: "00:00", at: "2026-01-01T00:00:00Z" },
      { id: 2, mine: false, text: "All green!", time: "00:01", at: "2026-01-01T00:01:00Z" },
    ];
    expect(replyingTo(messages, 1, ["Coder"])).toBe("you");
    expect(replyingTo(messages, 1, ["Scout"])).toBeNull();
  });
});

describe("modelPickerDial model", () => {
  const nowMs = Date.parse("2026-05-01T12:00:00Z");

  const makeInstance = (overrides: Partial<ProviderInstance>): ProviderInstance => ({
    device: "mac",
    id: "claude-1",
    driver: "claude",
    label: "Work Claude (user@example.com)",
    initials: "WC",
    enabled: true,
    continuationFamily: "claude",
    source: "config",
    health: { auth: "authenticated", installed: true },
    models: [
      { id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", shortName: "Sonnet", isDefault: true },
      { id: "claude-opus-4-6", name: "Claude Opus 4.6", shortName: "Opus", isDefault: false },
    ],
    ...overrides,
  });

  it("maps providers and drivers and sanitizes friendly account names", () => {
    expect(driverForDialProvider("gemini")).toBe("acp");
    expect(driverForDialProvider("claude")).toBe("claude");
    expect(driverForDialProvider("codex")).toBe("codex");
    expect(dialProviderForDriver("acp")).toBe("gemini");
    expect(dialProviderForDriver("http")).toBe("claude");
    expect(dialProviderForDriver("unknown")).toBe("auto");

    expect(friendlyAccountName("Work Claude (alice@example.com)")).toBe("Work Claude");
    expect(friendlyAccountName("acct_1234567890", 2)).toBe("Account 2");
    expect(friendlyAccountName("alice@example.com", 1)).toBe("Primary account");
  });

  it("resolves dial catalog stops, brain round-trips, and space account views", () => {
    const inst1 = makeInstance({ id: "c1", label: "Primary Claude", used5h: 10 });
    const inst2 = makeInstance({ id: "c2", label: "Backup Claude", used5h: 65 });
    const catalog = resolveDialCatalog("claude", 4, [inst1, inst2]);
    expect(catalog.feel).toBe("Goes all the way");
    expect(catalog.modelId).toBe("claude-opus-4-6");
    expect(catalog.effort).toBe("high");

    const spaceCompute: SpaceComputeView = {
      spaceId: 1,
      explicitGrants: true,
      grants: [
        { device: "mac", instanceId: "c1" },
        { device: "mac", instanceId: "c2" },
      ],
      effectiveGrants: [
        { device: "mac", instanceId: "c1" },
        { device: "mac", instanceId: "c2" },
      ],
      workerPolicies: {},
    };
    const computes = new Map<number, SpaceComputeView | null | undefined>([[1, spaceCompute]]);

    expect(accountsPermittedInSpace(1, "claude", [inst1, inst2], spaceCompute, null, nowMs)).toHaveLength(2);

    const write = buildDialBrainWrite({
      current: null,
      provider: "claude",
      stop: 3,
      goDeeperInThreads: true,
      homeSpaceId: 1,
      instances: [inst1, inst2],
      spaceComputes: computes,
      nowMs,
    });
    expect(write).not.toBeNull();
    expect(write!.primary?.model).toBe("claude-opus-4-6");
    expect(write!.work?.options?.effort).toBe("high");

    const derived = deriveDialStateFromBrain(write as unknown as AgentBrainView);
    expect(derived).toEqual({ provider: "claude", stop: 3, goDeeperInThreads: true });
    expect(formatBrainSummaryForRow(write as unknown as AgentBrainView, [inst1])).toBe("Claude Opus, medium thinking");

    const view = buildSpaceAccountView({
      provider: "claude",
      spaces: [{ id: 1, name: "Personal" }],
      brain: { preferredAccounts: upsertPreferredAccount([], 1, "claude", { device: "mac", instanceId: "c2" }) } as AgentBrainView,
      instances: [inst1, inst2],
      spaceComputes: computes,
      nowMs,
    });
    expect(view.showAccountRow).toBe(true);
    expect(view.rowValue).toBe("Backup Claude");
    expect(accountKey("mac", "c2")).toBe("mac::c2");
    expect(formatRoomLeft({ signedOut: false, limitedUntilMs: null, roomLeftPct: 12 }, nowMs)).toBe("Running low");
  });
});

describe("agentModels model", () => {
  it("formats model names, splits levels, groups engines, and builds role writes", () => {
    expect(brandForDriver("acp")).toBe("antigravity");
    expect(brandForDriver("claude")).toBe("claude");
    expect(engineNameForDriver("codex")).toBe("Codex");
    expect(splitModelLevel("gemini-neon-high")).toEqual({ baseId: "gemini-neon", level: "high" });
    expect(formatModelName("claude-sonnet-4-6")).toBe("Claude Sonnet 4.6");
    expect(formatModelName("gemini-pro-orchestrator-neon")).toBe("Orchestrator (Neon)");
    expect(thinkingLabelFor("xhigh")).toBe("Extra");

    const instances: PickerInstance[] = [
      {
        id: "inst-1",
        device: "mac-studio",
        driver: "claude",
        label: "Claude Code",
        initials: "CC",
        auth: "authenticated",
        available: true,
        modes: [],
        models: [
          {
            id: "claude-sonnet-4-6",
            name: "Claude Sonnet 4.6",
            shortName: "Sonnet",
            isDefault: true,
            options: [
              {
                id: "effort",
                label: "Thinking",
                kind: "select",
                role: "reasoning",
                default: "medium",
                choices: [
                  { value: "low", label: "Low" },
                  { value: "medium", label: "Medium" },
                  { value: "high", label: "High" },
                ],
              },
            ],
          },
        ],
      },
    ];
    const groups = groupPickerEngines(instances);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.deviceSummary).toBe("Mac Studio");
    expect(groups[0]!.models[0]!.thinkingChoices).toHaveLength(3);

    const write = buildRoleBrainWrite({ agentId: "coder", primary: null, options: {} }, "work", {
      instance: instances[0]!,
      modelId: "claude-sonnet-4-6",
      thinkingLevel: "high",
    });
    expect(write.work?.model).toBe("claude-sonnet-4-6");
    expect(write.workOptions?.effort).toBe("high");

    const summary = parseRoleSelection(write.work, write.workOptions, instances);
    expect(summary.summary).toBe("Claude Sonnet 4.6 · High");
    expect(summary.isDefaultPolicy).toBe(false);
  });
});

describe("spaceTeammates & policy models", () => {
  const spaces: SpaceView[] = [
    { id: 2, name: "Work", kind: "shared", personal: false, accent: "#3B82F6", createdAt: "2026-01-01T00:00:00Z" },
    { id: 1, name: "Personal", kind: "personal", personal: true, accent: null, createdAt: "2026-01-01T00:00:00Z" },
    { id: 9, name: "Agent Scratch", kind: "agent", personal: false, accent: null, createdAt: "2026-01-01T00:00:00Z" },
  ];
  const agents: Agent[] = [
    { id: "main", name: "Ember", enabled: true, principal: "agent:main", homeSpace: 1, dmRoomId: 10 },
    { id: "coder", name: "Coder", enabled: true, principal: "agent:coder", homeSpace: 2, dmRoomId: 20, pendingApprovals: 2 },
    { id: "paused-bot", name: "Archivist", enabled: false, principal: "agent:paused-bot", homeSpace: 2 },
  ];
  const rooms: RoomRow[] = [{ id: 10, name: "Ember", unread: 0, needs: 0, busy: false, active: true, space: 1 }];

  it("filters spaces, groups teammates, formats summaries, and builds chief prompts", () => {
    expect(userSpaces(spaces).map((s) => s.id)).toEqual([PERSONAL_SPACE_ID, 2]);
    const groups = groupTeammatesBySpace(agents, spaces, rooms);
    expect(groups.map((g) => g.spaceName)).toEqual(["Personal", "Work"]);
    expect(groups[0]!.teammates.map((a) => a.id)).toEqual(["main"]);
    expect(groups[1]!.teammates.map((a) => a.id)).toEqual(["paused-bot", "coder"]);

    expect(chiefOfStaffOf(undefined, agents)).toEqual({ id: "main", name: "Ember", room: 10 });
    expect(adjustTeammatePrompt(agents[1]!)).toBe("Adjust Coder: ");
    expect(newTeammatePrompt("Work")).toBe("Create a new teammate in Work: ");
    expect(adjustTeammateContext(agents[1]!, "Work").kind).toBe("adjust");
    expect(newTeammateContext("Work").kind).toBe("create");
    expect(teammateSlugFromName("  Ops Lead!  ")).toBe("ops-lead");
    expect(avatarTileBg("lead", "light")).toBe("#FDF0D8");
    expect(humanRoleSummary(agents[0]!)).toContain("Coordinates");
    expect(calmStatus(agents[1]!)).toEqual({ tone: "needs", label: "2 waiting for your OK" });
    expect(calmStatus(agents[2]!)).toEqual({ tone: "paused", label: "Paused" });
    expect(formatCompactUsd(2500)).toBe("$25");
    expect(formatCompactUsd(1250)).toBe("$12.50");
    expect(monthlyLimitSummary({ budgetLimitCents: 2500, budgetSpentCents: 500 })).toBe("$25/mo · Pause if reached");
    expect(approvalsSummary(agents[1]!, [])).toBe("2 waiting for your OK");
  });

  it("manages approval policies, trusted requesters, org trees, and agent info labels", () => {
    expect(isFixedCoreKind("payment")).toBe(true);
    expect(isFixedCoreKind("post")).toBe(false);

    let policies: Policy[] = [];
    policies = setPolicyMode(policies, "post", "none");
    expect(policyTarget(policies, "post")).toEqual({ mode: "none" });
    policies = togglePolicyApprover(policies, "post", "finance");
    expect(policyTarget(policies, "post")).toEqual({ mode: "external", approvers: ["finance"] });
    policies = togglePolicyApprover(policies, "post", "legal");
    expect(policyTarget(policies, "post")).toEqual({ mode: "external", approvers: ["finance", "legal"] });
    expect(policyTarget(policies, "payment")).toEqual({ mode: "owner" });

    let requesters: TrustedRequester[] = [];
    requesters = upsertAgentRequester(requesters, {
      agent: "coder",
      requester: "Alice",
      channelKind: "slack",
      workspace: "T1",
      user: "U1",
    });
    expect(requestersForAgent(requesters, "coder")).toHaveLength(1);
    requesters = removeAgentRequester(requesters, requesters[0]!);
    expect(requesters).toHaveLength(0);

    const tree = buildOrgTree([
      { id: "main", name: "Ember", enabled: true, principal: "agent:main" },
      { id: "coder", name: "Coder", enabled: true, principal: "agent:coder", reportsTo: "main" },
    ]);
    expect(tree).toHaveLength(1);
    expect(tree[0]!.children[0]!.agent.id).toBe("coder");

    expect(formatUsdFromCents(1550)).toBe("$15.50");
    expect(formatMonthlyLimitSummary({ spentCents: 500, reservedCents: 0, limitCents: 2500, brake: "ok", periodMonth: "2026-05" })).toBe(
      "$5 / $25 mo",
    );
    expect(brakeLabel("hard_brake")).toBe("Limit reached");
    expect(modeBadgeLabel("listen")).toBe("Smart");
    expect(availabilityLabel("busy")).toBe("Busy");
    expect(defaultJoinOptions(true)).toEqual({ mode: "listen", sharePastMessages: false });
  });
});

describe("teammateLink, agentSurfaces, liveAgents & hatch block parser", () => {
  it("parses and builds shared teammate links", () => {
    expect(teammateSlug("  Code-Reviewer ")).toBe("code-reviewer");
    expect(teammateSlug("bad/slug")).toBeNull();
    expect(teammateImportSlug("opensecond://import/teammate/code-reviewer?ref=1")).toBe("code-reviewer");
    expect(teammateImportSlug("opensecond:teammate/scout")).toBe("scout");
    expect(teammateImportSlug("https://example.com/scout")).toBeNull();
    expect(teammateLinkFor("scout")).toBe("opensecond://import/teammate/scout");
  });

  it("computes agent surface timing, phases, helper identities, and room approval asks", () => {
    expect(formatWorkedFor(45_000)).toBe("45s");
    expect(formatWorkedFor(64_000)).toBe("1m 4s");
    expect(formatWorkedFor(7_260_000)).toBe("2h 1m");
    expect(recapLabel(64_000, 3)).toBe("Worked for 1m 4s");
    expect(recapLabel(null, 1)).toBe("Worked through 1 step");

    const chat: ChatMsg[] = [
      { id: 1, mine: true, text: "Run tests", time: "10:00", at: "2026-01-01T10:00:00Z" },
      {
        id: 2,
        mine: false,
        text: "Done",
        time: "10:01",
        at: "2026-01-01T10:01:05Z",
        trace: { steps: 2, commands: 1, files: 1, added: 5, removed: 0 },
      },
    ];
    expect(workedDurationMs(chat, 1)).toBe(65_000);
    expect(phaseWord("Thinking…", null, [{ kind: "tool", label: "Reading files" }])).toBe("Reading files");
    expect(phaseWord("Working…", null)).toBe("Thinking");

    const ident = helperIdentity("helper-1");
    expect(ident.hue).toBeGreaterThanOrEqual(1);
    expect(ident.hue).toBeLessThanOrEqual(6);
    expect(
      helperHueColor({ agentHue1: "#1", agentHue2: "#2", agentHue3: "#3", agentHue4: "#4", agentHue5: "#5", agentHue6: "#6" }, ident.hue),
    ).toBe(`#${ident.hue}`);
    expect(helperStatusWord("done")).toBe("finished");
    expect(approvalNeedsFullReview({ kind: "payment" })).toBe(true);
    expect(approvalNeedsFullReview({ kind: "post", amountCents: 0 })).toBe(false);

    const approvals: Approval[] = [
      {
        id: 1,
        agent: "coder",
        kind: "deploy",
        summary: "Deploy v1",
        target: "prod",
        state: "pending",
        approver: "owner",
        waitsOnOwner: true,
        createdAt: "2026-01-01T10:00:00Z",
        payloadHash: "abc123",
      },
    ];
    const ask = roomApprovalAsk(approvals, [{ id: "coder", room: 20 }], 20, 1);
    expect(ask?.id).toBe(1);
  });

  it("resolves live agent labels, roster ordering, initials, and bot_hatched blocks", () => {
    expect(liveAgentKey(null)).toBe("assistant");
    expect(liveAgentLabel({ agentId: "coder", agentName: "Coder" }, { assistant: "Ember" })).toEqual({
      id: "coder",
      name: "Coder",
      assistant: false,
    });
    expect(liveAgentLabel(null, { assistant: "Ember" })).toEqual({ id: "main", name: "Ember", assistant: true });
    expect(liveRowText("Coder", "Reading files")).toBe("Coder · Reading files");
    expect([...workingRosterIds(["assistant", "coder"], "scout")]).toEqual(["scout", "coder"]);
    expect(workingFirst([{ agent: "a" }, { agent: "b" }], new Set(["b"])).map((r) => r.agent)).toEqual(["b", "a"]);
    expect([...workingAgentsAnywhere([{ working: ["coder"] }, { working: ["scout"] }])]).toEqual(["coder", "scout"]);
    expect(agentInitial("Research Analyst")).toBe("RA");
    expect(agentInitial("")).toBe("A");

    const parsed = parseBotHatchedBlock({
      kind: "bot_hatched",
      payload: { agentId: "stripe-bot", name: "Stripe Watch", purpose: "Alert on churn", dmRoomId: 42 },
    });
    expect(parsed).toEqual({
      kind: "bot_hatched",
      agentId: "stripe-bot",
      name: "Stripe Watch",
      purpose: "Alert on churn",
      dmRoomId: 42,
    });
  });
});
