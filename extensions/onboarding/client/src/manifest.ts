import {
  validateClientManifest,
  type ClientActivationEvent,
  type ClientCapability,
  type ClientPluginManifest,
  type ClientRouteDecl,
  type ClientUiSlotDecl,
} from "@opensecond/client-kernel";

/** Canonical identifier for the Onboarding client extension. */
export const ONBOARDING_PLUGIN_ID = "onboarding";

/** Canonical route identifiers for Desktop surfaces owned by the Onboarding extension. */
export const ONBOARDING_DESKTOP_ROUTE_IDS = {
  page: "onboarding.page",
} as const;

/** Union of canonical Desktop route identifiers owned by the Onboarding extension. */
export type OnboardingDesktopRouteId = (typeof ONBOARDING_DESKTOP_ROUTE_IDS)[keyof typeof ONBOARDING_DESKTOP_ROUTE_IDS];

/** Canonical route identifier for the Desktop Setup Wizard page (`"onboarding.page"`). */
export const ONBOARDING_PAGE_ROUTE_ID = ONBOARDING_DESKTOP_ROUTE_IDS.page;

/** Manifest route and deep-link alias declarations for Onboarding Desktop screens. */
export const ONBOARDING_DESKTOP_ROUTES: readonly (ClientRouteDecl & { readonly aliases: readonly string[] })[] = [
  { routeId: ONBOARDING_DESKTOP_ROUTE_IDS.page, title: "Setup Wizard", presentation: "screen", aliases: ["onboarding"] },
];

/** Canonical Desktop UI slot declarations for the Onboarding extension. */
export const ONBOARDING_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[] = [];

/** Canonical lazy activation events for the Onboarding Desktop extension. */
export const ONBOARDING_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = [
  "onSlot:settings_panel",
  "onSlot:sidebar_section",
  "onEvent:onboarding.*",
  ...ONBOARDING_DESKTOP_ROUTES.map((route): ClientActivationEvent => `onRoute:${route.routeId}`),
];

const DEFAULT_ONBOARDING_CAPABILITIES: readonly ClientCapability[] = ["ui_slots", "lifecycle", "services", "events"];

const DEFAULT_ONBOARDING_ACTIVATION_EVENTS: readonly ClientActivationEvent[] = ["onSlot:settings_panel", "onSlot:sidebar_section"];

const BASE_ONBOARDING_MANIFEST: ClientPluginManifest = {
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
export function createOnboardingManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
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

/** Creates the canonical Desktop manifest for `@opensecond/ext-onboarding` with route and deep-link alias declarations. */
export function createOnboardingDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest {
  const manifest = createOnboardingManifest({
    platforms: ["desktop"],
    serverManaged: true,
    defaultEnabled: true,
    capabilities: ["lifecycle", "services", "events", "routes"],
    ...(ONBOARDING_DESKTOP_UI_SLOTS.length > 0 ? { uiSlots: ONBOARDING_DESKTOP_UI_SLOTS } : {}),
    routes: ONBOARDING_DESKTOP_ROUTES,
    activationEvents: ONBOARDING_DESKTOP_ACTIVATION_EVENTS,
    ...overrides,
  });
  validateClientManifest(manifest);
  return manifest;
}
