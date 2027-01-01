import { type ClientActivationEvent, type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Cloud VM client extension. */
export declare const CLOUD_VM_PLUGIN_ID = "cloud-vm";
/** Canonical route identifier for the Cloud VM Live Screen view. */
export declare const LIVE_SCREEN_ROUTE_ID = "LiveScreen";
/** Canonical lazy activation events for the Cloud VM Desktop extension. */
export declare const CLOUD_VM_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates and validates a Cloud VM extension manifest, merging optional host-specific overrides cleanly. */
export declare function createCloudVmManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-cloud-vm`. */
export declare function createCloudVmDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
