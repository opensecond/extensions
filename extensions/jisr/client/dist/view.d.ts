import type { JisrConfigUpdateRequest, JisrConfigView } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { JisrStatusSnapshot, JisrStatusStore } from "./store.js";
/** Canonical action IDs emitted by Jisr declarative views. */
export declare const JISR_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly toggleEnabled: "toggle_enabled";
    readonly toggleInjectTurnContext: "toggle_inject_turn_context";
    readonly toggleBackgroundPolling: "toggle_background_polling";
};
/** Union of action IDs emitted by Jisr declarative views. */
export type JisrViewActionId = (typeof JISR_VIEW_ACTIONS)[keyof typeof JISR_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildJisrSettingsView`]. */
export interface JisrViewState extends JisrStatusSnapshot {
    readonly disabled?: boolean;
}
/** Options wiring a [`JisrStatusStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface JisrDeclarativeViewProviderOptions {
    readonly store: JisrStatusStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: JisrConfigUpdateRequest) => void | JisrConfigView | Promise<void | JisrConfigView>;
}
/** Builds a pure JSON-serializable declarative settings view for the Jisr extension. */
export declare function buildJisrSettingsView(state: JisrViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`JisrStatusStore`]. */
export declare function createJisrDeclarativeViewProvider(options: JisrDeclarativeViewProviderOptions): DeclarativeViewProvider;
