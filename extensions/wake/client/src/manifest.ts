import type { ClientActivationEvent, ClientCapability, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";

/** Canonical identifier for the Wake client extension. */
export const WAKE_PLUGIN_ID = "wake";

/** Canonical Desktop UI slot declarations for the Wake extension. */
export const WAKE_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  { slot: "settings_panel", slotId: "wake-settings", title: "Wake", priority: 45 },
];

/** Canonical lazy activation events for the Wake Desktop extension. */
export const WAKE_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const DEFAULT_WAKE_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_WAKE_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_WAKE_MANIFEST: ClientPluginManifest = {
  id: WAKE_PLUGIN_ID,
  name: "Wake",
  version: "0.1.0",
  description: "Value-of-Computation gate for event wakes with online forgetting, receipts, and cost-constant fitting.",
  capabilities: DEFAULT_WAKE_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_WAKE_ACTIVATION_EVENTS,
};

/** Creates a Wake extension manifest, merging optional host-specific overrides cleanly. */
export function createWakeManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_WAKE_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_WAKE_MANIFEST.id,
    name: overrides?.name ?? BASE_WAKE_MANIFEST.name,
    version: overrides?.version ?? BASE_WAKE_MANIFEST.version,
    description: overrides?.description ?? BASE_WAKE_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_WAKE_MANIFEST.capabilities)],
    serverManaged: overrides?.serverManaged ?? BASE_WAKE_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_WAKE_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_WAKE_ACTIVATION_EVENTS)],
  };
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-wake`. */
export function createWakeDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createWakeManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    uiSlots: WAKE_DESKTOP_UI_SLOTS,
    activationEvents: WAKE_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
