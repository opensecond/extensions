import { formatQuietHoursSummary, formatScheduledMeta, getScheduledKindTone, partitionScheduledItems } from "./model.js";
/** Canonical action IDs emitted by Routines declarative views. */
export const ROUTINES_VIEW_ACTIONS = {
    refresh: "refresh",
    runRoutine: "run_routine",
    toggleRoutine: "toggle_routine",
    stopWatch: "stop_watch",
    cancelCheckin: "cancel_checkin",
};
/** Builds a pure JSON-serializable declarative view listing routines, schedules, quiet hours, and controls. */
export function buildRoutinesView(state) {
    const { items, loaded, loading, mutating, error, quietHours, disabled = false, toggleable = false, runnable = false } = state;
    const groups = partitionScheduledItems(items);
    const nodes = [];
    if (error) {
        nodes.push({
            kind: "notice",
            id: "routines-error",
            tone: "danger",
            title: "Could not load routines",
            body: error,
            action: { id: ROUTINES_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
        });
    }
    else if (!loaded && loading) {
        nodes.push({
            kind: "notice",
            id: "routines-loading",
            tone: "neutral",
            title: "Loading routines & schedule…",
        });
    }
    nodes.push({
        kind: "section",
        id: "routines-overview",
        title: "Routines & Quiet Hours",
        subtitle: "Daily and weekly routines, active watches, check-ins, and quiet-hours policy.",
        badge: loaded ? `${groups.routines.length} routines` : "Pending",
        action: { id: ROUTINES_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
        children: [
            {
                kind: "kpi_grid",
                id: "routines-kpis",
                items: [
                    {
                        id: "routines-count",
                        label: "Routines",
                        value: loaded ? String(groups.routines.length) : "—",
                        tone: "success",
                    },
                    {
                        id: "watches-count",
                        label: "Watches",
                        value: loaded ? String(groups.watches.length) : "—",
                        tone: groups.watches.length > 0 ? "warn" : "neutral",
                    },
                    {
                        id: "checkins-count",
                        label: "Check-ins",
                        value: loaded ? String(groups.checkins.length) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "quiet-hours",
                        label: "Quiet hours",
                        value: formatQuietHoursSummary(quietHours),
                        tone: quietHours ? "success" : "neutral",
                    },
                ],
            },
        ],
    });
    const routineChildren = [];
    if (groups.routines.length === 0) {
        routineChildren.push({
            kind: "notice",
            id: "routines-empty",
            tone: "neutral",
            title: loaded ? "No routines scheduled" : "Schedule not loaded yet",
            body: loaded ? "Configure daily or weekly routines using the assistant." : undefined,
        });
    }
    else {
        for (const item of groups.routines) {
            const meta = formatScheduledMeta(item);
            const rowActions = [];
            if (toggleable) {
                rowActions.push({
                    kind: "toggle_row",
                    id: `routine-toggle-${item.id}`,
                    label: item.title,
                    description: meta,
                    checked: true,
                    disabled: disabled || mutating,
                    actionId: `${ROUTINES_VIEW_ACTIONS.toggleRoutine}:${item.id}`,
                });
            }
            else {
                rowActions.push({
                    kind: "list_row",
                    id: `routine-${item.id}`,
                    title: item.title,
                    subtitle: item.note ? `${meta} · ${item.note}` : meta,
                    badge: item.repeat ?? "routine",
                    tone: getScheduledKindTone(item.kind),
                    ...(runnable ? { actionId: `${ROUTINES_VIEW_ACTIONS.runRoutine}:${item.id}` } : {}),
                });
            }
            if (runnable) {
                rowActions.push({
                    kind: "action_row",
                    id: `routine-actions-${item.id}`,
                    actions: [
                        {
                            id: `${ROUTINES_VIEW_ACTIONS.runRoutine}:${item.id}`,
                            label: "Run now",
                            variant: "secondary",
                            disabled: disabled || mutating,
                        },
                    ],
                });
            }
            routineChildren.push(...rowActions);
        }
    }
    nodes.push({
        kind: "section",
        id: "routines-list",
        title: "Routines",
        children: routineChildren,
    });
    if (groups.watches.length > 0 || groups.checkins.length > 0) {
        const activeChildren = [];
        for (const watch of groups.watches) {
            activeChildren.push({
                kind: "list_row",
                id: `watch-${watch.id}`,
                title: watch.title,
                subtitle: formatScheduledMeta(watch),
                badge: "watch",
                tone: "warn",
                ...(watch.watch != null ? { actionId: `${ROUTINES_VIEW_ACTIONS.stopWatch}:${watch.watch}` } : {}),
            });
        }
        for (const checkin of groups.checkins) {
            activeChildren.push({
                kind: "list_row",
                id: `checkin-${checkin.id}`,
                title: checkin.title,
                subtitle: formatScheduledMeta(checkin),
                badge: "check-in",
                tone: "warn",
                ...(checkin.checkin != null ? { actionId: `${ROUTINES_VIEW_ACTIONS.cancelCheckin}:${checkin.checkin}` } : {}),
            });
        }
        nodes.push({
            kind: "section",
            id: "routines-standing-items",
            title: "Watches & Check-ins",
            children: activeChildren,
        });
    }
    return {
        id: "routines.panel",
        title: "Routines & Quiet Hours",
        nodes,
    };
}
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`RoutinesStore`]. */
export function createRoutinesDeclarativeViewProvider(options) {
    const { store, disabled = false, getHttp, onRefresh, onRunRoutine, onToggleRoutine, onStopWatch, onCancelCheckin } = options;
    let cachedSnapshot = null;
    let cachedViewDoc = null;
    const getDocument = () => {
        const snap = store.getSnapshot();
        if (cachedSnapshot === snap && cachedViewDoc !== null) {
            return cachedViewDoc;
        }
        const nextDoc = buildRoutinesView({
            ...snap,
            ...(disabled ? { disabled: true } : {}),
            ...(onToggleRoutine ? { toggleable: true } : {}),
            ...(onRunRoutine ? { runnable: true } : {}),
        });
        cachedSnapshot = snap;
        cachedViewDoc = nextDoc;
        return nextDoc;
    };
    const onAction = (event) => {
        if (event.actionId === ROUTINES_VIEW_ACTIONS.refresh) {
            if (onRefresh)
                return onRefresh();
            const http = getHttp?.();
            return http ? store.refresh(http) : undefined;
        }
        if (event.actionId.startsWith(`${ROUTINES_VIEW_ACTIONS.runRoutine}:`)) {
            const itemId = event.actionId.slice(ROUTINES_VIEW_ACTIONS.runRoutine.length + 1);
            return onRunRoutine?.(itemId);
        }
        if (event.actionId.startsWith(`${ROUTINES_VIEW_ACTIONS.toggleRoutine}:`)) {
            const itemId = event.actionId.slice(ROUTINES_VIEW_ACTIONS.toggleRoutine.length + 1);
            const enabled = typeof event.value === "boolean" ? event.value : undefined;
            return onToggleRoutine?.(itemId, enabled);
        }
        if (event.actionId.startsWith(`${ROUTINES_VIEW_ACTIONS.stopWatch}:`)) {
            const rawId = event.actionId.slice(ROUTINES_VIEW_ACTIONS.stopWatch.length + 1);
            const watchId = Number(rawId);
            if (!Number.isInteger(watchId))
                return;
            if (onStopWatch)
                return onStopWatch(watchId);
            const http = getHttp?.();
            return http ? store.stopWatch(watchId, http).then(() => undefined) : undefined;
        }
        if (event.actionId.startsWith(`${ROUTINES_VIEW_ACTIONS.cancelCheckin}:`)) {
            const checkinAt = event.actionId.slice(ROUTINES_VIEW_ACTIONS.cancelCheckin.length + 1);
            if (checkinAt.length === 0)
                return;
            if (onCancelCheckin)
                return onCancelCheckin(checkinAt);
            const http = getHttp?.();
            return http ? store.cancelCheckin(checkinAt, http).then(() => undefined) : undefined;
        }
        return;
    };
    return {
        subscribe: (listener) => store.subscribe(listener),
        getDocument,
        onAction,
    };
}
