import type { BriefingsConfigUpdateRequest, BriefingsConfigView, BriefingsDigestResponse, BriefingsPrepView } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { BriefingsSummarySnapshot, BriefingsSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Briefings declarative views. */
export declare const BRIEFINGS_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly generateDigest: "generate_digest";
    readonly toggleMeetingPrep: "toggle_meeting_prep";
    readonly toggleNightlyReview: "toggle_nightly_review";
    readonly toggleReportDigest: "toggle_report_digest";
    readonly openSettings: "open_settings";
    readonly openPrep: "open_prep";
};
/** Union of action IDs emitted by Briefings declarative views. */
export type BriefingsViewActionId = (typeof BRIEFINGS_VIEW_ACTIONS)[keyof typeof BRIEFINGS_VIEW_ACTIONS];
/** Supported declarative view surfaces for the Briefings extension. */
export type BriefingsViewSurface = "settings" | "sidebar";
/** Pure snapshot input accepted by Briefings declarative view builders. */
export interface BriefingsViewState extends BriefingsSummarySnapshot {
    readonly disabled?: boolean;
    readonly generatingDigest?: boolean;
    readonly digestPreview?: BriefingsDigestResponse | null;
}
/** Options wiring a [`BriefingsSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface BriefingsDeclarativeViewProviderOptions {
    readonly store: BriefingsSummaryStore;
    readonly surface?: BriefingsViewSurface;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateConfig?: (patch: BriefingsConfigUpdateRequest) => void | BriefingsConfigView | Promise<void | BriefingsConfigView>;
    readonly onGenerateDigest?: () => void | BriefingsDigestResponse | Promise<void | BriefingsDigestResponse>;
    readonly onOpenSettings?: () => void | Promise<void>;
    readonly onOpenPrep?: (prep: BriefingsPrepView) => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative settings view for the Briefings extension. */
export declare function buildBriefingsSettingsView(state: BriefingsViewState): ExtensionViewDocument;
/** Builds a pure JSON-serializable declarative sidebar section for the Briefings extension. */
export declare function buildBriefingsSidebarView(state: BriefingsViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`BriefingsSummaryStore`]. */
export declare function createBriefingsDeclarativeViewProvider(options: BriefingsDeclarativeViewProviderOptions): DeclarativeViewProvider;
/** Maps a Briefings sidebar declarative node ID to its stable host test ID. */
export declare function mapBriefingsSidebarNodeTestId(nodeId: string): string;
