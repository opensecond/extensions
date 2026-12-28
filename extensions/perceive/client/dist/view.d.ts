import type { PerceiveCalibrationReloadRequest, PerceiveConfigUpdateRequest, PerceiveConfigView, PerceiveProbeResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import { type PerceiveReloadFormInput } from "./model.js";
import type { PerceiveSummarySnapshot, PerceiveSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Perceive declarative views. */
export declare const PERCEIVE_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly probeBackend: "probe_backend";
    readonly reloadCalibration: "reload_calibration";
    readonly toggleInjectTurnContext: "toggle_inject_turn_context";
    readonly toggleObserveTurns: "toggle_observe_turns";
    readonly toggleResetOnlinePlatt: "toggle_reset_online_platt";
    readonly setManifestPath: "set_manifest_path";
    readonly setCalibrationPath: "set_calibration_path";
    readonly setModelPath: "set_model_path";
    readonly setExpectedSha256: "set_expected_sha256";
};
/** Union of action IDs emitted by Perceive declarative views. */
export type PerceiveViewActionId = (typeof PERCEIVE_VIEW_ACTIONS)[keyof typeof PERCEIVE_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildPerceiveSettingsView`]. */
export interface PerceiveViewState extends PerceiveSummarySnapshot {
    readonly disabled?: boolean;
    readonly probing?: boolean;
    readonly reloading?: boolean;
    readonly probe?: PerceiveProbeResponse | null;
    readonly actionError?: string | null;
    readonly reloadForm?: PerceiveReloadFormInput;
}
/** Options wiring a [`PerceiveSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface PerceiveDeclarativeViewProviderOptions {
    readonly store: PerceiveSummaryStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: PerceiveConfigUpdateRequest) => void | PerceiveConfigView | Promise<void | PerceiveConfigView>;
    readonly onProbe?: () => void | PerceiveProbeResponse | Promise<void | PerceiveProbeResponse>;
    readonly onReloadCalibration?: (request: PerceiveCalibrationReloadRequest) => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative settings view for the Perceive extension. */
export declare function buildPerceiveSettingsView(state: PerceiveViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`PerceiveSummaryStore`]. */
export declare function createPerceiveDeclarativeViewProvider(options: PerceiveDeclarativeViewProviderOptions): DeclarativeViewProvider;
