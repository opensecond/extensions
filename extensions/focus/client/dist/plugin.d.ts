import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest } from "@opensecond/client-kernel";
import type { HostHttpClient } from "@opensecond/client-kernel/host";
import { type RoomFocusStateProvider } from "./store.js";
/** Contribution identifier used when registering the Focus room store on `work_strip.room_focus`. */
export declare const FOCUS_ROOM_STORE_CONTRIBUTION_ID = "room-focus-store";
/** Lazy UI slot binding supplied by a host shell to [`createFocusExtension`]. */
export interface FocusExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Command handler binding supplied by a host shell to [`createFocusExtension`]. */
export interface FocusExtensionCommandRegistration {
    readonly id: string;
    readonly handler: (context?: Readonly<Record<string, unknown>>) => void | Promise<void>;
}
/** Shell-specific adapters injected when creating the Focus client extension. */
export interface FocusExtensionAdapters<TSlot = unknown, TRoute = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: RoomFocusStateProvider;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly preview?: () => boolean;
    readonly slots?: readonly FocusExtensionSlotRegistration<TSlot>[];
    readonly routeLoader?: () => Promise<{
        default: TRoute;
    }>;
    readonly commands?: readonly FocusExtensionCommandRegistration[];
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Instantiates the framework-neutral Focus [`ClientPlugin`] ready for registration on a [`ClientKernel`]. */
export declare function createFocusExtension<TSlot = unknown, TRoute = unknown>(adapters?: FocusExtensionAdapters<TSlot, TRoute>): ClientPlugin;
