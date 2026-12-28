import type { HealthConfigUpdateRequest, HealthConfigView } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { HealthSummarySnapshot, HealthSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Health declarative views. */
export declare const HEALTH_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly toggleTurnContext: "toggle_turn_context";
    readonly toggleAutoCloseWalkTasks: "toggle_auto_close_walk_tasks";
    readonly setStepsTarget: "set_steps_target";
    readonly setMinWalkMinutes: "set_min_walk_minutes";
    readonly openSettings: "open_settings";
};
/** Union of action IDs emitted by Health declarative views. */
export type HealthViewActionId = (typeof HEALTH_VIEW_ACTIONS)[keyof typeof HEALTH_VIEW_ACTIONS];
/** Supported declarative view surfaces for the Health extension. */
export type HealthViewSurface = "settings" | "sidebar";
/** Pure snapshot input accepted by Health declarative view builders. */
export interface HealthViewState extends HealthSummarySnapshot {
    readonly disabled?: boolean;
}
/** Options wiring a [`HealthSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface HealthDeclarativeViewProviderOptions {
    readonly store: HealthSummaryStore;
    readonly surface?: HealthViewSurface;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: HealthConfigUpdateRequest) => void | HealthConfigView | Promise<void | HealthConfigView>;
    readonly onOpenSettings?: () => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative settings view for the Health extension. */
export declare function buildHealthSettingsView(state: HealthViewState): ExtensionViewDocument;
/** Builds a pure JSON-serializable declarative sidebar section for the Health extension. */
export declare function buildHealthSidebarView(state: HealthViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`HealthSummaryStore`]. */
export declare function createHealthDeclarativeViewProvider(options: HealthDeclarativeViewProviderOptions): DeclarativeViewProvider;
