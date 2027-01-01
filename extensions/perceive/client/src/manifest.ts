import type { ClientActivationEvent, ClientCapability, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";

/** Canonical identifier for the Perceive client extension. */
export const PERCEIVE_PLUGIN_ID = "perceive";

/** Canonical Desktop UI slot declarations for the Perceive extension. */
export const PERCEIVE_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  { slot: "settings_panel", slotId: "perceive-settings", title: "Perceive", priority: 50 },
];

/** Canonical lazy activation events for the Perceive Desktop extension. */
export const PERCEIVE_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const DEFAULT_PERCEIVE_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_PERCEIVE_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_PERCEIVE_MANIFEST: ClientPluginManifest = {
  id: PERCEIVE_PLUGIN_ID,
  name: "Perceive",
  version: "0.1.0",
  description: "Calibrated dual-track conversational perception, grounding status, backend probing, and calibration controls.",
  capabilities: DEFAULT_PERCEIVE_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_PERCEIVE_ACTIVATION_EVENTS,
};

/** Creates a Perceive extension manifest, merging optional host-specific overrides cleanly. */
export function createPerceiveManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_PERCEIVE_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_PERCEIVE_MANIFEST.id,
    name: overrides?.name ?? BASE_PERCEIVE_MANIFEST.name,
    version: overrides?.version ?? BASE_PERCEIVE_MANIFEST.version,
    description: overrides?.description ?? BASE_PERCEIVE_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_PERCEIVE_MANIFEST.capabilities)],
    serverManaged: overrides?.serverManaged ?? BASE_PERCEIVE_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_PERCEIVE_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_PERCEIVE_ACTIVATION_EVENTS)],
  };
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-perceive`. */
export function createPerceiveDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createPerceiveManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    uiSlots: PERCEIVE_DESKTOP_UI_SLOTS,
    activationEvents: PERCEIVE_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
