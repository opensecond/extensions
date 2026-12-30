import type {
  OnboardingOpenStepResponse,
  OnboardingSeedResponse,
  OnboardingStateResponse,
  OnboardingStepAction,
  OnboardingStepActionRequest,
  OnboardingStepId,
} from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/** Creates a typed, zero-I/O Onboarding API client backed by the host-injected HTTP port (`/api/onboarding/*`). */
export function createOnboardingClient(http: HostHttpClient) {
  return {
    getState(signal?: AbortSignal): Promise<OnboardingStateResponse> {
      return signal
        ? http.get<OnboardingStateResponse>("/api/onboarding", { signal })
        : http.get<OnboardingStateResponse>("/api/onboarding");
    },
    seed(): Promise<OnboardingSeedResponse> {
      return http.post<OnboardingSeedResponse>("/api/onboarding/seed", {});
    },
    openStep(stepId: OnboardingStepId): Promise<OnboardingOpenStepResponse> {
      return http.post<OnboardingOpenStepResponse>(`/api/onboarding/steps/${stepId}/open`, {});
    },
    applyStepAction(stepId: OnboardingStepId, action: OnboardingStepAction): Promise<OnboardingStateResponse> {
      const body: OnboardingStepActionRequest = { action };
      return http.post<OnboardingStateResponse>(`/api/onboarding/steps/${stepId}`, body);
    },
    dismiss(): Promise<OnboardingStateResponse> {
      return http.post<OnboardingStateResponse>("/api/onboarding/dismiss", {});
    },
  };
}

/** Typed Onboarding API client returned by [`createOnboardingClient`]. */
export type OnboardingClient = ReturnType<typeof createOnboardingClient>;
