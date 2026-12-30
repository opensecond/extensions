import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Theme client extension. */
export declare const THEME_PLUGIN_ID = "theme";
/** Creates a Theme extension manifest, merging optional host-specific overrides cleanly. */
export declare function createThemeManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
