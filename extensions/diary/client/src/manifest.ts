import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Diary client extension. */
export const DIARY_PLUGIN_ID = "diary";

/** Canonical route identifier for the Mobile Diary screen. */
export const DIARY_ROUTE_ID = "Diary";

/** Canonical route identifier for the Mobile Quick Note capture screen. */
export const QUICK_NOTE_ROUTE_ID = "QuickNote";

/** Canonical route identifiers for Desktop surfaces owned by the Diary extension. */
export const DIARY_DESKTOP_ROUTE_IDS = {
  page: "diary.page",
  quickNote: "diary.quick_note",
} as const;

/** Union of canonical Desktop route identifiers owned by the Diary extension. */
export type DiaryDesktopRouteId = (typeof DIARY_DESKTOP_ROUTE_IDS)[keyof typeof DIARY_DESKTOP_ROUTE_IDS];

/** Canonical route identifier for the Desktop Diary page (`"diary.page"`). */
export const DIARY_PAGE_ROUTE_ID = DIARY_DESKTOP_ROUTE_IDS.page;

/** Canonical route identifier for the Desktop Quick Note page (`"diary.quick_note"`). */
export const DIARY_QUICK_NOTE_ROUTE_ID = DIARY_DESKTOP_ROUTE_IDS.quickNote;

/** Manifest route and deep-link alias declarations for all Diary Desktop screens. */
export const DIARY_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: DIARY_DESKTOP_ROUTE_IDS.page, title: "Diary", presentation: "screen", aliases: ["diary"] },
  { routeId: DIARY_DESKTOP_ROUTE_IDS.quickNote, title: "Quick Note", presentation: "screen", aliases: ["note"] },
];

/** Default lazy activation events for the Diary Desktop extension. */
export const DIARY_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  "onEvent:diary.*",
  ...DIARY_DESKTOP_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_DIARY_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events", "routes", "storage"];

const BASE_DIARY_MANIFEST: ClientPluginManifest = {
  id: DIARY_PLUGIN_ID,
  name: "Diary",
  version: "0.1.0",
  description: "Personal notes, quick capture, and daily diary entries.",
  capabilities: DEFAULT_DIARY_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
};

/** Creates and validates a Diary extension manifest, merging optional host-specific overrides cleanly. */
export function createDiaryManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...BASE_DIARY_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_DIARY_MANIFEST.id,
    name: overrides?.name ?? BASE_DIARY_MANIFEST.name,
    version: overrides?.version ?? BASE_DIARY_MANIFEST.version,
    description: overrides?.description ?? BASE_DIARY_MANIFEST.description,
    capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_DIARY_MANIFEST.capabilities],
    ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
    serverManaged: overrides?.serverManaged ?? BASE_DIARY_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_DIARY_MANIFEST.defaultEnabled,
  };
  validateClientManifest(manifest);
  return manifest;
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-diary` with route and deep-link alias declarations. */
export function createDiaryDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createDiaryManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    routes: DIARY_DESKTOP_ROUTES,
    activationEvents: DIARY_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
