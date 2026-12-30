import type { ThemeChange, ThemePage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { ThemeSnapshot, ThemeStore } from "./store.js";
/** Canonical action IDs emitted by Theme declarative views. */
export declare const THEME_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly setAppearance: "set_appearance";
    readonly setPreset: "set_preset";
    readonly setAccentDraft: "set_accent_draft";
    readonly applyAccent: "apply_accent";
    readonly resetAccent: "reset_accent";
    readonly setEmberTint: "set_ember_tint";
    readonly setDensity: "set_density";
    readonly setRadius: "set_radius";
    readonly setFont: "set_font";
    readonly setContrast: "set_contrast";
    readonly setChatStyle: "set_chat_style";
};
/** Union of action IDs emitted by Theme declarative views. */
export type ThemeViewActionId = (typeof THEME_VIEW_ACTIONS)[keyof typeof THEME_VIEW_ACTIONS];
/** Pure snapshot input accepted by [`buildThemeSettingsView`]. */
export interface ThemeViewState extends ThemeSnapshot {
    readonly disabled?: boolean;
    readonly accentDraft?: string;
    readonly validationError?: string | null;
}
/** Options wiring a [`ThemeStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface ThemeDeclarativeViewProviderOptions {
    readonly store: ThemeStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onUpdateTheme?: (change: ThemeChange) => void | ThemePage | Promise<void | ThemePage>;
}
/** Builds a pure JSON-serializable declarative settings view for the Theme extension. */
export declare function buildThemeSettingsView(state: ThemeViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`ThemeStore`]. */
export declare function createThemeDeclarativeViewProvider(options: ThemeDeclarativeViewProviderOptions): DeclarativeViewProvider;
