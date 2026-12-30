import type { ClientPluginManifest } from "@opensecond/client-kernel";
/** Canonical identifier for the Onboarding client extension. */
export declare const ONBOARDING_PLUGIN_ID = "onboarding";
/** Creates an Onboarding extension manifest, merging optional host-specific overrides cleanly. */
export declare function createOnboardingManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
