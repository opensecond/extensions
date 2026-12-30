import type { ClientActivationEvent, ClientCapability, ClientPluginManifest } from "@opensecond/client-kernel";

/** Canonical identifier for the Compact client extension. */
export const COMPACT_PLUGIN_ID = "compact";

const DEFAULT_COMPACT_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_COMPACT_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_COMPACT_MANIFEST: ClientPluginManifest = {
  id: COMPACT_PLUGIN_ID,
  name: "Compact",
  version: "0.1.0",
  description: "Turn-start compaction gate with observation masking, checkpoint resets, shadow-gate readiness, and receipts.",
  capabilities: DEFAULT_COMPACT_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_COMPACT_ACTIVATION_EVENTS,
};

/** Creates a Compact extension manifest, merging optional host-specific overrides cleanly. */
export function createCompactManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_COMPACT_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_COMPACT_MANIFEST.id,
    name: overrides?.name ?? BASE_COMPACT_MANIFEST.name,
    version: overrides?.version ?? BASE_COMPACT_MANIFEST.version,
    description: overrides?.description ?? BASE_COMPACT_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? DEFAULT_COMPACT_CAPABILITIES)],
    serverManaged: overrides?.serverManaged ?? BASE_COMPACT_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_COMPACT_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_COMPACT_ACTIVATION_EVENTS)],
  };
}
