import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Calendar client extension. */
export const CALENDAR_PLUGIN_ID = "calendar";

/** Legacy route identifier for the Calendar view. */
export const CALENDAR_ROUTE_ID = "calendar";

/** Canonical route identifiers for Desktop surfaces owned by the Calendar extension. */
export const CALENDAR_DESKTOP_ROUTE_IDS = {
  page: "calendar.page",
} as const;

/** Union of canonical Desktop route identifiers owned by the Calendar extension. */
export type CalendarDesktopRouteId = (typeof CALENDAR_DESKTOP_ROUTE_IDS)[keyof typeof CALENDAR_DESKTOP_ROUTE_IDS];

/** Canonical route identifier for the Desktop Calendar page (`"calendar.page"`). */
export const CALENDAR_PAGE_ROUTE_ID = CALENDAR_DESKTOP_ROUTE_IDS.page;

/** Manifest route and deep-link alias declarations for all Calendar Desktop screens. */
export const CALENDAR_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: CALENDAR_DESKTOP_ROUTE_IDS.page, title: "Calendar", presentation: "screen", aliases: ["calendar"] },
];

/** Default lazy activation events for the Calendar Desktop extension. */
export const CALENDAR_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  ...CALENDAR_DESKTOP_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_CALENDAR_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "routes"];

const BASE_CALENDAR_MANIFEST: ClientPluginManifest = {
  id: CALENDAR_PLUGIN_ID,
  name: "Calendar",
  version: "0.1.0",
  description: "Day, week, and month calendar views, quick-add parsing, reminders, and focus blocks.",
  capabilities: DEFAULT_CALENDAR_CAPABILITIES,
  activationEvents: ["onRoute:calendar"],
  serverManaged: true,
  defaultEnabled: true,
};

/** Creates and validates a Calendar extension manifest, merging optional host-specific overrides cleanly. */
export function createCalendarManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...BASE_CALENDAR_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_CALENDAR_MANIFEST.id,
    name: overrides?.name ?? BASE_CALENDAR_MANIFEST.name,
    version: overrides?.version ?? BASE_CALENDAR_MANIFEST.version,
    description: overrides?.description ?? BASE_CALENDAR_MANIFEST.description,
    capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_CALENDAR_MANIFEST.capabilities],
    activationEvents: overrides?.activationEvents
      ? [...new Set(overrides.activationEvents)]
      : BASE_CALENDAR_MANIFEST.activationEvents
        ? [...BASE_CALENDAR_MANIFEST.activationEvents]
        : undefined,
    serverManaged: overrides?.serverManaged ?? BASE_CALENDAR_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_CALENDAR_MANIFEST.defaultEnabled,
  };
  validateClientManifest(manifest);
  return manifest;
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-calendar` with route and deep-link alias declarations. */
export function createCalendarDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createCalendarManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    routes: CALENDAR_DESKTOP_ROUTES,
    activationEvents: CALENDAR_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
