import { type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Ops Reports client extension. */
export declare const OPS_PLUGIN_ID = "ops";
/** Creates and validates an Ops extension manifest, merging optional host-specific overrides cleanly. */
export declare function createOpsManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
