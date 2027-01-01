export {
  BRIEFINGS_DESKTOP_ACTIVATION_EVENTS,
  BRIEFINGS_DESKTOP_UI_SLOTS,
  BRIEFINGS_PLUGIN_ID,
  createBriefingsDesktopManifest,
  createBriefingsManifest,
} from "./manifest.js";
export { createBriefingsClient, type BriefingsClient } from "./api.js";
export {
  countBriefingsPendingReviews,
  formatBriefingsActivePrepsLabel,
  formatBriefingsDigestKindLabel,
  formatBriefingsLastNightlyLabel,
  formatBriefingsPrepSubtitle,
  formatBriefingsSidebarStatusLabel,
  hasActiveBriefingsPreps,
} from "./model.js";
export { createBriefingsSummaryStore, type BriefingsSummarySnapshot, type BriefingsSummaryStore } from "./store.js";
export { createBriefingsExtension, type BriefingsExtensionAdapters, type BriefingsExtensionSlotRegistration } from "./plugin.js";
export {
  BRIEFINGS_VIEW_ACTIONS,
  buildBriefingsSettingsView,
  buildBriefingsSidebarView,
  createBriefingsDeclarativeViewProvider,
  mapBriefingsSidebarNodeTestId,
  type BriefingsDeclarativeViewProviderOptions,
  type BriefingsViewActionId,
  type BriefingsViewState,
  type BriefingsViewSurface,
} from "./view.js";
