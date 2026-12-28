import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type JisrStatusStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Jisr extension. */
export interface JisrExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Jisr [`ClientPlugin`]. */
export interface JisrExtensionAdapters<TSlot = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: JisrStatusStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly JisrExtensionSlotRegistration<TSlot>[];
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Jisr extension wired to host adapters and live event refreshes. */
export declare function createJisrExtension<TSlot = unknown>(adapters?: JisrExtensionAdapters<TSlot>): ClientPlugin;
