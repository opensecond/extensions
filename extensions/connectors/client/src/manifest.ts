import type { ClientActivationEvent, ClientCapability, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";

/** Canonical identifier for the Jisr client extension. */
export const JISR_PLUGIN_ID = "jisr";

/** Canonical Desktop UI slot declarations for the Jisr extension. */
export const JISR_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  { slot: "settings_panel", slotId: "jisr-settings", title: "Jisr Bridges", priority: 40 },
];

/** Canonical lazy activation events for the Jisr Desktop extension. */
export const JISR_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const DEFAULT_JISR_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_JISR_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_JISR_MANIFEST: ClientPluginManifest = {
  id: JISR_PLUGIN_ID,
  name: "Jisr Bridges",
  version: "0.1.0",
  description: "Strictly inbound-only external connector bridge, connector health status, and webhook telemetry.",
  capabilities: DEFAULT_JISR_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_JISR_ACTIVATION_EVENTS,
};

/** Creates a Jisr extension manifest, merging optional host-specific overrides cleanly. */
export function createJisrManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_JISR_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_JISR_MANIFEST.id,
    name: overrides?.name ?? BASE_JISR_MANIFEST.name,
    version: overrides?.version ?? BASE_JISR_MANIFEST.version,
    description: overrides?.description ?? BASE_JISR_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_JISR_MANIFEST.capabilities)],
    serverManaged: overrides?.serverManaged ?? BASE_JISR_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_JISR_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_JISR_ACTIVATION_EVENTS)],
  };
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-connectors` (Jisr). */
export function createJisrDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createJisrManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    uiSlots: JISR_DESKTOP_UI_SLOTS,
    activationEvents: JISR_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
