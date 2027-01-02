import type { ClientPlugin, ClientPluginHooks, ClientPluginManifest } from "@opensecond/client-kernel";
import { JOBQ_BOARD_ROUTE_ID } from "./manifest.js";
/** Lazy UI slot loader contributed by a host shell to the Job Queue extension. */
export interface JobqExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell. */
export interface JobqExtensionRouteLoaders<TRoute = unknown> {
    readonly [JOBQ_BOARD_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters injected when constructing the Job Queue [`ClientPlugin`]. */
export interface JobqExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly slots?: readonly JobqExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: JobqExtensionRouteLoaders<TRoute>;
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/** Creates the framework-neutral Job Queue extension wired to host adapters. */
export declare function createJobqExtension<TSlot = unknown, TRoute = unknown>(adapters?: JobqExtensionAdapters<TSlot, TRoute>): ClientPlugin;
