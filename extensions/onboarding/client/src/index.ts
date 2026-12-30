export { ONBOARDING_PLUGIN_ID, createOnboardingManifest } from "./manifest.js";
export { createOnboardingClient, type OnboardingClient } from "./api.js";
export {
  canResetOnboardingStep,
  canSkipOnboardingStep,
  formatOnboardingProgressLabel,
  formatOnboardingStageSummary,
  formatOnboardingStepStatus,
  getNextOnboardingStep,
  getOnboardingProgressPercent,
  getOnboardingStageTone,
  getOnboardingStepTone,
  getRemainingOnboardingSteps,
  type OnboardingBadgeTone,
} from "./model.js";
export { createOnboardingStore, type OnboardingSnapshot, type OnboardingStore } from "./store.js";
export { createOnboardingExtension, type OnboardingExtensionAdapters, type OnboardingExtensionSlotRegistration } from "./plugin.js";
export {
  ONBOARDING_VIEW_ACTIONS,
  buildOnboardingView,
  createOnboardingDeclarativeViewProvider,
  type OnboardingDeclarativeViewProviderOptions,
  type OnboardingViewActionId,
  type OnboardingViewState,
} from "./view.js";
