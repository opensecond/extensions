import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientUiSlotDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Theme client extension. */
export const THEME_PLUGIN_ID = "theme";

/** Canonical Desktop UI slot declarations for the Theme extension. */
export const THEME_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [];

/** Canonical lazy activation events for the Theme Desktop extension. */
export const THEME_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel", "onEvent:theme.*"];

const DEFAULT_THEME_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_THEME_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel"];

const BASE_THEME_MANIFEST: ClientPluginManifest = {
  id: THEME_PLUGIN_ID,
  name: "Theme",
  version: "0.1.0",
  description: "Synced appearance, preset palettes, accent contrast checks, density, radius, font, and chat style settings.",
  capabilities: DEFAULT_THEME_CAPABILITIES,
  serverManaged: false,
  defaultEnabled: true,
  activationEvents: DEFAULT_THEME_ACTIVATION_EVENTS,
};

/** Creates a Theme extension manifest, merging optional host-specific overrides cleanly. */
export function createThemeManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  return {
    ...BASE_THEME_MANIFEST,
    ...overrides,
    id: overrides?.id ?? BASE_THEME_MANIFEST.id,
    name: overrides?.name ?? BASE_THEME_MANIFEST.name,
    version: overrides?.version ?? BASE_THEME_MANIFEST.version,
    description: overrides?.description ?? BASE_THEME_MANIFEST.description,
    capabilities: [...(overrides?.capabilities ?? DEFAULT_THEME_CAPABILITIES)],
    serverManaged: overrides?.serverManaged ?? BASE_THEME_MANIFEST.serverManaged,
    defaultEnabled: overrides?.defaultEnabled ?? BASE_THEME_MANIFEST.defaultEnabled,
    activationEvents: [...(overrides?.activationEvents ?? DEFAULT_THEME_ACTIVATION_EVENTS)],
  };
}

/** Creates the canonical Desktop manifest for `@opensecond/ext-theme`. */
export function createThemeDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest = createThemeManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    capabilities: ["lifecycle", "services", "events"],
    ...(THEME_DESKTOP_UI_SLOTS.length > 0 ? { uiSlots: THEME_DESKTOP_UI_SLOTS } : {}),
    activationEvents: THEME_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
  validateClientManifest(manifest);
  return manifest;
}
