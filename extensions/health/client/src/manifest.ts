import type { ClientActivationEvent, ClientCapability, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";

/** Canonical identifier for the Health client extension. */
export const HEALTH_PLUGIN_ID = "health";

/** Canonical Desktop UI slot declarations for the Health extension. */
export const HEALTH_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  { slot: "settings_panel", slotId: "health-settings", title: "Personal Health & Screen Time", priority: 55 },
  { slot: "sidebar_section", slotId: "health-sidebar", title: "Health", priority: 40 },
];

/** Canonical lazy activation events for the Health Desktop extension. */
export const HEALTH_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  "onSlot:settings_panel",
  "onSlot:sidebar_section",
  "onEvent:health.*",
];

const DEFAULT_HEALTH_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_HEALTH_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel", "onSlot:sidebar_section"];

const BASE_HEALTH_MANIFEST: ClientPluginManifest = {
  id: HEALTH_PLUGIN_ID,
  name: "Health",
  version: "0.1.0",
  description: "Personal Health summaries, daily activity metrics, and walk task tracking.",
  capabilities: DEFAULT_HEALTH_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_HEALTH_ACTIVATION_EVENTS,
};

/** Creates a Health extension manifest, merging optional host-specific overrides cleanly. */
export function createHealthManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_HEALTH_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_HEALTH_MANIFEST.id,
    name: overrides?.name ?? BASE_HEALTH_MANIFEST.name,
    version: overrides?.version ?? BASE_HEALTH_MANIFEST.version,
    description: overrides?.description ?? BASE_HEALTH_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_HEALTH_MANIFEST.capabilities)],
    serverManaged: overrides?.serverManaged ?? BASE_HEALTH_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_HEALTH_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_HEALTH_ACTIVATION_EVENTS)],
  };
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-health`. */
export function createHealthDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createHealthManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    uiSlots: HEALTH_DESKTOP_UI_SLOTS,
    activationEvents: HEALTH_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
