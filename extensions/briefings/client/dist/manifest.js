/** Canonical identifier for the Briefings client extension. */
export const BRIEFINGS_PLUGIN_ID = "briefings";
/** Canonical Desktop UI slot declarations for the Briefings extension. */
export const BRIEFINGS_DESKTOP_UI_SLOTS = [
    { slot: "settings_panel", slotId: "briefings-settings", title: "Briefings & Digests", priority: 55 },
    { slot: "sidebar_section", slotId: "briefings-sidebar", title: "Briefings", priority: 50 },
];
/** Canonical lazy activation events for the Briefings Desktop extension. */
export const BRIEFINGS_DESKTOP_ACTIVATION_EVENTS = [
    "onSlot:settings_panel",
    "onSlot:sidebar_section",
    "onEvent:briefings.*",
];
const DEFAULT_BRIEFINGS_CAPABILITIES = ["ui_slots", "lifecycle", "services", "events"];
const DEFAULT_BRIEFINGS_ACTIVATION_EVENTS = ["onSlot:settings_panel", "onSlot:sidebar_section"];
const BASE_BRIEFINGS_MANIFEST = {
    id: BRIEFINGS_PLUGIN_ID,
    name: "Briefings",
    version: "0.1.0",
    description: "Scheduled briefings, automatic meeting preps, nightly memory review, and report-mode digests.",
    capabilities: DEFAULT_BRIEFINGS_CAPABILITIES,
    serverManaged: false,
    defaultEnabled: true,
    activationEvents: DEFAULT_BRIEFINGS_ACTIVATION_EVENTS,
};
/** Creates a Briefings extension manifest, merging optional host-specific overrides cleanly. */
export function createBriefingsManifest(overrides) {
    return {
        ...BASE_BRIEFINGS_MANIFEST,
        ...overrides,
        id: overrides?.id ?? BASE_BRIEFINGS_MANIFEST.id,
        name: overrides?.name ?? BASE_BRIEFINGS_MANIFEST.name,
        version: overrides?.version ?? BASE_BRIEFINGS_MANIFEST.version,
        description: overrides?.description ?? BASE_BRIEFINGS_MANIFEST.description,
        capabilities: [...(overrides?.capabilities ?? BASE_BRIEFINGS_MANIFEST.capabilities)],
        serverManaged: overrides?.serverManaged ?? BASE_BRIEFINGS_MANIFEST.serverManaged,
        defaultEnabled: overrides?.defaultEnabled ?? BASE_BRIEFINGS_MANIFEST.defaultEnabled,
        activationEvents: [...(overrides?.activationEvents ?? DEFAULT_BRIEFINGS_ACTIVATION_EVENTS)],
    };
}
/** Creates the canonical Desktop manifest for `@opensecond/ext-briefings`. */
export function createBriefingsDesktopManifest(overrides) {
    return createBriefingsManifest({
        platforms: ["desktop"],
        serverManaged: true,
        defaultEnabled: true,
        uiSlots: BRIEFINGS_DESKTOP_UI_SLOTS,
        activationEvents: BRIEFINGS_DESKTOP_ACTIVATION_EVENTS,
        ...overrides,
    });
}
