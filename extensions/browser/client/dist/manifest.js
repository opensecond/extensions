import { validateClientManifest, } from "@opensecond/client-kernel";
/** Canonical identifier for the Browser client extension. */
export const BROWSER_PLUGIN_ID = "browser";
/** Canonical route identifier for the Mobile live Browser screen. */
export const BROWSER_ROUTE_ID = "Browser";
/** Canonical route identifiers for Desktop surfaces owned by the Browser extension. */
export const BROWSER_DESKTOP_ROUTE_IDS = {
    page: "browser.page",
};
/** Canonical route identifier for the Desktop Live Browser page (`"browser.page"`). */
export const BROWSER_PAGE_ROUTE_ID = BROWSER_DESKTOP_ROUTE_IDS.page;
/** Manifest route and deep-link alias declarations for all Browser Desktop screens. */
export const BROWSER_DESKTOP_ROUTES = [
    { routeId: BROWSER_DESKTOP_ROUTE_IDS.page, title: "Live Browser", presentation: "screen", aliases: ["browser"] },
];
/** Default lazy activation events for the Browser Desktop extension. */
export const BROWSER_DESKTOP_ACTIVATION_EVENTS = [
    ...BROWSER_DESKTOP_ROUTES.map((route) => `onRoute:${route.routeId}`),
];
const DEFAULT_BROWSER_CAPABILITIES = ["ui_slots", "lifecycle", "services", "events", "routes"];
const BASE_BROWSER_MANIFEST = {
    id: BROWSER_PLUGIN_ID,
    name: "Browser",
    version: "0.1.0",
    description: "Live remote browser viewing and interactive handoff controls.",
    capabilities: DEFAULT_BROWSER_CAPABILITIES,
    serverManaged: false,
    defaultEnabled: true,
};
/** Creates and validates a Browser extension manifest, merging optional host-specific overrides cleanly. */
export function createBrowserManifest(overrides) {
    const manifest = {
        ...BASE_BROWSER_MANIFEST,
        ...overrides,
        id: overrides?.id ?? BASE_BROWSER_MANIFEST.id,
        name: overrides?.name ?? BASE_BROWSER_MANIFEST.name,
        version: overrides?.version ?? BASE_BROWSER_MANIFEST.version,
        description: overrides?.description ?? BASE_BROWSER_MANIFEST.description,
        capabilities: overrides?.capabilities ? [...new Set(overrides.capabilities)] : [...BASE_BROWSER_MANIFEST.capabilities],
        ...(overrides?.activationEvents ? { activationEvents: [...new Set(overrides.activationEvents)] } : {}),
        serverManaged: overrides?.serverManaged ?? BASE_BROWSER_MANIFEST.serverManaged,
        defaultEnabled: overrides?.defaultEnabled ?? BASE_BROWSER_MANIFEST.defaultEnabled,
    };
    validateClientManifest(manifest);
    return manifest;
}
/** Creates the canonical Desktop manifest for `@opensecond/ext-browser` with route and deep-link alias declarations. */
export function createBrowserDesktopManifest(overrides) {
    return createBrowserManifest({
        platforms: ["desktop"],
        serverManaged: true,
        defaultEnabled: true,
        routes: BROWSER_DESKTOP_ROUTES,
        activationEvents: BROWSER_DESKTOP_ACTIVATION_EVENTS,
        ...overrides,
    });
}
