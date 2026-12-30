/** Creates a typed, zero-I/O Onboarding API client backed by the host-injected HTTP port (`/api/onboarding/*`). */
export function createOnboardingClient(http) {
    return {
        getState(signal) {
            return signal
                ? http.get("/api/onboarding", { signal })
                : http.get("/api/onboarding");
        },
        seed() {
            return http.post("/api/onboarding/seed", {});
        },
        openStep(stepId) {
            return http.post(`/api/onboarding/steps/${stepId}/open`, {});
        },
        applyStepAction(stepId, action) {
            const body = { action };
            return http.post(`/api/onboarding/steps/${stepId}`, body);
        },
        dismiss() {
            return http.post("/api/onboarding/dismiss", {});
        },
    };
}
