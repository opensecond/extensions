import { type ClientPlugin, type ClientPluginContext, type ClientPluginHooks, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type OpsConfigStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Ops extension. */
export interface OpsExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Ops [`ClientPlugin`]. */
export interface OpsExtensionAdapters<TSlot = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: OpsConfigStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly OpsExtensionSlotRegistration<TSlot>[];
    readonly onBoot?: ClientPluginHooks["onBoot"];
    readonly onForeground?: ClientPluginHooks["onForeground"];
    readonly onBackground?: ClientPluginHooks["onBackground"];
    readonly onNetworkChange?: ClientPluginHooks["onNetworkChange"];
    readonly onServerChange?: ClientPluginHooks["onServerChange"];
    readonly onSignOut?: ClientPluginHooks["onSignOut"];
}
/** Creates the framework-neutral Ops extension wired to host adapters and live event refreshes. */
export declare function createOpsExtension<TSlot = unknown>(adapters?: OpsExtensionAdapters<TSlot>): ClientPlugin;
