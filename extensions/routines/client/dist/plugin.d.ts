import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type RoutinesStore } from "./store.js";
/** Lazy UI slot loader contributed by a host shell to the Routines extension. */
export interface RoutinesExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Routines [`ClientPlugin`]. */
export interface RoutinesExtensionAdapters<TSlot = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: RoutinesStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly RoutinesExtensionSlotRegistration<TSlot>[];
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Routines extension wired to host adapters and live event refreshes. */
export declare function createRoutinesExtension<TSlot = unknown>(adapters?: RoutinesExtensionAdapters<TSlot>): ClientPlugin;
