import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Proactive client extension. */
export declare const PROACTIVE_PLUGIN_ID = "proactive";
/** Canonical Desktop route identifiers owned by `@opensecond/ext-proactive`. */
export declare const PROACTIVE_DESKTOP_ROUTE_IDS: {
    readonly page: "proactive.page";
};
/** Union of canonical Desktop route identifiers owned by `@opensecond/ext-proactive`. */
export type ProactiveDesktopRouteId = (typeof PROACTIVE_DESKTOP_ROUTE_IDS)[keyof typeof PROACTIVE_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Proactive Studio page. */
export declare const PROACTIVE_PAGE_ROUTE_ID: "proactive.page";
/** Manifest route and deep-link alias declarations. */
export declare const PROACTIVE_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Lazy activation events for the Proactive extension. */
export declare const PROACTIVE_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Proactive extension manifest. */
export declare function createProactiveManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-proactive`. */
export declare function createProactiveDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Mobile manifest for `@opensecond/ext-proactive`. */
export declare function createProactiveMobileManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
