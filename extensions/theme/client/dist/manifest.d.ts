import { type ClientActivationEvent, type ClientPluginManifest, type ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Theme client extension. */
export declare const THEME_PLUGIN_ID = "theme";
/** Canonical Desktop UI slot declarations for the Theme extension. */
export declare const THEME_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Theme Desktop extension. */
export declare const THEME_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Theme extension manifest, merging optional host-specific overrides cleanly. */
export declare function createThemeManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-theme`. */
export declare function createThemeDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
