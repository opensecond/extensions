import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Jisr client extension. */
export declare const JISR_PLUGIN_ID = "jisr";
/** Creates a Jisr extension manifest, merging optional host-specific overrides cleanly. */
export declare function createJisrManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
