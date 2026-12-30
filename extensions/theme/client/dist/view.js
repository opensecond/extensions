import { formatAppearanceLabel, formatThemeContrastLabel, getThemeContrastTone, isThemeAppearance, isThemeChatStyle, isThemeContrastMode, isThemeDensity, isThemeFont, isThemeRadius, normalizeHexColor, } from "./model.js";
/** Canonical action IDs emitted by Theme declarative views. */
export const THEME_VIEW_ACTIONS = {
    refresh: "refresh",
    setAppearance: "set_appearance",
    setPreset: "set_preset",
    setAccentDraft: "set_accent_draft",
    applyAccent: "apply_accent",
    resetAccent: "reset_accent",
    setEmberTint: "set_ember_tint",
    setDensity: "set_density",
    setRadius: "set_radius",
    setFont: "set_font",
    setContrast: "set_contrast",
    setChatStyle: "set_chat_style",
};
/** Builds a pure JSON-serializable declarative settings view for the Theme extension. */
export function buildThemeSettingsView(state) {
    const { page, loading, saving, error, accentDraft, validationError = null } = state;
    const controlsDisabled = Boolean(state.disabled) || !page || saving;
    const choice = page?.choice;
    const nodes = [];
    if (error) {
        nodes.push({
            kind: "notice",
            id: "theme-error",
            tone: "danger",
            title: "Could not load theme settings",
            body: error,
            action: { id: THEME_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
        });
    }
    else if (!page && loading) {
        nodes.push({
            kind: "notice",
            id: "theme-loading",
            tone: "neutral",
            title: "Loading theme settings…",
        });
    }
    if (validationError) {
        nodes.push({
            kind: "notice",
            id: "theme-validation-error",
            tone: "warn",
            title: "Invalid accent color",
            body: validationError,
        });
    }
    const appearanceChildren = [
        {
            kind: "field",
            id: "theme-appearance",
            label: "Appearance",
            fieldKind: "select",
            value: choice?.appearance ?? "system",
            options: [
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
            ],
            disabled: controlsDisabled,
            actionId: THEME_VIEW_ACTIONS.setAppearance,
        },
    ];
    if (page && page.presets.length > 0) {
        appearanceChildren.push({
            kind: "field",
            id: "theme-preset",
            label: "Preset palette",
            fieldKind: "select",
            value: choice?.preset ?? page.presets[0]?.id ?? "monochrome",
            options: page.presets.map((preset) => ({ value: preset.id, label: preset.name })),
            disabled: controlsDisabled,
            actionId: THEME_VIEW_ACTIONS.setPreset,
        });
    }
    if (page) {
        appearanceChildren.push({
            kind: "metric_row",
            id: "theme-contrast-summary",
            label: "Accent contrast",
            value: page.contrast.aa ? "WCAG AA" : "Below AA",
            detail: formatThemeContrastLabel(page),
            tone: getThemeContrastTone(page),
        });
    }
    nodes.push({
        kind: "section",
        id: "theme-overview",
        title: "Appearance",
        subtitle: "Synced color palette, appearance mode, and accessibility contrast across devices.",
        badge: choice ? formatAppearanceLabel(choice.appearance) : "Pending",
        action: { id: THEME_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
        children: appearanceChildren,
    });
    if (page && choice) {
        const styleChildren = [
            {
                kind: "field",
                id: "theme-accent",
                label: "Custom accent (#RRGGBB)",
                fieldKind: "text",
                value: accentDraft ?? choice.accent ?? "",
                placeholder: page.tokens.light.accent,
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setAccentDraft,
            },
            {
                kind: "action_row",
                id: "theme-accent-actions",
                actions: [
                    {
                        id: THEME_VIEW_ACTIONS.applyAccent,
                        label: "Apply accent",
                        variant: "primary",
                        disabled: controlsDisabled,
                        loading: saving,
                    },
                    {
                        id: THEME_VIEW_ACTIONS.resetAccent,
                        label: "Use preset accent",
                        variant: "ghost",
                        disabled: controlsDisabled || choice.accent == null,
                    },
                ],
            },
            {
                kind: "field",
                id: "theme-density",
                label: "Density",
                fieldKind: "select",
                value: choice.density ?? "comfortable",
                options: [
                    { value: "compact", label: "Compact" },
                    { value: "comfortable", label: "Comfortable" },
                    { value: "spacious", label: "Spacious" },
                ],
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setDensity,
            },
            {
                kind: "field",
                id: "theme-radius",
                label: "Corner radius",
                fieldKind: "select",
                value: choice.radius ?? "balanced",
                options: [
                    { value: "sharp", label: "Sharp" },
                    { value: "balanced", label: "Balanced" },
                    { value: "rounded", label: "Rounded" },
                ],
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setRadius,
            },
            {
                kind: "field",
                id: "theme-font",
                label: "Font",
                fieldKind: "select",
                value: choice.font ?? "sans",
                options: [
                    { value: "sans", label: "Sans" },
                    { value: "geometric", label: "Geometric" },
                    { value: "editorial", label: "Editorial" },
                    { value: "mono", label: "Mono" },
                ],
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setFont,
            },
            {
                kind: "field",
                id: "theme-contrast",
                label: "Contrast",
                fieldKind: "select",
                value: choice.contrast ?? "standard",
                options: [
                    { value: "standard", label: "Standard" },
                    { value: "high", label: "High" },
                ],
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setContrast,
            },
            {
                kind: "field",
                id: "theme-chat-style",
                label: "Chat style",
                fieldKind: "select",
                value: choice.chatStyle ?? "open",
                options: [
                    { value: "open", label: "Open" },
                    { value: "bubbles", label: "Bubbles" },
                ],
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setChatStyle,
            },
        ];
        if (page.tints && page.tints.length > 0) {
            styleChildren.push({
                kind: "field",
                id: "theme-ember-tint",
                label: "Ember tint",
                fieldKind: "select",
                value: choice.emberTint ?? page.tints[0]?.id ?? "ember",
                options: page.tints.map((tint) => ({ value: tint.id, label: tint.name })),
                disabled: controlsDisabled,
                actionId: THEME_VIEW_ACTIONS.setEmberTint,
            });
        }
        nodes.push({
            kind: "section",
            id: "theme-customization",
            title: "Accent & Layout",
            children: styleChildren,
        });
    }
    return {
        id: "theme.settings",
        title: "Theme",
        nodes,
    };
}
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`ThemeStore`]. */
export function createThemeDeclarativeViewProvider(options) {
    const { store, disabled = false, getHttp, onRefresh, onUpdateTheme } = options;
    const localListeners = new Set();
    let stateVersion = 0;
    let accentDraft;
    let validationError = null;
    let cachedSnapshot = null;
    let cachedVersion = -1;
    let cachedViewDoc = null;
    const notifyLocal = () => {
        stateVersion += 1;
        for (const listener of [...localListeners]) {
            listener();
        }
    };
    const getDocument = () => {
        const snap = store.getSnapshot();
        if (cachedSnapshot === snap && cachedVersion === stateVersion && cachedViewDoc !== null) {
            return cachedViewDoc;
        }
        const nextDoc = buildThemeSettingsView({
            ...snap,
            ...(disabled ? { disabled: true } : {}),
            ...(accentDraft !== undefined ? { accentDraft } : {}),
            validationError,
        });
        cachedSnapshot = snap;
        cachedVersion = stateVersion;
        cachedViewDoc = nextDoc;
        return nextDoc;
    };
    const applyThemeChange = async (change) => {
        validationError = null;
        if (onUpdateTheme) {
            const updated = await onUpdateTheme(change);
            if (updated) {
                store.setPage(updated);
            }
            notifyLocal();
            return;
        }
        const http = getHttp?.();
        if (!http)
            return;
        await store.setTheme(change, http);
    };
    const onAction = (event) => {
        switch (event.actionId) {
            case THEME_VIEW_ACTIONS.refresh: {
                if (onRefresh)
                    return onRefresh();
                const http = getHttp?.();
                return http ? store.refresh(http) : undefined;
            }
            case THEME_VIEW_ACTIONS.setAppearance: {
                if (typeof event.value !== "string" || !isThemeAppearance(event.value))
                    return;
                return applyThemeChange({ appearance: event.value });
            }
            case THEME_VIEW_ACTIONS.setPreset: {
                if (typeof event.value !== "string" || event.value.trim().length === 0)
                    return;
                return applyThemeChange({ preset: event.value.trim().toLowerCase() });
            }
            case THEME_VIEW_ACTIONS.setAccentDraft: {
                if (typeof event.value !== "string")
                    return;
                accentDraft = event.value;
                validationError = null;
                notifyLocal();
                return;
            }
            case THEME_VIEW_ACTIONS.applyAccent: {
                const raw = accentDraft ?? "";
                const normalized = normalizeHexColor(raw);
                if (!normalized) {
                    validationError = "Enter a valid #RGB or #RRGGBB hex color.";
                    notifyLocal();
                    return;
                }
                accentDraft = normalized;
                return applyThemeChange({ accent: normalized });
            }
            case THEME_VIEW_ACTIONS.resetAccent: {
                accentDraft = undefined;
                return applyThemeChange({ accent: null });
            }
            case THEME_VIEW_ACTIONS.setEmberTint: {
                if (typeof event.value !== "string" || event.value.trim().length === 0)
                    return;
                return applyThemeChange({ emberTint: event.value.trim().toLowerCase() });
            }
            case THEME_VIEW_ACTIONS.setDensity: {
                if (typeof event.value !== "string" || !isThemeDensity(event.value))
                    return;
                return applyThemeChange({ density: event.value });
            }
            case THEME_VIEW_ACTIONS.setRadius: {
                if (typeof event.value !== "string" || !isThemeRadius(event.value))
                    return;
                return applyThemeChange({ radius: event.value });
            }
            case THEME_VIEW_ACTIONS.setFont: {
                if (typeof event.value !== "string" || !isThemeFont(event.value))
                    return;
                return applyThemeChange({ font: event.value });
            }
            case THEME_VIEW_ACTIONS.setContrast: {
                if (typeof event.value !== "string" || !isThemeContrastMode(event.value))
                    return;
                return applyThemeChange({ contrast: event.value });
            }
            case THEME_VIEW_ACTIONS.setChatStyle: {
                if (typeof event.value !== "string" || !isThemeChatStyle(event.value))
                    return;
                return applyThemeChange({ chatStyle: event.value });
            }
            default:
                return;
        }
    };
    return {
        subscribe(listener) {
            const unsubStore = store.subscribe(listener);
            localListeners.add(listener);
            return () => {
                unsubStore();
                localListeners.delete(listener);
            };
        },
        getDocument,
        onAction,
    };
}
