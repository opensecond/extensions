import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Job Queue extension. */
export const JOBQ_PLUGIN_ID = "jobq";

/** Canonical route identifiers owned by the Job Queue extension. */
export const JOBQ_ROUTE_IDS = {
  board: "jobq.board",
} as const;

/** Union of canonical Job Queue route identifiers. */
export type JobqRouteId = (typeof JOBQ_ROUTE_IDS)[keyof typeof JOBQ_ROUTE_IDS];

/** Canonical route identifier for the Job Queue live board (`"jobq.board"`). */
export const JOBQ_BOARD_ROUTE_ID = JOBQ_ROUTE_IDS.board;

/** Manifest route and deep-link alias declarations for Desktop and Mobile. */
export const JOBQ_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: JOBQ_ROUTE_IDS.board, title: "Job Queue", presentation: "screen", aliases: ["jobq", "queue"] },
];

/** Default lazy activation events for the Job Queue extension. */
export const JOBQ_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  ...JOBQ_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_JOBQ_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "routes"];

const BASE_JOBQ_MANIFEST: ClientPluginManifest = {
  id: JOBQ_PLUGIN_ID,
  name: "Job Queue",
  version: "0.1.0",
  description: "Distributed multi-machine build and test queue with finish-first lookahead planning, fair lanes, and explainable blockers.",
  capabilities: DEFAULT_JOBQ_CAPABILITIES,
  serverManaged: true,
  defaultEnabled: false,
};

/** Creates and validates a Job Queue extension manifest, merging optional overrides cleanly. */
export function createJobqManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...BASE_JOBQ_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_JOBQ_MANIFEST.id,
    name: overrides?.name ?? BASE_JOBQ_MANIFEST.name,
    version: overrides?.version ?? BASE_JOBQ_MANIFEST.version,
    description: overrides?.description ?? BASE_JOBQ_MANIFEST.description,
    capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_JOBQ_MANIFEST.capabilities],
    ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
    serverManaged: overrides?.serverManaged ?? BASE_JOBQ_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_JOBQ_MANIFEST.defaultEnabled,
  };
  validateClientManifest(manifest);
  return manifest;
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-jobq`. */
export function createJobqDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createJobqManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: false,
    routes: JOBQ_ROUTES,
    activationEvents: JOBQ_ACTIVATION_EVENTS,
    ...overrides,
  });
}

/** Creates the canonical Mobile manifest for `@opensecond/ext-jobq`. */
export function createJobqMobileManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createJobqManifest({
    platforms: ["mobile"],
    serverManaged: true,
    defaultEnabled: false,
    routes: JOBQ_ROUTES,
    activationEvents: JOBQ_ACTIVATION_EVENTS,
    ...overrides,
  });
}
