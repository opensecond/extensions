import type {
  Appearance,
  ThemeChatStyle,
  ThemeContrastMode,
  ThemeDensity,
  ThemeFont,
  ThemePage,
  ThemePreset,
  ThemeRadius,
  ThemeSetReply,
} from "@opensecond/api-types";

/** Visual tone hints for Theme contrast and status badges. */
export type ThemeBadgeTone = "success" | "warn" | "neutral";

/** Supported appearance modes matching the server contract. */
export const THEME_APPEARANCES: readonly Appearance[] = ["system", "light", "dark"];

/** Supported spacing density options matching the server contract. */
export const THEME_DENSITIES: readonly ThemeDensity[] = ["compact", "comfortable", "spacious"];

/** Supported corner radius options matching the server contract. */
export const THEME_RADII: readonly ThemeRadius[] = ["sharp", "balanced", "rounded"];

/** Supported UI font families matching the server contract. */
export const THEME_FONTS: readonly ThemeFont[] = ["sans", "geometric", "editorial", "mono"];

/** Supported contrast modes matching the server contract. */
export const THEME_CONTRAST_MODES: readonly ThemeContrastMode[] = ["standard", "high"];

/** Supported chat framing styles matching the server contract. */
export const THEME_CHAT_STYLES: readonly ThemeChatStyle[] = ["open", "bubbles"];

const HEX_COLOR_RE = /^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Validates a `#RGB` or `#RRGGBB` hex color (leading `#` optional, surrounding whitespace allowed). */
export function isValidHexColor(raw: string): boolean {
  return HEX_COLOR_RE.test(raw.trim());
}

/** Normalizes a valid hex color to lowercase `#RRGGBB`, or returns `null` when invalid. */
export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  const digits = (trimmed.startsWith("#") ? trimmed.slice(1) : trimmed).toLowerCase();
  if (digits.length === 3) {
    const r = digits[0] ?? "";
    const g = digits[1] ?? "";
    const b = digits[2] ?? "";
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return `#${digits}`;
}

/** Type guard checking whether a string is a valid [`Appearance`]. */
export function isThemeAppearance(value: string): value is Appearance {
  return (THEME_APPEARANCES as readonly string[]).includes(value);
}

/** Type guard checking whether a string is a valid [`ThemeDensity`]. */
export function isThemeDensity(value: string): value is ThemeDensity {
  return (THEME_DENSITIES as readonly string[]).includes(value);
}

/** Type guard checking whether a string is a valid [`ThemeRadius`]. */
export function isThemeRadius(value: string): value is ThemeRadius {
  return (THEME_RADII as readonly string[]).includes(value);
}

/** Type guard checking whether a string is a valid [`ThemeFont`]. */
export function isThemeFont(value: string): value is ThemeFont {
  return (THEME_FONTS as readonly string[]).includes(value);
}

/** Type guard checking whether a string is a valid [`ThemeContrastMode`]. */
export function isThemeContrastMode(value: string): value is ThemeContrastMode {
  return (THEME_CONTRAST_MODES as readonly string[]).includes(value);
}

/** Type guard checking whether a string is a valid [`ThemeChatStyle`]. */
export function isThemeChatStyle(value: string): value is ThemeChatStyle {
  return (THEME_CHAT_STYLES as readonly string[]).includes(value);
}

/** Formats an appearance value as a human-readable label. */
export function formatAppearanceLabel(appearance: Appearance): string {
  switch (appearance) {
    case "system":
      return "System";
    case "light":
      return "Light";
    case "dark":
      return "Dark";
  }
}

/** Finds a preset definition by id within a loaded [`ThemePage`]. */
export function findThemePreset(page: Pick<ThemePage, "presets">, presetId: string): ThemePreset | undefined {
  return page.presets.find((preset) => preset.id === presetId);
}

/** Formats WCAG contrast ratio summary across light and dark appearances. */
export function formatThemeContrastLabel(page: Pick<ThemePage, "contrast">): string {
  return `Light ${page.contrast.light.accentOnBackground.toFixed(1)}:1 · Dark ${page.contrast.dark.accentOnBackground.toFixed(1)}:1`;
}

/** Maps a theme contrast AA result to its badge tone. */
export function getThemeContrastTone(page: Pick<ThemePage, "contrast">): ThemeBadgeTone {
  return page.contrast.aa ? "success" : "warn";
}

/** Extracts a clean [`ThemePage`] from a [`ThemeSetReply`]. */
export function toThemePage(reply: ThemeSetReply): ThemePage {
  return {
    version: reply.version,
    choice: reply.choice,
    tokens: reply.tokens,
    contrast: reply.contrast,
    presets: reply.presets,
    names: reply.names,
    ...(reply.tints !== undefined ? { tints: reply.tints } : {}),
  };
}
