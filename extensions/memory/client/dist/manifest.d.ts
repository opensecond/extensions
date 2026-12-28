import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Memory client extension. */
export declare const MEMORY_PLUGIN_ID = "memory";
/** Creates a Memory extension manifest, merging optional host-specific overrides cleanly. */
export declare function createMemoryManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
