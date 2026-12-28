import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Briefings client extension. */
export declare const BRIEFINGS_PLUGIN_ID = "briefings";
/** Creates a Briefings extension manifest, merging optional host-specific overrides cleanly. */
export declare function createBriefingsManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
