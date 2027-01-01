import type { ClientActivationEvent, ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Dark Room client extension. */
export declare const DARK_PLUGIN_ID = "dark";
/** Canonical lazy activation events for the Dark Room Desktop extension. */
export declare const DARK_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates a Dark Room extension manifest, merging optional host-specific overrides cleanly. */
export declare function createDarkManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-dark`. */
export declare function createDarkDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
