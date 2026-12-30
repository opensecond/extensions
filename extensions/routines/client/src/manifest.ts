import type { ClientActivationEvent, ClientCapability, ClientPluginManifest } from "@opensecond/client-kernel";

/** Canonical identifier for the Routines client extension. */
export const ROUTINES_PLUGIN_ID = "routines";

const DEFAULT_ROUTINES_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_ROUTINES_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_ROUTINES_MANIFEST: ClientPluginManifest = {
  id: ROUTINES_PLUGIN_ID,
  name: "Routines & Quiet Hours",
  version: "0.1.0",
  description: "Daily and weekly routines, quiet-hours policy, active watches, check-ins, and scheduled run controls.",
  capabilities: DEFAULT_ROUTINES_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_ROUTINES_ACTIVATION_EVENTS,
};

/** Creates a Routines extension manifest, merging optional host-specific overrides cleanly. */
export function createRoutinesManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_ROUTINES_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_ROUTINES_MANIFEST.id,
    name: overrides?.name ?? BASE_ROUTINES_MANIFEST.name,
    version: overrides?.version ?? BASE_ROUTINES_MANIFEST.version,
    description: overrides?.description ?? BASE_ROUTINES_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? DEFAULT_ROUTINES_CAPABILITIES)],
    serverManaged: overrides?.serverManaged ?? BASE_ROUTINES_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_ROUTINES_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_ROUTINES_ACTIVATION_EVENTS)],
  };
}
