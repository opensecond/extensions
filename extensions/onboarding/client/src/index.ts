export {
  ONBOARDING_DESKTOP_ACTIVATION_EVENTS,
  ONBOARDING_DESKTOP_ROUTES,
  ONBOARDING_DESKTOP_ROUTE_IDS,
  ONBOARDING_DESKTOP_UI_SLOTS,
  ONBOARDING_PAGE_ROUTE_ID,
  ONBOARDING_PLUGIN_ID,
  createOnboardingDesktopManifest,
  createOnboardingManifest,
  type OnboardingDesktopRouteId,
} from "./manifest.js";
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
export {
  createOnboardingExtension,
  type OnboardingExtensionAdapters,
  type OnboardingExtensionRouteLoaders,
  type OnboardingExtensionSlotRegistration,
} from "./plugin.js";
export {
  ONBOARDING_VIEW_ACTIONS,
  buildOnboardingView,
  createOnboardingDeclarativeViewProvider,
  type OnboardingDeclarativeViewProviderOptions,
  type OnboardingViewActionId,
  type OnboardingViewState,
} from "./view.js";
