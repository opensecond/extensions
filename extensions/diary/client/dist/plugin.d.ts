import { type ClientPlugin, type ClientPluginContext, type ClientPluginHooks, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { DIARY_PAGE_ROUTE_ID, DIARY_QUICK_NOTE_ROUTE_ID, DIARY_ROUTE_ID, QUICK_NOTE_ROUTE_ID } from "./manifest.js";
import { type DiaryNotesStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Diary extension. */
export interface DiaryExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell to the Diary extension. */
export interface DiaryExtensionRouteLoaders<TRoute = unknown> {
    readonly [DIARY_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [QUICK_NOTE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [DIARY_PAGE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [DIARY_QUICK_NOTE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters injected when constructing the Diary [`ClientPlugin`]. */
export interface DiaryExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: DiaryNotesStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly DiaryExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: DiaryExtensionRouteLoaders<TRoute>;
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/** Creates the framework-neutral Diary extension wired to host adapters and live event refreshes. */
export declare function createDiaryExtension<TSlot = unknown, TRoute = unknown>(adapters?: DiaryExtensionAdapters<TSlot, TRoute>): ClientPlugin;
