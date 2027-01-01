import type { ClientActivationEvent, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Wake client extension. */
export declare const WAKE_PLUGIN_ID = "wake";
/** Canonical Desktop UI slot declarations for the Wake extension. */
export declare const WAKE_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Wake Desktop extension. */
export declare const WAKE_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Wake extension manifest, merging optional host-specific overrides cleanly. */
export declare function createWakeManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-wake`. */
export declare function createWakeDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
