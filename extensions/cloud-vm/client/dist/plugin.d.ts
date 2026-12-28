import { type ClientPlugin, type ClientPluginContext, type ClientPluginHooks, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type CloudVmStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Cloud VM extension. */
export interface CloudVmExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Cloud VM [`ClientPlugin`]. */
export interface CloudVmExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: CloudVmStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly CloudVmExtensionSlotRegistration<TSlot>[];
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
/** Creates the framework-neutral Cloud VM extension wired to host adapters and live event refreshes. */
export declare function createCloudVmExtension<TSlot = unknown, TRoute = unknown>(adapters?: CloudVmExtensionAdapters<TSlot, TRoute>): ClientPlugin;
