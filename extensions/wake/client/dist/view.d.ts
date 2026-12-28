import type { WakeConfigUpdate, WakeConfigView, WakeFitApplyResponse, WakeFitResponse, WakeReceiptView } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { WakeSummarySnapshot, WakeSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Wake declarative views. */
export declare const WAKE_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly setMode: "set_mode";
    readonly toggleAskEnabled: "toggle_ask_enabled";
    readonly toggleForgetting: "toggle_forgetting";
    readonly setBaseCost: "set_base_cost";
    readonly setQuietHoursPenalty: "set_quiet_hours_penalty";
    readonly setDigestAfterSecs: "set_digest_after_secs";
    readonly setAlwaysWakeKinds: "set_always_wake_kinds";
    readonly saveSettings: "save_settings";
    readonly checkFit: "check_fit";
    readonly applyFit: "apply_fit";
    readonly loadReceipts: "load_receipts";
};
/** Union of action IDs emitted by Wake declarative views. */
export type WakeViewActionId = (typeof WAKE_VIEW_ACTIONS)[keyof typeof WAKE_VIEW_ACTIONS];
/** Editable form draft values for Wake cost constants and always-wake kinds. */
export interface WakeViewFormDraft {
    readonly baseCost?: number | string;
    readonly quietHoursPenalty?: number | string;
    readonly digestAfterSecs?: number | string;
    readonly alwaysWakeKinds?: string;
}
/** Pure snapshot input accepted by [`buildWakeSettingsView`]. */
export interface WakeViewState extends WakeSummarySnapshot {
    readonly disabled?: boolean;
    readonly saving?: boolean;
    readonly applyingFit?: boolean;
    readonly fit?: WakeFitResponse | null;
    readonly fitError?: string | null;
    readonly receipts?: readonly WakeReceiptView[] | null;
    readonly draft?: WakeViewFormDraft;
}
/** Options wiring a [`WakeSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface WakeDeclarativeViewProviderOptions {
    readonly store: WakeSummaryStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: WakeConfigUpdate) => void | WakeConfigView | Promise<void | WakeConfigView>;
    readonly onCheckFit?: () => void | WakeFitResponse | Promise<void | WakeFitResponse>;
    readonly onApplyFit?: () => void | WakeFitApplyResponse | Promise<void | WakeFitApplyResponse>;
    readonly onLoadReceipts?: () => void | readonly WakeReceiptView[] | Promise<void | readonly WakeReceiptView[]>;
}
/** Builds a pure JSON-serializable declarative settings view for the Wake extension. */
export declare function buildWakeSettingsView(state: WakeViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`WakeSummaryStore`]. */
export declare function createWakeDeclarativeViewProvider(options: WakeDeclarativeViewProviderOptions): DeclarativeViewProvider;
