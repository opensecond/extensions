import type { DarkConfigUpdateRequest, DarkConfigView } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { DarkSummarySnapshot, DarkSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Dark Room declarative views. */
export declare const DARK_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly openDarkRoom: "open_dark_room";
    readonly togglePreferLocal: "toggle_prefer_local";
    readonly toggleAllowCloudFallback: "toggle_allow_cloud_fallback";
};
/** Union of action IDs emitted by Dark Room declarative views. */
export type DarkViewActionId = (typeof DARK_VIEW_ACTIONS)[keyof typeof DARK_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildDarkSidebarView`]. */
export interface DarkViewState extends DarkSummarySnapshot {
    readonly disabled?: boolean;
}
/** Options wiring a [`DarkSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface DarkDeclarativeViewProviderOptions {
    readonly store: DarkSummaryStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: DarkConfigUpdateRequest) => void | DarkConfigView | Promise<void | DarkConfigView>;
    readonly onOpenDarkRoom?: () => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative sidebar section for the Dark Room extension. */
export declare function buildDarkSidebarView(state: DarkViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`DarkSummaryStore`]. */
export declare function createDarkDeclarativeViewProvider(options: DarkDeclarativeViewProviderOptions): DeclarativeViewProvider;
