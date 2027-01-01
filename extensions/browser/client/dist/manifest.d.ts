import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Browser client extension. */
export declare const BROWSER_PLUGIN_ID = "browser";
/** Canonical route identifier for the Mobile live Browser screen. */
export declare const BROWSER_ROUTE_ID = "Browser";
/** Canonical route identifiers for Desktop surfaces owned by the Browser extension. */
export declare const BROWSER_DESKTOP_ROUTE_IDS: {
    readonly page: "browser.page";
};
/** Union of canonical Desktop route identifiers owned by the Browser extension. */
export type BrowserDesktopRouteId = (typeof BROWSER_DESKTOP_ROUTE_IDS)[keyof typeof BROWSER_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Desktop Live Browser page (`"browser.page"`). */
export declare const BROWSER_PAGE_ROUTE_ID: "browser.page";
/** Manifest route and deep-link alias declarations for all Browser Desktop screens. */
export declare const BROWSER_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Default lazy activation events for the Browser Desktop extension. */
export declare const BROWSER_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Browser extension manifest, merging optional host-specific overrides cleanly. */
export declare function createBrowserManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-browser` with route and deep-link alias declarations. */
export declare function createBrowserDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
