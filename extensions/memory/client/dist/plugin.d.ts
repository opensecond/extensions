import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { MEMORY_PAGE_ROUTE_ID } from "./manifest.js";
import { type MemorySummaryStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Memory extension. */
export interface MemoryExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell to the Memory extension. */
export interface MemoryExtensionRouteLoaders<TRoute = unknown> {
    readonly [MEMORY_PAGE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters injected when constructing the Memory [`ClientPlugin`]. */
export interface MemoryExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: MemorySummaryStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly MemoryExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: MemoryExtensionRouteLoaders<TRoute>;
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Memory extension wired to host adapters and live event refreshes. */
export declare function createMemoryExtension<TSlot = unknown, TRoute = unknown>(adapters?: MemoryExtensionAdapters<TSlot, TRoute>): ClientPlugin;
