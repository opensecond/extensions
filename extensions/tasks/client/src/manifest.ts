import type { ClientActivationEvent, ClientCapability, ClientPluginManifest } from "@opensecond/client-kernel";

/** Canonical identifier for the Tasks client extension. */
export const TASKS_PLUGIN_ID = "tasks";

const DEFAULT_TASKS_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_TASKS_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:sidebar_section", "onSlot:settings_panel"];

const BASE_TASKS_MANIFEST: ClientPluginManifest = {
  id: TASKS_PLUGIN_ID,
  name: "Tasks",
  version: "0.1.0",
  description: "Tasks, goals compass, issues board, and room proposal workflows.",
  capabilities: DEFAULT_TASKS_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_TASKS_ACTIVATION_EVENTS,
};

/** Creates a Tasks extension manifest, merging optional host-specific overrides without mutating defaults. */
export function createTasksManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_TASKS_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_TASKS_MANIFEST.id,
    name: overrides?.name ?? BASE_TASKS_MANIFEST.name,
    version: overrides?.version ?? BASE_TASKS_MANIFEST.version,
    description: overrides?.description ?? BASE_TASKS_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? BASE_TASKS_MANIFEST.capabilities)],
    serverManaged: overrides?.serverManaged ?? BASE_TASKS_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_TASKS_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_TASKS_ACTIVATION_EVENTS)],
  };
}
