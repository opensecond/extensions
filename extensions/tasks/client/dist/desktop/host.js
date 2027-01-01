import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { createNoopHostUi } from "@opensecond/client-kernel";
import { createTasksDomainApi } from "../api.js";
export { TasksDesktopIcon } from "./icons.js";
const NOOP_UI = createNoopHostUi();
/** Creates a safe, no-op [`TasksDesktopHostBridge`] suitable for tests, storybooks, and preview shells. */
export function createNoopTasksDesktopHost(overrides) {
    return {
        http: overrides?.http ?? null,
        domainApi: overrides?.domainApi ?? null,
        ui: overrides?.ui ?? NOOP_UI,
        state: {
            connectionMode: "preview",
            ...overrides?.state,
        },
        actions: {
            navigate: () => undefined,
            openRoom: () => undefined,
            refreshState: () => Promise.resolve(),
            ...overrides?.actions,
        },
        ...(overrides?.subscribeState ? { subscribeState: overrides.subscribeState } : {}),
        ...(overrides?.getState ? { getState: overrides.getState } : {}),
        ...(overrides?.customRenderers ? { customRenderers: overrides.customRenderers } : {}),
    };
}
const DEFAULT_HOST_BRIDGE = createNoopTasksDesktopHost();
const TasksDesktopHostContext = createContext(DEFAULT_HOST_BRIDGE);
/** Provides a [`TasksDesktopHostBridge`] to all descendant Tasks Desktop pages and chat decorators. */
export function TasksDesktopHostProvider({ bridge, children }) {
    return _jsx(TasksDesktopHostContext.Provider, { value: bridge, children: children });
}
const NOOP_SUBSCRIBE = () => () => undefined;
/** Reads the active Desktop host bridge, live state snapshot, domain API client, and UI bridge. */
export function useTasksDesktopHost(overrideBridge) {
    const ctxBridge = useContext(TasksDesktopHostContext);
    const bridge = overrideBridge ?? ctxBridge;
    const subscribe = bridge.subscribeState ?? NOOP_SUBSCRIBE;
    const getSnapshot = bridge.getState ?? (() => bridge.state);
    const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    const http = bridge.http ?? null;
    const api = useMemo(() => {
        if (bridge.domainApi)
            return bridge.domainApi;
        if (!http)
            return null;
        return createTasksDomainApi(http);
    }, [bridge.domainApi, http]);
    const ui = bridge.ui ?? NOOP_UI;
    const isPreview = state.connectionMode === "preview" || !api;
    return useMemo(() => ({
        bridge,
        http,
        api,
        ui,
        state,
        actions: bridge.actions,
        isPreview,
        ...(bridge.customRenderers ? { customRenderers: bridge.customRenderers } : {}),
    }), [api, bridge, http, isPreview, state, ui]);
}
/** Convenience hook returning the active [`TasksDomainApi`] client (or `null` when offline/preview). */
export function useTasksDomainApi(overrideBridge) {
    return useTasksDesktopHost(overrideBridge).api;
}
/** Helper applying a task live overlay event onto an `Issue` snapshot without mutating the original. */
export function applyLiveOverlayToIssue(issue, liveEvent) {
    if (!liveEvent)
        return issue;
    return {
        ...issue,
        status: liveEvent.status ?? issue.status,
        live: {
            ...(issue.live ?? {}),
            state: liveEvent.state ?? issue.live?.state,
            doing: liveEvent.doing ?? issue.live?.doing,
            statusSummary: liveEvent.statusSummary ?? issue.live?.statusSummary,
            threadState: liveEvent.threadState ?? issue.live?.threadState,
            threadGroup: liveEvent.threadGroup ?? issue.live?.threadGroup,
            idle: liveEvent.idle ?? issue.live?.idle,
        },
    };
}
