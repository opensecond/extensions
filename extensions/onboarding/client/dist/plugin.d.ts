import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { ONBOARDING_PAGE_ROUTE_ID } from "./manifest.js";
import { type OnboardingStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Onboarding extension. */
export interface OnboardingExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell to the Onboarding extension. */
export interface OnboardingExtensionRouteLoaders<TRoute = unknown> {
    readonly [ONBOARDING_PAGE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters injected when constructing the Onboarding [`ClientPlugin`]. */
export interface OnboardingExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: OnboardingStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly OnboardingExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: OnboardingExtensionRouteLoaders<TRoute>;
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Onboarding extension wired to host adapters and live event refreshes. */
export declare function createOnboardingExtension<TSlot = unknown, TRoute = unknown>(adapters?: OnboardingExtensionAdapters<TSlot, TRoute>): ClientPlugin;
