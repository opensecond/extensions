import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type WakeSummaryStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Wake extension. */
export interface WakeExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Wake [`ClientPlugin`]. */
export interface WakeExtensionAdapters<TSlot = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: WakeSummaryStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly WakeExtensionSlotRegistration<TSlot>[];
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Wake extension wired to host adapters and live event refreshes. */
export declare function createWakeExtension<TSlot = unknown>(adapters?: WakeExtensionAdapters<TSlot>): ClientPlugin;
