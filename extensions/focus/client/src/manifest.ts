import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientUiSlotDecl,
} from "@opensecond/client-kernel";

/** Canonical plugin identifier for the Focus extension. */
export const FOCUS_PLUGIN_ID = "focus";

/** Non-UI contribution point exposing a room-scoped Focus state store to host work strips. */
export const FOCUS_WORK_STRIP_CONTRIBUTION_POINT = "work_strip.room_focus";

/** Canonical route identifier for the Focus screen/panel. */
export const FOCUS_ROUTE_ID = "Focus";

/** Canonical Desktop UI slot declarations for the Focus extension. */
export const FOCUS_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [
  { slot: "right_rail", slotId: "focus-stack-rail", title: "Focus Stack & Plan DAG", priority: 80 },
  { slot: "task_badge", slotId: "focus-task-badge", title: "Focus Frontier", priority: 80 },
  { slot: "command_palette", slotId: "focus-commands", title: "Focus Stack Actions", priority: 80 },
  { slot: "settings_panel", slotId: "focus-settings", title: "Focus Engine", priority: 60 },
];

/** Canonical lazy activation events for the Focus Desktop extension. */
export const FOCUS_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  "onSlot:right_rail",
  "onSlot:task_badge",
  "onSlot:command_palette",
  "onSlot:settings_panel",
  "onEvent:focus.*",
];

const DEFAULT_FOCUS_DESCRIPTION = "Focus stack prioritization, room state tracking, and reading model settings.";

const DEFAULT_FOCUS_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events", "routes", "commands"];

/** Builds and validates a [`ClientPluginManifest`] for the Focus extension, merging shell-specific overrides cleanly. */
export function createFocusManifest(overrides: Partial<ClientPluginManifest> = {}): ClientPluginManifest {
  const manifest: ClientPluginManifest = {
    ...overrides,
    id: overrides.id ?? FOCUS_PLUGIN_ID,
    name: overrides.name ?? "Focus",
    version: overrides.version ?? "0.1.0",
    description: overrides.description ?? DEFAULT_FOCUS_DESCRIPTION,
    serverManaged: overrides.serverManaged ?? false,
    defaultEnabled: overrides.defaultEnabled ?? true,
    capabilities: overrides.capabilities ? [...new Set(overrides.capabilities)] : [...DEFAULT_FOCUS_CAPABILITIES],
    ...(overrides.activationEvents ? { activationEvents: [...overrides.activationEvents] } : {}),
  };
  validateClientManifest(manifest);
  return manifest;
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-focus`. */
export function createFocusDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return createFocusManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    uiSlots: FOCUS_DESKTOP_UI_SLOTS,
    activationEvents: FOCUS_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
}
