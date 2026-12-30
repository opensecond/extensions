import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { CalendarHostCallbacks } from "./api.js";
import type { CalendarStore, CalendarStoreState } from "./store.js";
/** Canonical action IDs emitted by Calendar declarative views. */
export declare const CALENDAR_VIEW_ACTIONS: {
    readonly refresh: "refresh";
};
/** Union of action IDs emitted by Calendar declarative views. */
export type CalendarViewActionId = (typeof CALENDAR_VIEW_ACTIONS)[keyof typeof CALENDAR_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildCalendarDeclarativeView`]. */
export interface CalendarViewState extends CalendarStoreState {
    readonly disabled?: boolean;
}
/** Options wiring a [`CalendarStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface CalendarDeclarativeViewOptions {
    readonly store: CalendarStore;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly now?: () => Date;
    readonly rangeDays?: number;
    readonly host?: CalendarHostCallbacks;
    readonly disabled?: boolean;
    readonly onRefresh?: () => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative overview document for the Calendar extension. */
export declare function buildCalendarDeclarativeView(state: CalendarViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`CalendarStore`]. */
export declare function createCalendarDeclarativeViewProvider(options: CalendarDeclarativeViewOptions): DeclarativeViewProvider;
