import type { Agent, AgentInfoResponse, AgentRow } from "@opensecond/api-types";
import { HOST_HTTP_TOKEN, createClientKernel } from "@opensecond/client-kernel";
import { describe, expect, it, vi } from "vitest";
import {
  AGENTS_HATCH_PATH,
  AGENTS_MUTATION_TIMEOUT_MS,
  AGENTS_PATH,
  AGENT_PERMISSIONS_PATH,
  AGENT_PROVIDER_CLAUDE_PATH,
  AGENT_PROVIDER_PATH,
  AGENT_PROVIDER_TEST_PATH,
  APPROVERS_PATH,
  TEAMMATES_IMPORT_PATH,
  TRUSTED_REQUESTERS_PATH,
  adaptClientHttpToAgentsHttp,
  agentAccountsPath,
  agentBrainPath,
  agentChannelsPath,
  agentDmPath,
  agentExemptionsPath,
  agentGroupsPath,
  agentInboundPath,
  agentInfoPath,
  agentNotesPath,
  agentPath,
  agentPoliciesPath,
  agentSlackActionsPath,
  agentSupervisionActionPath,
  agentSupervisionPath,
  agentToolsPath,
  approverPath,
  createAgentsClient,
  isMissingAgentRoute,
  threadCancelDelegationPath,
  threadDelegationsPath,
  type AgentsHttpClient,
  type AgentsHttpOptions,
  type LegacyAgentsClientHttp,
} from "./api.js";
import { SIGNATURE_HAIRSTYLES, resolveCoreBotIcon, resolveCoreBotPreset, resolveCoreBotRole } from "./icons/index.js";
import {
  AGENTS_DESKTOP_ACTIVATION_EVENTS,
  AGENTS_DESKTOP_ROUTES,
  AGENTS_DESKTOP_ROUTE_IDS,
  AGENTS_DESKTOP_UI_SLOTS,
  AGENTS_MOBILE_ROUTE_IDS,
  AGENTS_PLUGIN_ID,
  TEAMMATES_PAGE_ROUTE_ID,
  createAgentsDesktopManifest,
  createAgentsMobileManifest,
} from "./manifest.js";
import {
  CONTRIBUTION_POINT_AVATAR_DECORATORS,
  CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS,
  CONTRIBUTION_POINT_MESSAGE_DECORATORS,
  CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS,
  CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS,
  createAgentsExtension,
} from "./plugin.js";
import { createAgentsMirrorStore, createAgentsStore, createMemoryAgentsEntityCache } from "./store.js";

interface RecordedCall {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
  readonly options?: AgentsHttpOptions;
}

function createMockHttp(responder?: (call: RecordedCall) => unknown): { http: AgentsHttpClient; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const handle = <T>(call: RecordedCall): Promise<T> => {
    calls.push(call);
    if (responder) {
      return Promise.resolve(responder(call) as T);
    }
    return Promise.resolve({} as T);
  };
  return {
    calls,
    http: {
      get: <T>(path: string, options?: AgentsHttpOptions) => handle<T>({ method: "GET", path, options }),
      post: <T>(path: string, body?: unknown, options?: AgentsHttpOptions) => handle<T>({ method: "POST", path, body, options }),
      put: <T>(path: string, body?: unknown, options?: AgentsHttpOptions) => handle<T>({ method: "PUT", path, body, options }),
      patch: <T>(path: string, body?: unknown, options?: AgentsHttpOptions) => handle<T>({ method: "PATCH", path, body, options }),
      delete: <T>(path: string, options?: AgentsHttpOptions) => handle<T>({ method: "DELETE", path, options }),
    },
  };
}

function makeAgent(id: string, name: string, overrides?: Partial<Agent>): Agent {
  return {
    id,
    name,
    enabled: true,
    homeSpace: 1,
    principal: id === "main" ? "owner" : "assistant",
    ...overrides,
  };
}

