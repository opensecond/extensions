import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
  type ClientUiSlotDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Memory client extension. */
export const MEMORY_PLUGIN_ID = "memory";

/** Canonical route identifiers for Desktop surfaces owned by the Memory extension. */
export const MEMORY_DESKTOP_ROUTE_IDS = {
  page: "memory.page",
} as const;

/** Union of canonical Desktop route identifiers owned by the Memory extension. */
export type MemoryDesktopRouteId = (typeof MEMORY_DESKTOP_ROUTE_IDS)[keyof typeof MEMORY_DESKTOP_ROUTE_IDS];

/** Canonical route identifier for the Desktop Memory page (`"memory.page"`). */
export const MEMORY_PAGE_ROUTE_ID = MEMORY_DESKTOP_ROUTE_IDS.page;

/** Manifest route and deep-link alias declarations for Memory Desktop screens. */
export const MEMORY_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: MEMORY_DESKTOP_ROUTE_IDS.page, title: "Memory", presentation: "screen", aliases: ["memory"] },
];

/** Canonical Desktop UI slot declarations for the Memory extension. */
export const MEMORY_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  { slot: "settings_panel", slotId: "memory-settings", title: "Memory & Retrieval", priority: 60 },
  { slot: "sidebar_section", slotId: "memory-sidebar", title: "Memory Cues", priority: 45 },
];

/** Canonical lazy activation events for the Memory Desktop extension. */
export const MEMORY_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  "onSlot:settings_panel",
  "onSlot:sidebar_section",
  "onEvent:memory.*",
  ...MEMORY_DESKTOP_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_MEMORY_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const BASE_MEMORY_MANIFEST: ClientPluginManifest = {
  id: MEMORY_PLUGIN_ID,
  name: "Memory",
  version: "0.1.0",
  description: "Long-term facts, pinned memory cues, recall search, grounding/revisions, concept graph, and FSRS-5 retention.",
  capabilities: DEFAULT_MEMORY_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
};

/** Creates a Memory extension manifest, merging optional host-specific overrides cleanly. */
export function createMemoryManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_MEMORY_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_MEMORY_MANIFEST.id,
    name: overrides?.name ?? BASE_MEMORY_MANIFEST.name,
    version: overrides?.version ?? BASE_MEMORY_MANIFEST.version,
    description: overrides?.description ?? BASE_MEMORY_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_MEMORY_MANIFEST.capabilities)],
    ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
    serverManaged: overrides?.serverManaged ?? BASE_MEMORY_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_MEMORY_MANIFEST.defaultEnabled,
  };
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-memory` with UI slots, route, and deep-link alias declarations. */
export function createMemoryDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest = createMemoryManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    capabilities: ["ui_slots", "lifecycle", "services", "events", "routes"],
    uiSlots: MEMORY_DESKTOP_UI_SLOTS,
    routes: MEMORY_DESKTOP_ROUTES,
    activationEvents: MEMORY_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
  validateClientManifest(manifest);
  return manifest;
}
