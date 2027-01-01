import type { ClientActivationEvent, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Jisr client extension. */
export declare const JISR_PLUGIN_ID = "jisr";
/** Canonical Desktop UI slot declarations for the Jisr extension. */
export declare const JISR_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Jisr Desktop extension. */
export declare const JISR_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Jisr extension manifest, merging optional host-specific overrides cleanly. */
export declare function createJisrManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-connectors` (Jisr). */
export declare function createJisrDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