function makeAgentInfo(id: string, name: string, overrides?: Partial<AgentInfoResponse>): AgentInfoResponse {
  return {
    id,
    name,
    role: "Research specialist",
    instructions: "Find primary sources.",
    homeSpaceId: 1,
    principalKind: "internal_specialist",
    active: true,
    availabilityStatus: "active",
    dmRoomId: 42,
    notifications: "important",
    counts: { tasks: 2, approvals: 1, rooms: 3 },
    appsTools: { total: 1, items: [] },
    approvalsLimits: { policiesCount: 0, exemptionsCount: 0 },
    modelCompute: { defaultModel: "claude-sonnet", defaultProvider: "anthropic", brain: null },
    monthlyLimit: { limitCents: 2500, spentCents: 400 },
    groupsInCommon: [{ roomId: 10, name: "Product", spaceId: 2, memberCount: 3 }],
    ...overrides,
  } as unknown as AgentInfoResponse;
}

describe("@opensecond/ext-agents manifest", () => {
  it("declares Desktop manifest with defaultEnabled: false, serverManaged: true, routes, aliases, slots, and activation events", () => {
    const manifest = createAgentsDesktopManifest();
    expect(manifest.id).toBe(AGENTS_PLUGIN_ID);
    expect(manifest.serverManaged).toBe(true);
    expect(manifest.defaultEnabled).toBe(false);
    expect(manifest.platforms).toEqual(["desktop"]);
    expect(TEAMMATES_PAGE_ROUTE_ID).toBe("agents.teammates");
    expect(AGENTS_DESKTOP_ROUTE_IDS).toEqual({ teammates: "agents.teammates" });
    expect(AGENTS_DESKTOP_ROUTES).toEqual([
      {
        routeId: "agents.teammates",
        title: "Teammates",
        presentation: "screen",
        aliases: ["teammates", "agents", "import/teammate/:slug"],
      },
    ]);
    expect(manifest.routes).toEqual(AGENTS_DESKTOP_ROUTES);
    expect(manifest.uiSlots?.map((s) => ({ slot: s.slot, slotId: s.slotId }))).toEqual([
      { slot: "settings_panel", slotId: "agents-settings" },
      { slot: "sidebar_section", slotId: "agents-sidebar" },
    ]);
    expect(AGENTS_DESKTOP_UI_SLOTS).toHaveLength(2);
    expect(manifest.activationEvents).toEqual(AGENTS_DESKTOP_ACTIVATION_EVENTS);
    expect(manifest.activationEvents).toEqual([
      "onRoute:agents.teammates",
      "onSlot:settings_panel",
      "onSlot:sidebar_section",
      "onEvent:agents.*",
    ]);
  });

  it("declares Mobile manifest with defaultEnabled: false, serverManaged: true, and all five mobile routes", () => {
    const manifest = createAgentsMobileManifest();
    expect(manifest.id).toBe("agents");
    expect(manifest.serverManaged).toBe(true);
    expect(manifest.defaultEnabled).toBe(false);
    expect(manifest.platforms).toEqual(["mobile"]);
    expect(AGENTS_MOBILE_ROUTE_IDS).toEqual({
      agents: "Agents",
      agentDetail: "AgentDetail",
      agentInfo: "AgentInfo",
      agentThinking: "AgentThinking",
      importTeammate: "ImportTeammate",
    });
    expect(manifest.routes?.map((r) => r.routeId)).toEqual(["Agents", "AgentDetail", "AgentInfo", "AgentThinking", "ImportTeammate"]);
    expect(manifest.activationEvents).toContain("onRoute:Agents");
    expect(manifest.activationEvents).toContain("onRoute:ImportTeammate");
    expect(manifest.activationEvents).toContain("onEvent:agents.*");
  });
});

