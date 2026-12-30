export { COMPACT_PLUGIN_ID, createCompactManifest } from "./manifest.js";
export { createCompactClient, type CompactClient, type CompactWindowQuery } from "./api.js";
export {
  formatCompactPercent,
  formatCompactSavingsLabel,
  formatCompactTokens,
  formatCompactUsd,
  formatShadowGateLabel,
  formatShadowGateSamplesLabel,
  getCompactModeTone,
  getCompactReceiptTone,
  type CompactBadgeTone,
} from "./model.js";
export { createCompactSummaryStore, type CompactSummarySnapshot, type CompactSummaryStore } from "./store.js";
export { createCompactExtension, type CompactExtensionAdapters, type CompactExtensionSlotRegistration } from "./plugin.js";
export {
  COMPACT_VIEW_ACTIONS,
  buildCompactSettingsView,
  createCompactDeclarativeViewProvider,
  type CompactDeclarativeViewProviderOptions,
  type CompactViewActionId,
  type CompactViewFormDraft,
  type CompactViewState,
} from "./view.js";
