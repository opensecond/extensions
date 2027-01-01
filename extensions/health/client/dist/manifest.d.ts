import type { ClientActivationEvent, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Health client extension. */
export declare const HEALTH_PLUGIN_ID = "health";
/** Canonical Desktop UI slot declarations for the Health extension. */
export declare const HEALTH_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Health Desktop extension. */
export declare const HEALTH_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Health extension manifest, merging optional host-specific overrides cleanly. */
export declare function createHealthManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-health`. */
export declare function createHealthDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
