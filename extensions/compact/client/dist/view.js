import { createCompactClient } from "./api.js";
import { formatCompactPercent, formatCompactSavingsLabel, formatCompactTokens, formatCompactUsd, formatShadowGateLabel, formatShadowGateSamplesLabel, getCompactReceiptTone, } from "./model.js";
const VALID_COMPACT_MODES = new Set(["off", "shadow", "active"]);
/** Canonical action IDs emitted by Compact declarative views. */
export const COMPACT_VIEW_ACTIONS = {
    refresh: "refresh",
    setMode: "set_mode",
    activateOverride: "activate_override",
    setObservationWindowTurns: "set_observation_window_turns",
    setMinMaskTokens: "set_min_mask_tokens",
    setCheckpointTokens: "set_checkpoint_tokens",
    setHardTokenLimit: "set_hard_token_limit",
    setDefaultRemainingTurns: "set_default_remaining_turns",
    setMinNetSavingUsd: "set_min_net_saving_usd",
    saveSettings: "save_settings",
    loadReceipts: "load_receipts",
};
function toFiniteNumber(value) {
    if (typeof value === "number" && Number.isFinite(value))
        return value;
    if (typeof value === "string" && value.trim().length > 0) {
        const parsed = Number(value);
        if (Number.isFinite(parsed))
            return parsed;
    }
    return undefined;
}
function toNumericFieldValue(draftValue, fallback) {
    const parsed = toFiniteNumber(draftValue);
    return parsed !== undefined ? parsed : fallback;
}
function formatErrorMessage(err, fallback) {
    return err instanceof Error && err.message.length > 0 ? err.message : fallback;
}
/** Builds a pure JSON-serializable declarative settings view for the Compact extension. */
export function buildCompactSettingsView(state) {
    const { summary, loading, error, saving = false, configError = null, receipts = null, draft = {} } = state;
    const controlsDisabled = Boolean(state.disabled) || !summary;
    const settings = summary?.settings;
    const gate = summary?.shadowGate;
    const weekAll = summary?.week.all;
    const weekShadow = summary?.week.shadow;
    const nodes = [];
    if (error) {
        nodes.push({
            kind: "notice",
            id: "compact-error",
            tone: "danger",
            title: "Could not load Compact summary",
            body: error,
            action: { id: COMPACT_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
        });
    }
    else if (!summary && loading) {
        nodes.push({
            kind: "notice",
            id: "compact-loading",
            tone: "neutral",
            title: "Loading Compact summary…",
        });
    }
    if (configError) {
        nodes.push({
            kind: "notice",
            id: "compact-config-error",
            tone: "danger",
            title: "Could not update Compact settings",
            body: configError,
        });
    }
    nodes.push({
        kind: "section",
        id: "compact-overview",
        title: "Context Compaction",
        subtitle: "Observation masking and checkpoint resets with 1-week shadow-gate verification.",
        badge: settings ? settings.mode : "Pending",
        action: { id: COMPACT_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
        children: [
            {
                kind: "field",
                id: "compact-mode",
                label: "Compaction mode",
                fieldKind: "select",
                value: settings?.mode ?? "shadow",
                options: [
                    { value: "off", label: "Off" },
                    { value: "shadow", label: "Shadow" },
                    { value: "active", label: "Active" },
                ],
                disabled: controlsDisabled,
                actionId: COMPACT_VIEW_ACTIONS.setMode,
            },
            {
                kind: "kpi_grid",
                id: "compact-kpis",
                items: [
                    {
                        id: "prompt-tokens",
                        label: "Prompt tokens / turn",
                        value: weekAll ? formatCompactTokens(weekAll.promptTokensPerTurn) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "cache-hit-rate",
                        label: "Cache hit rate",
                        value: weekAll ? formatCompactPercent(weekAll.cacheHitRate) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "predicted-savings",
                        label: "Predicted savings",
                        value: weekShadow ? formatCompactUsd(weekShadow.predictedSavingUsd) : "—",
                        ...(weekShadow ? { detail: formatCompactSavingsLabel(weekShadow) } : {}),
                        tone: weekShadow && weekShadow.predictedSavingUsd > 0 ? "success" : "neutral",
                    },
                    {
                        id: "fired-acted",
                        label: "Fired / Acted",
                        value: weekAll ? `${weekAll.fired} / ${weekAll.acted}` : "—",
                        tone: "neutral",
                    },
                ],
            },
        ],
    });
    if (gate) {
        const gateChildren = [
            {
                kind: "metric_row",
                id: "compact-gate-days",
                label: "Observation span",
                value: formatShadowGateLabel(gate),
                tone: gate.ready ? "success" : "warn",
            },
            {
                kind: "metric_row",
                id: "compact-gate-samples",
                label: "Shadow turns",
                value: formatShadowGateSamplesLabel(gate),
                detail: `cache surprise ${formatCompactPercent(gate.cacheSurpriseRate)} (max ${formatCompactPercent(gate.maxCacheSurpriseRate)})`,
                tone: gate.scoredTurns >= gate.minScoredTurns ? "success" : "neutral",
            },
        ];
        if (!gate.ready && settings?.mode !== "active") {
            gateChildren.push({
                kind: "action_row",
                id: "compact-gate-actions",
                actions: [
                    {
                        id: COMPACT_VIEW_ACTIONS.activateOverride,
                        label: "Force active mode",
                        variant: "secondary",
                        disabled: Boolean(state.disabled),
                        loading: saving,
                    },
                ],
            });
        }
        if (!gate.ready && gate.reasons.length > 0) {
            gateChildren.push({
                kind: "notice",
                id: "compact-gate-reasons",
                tone: "warn",
                title: "Shadow gate pending",
                body: gate.reasons.join("; "),
            });
        }
        nodes.push({
            kind: "section",
            id: "compact-shadow-gate",
            title: "Shadow Gate",
            badge: gate.ready ? "Ready" : "Observing",
            children: gateChildren,
        });
    }
    if (settings) {
        nodes.push({
            kind: "section",
            id: "compact-config",
            title: "Compaction Thresholds",
            children: [
                {
                    kind: "field",
                    id: "observation-span-turns",
                    label: "Observation span (turns)",
                    fieldKind: "number",
                    value: toNumericFieldValue(draft.observationWindowTurns, settings.observationWindowTurns),
                    disabled: Boolean(state.disabled),
                    actionId: COMPACT_VIEW_ACTIONS.setObservationWindowTurns,
                },
                {
                    kind: "field",
                    id: "min-mask-tokens",
                    label: "Min mask tokens",
                    fieldKind: "number",
                    value: toNumericFieldValue(draft.minMaskTokens, settings.minMaskTokens),
                    disabled: Boolean(state.disabled),
                    actionId: COMPACT_VIEW_ACTIONS.setMinMaskTokens,
                },
                {
                    kind: "field",
                    id: "checkpoint-tokens",
                    label: "Checkpoint tokens",
                    fieldKind: "number",
                    value: toNumericFieldValue(draft.checkpointTokens, settings.checkpointTokens),
                    disabled: Boolean(state.disabled),
                    actionId: COMPACT_VIEW_ACTIONS.setCheckpointTokens,
                },
                {
                    kind: "field",
                    id: "hard-token-limit",
                    label: "Hard token limit",
                    fieldKind: "number",
                    value: toNumericFieldValue(draft.hardTokenLimit, settings.hardTokenLimit),
                    disabled: Boolean(state.disabled),
                    actionId: COMPACT_VIEW_ACTIONS.setHardTokenLimit,
                },
                {
                    kind: "field",
                    id: "default-remaining-turns",
                    label: "Default remaining turns",
                    fieldKind: "number",
                    value: toNumericFieldValue(draft.defaultRemainingTurns, settings.defaultRemainingTurns),
                    disabled: Boolean(state.disabled),
                    actionId: COMPACT_VIEW_ACTIONS.setDefaultRemainingTurns,
                },
                {
                    kind: "field",
                    id: "min-net-saving-usd",
                    label: "Min net saving (USD)",
                    fieldKind: "number",
                    value: toNumericFieldValue(draft.minNetSavingUsd, settings.minNetSavingUsd),
                    disabled: Boolean(state.disabled),
                    actionId: COMPACT_VIEW_ACTIONS.setMinNetSavingUsd,
                },
                {
                    kind: "action_row",
                    id: "compact-config-actions",
                    actions: [
                        {
                            id: COMPACT_VIEW_ACTIONS.saveSettings,
                            label: "Save settings",
                            variant: "primary",
                            disabled: Boolean(state.disabled),
                            loading: saving,
                        },
                    ],
                },
            ],
        });
    }
    const receiptChildren = [
        {
            kind: "action_row",
            id: "compact-receipt-actions",
            actions: [
                {
                    id: COMPACT_VIEW_ACTIONS.loadReceipts,
                    label: "Load receipts",
                    variant: "secondary",
                    disabled: Boolean(state.disabled),
                },
            ],
        },
    ];
    if (receipts && receipts.length > 0) {
        for (const item of receipts.slice(0, 5)) {
            receiptChildren.push({
                kind: "list_row",
                id: `compact-receipt-${item.id}`,
                title: item.receipt.summary,
                subtitle: `${item.id} · mode=${item.mode} · turn ${item.turnIndex}`,
                badge: item.receipt.acted ? "acted" : item.receipt.decision,
                tone: getCompactReceiptTone(item),
            });
        }
    }
    else if (receipts) {
        receiptChildren.push({
            kind: "notice",
            id: "compact-receipts-empty",
            tone: "neutral",
            title: "No receipts recorded yet",
        });
    }
    nodes.push({
        kind: "section",
        id: "compact-receipts",
        title: "Recent Receipts",
        children: receiptChildren,
    });
    return {
        id: "compact.settings",
        title: "Context Compaction",
        nodes,
    };
}
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`CompactSummaryStore`]. */
export function createCompactDeclarativeViewProvider(options) {
    const { store, disabled = false, getHttp, onRefresh, onUpdateConfig, onLoadReceipts } = options;
    const localListeners = new Set();
    let stateVersion = 0;
    let saving = false;
    let configError = null;
    let receipts = null;
    let draft = {};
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
        const nextDoc = buildCompactSettingsView({
            ...snap,
            ...(disabled ? { disabled: true } : {}),
            saving,
            configError,
            receipts,
            draft,
        });
        cachedSnapshot = snap;
        cachedVersion = stateVersion;
        cachedViewDoc = nextDoc;
        return nextDoc;
    };
    const applyConfigPatch = async (patch) => {
        saving = true;
        configError = null;
        notifyLocal();
        try {
            if (onUpdateConfig) {
                const updated = await onUpdateConfig(patch);
                if (updated) {
                    store.setSettings(updated);
                }
                return;
            }
            const http = getHttp?.();
            if (!http)
                return;
            const updated = await createCompactClient(http).updateConfig(patch);
            store.setSettings(updated);
        }
        catch (err) {
            configError = formatErrorMessage(err, "Could not update Compact settings");
        }
        finally {
            saving = false;
            notifyLocal();
        }
    };
    const runSaveSettings = async () => {
        const current = store.getSnapshot().summary?.settings;
        const observationWindowTurns = toFiniteNumber(draft.observationWindowTurns) ?? current?.observationWindowTurns;
        const minMaskTokens = toFiniteNumber(draft.minMaskTokens) ?? current?.minMaskTokens;
        const checkpointTokens = toFiniteNumber(draft.checkpointTokens) ?? current?.checkpointTokens;
        const hardTokenLimit = toFiniteNumber(draft.hardTokenLimit) ?? current?.hardTokenLimit;
        const defaultRemainingTurns = toFiniteNumber(draft.defaultRemainingTurns) ?? current?.defaultRemainingTurns;
        const minNetSavingUsd = toFiniteNumber(draft.minNetSavingUsd) ?? current?.minNetSavingUsd;
        const patch = {
            ...(observationWindowTurns !== undefined ? { observationWindowTurns: Math.round(observationWindowTurns) } : {}),
            ...(minMaskTokens !== undefined ? { minMaskTokens: Math.round(minMaskTokens) } : {}),
            ...(checkpointTokens !== undefined ? { checkpointTokens: Math.round(checkpointTokens) } : {}),
            ...(hardTokenLimit !== undefined ? { hardTokenLimit: Math.round(hardTokenLimit) } : {}),
            ...(defaultRemainingTurns !== undefined ? { defaultRemainingTurns: Math.round(defaultRemainingTurns) } : {}),
            ...(minNetSavingUsd !== undefined ? { minNetSavingUsd } : {}),
        };
        await applyConfigPatch(patch);
        if (!configError) {
            draft = {};
            notifyLocal();
        }
    };
    const runLoadReceipts = async () => {
        if (onLoadReceipts) {
            const result = await onLoadReceipts();
            if (result) {
                receipts = [...result];
                notifyLocal();
            }
            return;
        }
        const http = getHttp?.();
        if (!http)
            return;
        const response = await createCompactClient(http).getReceipts({ days: 7, limit: 15 });
        receipts = response.receipts;
        notifyLocal();
    };
    const onAction = (event) => {
        switch (event.actionId) {
            case COMPACT_VIEW_ACTIONS.refresh: {
                if (onRefresh)
                    return onRefresh();
                const http = getHttp?.();
                return http ? store.refresh(http) : undefined;
            }
            case COMPACT_VIEW_ACTIONS.setMode: {
                if (typeof event.value !== "string" || !VALID_COMPACT_MODES.has(event.value))
                    return;
                return applyConfigPatch({ mode: event.value });
            }
            case COMPACT_VIEW_ACTIONS.activateOverride: {
                return applyConfigPatch({ mode: "active", forceActive: true });
            }
            case COMPACT_VIEW_ACTIONS.setObservationWindowTurns: {
                const parsed = toFiniteNumber(event.value);
                if (parsed === undefined)
                    return;
                draft = { ...draft, observationWindowTurns: parsed };
                notifyLocal();
                return;
            }
            case COMPACT_VIEW_ACTIONS.setMinMaskTokens: {
                const parsed = toFiniteNumber(event.value);
                if (parsed === undefined)
                    return;
                draft = { ...draft, minMaskTokens: parsed };
                notifyLocal();
                return;
            }
            case COMPACT_VIEW_ACTIONS.setCheckpointTokens: {
                const parsed = toFiniteNumber(event.value);
                if (parsed === undefined)
                    return;
                draft = { ...draft, checkpointTokens: parsed };
                notifyLocal();
                return;
            }
            case COMPACT_VIEW_ACTIONS.setHardTokenLimit: {
                const parsed = toFiniteNumber(event.value);
                if (parsed === undefined)
                    return;
                draft = { ...draft, hardTokenLimit: parsed };
                notifyLocal();
                return;
            }
            case COMPACT_VIEW_ACTIONS.setDefaultRemainingTurns: {
                const parsed = toFiniteNumber(event.value);
                if (parsed === undefined)
                    return;
                draft = { ...draft, defaultRemainingTurns: parsed };
                notifyLocal();
                return;
            }
            case COMPACT_VIEW_ACTIONS.setMinNetSavingUsd: {
                const parsed = toFiniteNumber(event.value);
                if (parsed === undefined)
                    return;
                draft = { ...draft, minNetSavingUsd: parsed };
                notifyLocal();
                return;
            }
            case COMPACT_VIEW_ACTIONS.saveSettings: {
                return runSaveSettings();
            }
            case COMPACT_VIEW_ACTIONS.loadReceipts: {
                return runLoadReceipts();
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
