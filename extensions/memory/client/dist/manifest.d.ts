import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl, type ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Memory client extension. */
export declare const MEMORY_PLUGIN_ID = "memory";
/** Canonical route identifiers for Desktop surfaces owned by the Memory extension. */
export declare const MEMORY_DESKTOP_ROUTE_IDS: {
    readonly page: "memory.page";
};
/** Union of canonical Desktop route identifiers owned by the Memory extension. */
export type MemoryDesktopRouteId = (typeof MEMORY_DESKTOP_ROUTE_IDS)[keyof typeof MEMORY_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Desktop Memory page (`"memory.page"`). */
export declare const MEMORY_PAGE_ROUTE_ID: "memory.page";
/** Manifest route and deep-link alias declarations for Memory Desktop screens. */
export declare const MEMORY_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Canonical Desktop UI slot declarations for the Memory extension. */
export declare const MEMORY_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Memory Desktop extension. */
export declare const MEMORY_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Memory extension manifest, merging optional host-specific overrides cleanly. */
export declare function createMemoryManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-memory` with UI slots, route, and deep-link alias declarations. */
export declare function createMemoryDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
