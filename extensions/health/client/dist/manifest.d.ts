import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Health client extension. */
export declare const HEALTH_PLUGIN_ID = "health";
/** Creates a Health extension manifest, merging optional host-specific overrides cleanly. */
export declare function createHealthManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
