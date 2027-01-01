import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Lab client extension. */
export declare const LAB_PLUGIN_ID = "lab";
/** Canonical route identifiers for Desktop surfaces owned by the Lab extension. */
export declare const LAB_DESKTOP_ROUTE_IDS: {
    readonly page: "lab.page";
};
/** Union of canonical Desktop route identifiers owned by the Lab extension. */
export type LabDesktopRouteId = (typeof LAB_DESKTOP_ROUTE_IDS)[keyof typeof LAB_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Desktop Lab page (`"lab.page"`). */
export declare const LAB_PAGE_ROUTE_ID: "lab.page";
/** Manifest route and deep-link alias declarations for all Lab Desktop screens. */
export declare const LAB_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Default lazy activation events for the Lab Desktop extension. */
export declare const LAB_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Lab extension manifest, merging optional host-specific overrides cleanly. */
export declare function createLabManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-lab` with route and deep-link alias declarations. */
export declare function createLabDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
