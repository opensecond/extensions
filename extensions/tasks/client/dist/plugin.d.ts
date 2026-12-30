import { type ClientPlugin, type ClientPluginContext, type ClientPluginManifest, type HostHttpClient } from "@opensecond/client-kernel";
import { type TasksSummaryStore } from "./store.js";
/** Event topics that trigger a Tasks summary refresh. */
export declare const TASKS_REFRESH_TOPICS: readonly ["tasks_changed", "work_item_updated", "proposal_updated"];
/** Lazy UI slot loader contributed by a host shell to the Tasks extension. */
export interface TasksExtensionSlotRegistration<TComponent = unknown> {
    readonly slotId: string;
    readonly loader: () => Promise<{
        default: TComponent;
    }>;
}
/** Platform-specific adapters injected when constructing the Tasks [`ClientPlugin`]. */
export interface TasksExtensionAdapters<TSlot = unknown> {
    readonly manifest?: Partial<ClientPluginManifest>;
    readonly store?: TasksSummaryStore;
    readonly getHttp?: (ctx: ClientPluginContext) => HostHttpClient | undefined;
    readonly slots?: readonly TasksExtensionSlotRegistration<TSlot>[];
    readonly onBoot?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onForeground?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onServerChange?: (ctx: ClientPluginContext) => void | Promise<void>;
    readonly onSignOut?: (ctx: ClientPluginContext) => void | Promise<void>;
}
/** Creates the framework-neutral Tasks extension wired to host adapters and live event refreshes. */
export declare function createTasksExtension<TSlot = unknown>(adapters?: TasksExtensionAdapters<TSlot>): ClientPlugin;
