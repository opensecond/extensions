import type { CompactConfigUpdate, CompactReceiptView, CompactSettings } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { CompactSummarySnapshot, CompactSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Compact declarative views. */
export declare const COMPACT_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly setMode: "set_mode";
    readonly activateOverride: "activate_override";
    readonly setObservationWindowTurns: "set_observation_window_turns";
    readonly setMinMaskTokens: "set_min_mask_tokens";
    readonly setCheckpointTokens: "set_checkpoint_tokens";
    readonly setHardTokenLimit: "set_hard_token_limit";
    readonly setDefaultRemainingTurns: "set_default_remaining_turns";
    readonly setMinNetSavingUsd: "set_min_net_saving_usd";
    readonly saveSettings: "save_settings";
    readonly loadReceipts: "load_receipts";
};
/** Union of action IDs emitted by Compact declarative views. */
export type CompactViewActionId = (typeof COMPACT_VIEW_ACTIONS)[keyof typeof COMPACT_VIEW_ACTIONS];
/** Editable form draft values for Compact thresholds and cost cutoffs. */
export interface CompactViewFormDraft {
    readonly observationWindowTurns?: number | string;
    readonly minMaskTokens?: number | string;
    readonly checkpointTokens?: number | string;
    readonly hardTokenLimit?: number | string;
    readonly defaultRemainingTurns?: number | string;
    readonly minNetSavingUsd?: number | string;
}
/** Pure snapshot input accepted by [`buildCompactSettingsView`]. */
export interface CompactViewState extends CompactSummarySnapshot {
    readonly disabled?: boolean;
    readonly saving?: boolean;
    readonly configError?: string | null;
    readonly receipts?: readonly CompactReceiptView[] | null;
    readonly draft?: CompactViewFormDraft;
}
/** Options wiring a [`CompactSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface CompactDeclarativeViewProviderOptions {
    readonly store: CompactSummaryStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: CompactConfigUpdate) => void | CompactSettings | Promise<void | CompactSettings>;
    readonly onLoadReceipts?: () => void | readonly CompactReceiptView[] | Promise<void | readonly CompactReceiptView[]>;
}
/** Builds a pure JSON-serializable declarative settings view for the Compact extension. */
export declare function buildCompactSettingsView(state: CompactViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`CompactSummaryStore`]. */
export declare function createCompactDeclarativeViewProvider(options: CompactDeclarativeViewProviderOptions): DeclarativeViewProvider;
