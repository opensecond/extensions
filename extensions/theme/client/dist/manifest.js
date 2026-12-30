/** Canonical identifier for the Theme client extension. */
export const THEME_PLUGIN_ID = "theme";
const DEFAULT_THEME_CAPABILITIES = ["ui_slots", "lifecycle", "services", "events"];
const DEFAULT_THEME_ACTIVATION_EVENTS = ["onSlot:settings_panel"];
const BASE_THEME_MANIFEST = {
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
export function createThemeManifest(overrides) {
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
