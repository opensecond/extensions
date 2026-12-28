import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type DarkSummaryStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Dark Room extension. */
export interface DarkExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Dark Room [`ClientPlugin`]. */
export interface DarkExtensionAdapters<TSlot = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: DarkSummaryStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly DarkExtensionSlotRegistration<TSlot>[];
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Dark Room extension wired to host adapters and live event refreshes. */
export declare function createDarkExtension<TSlot = unknown>(adapters?: DarkExtensionAdapters<TSlot>): ClientPlugin;