describe("@opensecond/ext-agents/api", () => {
  it("encodes agent, approver, and thread delegation paths safely", () => {
    expect(agentPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201");
    expect(agentDmPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/dm");
    expect(agentChannelsPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/channels");
    expect(agentToolsPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/tools");
    expect(agentAccountsPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/accounts");
    expect(agentPoliciesPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/policies");
    expect(agentExemptionsPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/exemptions");
    expect(agentSupervisionPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/supervision");
    expect(agentSupervisionActionPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/supervision/action");
    expect(agentBrainPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/brain");
    expect(agentInfoPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/info");
    expect(agentGroupsPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/groups");
    expect(agentInboundPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/inbound");
    expect(agentNotesPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/notes");
    expect(agentSlackActionsPath("ops/lead 1")).toBe("/api/agents/ops%2Flead%201/slack-actions");
    expect(approverPath("lead/1")).toBe("/api/approvers/lead%2F1");
    expect(threadDelegationsPath(42)).toBe("/api/threads/42/delegations");
    expect(threadCancelDelegationPath("thread 7")).toBe("/api/threads/thread%207/delegation/cancel");
    expect(() => threadDelegationsPath(0)).toThrow(RangeError);
    expect(() => threadCancelDelegationPath("   ")).toThrow(RangeError);
  });

  it("wires all agent, hatch, dm, config, supervision, brain, info, inbound, delegation, approver, and provider endpoints", async () => {
    const controller = new AbortController();
    const mainAgent = makeAgent("main", "Assistant");
    const { http, calls } = createMockHttp((call) => {
      if (call.method === "GET" && call.path === AGENTS_PATH) return { agents: [mainAgent] };
      if (call.method === "GET" && call.path === APPROVERS_PATH) return { approvers: [] };
      if (call.method === "DELETE" && call.path.startsWith(APPROVERS_PATH)) return { approvers: [] };
      return { ok: true };
    });

    const api = createAgentsClient(http);
    const list = await api.list({ space: 2, includeGuests: false, includeDisabled: true }, controller.signal);
    expect(list).toEqual([mainAgent]);

    await api.create({ id: "scout", name: "Scout", principal: "assistant", homeSpace: 1 });
    await api.hatch({ prompt: "Track competitor pricing", spaceId: 2 });
    await api.importTeammate("product-friend");
    await api.get("scout", controller.signal);
    await api.update("scout", { name: "Scout Prime" });
    await api.delete("scout");
    await api.getDm("scout", controller.signal);
    await api.openDm("scout", { message: "Hello" });
    await api.replaceChannels("scout", { channels: [] });
    await api.replaceTools("scout", { tools: [] });
    await api.replaceAccounts("scout", { accounts: [] });
    await api.replacePolicies("scout", { policies: [] });
    await api.getExemptions("scout", controller.signal);
    await api.replaceExemptions("scout", { exemptions: [] });
    await api.updateSupervision("scout", { visibility: "summary" } as never);
    await api.supervisionAction("scout", { action: "pause" } as never);
    await api.getBrain("scout", controller.signal);
    await api.setBrain("scout", { primary: null });
    await api.getInfo("scout", controller.signal);
    await api.updateInfo("scout", { active: true });
    await api.addToGroup("scout", { roomId: 9 } as never);
    await api.postInbound("scout", { text: "ping" } as never, { headers: { Authorization: "Bearer tok" } });
    await api.postNote("scout", { text: "bridge up" });
    await api.postSlackAction("scout", { type: "block_actions" });
    await api.listDelegations(15, controller.signal);
    await api.cancelDelegation(15);
    await api.listApprovers(controller.signal);
    await api.createApprover({ id: "lead-1", name: "Lead" });
    await api.updateApprover("lead-1", { name: "Lead Updated" });
    await api.deleteApprover("lead-1");
    await api.getTrustedRequesters(controller.signal);
    await api.replaceTrustedRequesters({ requesters: [] });
    await api.getClaudeCliStatus({ binaryPath: " /usr/local/bin/claude ", configDir: "" }, controller.signal);
    await api.getAgentProvider(controller.signal);
    await api.saveAgentProvider({ driver: "anthropic" } as never);
    await api.forgetAgentProvider();
    await api.testAgentProvider({ driver: "anthropic" } as never, 12_000);
    await api.getAgentPermissions(controller.signal);
    await api.setAgentPermissions({ mode: "strict" });

    expect(calls[0]).toEqual({
      method: "GET",
      path: AGENTS_PATH,
      options: { query: { space: 2, includeGuests: false, includeDisabled: true }, signal: controller.signal },
    });
    expect(calls.find((c) => c.path === AGENTS_HATCH_PATH)).toEqual({
      method: "POST",
      path: AGENTS_HATCH_PATH,
      body: { prompt: "Track competitor pricing", spaceId: 2 },
      options: { timeoutMs: AGENTS_MUTATION_TIMEOUT_MS },
    });
    expect(calls.find((c) => c.path === TEAMMATES_IMPORT_PATH)).toEqual({
      method: "POST",
      path: TEAMMATES_IMPORT_PATH,
      body: { slug: "product-friend" },
      options: { timeoutMs: AGENTS_MUTATION_TIMEOUT_MS },
    });
    expect(calls.find((c) => c.path === "/api/agents/scout/inbound")).toEqual({
      method: "POST",
      path: "/api/agents/scout/inbound",
      body: { text: "ping" },
      options: { headers: { Authorization: "Bearer tok" } },
    });
    expect(calls.find((c) => c.path === "/api/threads/15/delegation/cancel")?.body).toEqual({ mode: "cascade" });
    expect(calls.find((c) => c.path === TRUSTED_REQUESTERS_PATH && c.method === "PUT")).toBeDefined();
    expect(calls.find((c) => c.path === AGENT_PROVIDER_CLAUDE_PATH)?.options).toEqual({
      query: { binaryPath: "/usr/local/bin/claude" },
      signal: controller.signal,
      timeoutMs: 15_000,
    });
    expect(calls.find((c) => c.path === AGENT_PROVIDER_PATH && c.method === "DELETE")).toBeDefined();
    expect(calls.find((c) => c.path === AGENT_PROVIDER_TEST_PATH)?.options).toEqual({ timeoutMs: 12_000 });
    expect(calls.find((c) => c.path === AGENT_PERMISSIONS_PATH && c.method === "PUT")).toBeDefined();
  });

  it("handles missing brain route gracefully in getBrainOrNull and adapts legacy three-argument HTTP clients", async () => {
    const legacyCalls: unknown[] = [];
    const legacy: LegacyAgentsClientHttp = {
      get: <T>(path: string, query?: Record<string, unknown>, options?: unknown) => {
        legacyCalls.push({ method: "GET", path, query, options });
        if (path.endsWith("/brain")) {
          return Promise.reject(Object.assign(new Error("Not Found"), { status: 404 }));
        }
        return Promise.resolve({ agents: [] } as T);
      },
      post: <T>(path: string, body?: unknown, options?: unknown) => {
        legacyCalls.push({ method: "POST", path, body, options });
        return Promise.resolve({} as T);
      },
      put: <T>(path: string, body?: unknown, options?: unknown) => {
        legacyCalls.push({ method: "PUT", path, body, options });
        return Promise.resolve({} as T);
      },
      patch: <T>(path: string, body?: unknown, options?: unknown) => {
        legacyCalls.push({ method: "PATCH", path, body, options });
        return Promise.resolve({} as T);
      },
      delete: <T>(path: string, options?: unknown) => {
        legacyCalls.push({ method: "DELETE", path, options });
        return Promise.resolve({} as T);
      },
    };

    const api = createAgentsClient(adaptClientHttpToAgentsHttp(legacy));
    await api.list({ space: 3 });
    expect(await api.getBrainOrNull("main")).toBeNull();
    expect(isMissingAgentRoute({ status: 404 })).toBe(true);
    expect(isMissingAgentRoute({ status: 500 })).toBe(false);
    expect(legacyCalls[0]).toEqual({ method: "GET", path: AGENTS_PATH, query: { space: 3 }, options: undefined });
  });
});

describe("@opensecond/ext-agents/store", () => {
  it("deduplicates refreshes, sorts main first, supports optimistic rollback, and resets cleanly", async () => {
    const agents = [makeAgent("zoe", "Zoe"), makeAgent("main", "Assistant"), makeAgent("alpha", "Alpha")];
    const info = makeAgentInfo("alpha", "Alpha");
    let resolveList!: (val: { agents: Agent[] }) => void;
    const { http } = createMockHttp((call) => {
      if (call.path === AGENTS_PATH) {
        return new Promise<{ agents: Agent[] }>((resolve) => {
          resolveList = resolve;
        });
      }
      if (call.path === "/api/agents/alpha/info") return info;
      return {};
    });

    const store = createAgentsStore(
      () => http,
      () => "2026-01-01T00:00:00.000Z",
    );
    const notifications = vi.fn();
    const unsub = store.subscribe(notifications);

    expect(store.shouldFetch(http)).toBe(true);
    const p1 = store.refresh();
    const p2 = store.refresh();
    expect(p1).toBe(p2);
    expect(store.getSnapshot().loading).toBe(true);

    resolveList({ agents });
    await p1;

    expect(store.listAgents().map((a) => a.id)).toEqual(["main", "alpha", "zoe"]);
    expect(store.getAgent("alpha")?.name).toBe("Alpha");
    expect(store.shouldFetch(http)).toBe(false);

    const fetchedInfo = await store.refreshInfo("alpha");
    expect(fetchedInfo).toEqual(info);
    expect(store.getAgentInfo("alpha")).toEqual(info);

    const revert = store.applyOptimisticUpdate((curr) => [...curr, makeAgent("beta", "Beta")]);
    expect(store.listAgents().map((a) => a.id)).toEqual(["main", "alpha", "beta", "zoe"]);
    revert();
    expect(store.listAgents().map((a) => a.id)).toEqual(["main", "alpha", "zoe"]);

    store.deleteAgent("zoe");
    expect(store.listAgents().map((a) => a.id)).toEqual(["main", "alpha"]);

    store.reset();
    expect(store.listAgents()).toEqual([]);
    expect(store.getAgentInfo("alpha")).toBeNull();
    expect(notifications).toHaveBeenCalled();
    unsub();
  });

  it("mirrors client-sync agents store ordering and partial-update merge semantics over entity cache", () => {
    const cache = createMemoryAgentsEntityCache(() => "2026-01-01T00:00:00.000Z");
    const mirror = createAgentsMirrorStore(cache, { now: () => "2026-01-01T00:00:00.000Z" });

    mirror.upsertAgents("srv-1", [makeAgentInfo("scout", "Scout"), makeAgent("main", "Assistant")], "etag-1");
    expect(mirror.listAgents("srv-1").map((a) => a.id)).toEqual(["main", "scout"]);

    const initialScout = mirror.getAgent("srv-1", "scout");
    expect(initialScout?.role).toBe("Research specialist");
    expect(initialScout?.spaces).toEqual([1, 2]);
    expect(initialScout?.monthlyLimitCents).toBe(2500);

    // Partial AgentRow update must preserve richer fields from AgentInfoResponse.
    const rowUpdate = {
      id: "scout",
      name: "Scout Renamed",
      enabled: true,
      homeSpace: 1,
      principal: "assistant",
      budgetSpentCents: 600,
    } as unknown as AgentRow;
    mirror.upsertAgents("srv-1", [rowUpdate]);

    const mergedScout = mirror.getAgent("srv-1", "scout");
    expect(mergedScout?.name).toBe("Scout Renamed");
    expect(mergedScout?.role).toBe("Research specialist");
    expect(mergedScout?.instructions).toBe("Find primary sources.");
    expect(mergedScout?.spaces).toEqual([1, 2]);
    expect(mergedScout?.budgetSpentCents).toBe(600);
    expect(mergedScout?.etag).toBe("etag-1");

    mirror.deleteAgent("srv-1", "scout");
    expect(mirror.getAgent("srv-1", "scout")).toBeNull();
    expect(mirror.listAgents("srv-1").map((a) => a.id)).toEqual(["main"]);
  });
});

describe("@opensecond/ext-agents/plugin", () => {
  it("registers manifest routes, UI slots, all five contribution points, and refreshes store on agents events", async () => {
    const manifest = createAgentsDesktopManifest({ defaultEnabled: true });
    const store = createAgentsStore();
    const { http, calls } = createMockHttp((call) => {
      if (call.path === AGENTS_PATH) return { agents: [makeAgent("main", "Assistant")] };
      return {};
    });

    const routeLoader = vi.fn(() => Promise.resolve({ default: "TeammatesScreen" }));
    const settingsSlotLoader = vi.fn(() => Promise.resolve({ default: "AgentsSettingsPanel" }));
    const sidebarSlotLoader = vi.fn(() => Promise.resolve({ default: "AgentsSidebarSection" }));

    const plugin = createAgentsExtension(manifest, {
      store,
      routeLoaders: { [TEAMMATES_PAGE_ROUTE_ID]: routeLoader },
      slots: [
        { slotId: "agents-settings", loader: settingsSlotLoader },
        { slotId: "agents-sidebar", loader: sidebarSlotLoader },
      ],
      composerMentionProviders: [
        {
          id: "agents-mentions",
          trigger: "@",
          priority: 10,
          matches: () => true,
          getItems: () => [{ id: "main", label: "Assistant", handle: "main" }],
        },
      ],
      roomHeaderExtensions: [
        {
          id: "agents-header-roster",
          priority: 20,
          matches: () => true,
          render: () => "RosterHeader",
        },
      ],
      roomInspectorPanels: [
        {
          id: "agents-inspector",
          title: "Teammates",
          priority: 30,
          matches: () => true,
          render: () => "InspectorPanel",
        },
      ],
      avatarDecorators: [
        {
          id: "agents-avatar-ring",
          priority: 40,
          matches: () => true,
          getBadge: () => ({ active: true, tone: "accent" }),
        },
      ],
      messageDecorators: [
        {
          id: "agents-message-footer",
          priority: 50,
          matches: () => true,
          renderFooter: () => "DelegationFooter",
        },
      ],
    });

    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerService(HOST_HTTP_TOKEN, http);
    kernel.registerPlugin(plugin);

    expect(kernel.resolveRoute(TEAMMATES_PAGE_ROUTE_ID)?.pluginId).toBe(AGENTS_PLUGIN_ID);
    expect(kernel.resolveSlots("settings_panel").map((s) => s.declaration.slotId)).toEqual(["agents-settings"]);
    expect(kernel.resolveSlots("sidebar_section").map((s) => s.declaration.slotId)).toEqual(["agents-sidebar"]);

    expect(kernel.resolveContributions(CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS).map((c) => c.id)).toEqual(["agents-mentions"]);
    expect(kernel.resolveContributions(CONTRIBUTION_POINT_ROOM_HEADER_EXTENSIONS).map((c) => c.id)).toEqual(["agents-header-roster"]);
    expect(kernel.resolveContributions(CONTRIBUTION_POINT_ROOM_INSPECTOR_PANELS).map((c) => c.id)).toEqual(["agents-inspector"]);
    expect(kernel.resolveContributions(CONTRIBUTION_POINT_AVATAR_DECORATORS).map((c) => c.id)).toEqual(["agents-avatar-ring"]);
    expect(kernel.resolveContributions(CONTRIBUTION_POINT_MESSAGE_DECORATORS).map((c) => c.id)).toEqual(["agents-message-footer"]);

    kernel.emitEvent({ pluginId: AGENTS_PLUGIN_ID, topic: "agents_changed" });
    await vi.waitFor(() => {
      expect(store.listAgents().map((a) => a.id)).toEqual(["main"]);
    });
    expect(calls.some((c) => c.path === AGENTS_PATH)).toBe(true);

    await kernel.dispatchLifecycle({ type: "sign_out", previousServerId: "srv-1" });
    expect(store.listAgents()).toEqual([]);

    kernel.disablePlugin(AGENTS_PLUGIN_ID);
    expect(kernel.resolveRoute(TEAMMATES_PAGE_ROUTE_ID)).toBeUndefined();
    expect(kernel.resolveContributions(CONTRIBUTION_POINT_COMPOSER_MENTION_PROVIDERS)).toEqual([]);
  });

  it("stays disabled on fresh Minimal Core installs until explicitly enabled by server sync", () => {
    const manifest = createAgentsDesktopManifest();
    const plugin = createAgentsExtension(manifest, {
      routeLoaders: { [TEAMMATES_PAGE_ROUTE_ID]: () => Promise.resolve({ default: "TeammatesScreen" }) },
    });
    const kernel = createClientKernel({ platform: "desktop" });
    kernel.registerPlugin(plugin);

    expect(kernel.isPluginEnabled(AGENTS_PLUGIN_ID)).toBe(false);
    expect(kernel.resolveRoute(TEAMMATES_PAGE_ROUTE_ID)).toBeUndefined();

    kernel.syncServerPlugins([{ id: AGENTS_PLUGIN_ID, enabled: true }]);
    expect(kernel.isPluginEnabled(AGENTS_PLUGIN_ID)).toBe(true);
    expect(kernel.resolveRoute(TEAMMATES_PAGE_ROUTE_ID)?.pluginId).toBe(AGENTS_PLUGIN_ID);
  });

  it("exposes lean core bot icon resolvers alongside full icon catalog", () => {
    expect(SIGNATURE_HAIRSTYLES.lead.code).toBe("A1");
    expect(resolveCoreBotPreset("stale-pr-ci-unblocker")).toEqual({ role: "coder", style: "A2" });
    expect(resolveCoreBotRole({ id: "main", name: "Assistant" })).toBe("lead");
    const resolved = resolveCoreBotIcon({ id: "security-guard", name: "Guard" });
    expect(resolved.role).toBe("guard");
    expect(resolved.style).toBe("D4");
  });
});
