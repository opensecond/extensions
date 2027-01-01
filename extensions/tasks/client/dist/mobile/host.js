import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useMemo } from "react";
import { createNoopHostUi } from "@opensecond/client-kernel/host";
import { createTasksDomainApi } from "../api.js";
/** Canonical route identifiers owned by the Tasks Mobile vertical UI. */
export const TASKS_MOBILE_ROUTE_IDS = {
    tasks: "tasks.list",
    taskDetail: "tasks.detail",
    issuesBoard: "tasks.issues_board",
    issueDetail: "tasks.issue_detail",
    olderIssues: "tasks.older_issues",
    needsYou: "tasks.needs_you",
    projects: "tasks.projects",
    projectDetail: "tasks.project_detail",
    goals: "tasks.goals",
    goalDetail: "tasks.goal_detail",
    weeklyReport: "tasks.weekly_report",
};
/** Resolves partial host themes into complete, contrast-safe light/dark defaults. */
export function resolveTasksMobileTheme(theme) {
    const scheme = theme.scheme ?? "light";
    const dark = scheme === "dark";
    const c = theme.colors ?? {};
    const w = theme.warm ?? {};
    return {
        scheme,
        colors: {
            background: c.background ?? (dark ? "#111214" : "#FAF9F7"),
            surface: c.surface ?? (dark ? "#1A1C1F" : "#FFFFFF"),
            surfaceL2: c.surfaceL2 ?? (dark ? "#22252A" : "#F3F1ED"),
            surfaceL3: c.surfaceL3 ?? (dark ? "#2A2E35" : "#ECEAE4"),
            surfaceRaised: c.surfaceRaised ?? (dark ? "#252930" : "#F5F3EF"),
            border: c.border ?? (dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.09)"),
            borderDefault: c.borderDefault ?? c.border ?? (dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)"),
            borderHeavy: c.borderHeavy ?? (dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.22)"),
            text: c.text ?? (dark ? "#F5F5F7" : "#161618"),
            textSecondary: c.textSecondary ?? (dark ? "#A6ABB5" : "#5F636B"),
            textTertiary: c.textTertiary ?? (dark ? "#7A808C" : "#8A8F99"),
            accent: c.accent ?? (dark ? "#38BDF8" : "#0284C7"),
            accentSoft: c.accentSoft ?? (dark ? "rgba(56,189,248,0.16)" : "rgba(2,132,199,0.12)"),
            done: c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
            warning: c.warning ?? (dark ? "#F5B841" : "#B45309"),
            danger: c.danger ?? (dark ? "#F47F6E" : "#C4382A"),
            statusSuccess: c.statusSuccess ?? c.done ?? (dark ? "#5FC48D" : "#2B8A59"),
            statusErrorBg: c.statusErrorBg ?? (dark ? "rgba(244,127,110,0.18)" : "rgba(196,56,42,0.10)"),
            statusWarningBg: c.statusWarningBg ?? (dark ? "#261E11" : "#FFF6E4"),
        },
        warm: {
            sun: w.sun ?? "#F5B841",
            sunPressed: w.sunPressed ?? "#E0A42F",
            sunInk: w.sunInk ?? "#1C1404",
            sunFill: w.sunFill ?? (dark ? "#261E11" : "#FFF6E4"),
            sunLine: w.sunLine ?? (dark ? "rgba(245,184,65,0.38)" : "rgba(224,148,30,0.45)"),
            waitingInk: w.waitingInk ?? (dark ? "#FFC872" : "#8A5200"),
            chipSelectedInk: w.chipSelectedInk ?? (dark ? "#FFC872" : "#8A5200"),
            ringNeeds: w.ringNeeds ?? w.sun ?? "#F5B841",
            ringMoving: w.ringMoving ?? w.okDot ?? (dark ? "#5FC48D" : "#2B8A59"),
            ringUpNext: w.ringUpNext ?? (dark ? "#6B7280" : "#9CA3AF"),
            okDot: w.okDot ?? (dark ? "#5FC48D" : "#2B8A59"),
            track: w.track ?? (dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.10)"),
            work: w.work ?? (dark ? "#38BDF8" : "#0284C7"),
            mintBg: w.mintBg ?? (dark ? "#13291F" : "#E8F8EF"),
            mintLine: w.mintLine ?? (dark ? "rgba(95,196,141,0.35)" : "rgba(43,138,89,0.30)"),
            mintInk: w.mintInk ?? (dark ? "#8CE0B0" : "#1C6B43"),
        },
        spacing: {
            xs: theme.spacing.xs,
            sm: theme.spacing.sm,
            md: theme.spacing.md,
            lg: theme.spacing.lg ?? theme.spacing.md + 4,
            xl: theme.spacing.xl ?? theme.spacing.md + 10,
        },
        radius: {
            sm: theme.radius?.sm ?? 8,
            md: theme.radius?.md ?? 12,
            lg: theme.radius?.lg ?? 18,
            pill: theme.radius?.pill ?? 999,
        },
    };
}
const EMPTY_GONE = new Set();
const TasksMobileHostContext = createContext(null);
/** Resolves a [`TasksMobileHostBridge`] into a memoizable [`ResolvedTasksMobileHost`]. */
export function resolveTasksMobileHost(host) {
    return {
        ...host,
        api: host.domainApi ?? createTasksDomainApi(host.http),
        hostUi: host.hostUi ?? createNoopHostUi(),
        gone: host.goneIds ?? EMPTY_GONE,
        theme: resolveTasksMobileTheme(host.ui.theme),
    };
}
/** Context provider injecting [`TasksMobileHostBridge`] into all Tasks Mobile screens and chat widgets. */
export function TasksMobileHostProvider({ host, children }) {
    const resolved = useMemo(() => resolveTasksMobileHost(host), [host]);
    return _jsx(TasksMobileHostContext.Provider, { value: resolved, children: children });
}
/** Returns the active [`ResolvedTasksMobileHost`] from [`TasksMobileHostProvider`] or an explicit override. */
export function useTasksMobileHost(override) {
    const fromContext = useContext(TasksMobileHostContext);
    const resolvedOverride = useMemo(() => (override ? resolveTasksMobileHost(override) : null), [override]);
    const active = resolvedOverride ?? fromContext;
    if (!active) {
        throw new Error("useTasksMobileHost must be called within <TasksMobileHostProvider> or passed an explicit `host` prop.");
    }
    return active;
}
/** Returns the active [`ResolvedTasksMobileHost`] when mounted inside a provider, or `null` outside one. */
export function useOptionalTasksMobileHost(override) {
    const fromContext = useContext(TasksMobileHostContext);
    const resolvedOverride = useMemo(() => (override ? resolveTasksMobileHost(override) : null), [override]);
    return resolvedOverride ?? fromContext;
}
/** Triggers a host haptic safely without leaking unhandled promise rejections. */
export function triggerHostHaptic(host, kind = "select") {
    const result = host.onHaptic?.(kind);
    if (result && typeof result.then === "function") {
        result.catch(() => undefined);
    }
}
/** Opens a Tasks Mobile route through host callbacks or [`HostNavigation`]. */
export function openTasksMobileRoute(host, routeId, params) {
    host.navigation.openRoute(routeId, params);
}
