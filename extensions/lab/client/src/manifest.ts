import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Lab client extension. */
export const LAB_PLUGIN_ID = "lab";

/** Canonical route identifiers for Desktop surfaces owned by the Lab extension. */
export const LAB_DESKTOP_ROUTE_IDS = {
  page: "lab.page",
} as const;

/** Union of canonical Desktop route identifiers owned by the Lab extension. */
export type LabDesktopRouteId = (typeof LAB_DESKTOP_ROUTE_IDS)[keyof typeof LAB_DESKTOP_ROUTE_IDS];

/** Canonical route identifier for the Desktop Lab page (`"lab.page"`). */
export const LAB_PAGE_ROUTE_ID = LAB_DESKTOP_ROUTE_IDS.page;

/** Manifest route and deep-link alias declarations for all Lab Desktop screens. */
export const LAB_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: LAB_DESKTOP_ROUTE_IDS.page, title: "Lab", presentation: "screen", aliases: ["lab"] },
];

/** Default lazy activation events for the Lab Desktop extension. */
export const LAB_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  ...LAB_DESKTOP_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_LAB_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "routes"];

const BASE_LAB_MANIFEST: ClientPluginManifest = {
  id: LAB_PLUGIN_ID,
  name: "Lab",
  version: "0.1.0",
  description: "Developer Mode gate receipts, scoreboard metrics, breakage labeling queue, and offline threshold replay.",
  capabilities: DEFAULT_LAB_CAPABILITIES,
  serverManaged: true,
  defaultEnabled: true,
};

/** Creates and validates a Lab extension manifest, merging optional host-specific overrides cleanly. */
export function createLabManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...BASE_LAB_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_LAB_MANIFEST.id,
    name: overrides?.name ?? BASE_LAB_MANIFEST.name,
    version: overrides?.version ?? BASE_LAB_MANIFEST.version,
    description: overrides?.description ?? BASE_LAB_MANIFEST.description,
    capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_LAB_MANIFEST.capabilities],
    ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
    serverManaged: overrides?.serverManaged ?? BASE_LAB_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_LAB_MANIFEST.defaultEnabled,
  };
  validateClientManifest(manifest);
  return manifest;
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-lab` with route and deep-link alias declarations. */
export function createLabDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createLabManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    routes: LAB_DESKTOP_ROUTES,
    activationEvents: LAB_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
