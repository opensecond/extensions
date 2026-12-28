import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Perceive client extension. */
export declare const PERCEIVE_PLUGIN_ID = "perceive";
/** Creates a Perceive extension manifest, merging optional host-specific overrides cleanly. */
export declare function createPerceiveManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
