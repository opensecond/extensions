import type { OnboardingOpenStepResponse, OnboardingSeedResponse, OnboardingStateResponse, OnboardingStepAction, OnboardingStepId } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Immutable snapshot emitted by [`OnboardingStore`]. */
export interface OnboardingSnapshot {
    readonly state: OnboardingStateResponse | null;
    readonly loading: boolean;
    readonly mutating: boolean;
    readonly error: string | null;
}
/** Framework-neutral external store caching the workspace First Steps onboarding checklist. */
export interface OnboardingStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): OnboardingSnapshot;
    shouldFetch(http: HostHttpClient): boolean;
    refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
    applyStepAction(stepId: OnboardingStepId, action: OnboardingStepAction, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
    skipStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
    ackStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
    resetStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
    openStep(stepId: OnboardingStepId, httpOverride?: HostHttpClient): Promise<OnboardingOpenStepResponse | null>;
    seed(httpOverride?: HostHttpClient): Promise<OnboardingSeedResponse | null>;
    dismiss(httpOverride?: HostHttpClient): Promise<OnboardingStateResponse | null>;
    setState(state: OnboardingStateResponse): void;
    reset(): void;
}
/** Creates a deduplicating, generation-guarded store for `/api/onboarding/*`. */
export declare function createOnboardingStore(getHttp?: () => HostHttpClient | undefined): OnboardingStore;
