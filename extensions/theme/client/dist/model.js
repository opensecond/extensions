/** Supported appearance modes matching the server contract. */
export const THEME_APPEARANCES = ["system", "light", "dark"];
/** Supported spacing density options matching the server contract. */
export const THEME_DENSITIES = ["compact", "comfortable", "spacious"];
/** Supported corner radius options matching the server contract. */
export const THEME_RADII = ["sharp", "balanced", "rounded"];
/** Supported UI font families matching the server contract. */
export const THEME_FONTS = ["sans", "geometric", "editorial", "mono"];
/** Supported contrast modes matching the server contract. */
export const THEME_CONTRAST_MODES = ["standard", "high"];
/** Supported chat framing styles matching the server contract. */
export const THEME_CHAT_STYLES = ["open", "bubbles"];
const HEX_COLOR_RE = /^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
/** Validates a `#RGB` or `#RRGGBB` hex color (leading `#` optional, surrounding whitespace allowed). */
export function isValidHexColor(raw) {
    return HEX_COLOR_RE.test(raw.trim());
}
/** Normalizes a valid hex color to lowercase `#RRGGBB`, or returns `null` when invalid. */
export function normalizeHexColor(raw) {
    const trimmed = raw.trim();
    if (!HEX_COLOR_RE.test(trimmed))
        return null;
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
export function isThemeAppearance(value) {
    return THEME_APPEARANCES.includes(value);
}
/** Type guard checking whether a string is a valid [`ThemeDensity`]. */
export function isThemeDensity(value) {
    return THEME_DENSITIES.includes(value);
}
/** Type guard checking whether a string is a valid [`ThemeRadius`]. */
export function isThemeRadius(value) {
    return THEME_RADII.includes(value);
}
/** Type guard checking whether a string is a valid [`ThemeFont`]. */
export function isThemeFont(value) {
    return THEME_FONTS.includes(value);
}
/** Type guard checking whether a string is a valid [`ThemeContrastMode`]. */
export function isThemeContrastMode(value) {
    return THEME_CONTRAST_MODES.includes(value);
}
/** Type guard checking whether a string is a valid [`ThemeChatStyle`]. */
export function isThemeChatStyle(value) {
    return THEME_CHAT_STYLES.includes(value);
}
/** Formats an appearance value as a human-readable label. */
export function formatAppearanceLabel(appearance) {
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
export function findThemePreset(page, presetId) {
    return page.presets.find((preset) => preset.id === presetId);
}
/** Formats WCAG contrast ratio summary across light and dark appearances. */
export function formatThemeContrastLabel(page) {
    return `Light ${page.contrast.light.accentOnBackground.toFixed(1)}:1 · Dark ${page.contrast.dark.accentOnBackground.toFixed(1)}:1`;
}
/** Maps a theme contrast AA result to its badge tone. */
export function getThemeContrastTone(page) {
    return page.contrast.aa ? "success" : "warn";
}
/** Extracts a clean [`ThemePage`] from a [`ThemeSetReply`]. */
export function toThemePage(reply) {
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
