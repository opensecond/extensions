import type { OnboardingOpenStepResponse, OnboardingSeedResponse, OnboardingStateResponse, OnboardingStepAction, OnboardingStepId } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Onboarding API client backed by the host-injected HTTP port (`/api/onboarding/*`). */
export declare function createOnboardingClient(http: HostHttpClient): {
    getState(signal?: AbortSignal): Promise<OnboardingStateResponse>;
    seed(): Promise<OnboardingSeedResponse>;
    openStep(stepId: OnboardingStepId): Promise<OnboardingOpenStepResponse>;
    applyStepAction(stepId: OnboardingStepId, action: OnboardingStepAction): Promise<OnboardingStateResponse>;
    dismiss(): Promise<OnboardingStateResponse>;
};
/** Typed Onboarding API client returned by [`createOnboardingClient`]. */
export type OnboardingClient = ReturnType<typeof createOnboardingClient>;
