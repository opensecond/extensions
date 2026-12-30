import type { Appearance, ThemeChatStyle, ThemeContrastMode, ThemeDensity, ThemeFont, ThemePage, ThemePreset, ThemeRadius, ThemeSetReply } from "@opensecond/api-types";
/** Visual tone hints for Theme contrast and status badges. */
export type ThemeBadgeTone = "success" | "warn" | "neutral";
/** Supported appearance modes matching the server contract. */
export declare const THEME_APPEARANCES: readonly Appearance[];
/** Supported spacing density options matching the server contract. */
export declare const THEME_DENSITIES: readonly ThemeDensity[];
/** Supported corner radius options matching the server contract. */
export declare const THEME_RADII: readonly ThemeRadius[];
/** Supported UI font families matching the server contract. */
export declare const THEME_FONTS: readonly ThemeFont[];
/** Supported contrast modes matching the server contract. */
export declare const THEME_CONTRAST_MODES: readonly ThemeContrastMode[];
/** Supported chat framing styles matching the server contract. */
export declare const THEME_CHAT_STYLES: readonly ThemeChatStyle[];
/** Validates a `#RGB` or `#RRGGBB` hex color (leading `#` optional, surrounding whitespace allowed). */
export declare function isValidHexColor(raw: string): boolean;
/** Normalizes a valid hex color to lowercase `#RRGGBB`, or returns `null` when invalid. */
export declare function normalizeHexColor(raw: string): string | null;
/** Type guard checking whether a string is a valid [`Appearance`]. */
export declare function isThemeAppearance(value: string): value is Appearance;
/** Type guard checking whether a string is a valid [`ThemeDensity`]. */
export declare function isThemeDensity(value: string): value is ThemeDensity;
/** Type guard checking whether a string is a valid [`ThemeRadius`]. */
export declare function isThemeRadius(value: string): value is ThemeRadius;
/** Type guard checking whether a string is a valid [`ThemeFont`]. */
export declare function isThemeFont(value: string): value is ThemeFont;
/** Type guard checking whether a string is a valid [`ThemeContrastMode`]. */
export declare function isThemeContrastMode(value: string): value is ThemeContrastMode;
/** Type guard checking whether a string is a valid [`ThemeChatStyle`]. */
export declare function isThemeChatStyle(value: string): value is ThemeChatStyle;
/** Formats an appearance value as a human-readable label. */
export declare function formatAppearanceLabel(appearance: Appearance): string;
/** Finds a preset definition by id within a loaded [`ThemePage`]. */
export declare function findThemePreset(page: Pick<ThemePage, "presets">, presetId: string): ThemePreset | undefined;
/** Formats WCAG contrast ratio summary across light and dark appearances. */
export declare function formatThemeContrastLabel(page: Pick<ThemePage, "contrast">): string;
/** Maps a theme contrast AA result to its badge tone. */
export declare function getThemeContrastTone(page: Pick<ThemePage, "contrast">): ThemeBadgeTone;
/** Extracts a clean [`ThemePage`] from a [`ThemeSetReply`]. */
export declare function toThemePage(reply: ThemeSetReply): ThemePage;
