export {
  THEME_DESKTOP_ACTIVATION_EVENTS,
  THEME_DESKTOP_UI_SLOTS,
  THEME_PLUGIN_ID,
  createThemeDesktopManifest,
  createThemeManifest,
} from "./manifest.js";
export { createThemeClient, type ThemeClient } from "./api.js";
export {
  THEME_APPEARANCES,
  THEME_CHAT_STYLES,
  THEME_CONTRAST_MODES,
  THEME_DENSITIES,
  THEME_FONTS,
  THEME_RADII,
  findThemePreset,
  formatAppearanceLabel,
  formatThemeContrastLabel,
  getThemeContrastTone,
  isThemeAppearance,
  isThemeChatStyle,
  isThemeContrastMode,
  isThemeDensity,
  isThemeFont,
  isThemeRadius,
  isValidHexColor,
  normalizeHexColor,
  toThemePage,
  type ThemeBadgeTone,
} from "./model.js";
export { createThemeStore, type ThemeSnapshot, type ThemeStore } from "./store.js";
export { createThemeExtension, type ThemeExtensionAdapters, type ThemeExtensionSlotRegistration } from "./plugin.js";
export {
  THEME_VIEW_ACTIONS,
  buildThemeSettingsView,
  createThemeDeclarativeViewProvider,
  type ThemeDeclarativeViewProviderOptions,
  type ThemeViewActionId,
  type ThemeViewState,
} from "./view.js";
