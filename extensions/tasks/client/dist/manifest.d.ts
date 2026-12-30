import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Tasks client extension. */
export declare const TASKS_PLUGIN_ID = "tasks";
/** Creates a Tasks extension manifest, merging optional host-specific overrides without mutating defaults. */
export declare function createTasksManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
