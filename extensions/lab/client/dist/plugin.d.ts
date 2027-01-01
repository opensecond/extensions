import type { ClientPlugin, ClientPluginHooks, ClientPluginManifest } from "@opensecond/client-kernel";
import { LAB_PAGE_ROUTE_ID } from "./manifest.js";
/** Lazy UI slot loader contributed by a host shell to the Lab extension. */
export interface LabExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell to the Lab extension. */
export interface LabExtensionRouteLoaders<TRoute = unknown> {
    readonly [LAB_PAGE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters injected when constructing the Lab [`ClientPlugin`]. */
export interface LabExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly slots?: readonly LabExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: LabExtensionRouteLoaders<TRoute>;
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/** Creates the framework-neutral Lab extension wired to host adapters. */
export declare function createLabExtension<TSlot = unknown, TRoute = unknown>(adapters?: LabExtensionAdapters<TSlot, TRoute>): ClientPlugin;
