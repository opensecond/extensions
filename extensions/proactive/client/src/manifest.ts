import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Proactive client extension. */
export const PROACTIVE_PLUGIN_ID = "proactive";

/** Canonical Desktop route identifiers owned by `@opensecond/ext-proactive`. */
export const PROACTIVE_DESKTOP_ROUTE_IDS = {
  page: "proactive.page",
} as const;

/** Union of canonical Desktop route identifiers owned by `@opensecond/ext-proactive`. */
export type ProactiveDesktopRouteId = (typeof PROACTIVE_DESKTOP_ROUTE_IDS)[keyof typeof PROACTIVE_DESKTOP_ROUTE_IDS];

/** Canonical route identifier for the Proactive Studio page. */
export const PROACTIVE_PAGE_ROUTE_ID = PROACTIVE_DESKTOP_ROUTE_IDS.page;

/** Manifest route and deep-link alias declarations. */
export const PROACTIVE_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  {
    routeId: PROACTIVE_DESKTOP_ROUTE_IDS.page,
    title: "Proactive",
    presentation: "screen",
    aliases: ["proactive", "scheduled", "routines", "briefings"],
  },
];

/** Lazy activation events for the Proactive extension. */
export const PROACTIVE_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  ...PROACTIVE_DESKTOP_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_PROACTIVE_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "routes"];

const BASE_PROACTIVE_MANIFEST: ClientPluginManifest = {
  id: PROACTIVE_PLUGIN_ID,
  name: "Proactive Engine",
  version: "0.1.0",
  description:
    "Standalone local-first proactive engine owning wake, focus, perceive, routines, briefings, and quiet/dark policies.",
  capabilities: DEFAULT_PROACTIVE_CAPABILITIES,
  serverManaged: true,
  defaultEnabled: false,
};

/** Creates and validates a Proactive extension manifest. */
export function createProactiveManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...BASE_PROACTIVE_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_PROACTIVE_MANIFEST.id,
    name: overrides?.name ?? BASE_PROACTIVE_MANIFEST.name,
    version: overrides?.version ?? BASE_PROACTIVE_MANIFEST.version,
    description: overrides?.description ?? BASE_PROACTIVE_MANIFEST.description,
    capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_PROACTIVE_MANIFEST.capabilities],
    ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
    serverManaged: overrides?.serverManaged ?? BASE_PROACTIVE_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_PROACTIVE_MANIFEST.defaultEnabled,
  };
  validateClientManifest(manifest);
  return manifest;
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-proactive`. */
export function createProactiveDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createProactiveManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: false,
    routes: PROACTIVE_DESKTOP_ROUTES,
    activationEvents: PROACTIVE_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}

/** Creates the canonical Mobile manifest for `@opensecond/ext-proactive`. */
export function createProactiveMobileManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createProactiveManifest({
    platforms: ["mobile"],
    serverManaged: true,
    defaultEnabled: false,
    routes: PROACTIVE_DESKTOP_ROUTES,
    activationEvents: PROACTIVE_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
