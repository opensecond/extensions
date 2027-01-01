import type { ClientActivationEvent, ClientPluginManifest, ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Briefings client extension. */
export declare const BRIEFINGS_PLUGIN_ID = "briefings";
/** Canonical Desktop UI slot declarations for the Briefings extension. */
export declare const BRIEFINGS_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Briefings Desktop extension. */
export declare const BRIEFINGS_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Briefings extension manifest, merging optional host-specific overrides cleanly. */
export declare function createBriefingsManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-briefings`. */
export declare function createBriefingsDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
