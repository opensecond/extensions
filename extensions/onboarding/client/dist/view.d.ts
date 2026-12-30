import type { OnboardingStateResponse, OnboardingStepAction, OnboardingStepId } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { OnboardingSnapshot, OnboardingStore } from "./store.js";
/** Canonical action IDs emitted by Onboarding declarative views. */
export declare const ONBOARDING_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly openStep: "open_step";
    readonly skipStep: "skip_step";
    readonly ackStep: "ack_step";
    readonly resetStep: "reset_step";
    readonly dismiss: "dismiss";
};
/** Union of action IDs emitted by Onboarding declarative views. */
export type OnboardingViewActionId = (typeof ONBOARDING_VIEW_ACTIONS)[keyof typeof ONBOARDING_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildOnboardingView`]. */
export interface OnboardingViewState extends OnboardingSnapshot {
    readonly disabled?: boolean;
}
/** Options wiring an [`OnboardingStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface OnboardingDeclarativeViewProviderOptions {
    readonly store: OnboardingStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onOpenStep?: (stepId: OnboardingStepId) => void | Promise<void>;
    readonly onStepAction?: (stepId: OnboardingStepId, action: OnboardingStepAction) => void | OnboardingStateResponse | Promise<void | OnboardingStateResponse>;
    readonly onDismiss?: () => void | OnboardingStateResponse | Promise<void | OnboardingStateResponse>;
}
/** Builds a pure JSON-serializable declarative checklist view for the Onboarding extension. */
export declare function buildOnboardingView(state: OnboardingViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by an [`OnboardingStore`]. */
export declare function createOnboardingDeclarativeViewProvider(options: OnboardingDeclarativeViewProviderOptions): DeclarativeViewProvider;
