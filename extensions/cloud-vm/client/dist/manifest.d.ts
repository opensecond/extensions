import { type ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Cloud VM client extension. */
export declare const CLOUD_VM_PLUGIN_ID = "cloud-vm";
/** Canonical route identifier for the Cloud VM Live Screen view. */
export declare const LIVE_SCREEN_ROUTE_ID = "LiveScreen";
/** Creates and validates a Cloud VM extension manifest, merging optional host-specific overrides cleanly. */
export declare function createCloudVmManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
