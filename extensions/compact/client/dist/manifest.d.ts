import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Compact client extension. */
export declare const COMPACT_PLUGIN_ID = "compact";
/** Creates a Compact extension manifest, merging optional host-specific overrides cleanly. */
export declare function createCompactManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
