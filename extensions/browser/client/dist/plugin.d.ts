import { type ClientPlugin, type ClientPluginContext, type ClientPluginHooks, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type BrowserSessionStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Browser extension. */
export interface BrowserExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Browser [`ClientPlugin`]. */
export interface BrowserExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: BrowserSessionStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly getDevice?: (ctx: ClientPluginContext) => string | undefined;
    readonly slots?: readonly BrowserExtensionSlotRegistration<TSlot>[];
    readonly routeLoader?: () => Promise<{
        default: TRoute;
    }>;
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/** Creates the framework-neutral Browser extension wired to host adapters and live event refreshes. */
export declare function createBrowserExtension<TSlot = unknown, TRoute = unknown>(adapters?: BrowserExtensionAdapters<TSlot, TRoute>): ClientPlugin;
