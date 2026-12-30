import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Live Screen client extension. */
export declare const SCREEN_PLUGIN_ID = "screen";
/** Creates a Live Screen extension manifest, merging optional host-specific overrides cleanly. */
export declare function createScreenManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
