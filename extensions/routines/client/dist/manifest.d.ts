import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Routines client extension. */
export declare const ROUTINES_PLUGIN_ID = "routines";
/** Creates a Routines extension manifest, merging optional host-specific overrides cleanly. */
export declare function createRoutinesManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
