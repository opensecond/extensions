import { validateClientManifest, type ClientCapability, type ClientPluginManifest } from "@opensecond/client-kernel";

/** Canonical identifier for the Calendar client extension. */
export const CALENDAR_PLUGIN_ID = "calendar";

/** Canonical route identifier for the Calendar view. */
export const CALENDAR_ROUTE_ID = "calendar";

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
