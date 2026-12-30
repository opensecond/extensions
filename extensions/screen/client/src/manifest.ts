import type { ClientActivationEvent, ClientCapability, ClientPluginManifest } from "@opensecond/client-kernel";

/** Canonical identifier for the Live Screen client extension. */
export const SCREEN_PLUGIN_ID = "screen";

const DEFAULT_SCREEN_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services"];

const DEFAULT_SCREEN_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_SCREEN_MANIFEST: ClientPluginManifest = {
  id: SCREEN_PLUGIN_ID,
  name: "Live Screen",
  version: "0.1.0",
  description: "Live-screen sessions, single-use viewer tokens, Selkies WebRTC signaling, and owner takeover.",
  capabilities: DEFAULT_SCREEN_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_SCREEN_ACTIVATION_EVENTS,
};

/** Creates a Live Screen extension manifest, merging optional host-specific overrides cleanly. */
export function createScreenManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_SCREEN_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_SCREEN_MANIFEST.id,
    name: overrides?.name ?? BASE_SCREEN_MANIFEST.name,
    version: overrides?.version ?? BASE_SCREEN_MANIFEST.version,
    description: overrides?.description ?? BASE_SCREEN_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_SCREEN_MANIFEST.capabilities)],
    serverManaged: overrides?.serverManaged ?? BASE_SCREEN_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_SCREEN_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_SCREEN_ACTIVATION_EVENTS)],
  };
}
