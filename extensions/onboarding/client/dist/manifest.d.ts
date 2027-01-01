import { type ClientActivationEvent, type ClientPluginManifest, type ClientRouteDecl, type ClientUiSlotDecl } from "@opensecond/client-kernel";
/** Canonical identifier for the Onboarding client extension. */
export declare const ONBOARDING_PLUGIN_ID = "onboarding";
/** Canonical route identifiers for Desktop surfaces owned by the Onboarding extension. */
export declare const ONBOARDING_DESKTOP_ROUTE_IDS: {
    readonly page: "onboarding.page";
};
/** Union of canonical Desktop route identifiers owned by the Onboarding extension. */
export type OnboardingDesktopRouteId = (typeof ONBOARDING_DESKTOP_ROUTE_IDS)[keyof typeof ONBOARDING_DESKTOP_ROUTE_IDS];
/** Canonical route identifier for the Desktop Setup Wizard page (`"onboarding.page"`). */
export declare const ONBOARDING_PAGE_ROUTE_ID: "onboarding.page";
/** Manifest route and deep-link alias declarations for Onboarding Desktop screens. */
export declare const ONBOARDING_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Canonical Desktop UI slot declarations for the Onboarding extension. */
export declare const ONBOARDING_DESKTOP_UI_SLOTS: readonly ClientUiSlotDecl[];
/** Canonical lazy activation events for the Onboarding Desktop extension. */
export declare const ONBOARDING_DESKTOP_ACTIVATION_EVENTS: readonly ClientActivationEvent[];
/** Creates an Onboarding extension manifest, merging optional host-specific overrides cleanly. */
export declare function createOnboardingManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
/** Creates the canonical Desktop manifest for `@opensecond/ext-onboarding` with route and deep-link alias declarations. */
export declare function createOnboardingDesktopManifest(overrides?: Partial<ClientPluginManifest>): ClientPluginManifest;
