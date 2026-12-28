import { type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Browser client extension. */
export declare const BROWSER_PLUGIN_ID = "browser";
/** Canonical route identifier for the live Browser screen. */
export declare const BROWSER_ROUTE_ID = "Browser";
/** Creates and validates a Browser extension manifest, merging optional host-specific overrides cleanly. */
export declare function createBrowserManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
