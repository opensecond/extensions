import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { RoutinesSnapshot, RoutinesStore } from "./store.js";
/** Canonical action IDs emitted by Routines declarative views. */
export declare const ROUTINES_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly runRoutine: "run_routine";
    readonly toggleRoutine: "toggle_routine";
    readonly stopWatch: "stop_watch";
    readonly cancelCheckin: "cancel_checkin";
};
/** Union of action IDs emitted by Routines declarative views. */
export type RoutinesViewActionId = (typeof ROUTINES_VIEW_ACTIONS)[keyof typeof ROUTINES_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildRoutinesView`]. */
export interface RoutinesViewState extends RoutinesSnapshot {
    readonly disabled?: boolean;
    readonly toggleable?: boolean;
    readonly runnable?: boolean;
}
/** Options wiring a [`RoutinesStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface RoutinesDeclarativeViewProviderOptions {
    readonly store: RoutinesStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onRunRoutine?: (itemId: string) => void | Promise<void>;
    readonly onToggleRoutine?: (itemId: string, enabled?: boolean) => void | Promise<void>;
    readonly onStopWatch?: (watchId: number) => void | Promise<void>;
    readonly onCancelCheckin?: (checkinAt: string) => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative view listing routines, schedules, quiet hours, and controls. */
export declare function buildRoutinesView(state: RoutinesViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`RoutinesStore`]. */
export declare function createRoutinesDeclarativeViewProvider(options: RoutinesDeclarativeViewProviderOptions): DeclarativeViewProvider;
