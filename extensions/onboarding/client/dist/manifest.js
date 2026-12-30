/** Canonical identifier for the Onboarding client extension. */
export const ONBOARDING_PLUGIN_ID = "onboarding";
const DEFAULT_ONBOARDING_CAPABILITIES = ["ui_slots", "lifecycle", "services", "events"];
const DEFAULT_ONBOARDING_ACTIVATION_EVENTS = ["onSlot:settings_panel", "onSlot:sidebar_section"];
const BASE_ONBOARDING_MANIFEST = {
    id: ONBOARDING_PLUGIN_ID,
    name: "Onboarding",
    version: "0.1.0",
    description: "First Steps onboarding checklist with live workspace progress, step actions, guided prompts, and dismissal.",
    capabilities: DEFAULT_ONBOARDING_CAPABILITIES,
    serverManaged: false,
    defaultEnabled: true,
    activationEvents: DEFAULT_ONBOARDING_ACTIVATION_EVENTS,
};
/** Creates an Onboarding extension manifest, merging optional host-specific overrides cleanly. */
export function createOnboardingManifest(overrides) {
    return {
        ...BASE_ONBOARDING_MANIFEST,
        ...overrides,
        id: overrides?.id ?? BASE_ONBOARDING_MANIFEST.id,
        name: overrides?.name ?? BASE_ONBOARDING_MANIFEST.name,
        version: overrides?.version ?? BASE_ONBOARDING_MANIFEST.version,
        description: overrides?.description ?? BASE_ONBOARDING_MANIFEST.description,
        capabilities: [...(overrides?.capabilities ?? DEFAULT_ONBOARDING_CAPABILITIES)],
        serverManaged: overrides?.serverManaged ?? BASE_ONBOARDING_MANIFEST.serverManaged,
        defaultEnabled: overrides?.defaultEnabled ?? BASE_ONBOARDING_MANIFEST.defaultEnabled,
        activationEvents: [...(overrides?.activationEvents ?? DEFAULT_ONBOARDING_ACTIVATION_EVENTS)],
    };
}
