import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Wake client extension. */
export declare const WAKE_PLUGIN_ID = "wake";
/** Creates a Wake extension manifest, merging optional host-specific overrides cleanly. */
export declare function createWakeManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
