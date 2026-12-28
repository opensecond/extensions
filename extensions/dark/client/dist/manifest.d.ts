import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Dark Room client extension. */
export declare const DARK_PLUGIN_ID = "dark";
/** Creates a Dark Room extension manifest, merging optional host-specific overrides cleanly. */
export declare function createDarkManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
