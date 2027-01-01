import type { ClientPlugin, ClientPluginHooks, ClientPluginManifest } from "@opensecond/client-kernel";
import { CALENDAR_PAGE_ROUTE_ID, CALENDAR_ROUTE_ID } from "./manifest.js";
import { type CalendarStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Calendar extension. */
export interface CalendarExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Optional lazy route loaders contributed by a host shell to the Calendar extension. */
export interface CalendarExtensionRouteLoaders<TRoute = unknown> {
    readonly [CALENDAR_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [CALENDAR_PAGE_ROUTE_ID]?: () => Promise<{
        default: TRoute;
    }>;
    readonly [routeId: string]: (() => Promise<{
        default: TRoute;
    }>) | undefined;
}
/** Platform-specific adapters injected when constructing the Calendar [`ClientPlugin`]. */
export interface CalendarExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: CalendarStore;
    readonly slots?: readonly CalendarExtensionSlotRegistration<TSlot>[];
    readonly routeLoaders?: CalendarExtensionRouteLoaders<TRoute>;
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/** Creates the framework-neutral Calendar extension wired to host adapters. */
export declare function createCalendarExtension<TSlot = unknown, TRoute = unknown>(adapters?: CalendarExtensionAdapters<TSlot, TRoute>): ClientPlugin;
