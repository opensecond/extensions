import { createContext, createElement, useContext, useMemo } from "react";
import { createAgentsClient } from "../api.js";
/** Resolves a partial host theme into complete, contrast-safe light/dark tokens. */
export function resolveAgentsMobileTheme(theme) {
    const scheme = theme.scheme ?? "light";
    const dark = scheme === "dark";
    const c = theme.colors ?? {};
    const w = theme.warm ?? {};
    const r = theme.radii ?? theme.radius ?? {};
    const t = theme.typography ?? {};
    return {
        scheme,
        colors: {
            background: c.background ?? (dark ? "#111214" : "#FAF9F7"),
            surface: c.surface ?? (dark ? "#1A1C1F" : "#FFFFFF"),
            surfaceL1: c.surfaceL1 ?? c.surface ?? (dark ? "#1A1C1F" : "#FFFFFF"),
            surfaceL2: c.surfaceL2 ?? (dark ? "#22252A" : "#F3F1ED"),
            surfaceL3: c.surfaceL3 ?? (dark ? "#2A2E35" : "#ECEAE4"),
            surfaceRaised: c.surfaceRaised ?? (dark ? "#252930" : "#F5F3EF"),
            controlFill: c.controlFill ?? (dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)"),
            border: c.border ?? (dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.09)"),
            borderDefault: c.borderDefault ?? c.border ?? (dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)"),
            borderLight: c.borderLight ?? c.border ?? (dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)"),
            borderHeavy: c.borderHeavy ?? (dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.22)"),
            text: c.text ?? (dark ? "#F5F5F7" : "#161618"),
            textSecondary: c.textSecondary ?? (dark ? "#A6ABB5" : "#5F636B"),
            textTertiary: c.textTertiary ?? (dark ? "#7A808C" : "#8A8F99"),
            brand: c.brand ?? (dark ? "#F5F2EC" : "#1B1712"),
            onBrand: c.onBrand ?? (dark ? "#1B1712" : "#FFFFFF"),
            accent: c.accent ?? (dark ? "#38BDF8" : "#0284C7"),
            accentSoft: c.accentSoft ?? (dark ? "rgba(56,189,248,0.16)" : "rgba(2,132,199,0.12)"),
            bubbleMine: c.bubbleMine ?? (dark ? "#2B2926" : "#EFEBE3"),
            working: c.working ?? (dark ? "#38BDF8" : "#0284C7"),
            done: c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
            warning: c.warning ?? (dark ? "#F5B841" : "#B45309"),
            danger: c.danger ?? (dark ? "#F47F6E" : "#C4382A"),
            statusSuccess: c.statusSuccess ?? c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
            statusInfo: c.statusInfo ?? c.accent ?? (dark ? "#38BDF8" : "#0284C7"),
            statusWarning: c.statusWarning ?? c.warning ?? (dark ? "#F5B841" : "#D97706"),
            statusWarningBg: c.statusWarningBg ?? (dark ? "#261E11" : "#FFF6E4"),
            statusWarningText: c.statusWarningText ?? (dark ? "#FFC872" : "#8A5200"),
            statusError: c.statusError ?? c.danger ?? (dark ? "#F47F6E" : "#C4382A"),
            statusErrorBg: c.statusErrorBg ?? (dark ? "rgba(244,127,110,0.18)" : "rgba(196,56,42,0.10)"),
            statusErrorText: c.statusErrorText ?? (dark ? "#FCA5A5" : "#991B1B"),
            agentHue1: c.agentHue1 ?? "#FFB84D",
            agentHue2: c.agentHue2 ?? "#7CC4F8",
            agentHue3: c.agentHue3 ?? "#B9A7F8",
            agentHue4: c.agentHue4 ?? "#FF8D7A",
            agentHue5: c.agentHue5 ?? "#7FD9AE",
            agentHue6: c.agentHue6 ?? "#E5A9E6",
        },
        warm: {
            paper: w.paper ?? (dark ? "#161513" : "#FAF7F2"),
            sun: w.sun ?? "#FFB84D",
            sunPressed: w.sunPressed ?? "#E0A42F",
            sunInk: w.sunInk ?? "#1B1712",
            sunFill: w.sunFill ?? (dark ? "#261E11" : "#FFF6E4"),
            sunLine: w.sunLine ?? (dark ? "rgba(245,184,65,0.38)" : "rgba(224,148,30,0.45)"),
            waitingInk: w.waitingInk ?? (dark ? "#FFC872" : "#9A5B00"),
            okDot: w.okDot ?? (dark ? "#5FC48D" : "#2B8A59"),
            work: w.work ?? (dark ? "#38BDF8" : "#0284C7"),
            glassEdge: w.glassEdge ?? (dark ? "rgba(255,248,238,0.10)" : "rgba(40,28,12,0.09)"),
            cast: w.cast ?? {},
        },
        spacing: {
            xs: theme.spacing.xs,
            sm: theme.spacing.sm,
            md: theme.spacing.md,
            lg: theme.spacing.lg ?? theme.spacing.md + 4,
            xl: theme.spacing.xl ?? theme.spacing.md + 10,
        },
        radii: {
            sm: r.sm ?? 8,
            md: r.md ?? 12,
            lg: r.lg ?? 18,
            pill: r.pill ?? 999,
            bubble: r.bubble ?? 22,
            composer: r.composer ?? 28,
        },
        typography: {
            titleSize: t.titleSize ?? 22,
            headlineSize: t.headlineSize ?? 17,
            bodySize: t.bodySize ?? 15,
            footnoteSize: t.footnoteSize ?? 13,
            captionSize: t.captionSize ?? 12,
        },
        minTap: theme.minTap ?? 44,
        hairlineWidth: theme.hairlineWidth ?? 0.5,
    };
}
const AgentsMobileHostContext = createContext(null);
/** Resolves an [`AgentsMobileHost`] into a memoizable [`ResolvedAgentsMobileHost`]. */
export function resolveAgentsMobileHost(host) {
    const client = host.client ?? (host.http ? createAgentsClient(host.http) : null);
    return {
        ...host,
        client,
        theme: resolveAgentsMobileTheme(host.ui.theme),
    };
}
/** Context provider injecting [`AgentsMobileHost`] into all Agents Mobile screens and widgets. */
export function AgentsMobileHostProvider({ host, children, }) {
    const resolved = useMemo(() => resolveAgentsMobileHost(host), [host]);
    return createElement(AgentsMobileHostContext.Provider, { value: resolved }, children);
}
/** Returns the active [`ResolvedAgentsMobileHost`] from [`AgentsMobileHostProvider`] or an explicit override. */
export function useAgentsMobileHost(override) {
    const fromContext = useContext(AgentsMobileHostContext);
    const resolvedOverride = useMemo(() => (override ? resolveAgentsMobileHost(override) : null), [override]);
    const active = resolvedOverride ?? fromContext;
    if (!active) {
        throw new Error("useAgentsMobileHost must be called within <AgentsMobileHostProvider> or passed an explicit `host` prop.");
    }
    return active;
}
/** Returns the active [`ResolvedAgentsMobileHost`] when mounted inside a provider, or `null` outside one. */
export function useOptionalAgentsMobileHost(override) {
    const fromContext = useContext(AgentsMobileHostContext);
    const resolvedOverride = useMemo(() => (override ? resolveAgentsMobileHost(override) : null), [override]);
    return resolvedOverride ?? fromContext;
}
/** Safely triggers an optional host haptic callback without leaking unhandled promise rejections. */
export function triggerAgentsHaptic(host, kind = "select") {
    const result = host?.haptic?.(kind);
    if (result && typeof result.then === "function") {
        result.catch(() => undefined);
    }
}
/** Safely triggers an optional host alert callback. */
export function triggerAgentsAlert(host, title, message) {
    const result = host?.alert?.(title, message);
    if (result && typeof result.then === "function") {
        result.catch(() => undefined);
    }
}
/** Reads safe area insets from the injected UI kit or falls back to zeroed insets. */
export function useAgentsSafeAreaInsets(ui) {
    if (ui.useSafeAreaInsets) {
        return ui.useSafeAreaInsets();
    }
    return { top: 0, bottom: 0, left: 0, right: 0 };
}
/** Reads viewport dimensions from the injected UI kit or falls back to standard phone bounds. */
export function useAgentsWindowDimensions(ui) {
    if (ui.useWindowDimensions) {
        return ui.useWindowDimensions();
    }
    return { width: 390, height: 844 };
}
/** Reads reduced motion preference from the injected UI kit or defaults to `false`. */
export function useAgentsReducedMotion(ui) {
    if (ui.useReducedMotion) {
        return ui.useReducedMotion();
    }
    return false;
}
