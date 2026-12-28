import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
/** Desktop CSS variable references backed by Morning semantic design tokens. */
export const DESKTOP_TOKENS = {
    bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
    surfaceRaised: `var(--eh-surface-raised, ${LIGHT_COLORS.surfaceL3})`,
    cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL1})`,
    borderSubtle: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
    border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
    text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
    textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
    textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
    scrim: `var(--eh-scrim, ${LIGHT_COLORS.bgScrim})`,
    cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
    ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
    success: `var(--eh-success, ${LIGHT_COLORS.statusSuccess})`,
    successSoft: `var(--eh-success-soft, ${LIGHT_COLORS.statusSuccessBg})`,
    successText: `var(--eh-success-text, ${LIGHT_COLORS.statusSuccessText})`,
    warn: `var(--eh-warn, ${LIGHT_COLORS.statusWarning})`,
    warnSoft: `var(--eh-warn-soft, ${LIGHT_COLORS.statusWarningBg})`,
    warnText: `var(--eh-warn-text, ${LIGHT_COLORS.statusWarningText})`,
    danger: `var(--eh-danger, ${LIGHT_COLORS.statusError})`,
    dangerSoft: `var(--eh-danger-soft, ${LIGHT_COLORS.statusErrorBg})`,
    dangerText: `var(--eh-danger-text, ${LIGHT_COLORS.statusErrorText})`,
    radiusSm: `var(--eh-radius-sm, ${RADII.sm}px)`,
    radiusMd: `var(--eh-radius-md, ${RADII.md}px)`,
    radiusLg: `var(--eh-radius-lg, ${RADII.lg}px)`,
    radiusPill: `${RADII.full}px`,
    spaceXs: `${SPACING.xs}px`,
    spaceSm: `${SPACING.sm}px`,
    spaceMd: `${SPACING.md}px`,
    spaceLg: `${SPACING.lg}px`,
    spaceXl: `${SPACING.xl}px`,
    fontMicro: `${TYPOGRAPHY.micro.fontSize}px`,
    fontCaption: `${TYPOGRAPHY.caption.fontSize}px`,
    fontBody: `${TYPOGRAPHY.body.fontSize}px`,
    fontTitle: `${TYPOGRAPHY.title.fontSize}px`,
    lineCaption: `${TYPOGRAPHY.caption.lineHeight}px`,
    lineBody: `${TYPOGRAPHY.body.lineHeight}px`,
    monoFont: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    transitionFast: `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.standard}`,
};
export function badgeColorsForTone(tone) {
    switch (tone) {
        case "done":
            return {
                bg: DESKTOP_TOKENS.successSoft,
                fg: DESKTOP_TOKENS.successText,
                dot: DESKTOP_TOKENS.success,
                border: DESKTOP_TOKENS.success,
            };
        case "warning":
            return { bg: DESKTOP_TOKENS.warnSoft, fg: DESKTOP_TOKENS.warnText, dot: DESKTOP_TOKENS.warn, border: DESKTOP_TOKENS.warn };
        case "danger":
            return { bg: DESKTOP_TOKENS.dangerSoft, fg: DESKTOP_TOKENS.dangerText, dot: DESKTOP_TOKENS.danger, border: DESKTOP_TOKENS.danger };
        case "muted":
            return {
                bg: DESKTOP_TOKENS.bg,
                fg: DESKTOP_TOKENS.textMuted,
                dot: DESKTOP_TOKENS.textFaint,
                border: DESKTOP_TOKENS.borderSubtle,
            };
    }
}
