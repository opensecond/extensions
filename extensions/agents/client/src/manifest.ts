import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
  type ClientUiSlotDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Agents client extension. */
export const AGENTS_PLUGIN_ID = "agents";

/** Canonical route identifier for the Desktop Teammates page (`"agents.teammates"`). */
export const TEAMMATES_PAGE_ROUTE_ID = "agents.teammates";

/** Canonical route identifiers for Desktop surfaces owned by the Agents extension. */
export const AGENTS_DESKTOP_ROUTE_IDS = {
  teammates: TEAMMATES_PAGE_ROUTE_ID,
} as const;

/** Union of canonical Desktop route identifiers owned by the Agents extension. */
export type AgentsDesktopRouteId = (typeof AGENTS_DESKTOP_ROUTE_IDS)[keyof typeof AGENTS_DESKTOP_ROUTE_IDS];

/** Manifest route and deep-link alias declarations for all Agents Desktop screens. */
export const AGENTS_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  {
    routeId: AGENTS_DESKTOP_ROUTE_IDS.teammates,
    title: "Teammates",
    presentation: "screen",
    aliases: ["teammates", "agents", "import/teammate/:slug"],
  },
];

/** Canonical Desktop UI slot declarations for the Agents extension. */
export const AGENTS_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  {
    slot: "settings_panel",
    slotId: "agents-settings",
    title: "Teammates",
    description: "Manage AI teammates, roles, budgets, policies, and approvals.",
    priority: 40,
  },
  {
    slot: "sidebar_section",
    slotId: "agents-sidebar",
    title: "Teammates",
    description: "AI teammates roster and direct message shortcuts.",
    route: TEAMMATES_PAGE_ROUTE_ID,
    priority: 40,
  },
];

/** Canonical lazy activation events for the Agents Desktop extension. */
export const AGENTS_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  `onRoute:${TEAMMATES_PAGE_ROUTE_ID}`,
  "onSlot:settings_panel",
  "onSlot:sidebar_section",
  "onEvent:agents.*",
];

/** Canonical route identifiers for Mobile screens owned by the Agents extension. */
export const AGENTS_MOBILE_ROUTE_IDS = {
  agents: "Agents",
  agentDetail: "AgentDetail",
  agentInfo: "AgentInfo",
  agentThinking: "AgentThinking",
  importTeammate: "ImportTeammate",
} as const;

/** Union of canonical Mobile route identifiers owned by the Agents extension. */
export type AgentsMobileRouteId = (typeof AGENTS_MOBILE_ROUTE_IDS)[keyof typeof AGENTS_MOBILE_ROUTE_IDS];

/** Manifest route and deep-link alias declarations for all Agents Mobile screens. */
export const AGENTS_MOBILE_ROUTES: readonly (ClientRouteDecl & { readonly aliases?: readonly string[] })[] = [
  {
    routeId: AGENTS_MOBILE_ROUTE_IDS.agents,
    title: "Teammates",
    presentation: "screen",
    aliases: ["teammates", "agents"],
  },
  {
    routeId: AGENTS_MOBILE_ROUTE_IDS.agentDetail,
    title: "Teammate",
    presentation: "screen",
  },
  {
    routeId: AGENTS_MOBILE_ROUTE_IDS.agentInfo,
    title: "Teammate Info",
    presentation: "screen",
  },
  {
    routeId: AGENTS_MOBILE_ROUTE_IDS.agentThinking,
    title: "Thinking",
    presentation: "sheet",
  },
  {
    routeId: AGENTS_MOBILE_ROUTE_IDS.importTeammate,
    title: "Import Teammate",
    presentation: "modal",
    aliases: ["import/teammate/:slug"],
  },
];

/** Canonical Mobile UI slot declarations for the Agents extension. */
export const AGENTS_MOBILE_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  {
    slot: "settings_panel",
    slotId: "agents-settings",
    title: "Teammates",
    description: "Manage AI teammates, roles, budgets, policies, and approvals.",
    priority: 40,
  },
];

/** Canonical lazy activation events for the Agents Mobile extension. */
export const AGENTS_MOBILE_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  ...AGENTS_MOBILE_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
  "onSlot:settings_panel",
  "onEvent:agents.*",
];

const DEFAULT_AGENTS_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events", "routes"];

const BASE_AGENTS_MANIFEST: ClientPluginManifest = {
  id: AGENTS_PLUGIN_ID,
  name: "Teammates",
  version: "0.1.0",
  description: "Multi-agent teammates, roster, bot icons, hatch flows, policies, supervision, and delegation.",
  capabilities: DEFAULT_AGENTS_CAPABILITIES,
  serverManaged: true,
  defaultEnabled: false,
};

/** Creates and validates an Agents extension manifest, merging optional host-specific overrides cleanly. */
export function createAgentsManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...BASE_AGENTS_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_AGENTS_MANIFEST.id,
    name: overrides?.name ?? BASE_AGENTS_MANIFEST.name,
    version: overrides?.version ?? BASE_AGENTS_MANIFEST.version,
    description: overrides?.description ?? BASE_AGENTS_MANIFEST.description,
    capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_AGENTS_MANIFEST.capabilities],
    ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
    serverManaged: overrides?.serverManaged ?? BASE_AGENTS_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_AGENTS_MANIFEST.defaultEnabled,
  };
  validateClientManifest(manifest);
  return manifest;
}

/**
 * Creates the canonical Desktop manifest for `@opensecond/ext-agents`.
 * Defaults to `serverManaged: true` and `defaultEnabled: false` (OFF on fresh Minimal Core installs).
 */
export function createAgentsDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createAgentsManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: false,
    uiSlots: AGENTS_DESKTOP_UI_SLOTS,
    routes: AGENTS_DESKTOP_ROUTES,
    activationEvents: AGENTS_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}

/**
 * Creates the canonical Mobile manifest for `@opensecond/ext-agents`.
 * Defaults to `serverManaged: true` and `defaultEnabled: false` (OFF on fresh Minimal Core installs).
 */
export function createAgentsMobileManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createAgentsManifest({
    platforms: ["mobile"],
    serverManaged: true,
    defaultEnabled: false,
    uiSlots: AGENTS_MOBILE_UI_SLOTS,
    routes: AGENTS_MOBILE_ROUTES,
    activationEvents: AGENTS_MOBILE_ACTIVATION_EVENTS,
    ...overrides,
  });
}
