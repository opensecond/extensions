export { HEALTH_PLUGIN_ID, createHealthManifest } from "./manifest.js";
export { createHealthClient, type HealthClient } from "./api.js";
export { formatHealthExerciseLabel, formatHealthStepsLabel, hasTodayHealthActivity } from "./model.js";
export { createHealthSummaryStore, type HealthSummarySnapshot, type HealthSummaryStore } from "./store.js";
export { createHealthExtension, type HealthExtensionAdapters, type HealthExtensionSlotRegistration } from "./plugin.js";
export {
  HEALTH_VIEW_ACTIONS,
  buildHealthSettingsView,
  buildHealthSidebarView,
  createHealthDeclarativeViewProvider,
  type HealthDeclarativeViewProviderOptions,
  type HealthViewActionId,
  type HealthViewState,
  type HealthViewSurface,
} from "./view.js";
