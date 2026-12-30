import { formatMemoryActiveCuesKpi, formatMemoryCueSubtitle, formatMemoryFactsKpi, formatMemoryLearningKpi, formatMemoryOpenConflictsLabel, formatMemoryRetentionAlertLabel, formatMemorySidebarEmptyLabel, hasMemoryCognitionAlerts, } from "./model.js";
const MAX_DISPLAYED_ITEMS = 5;
/** Canonical action IDs emitted by Memory declarative views. */
export const MEMORY_VIEW_ACTIONS = {
    refresh: "refresh",
};
function formatObservationKind(kind) {
    const normalized = kind.replaceAll("_", " ").trim();
    return normalized.length > 0 ? normalized : "observation";
}
function formatObservationSubtitle(obs) {
    const parts = [formatObservationKind(obs.kind)];
    if (obs.roomId != null) {
        parts.push(`room #${obs.roomId}`);
    }
    if (obs.taskId != null) {
        parts.push(`task #${obs.taskId}`);
    }
    return parts.join(" · ");
}
/** Builds a pure JSON-serializable declarative overview document for the Memory extension. */
export function buildMemoryDeclarativeView(state) {
    const { summary, loading, error } = state;
    const actionsDisabled = Boolean(state.disabled);
    const nodes = [];
    if (error) {
        nodes.push({
            kind: "notice",
            id: "memory-error",
            tone: "danger",
            title: "Could not load Memory summary",
            body: error,
            action: { id: MEMORY_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", disabled: actionsDisabled, loading },
        });
    }
    else if (!summary && loading) {
        nodes.push({
            kind: "notice",
            id: "memory-loading",
            tone: "neutral",
            title: "Loading Memory summary…",
        });
    }
    else if (!summary) {
        nodes.push({
            kind: "notice",
            id: "memory-empty",
            tone: "neutral",
            title: "Memory summary not loaded yet.",
            body: "Refresh to load facts, pinned cues, and recent observations.",
            action: { id: MEMORY_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", disabled: actionsDisabled, loading },
        });
    }
    nodes.push({
        kind: "section",
        id: "memory-overview",
        title: "Memory",
        subtitle: "Long-term facts, pinned memory cues, learning rules, and recent observations.",
        ...(summary ? { badge: `${summary.config.contextTokenBudget} tok` } : {}),
        action: { id: MEMORY_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", disabled: actionsDisabled, loading },
        children: [
            {
                kind: "kpi_grid",
                id: "memory-kpis",
                items: [
                    {
                        id: "memory-facts",
                        label: "Confirmed Facts",
                        value: summary ? formatMemoryFactsKpi(summary.facts) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "memory-cues",
                        label: "Active Cues",
                        value: summary ? formatMemoryActiveCuesKpi(summary) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "memory-observations",
                        label: "Observations",
                        value: summary ? String(summary.observationsCount) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "memory-learning",
                        label: "Learning Rules",
                        value: summary ? formatMemoryLearningKpi(summary.learning) : "—",
                        tone: "neutral",
                    },
                ],
            },
            {
                kind: "action_row",
                id: "memory-actions",
                actions: [
                    {
                        id: MEMORY_VIEW_ACTIONS.refresh,
                        label: "Refresh memory",
                        variant: "secondary",
                        disabled: actionsDisabled,
                        loading,
                    },
                ],
            },
        ],
    });
    if (summary && hasMemoryCognitionAlerts(summary)) {
        const alertRows = [];
        const openConflicts = summary.cognition?.openConflicts ?? 0;
        if (openConflicts > 0) {
            alertRows.push({
                kind: "metric_row",
                id: "memory-open-conflicts",
                label: "Revision conflicts",
                value: formatMemoryOpenConflictsLabel(openConflicts),
                tone: "warn",
            });
        }
        const dueItems = summary.mnemonic?.dueItems ?? 0;
        const belowThresholdItems = summary.mnemonic?.belowThresholdItems ?? 0;
        if (dueItems > 0 || belowThresholdItems > 0) {
            alertRows.push({
                kind: "metric_row",
                id: "memory-retention-alerts",
                label: "FSRS-5 retention",
                value: formatMemoryRetentionAlertLabel({ dueItems, belowThresholdItems }),
                tone: "warn",
            });
        }
        const superseded = summary.facts.superseded ?? 0;
        if (superseded > 0) {
            alertRows.push({
                kind: "metric_row",
                id: "memory-superseded-facts",
                label: "Superseded facts",
                value: String(superseded),
                tone: "warn",
            });
        }
        nodes.push({
            kind: "section",
            id: "memory-alerts",
            title: "Alerts",
            children: alertRows,
        });
    }
    if (summary) {
        const cueChildren = [];
        if (summary.activeCues.length > 0) {
            for (const cue of summary.activeCues.slice(0, MAX_DISPLAYED_ITEMS)) {
                cueChildren.push({
                    kind: "list_row",
                    id: `cue-${cue.cueId}`,
                    title: cue.title,
                    subtitle: formatMemoryCueSubtitle(cue),
                    badge: cue.shared ? "shared" : cue.source,
                    tone: cue.includeInContext ? "neutral" : "warn",
                });
            }
        }
        else {
            cueChildren.push({
                kind: "notice",
                id: "memory-cues-empty",
                tone: "neutral",
                title: formatMemorySidebarEmptyLabel(summary),
            });
        }
        nodes.push({
            kind: "section",
            id: "memory-cues-section",
            title: "Pinned Cues",
            ...(summary.activeCues.length > 0 ? { badge: String(summary.activeCues.length) } : {}),
            children: cueChildren,
        });
        const obsChildren = [];
        if (summary.recentObservations.length > 0) {
            for (const obs of summary.recentObservations.slice(0, MAX_DISPLAYED_ITEMS)) {
                obsChildren.push({
                    kind: "list_row",
                    id: `obs-${obs.observationId}`,
                    title: obs.summary,
                    subtitle: formatObservationSubtitle(obs),
                    badge: formatObservationKind(obs.kind),
                    tone: "neutral",
                });
            }
        }
        else {
            obsChildren.push({
                kind: "notice",
                id: "memory-observations-empty",
                tone: "neutral",
                title: "No recent observations yet.",
            });
        }
        nodes.push({
            kind: "section",
            id: "memory-observations-section",
            title: "Recent Observations",
            ...(summary.recentObservations.length > 0 ? { badge: String(summary.recentObservations.length) } : {}),
            children: obsChildren,
        });
    }
    return {
        id: "memory.overview",
        title: "Memory",
        nodes,
    };
}
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`MemorySummaryStore`]. */
export function createMemoryDeclarativeViewProvider(options) {
    const { store, disabled = false, getHttp, onRefresh } = options;
    let cachedSnapshot = null;
    let cachedViewDoc = null;
    const getDocument = () => {
        const snap = store.getSnapshot();
        if (cachedSnapshot === snap && cachedViewDoc !== null) {
            return cachedViewDoc;
        }
        const nextDoc = buildMemoryDeclarativeView({
            ...snap,
            ...(disabled ? { disabled: true } : {}),
        });
        cachedSnapshot = snap;
        cachedViewDoc = nextDoc;
        return nextDoc;
    };
    const onAction = (event) => {
        switch (event.actionId) {
            case MEMORY_VIEW_ACTIONS.refresh: {
                if (onRefresh)
                    return onRefresh();
                const http = getHttp?.();
                return http ? store.refresh(http) : undefined;
            }
            default:
                return;
        }
    };
    return {
        subscribe(listener) {
            return store.subscribe(listener);
        },
        getDocument,
        onAction,
    };
}
