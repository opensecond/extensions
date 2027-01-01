import type { ClientActivationEvent, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Perceive client extension. */
export declare const PERCEIVE_PLUGIN_ID = "perceive";
/** Canonical Desktop UI slot declarations for the Perceive extension. */
export declare const PERCEIVE_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Perceive Desktop extension. */
export declare const PERCEIVE_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Perceive extension manifest, merging optional host-specific overrides cleanly. */
export declare function createPerceiveManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-perceive`. */
export declare function createPerceiveDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
