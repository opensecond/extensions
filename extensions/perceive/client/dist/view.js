import { createPerceiveClient } from "./api.js";
import { buildPerceiveReloadRequest, formatPerceiveClaimsRatioLabel, formatPerceiveCutoffsLabel, formatPerceiveDecisionsRatioLabel, formatPerceiveGroundingLabel, formatPerceiveGroundingPacketsLabel, formatPerceiveProbeLatency, formatPerceiveShortSha, getPerceiveStatusBadges, isPerceiveGroundingReady, } from "./model.js";
/** Canonical action IDs emitted by Perceive declarative views. */
export const PERCEIVE_VIEW_ACTIONS = {
    refresh: "refresh",
    probeBackend: "probe_backend",
    reloadCalibration: "reload_calibration",
    toggleInjectTurnContext: "toggle_inject_turn_context",
    toggleObserveTurns: "toggle_observe_turns",
    toggleResetOnlinePlatt: "toggle_reset_online_platt",
    setManifestPath: "set_manifest_path",
    setCalibrationPath: "set_calibration_path",
    setModelPath: "set_model_path",
    setExpectedSha256: "set_expected_sha256",
};
function mapBadgeTone(tone) {
    return tone === "accent" ? "neutral" : tone;
}
function formatErrorMessage(err, fallback) {
    return err instanceof Error && err.message.length > 0 ? err.message : fallback;
}
/** Builds a pure JSON-serializable declarative settings view for the Perceive extension. */
export function buildPerceiveSettingsView(state) {
    const { summary, loading, error, probing = false, reloading = false, probe = null, actionError = null, reloadForm = {} } = state;
    const controlsDisabled = Boolean(state.disabled) || !summary;
    const nodes = [];
    if (error) {
        nodes.push({
            kind: "notice",
            id: "perceive-error",
            tone: "danger",
            title: "Could not load Perceive summary",
            body: error,
            action: { id: PERCEIVE_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
        });
    }
    else if (!summary && loading) {
        nodes.push({
            kind: "notice",
            id: "perceive-loading",
            tone: "neutral",
            title: "Loading Perceive summary…",
        });
    }
    if (actionError) {
        nodes.push({
            kind: "notice",
            id: "perceive-action-error",
            tone: "danger",
            title: "Action failed",
            body: actionError,
        });
    }
    nodes.push({
        kind: "section",
        id: "perceive-overview",
        title: "Perceive",
        subtitle: "Calibrated dual-track conversational perception, grounding status, backend probing, and calibration controls.",
        badge: summary ? (isPerceiveGroundingReady(summary) ? "Ready" : summary.backend.kind) : "Pending",
        action: { id: PERCEIVE_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
        children: [
            {
                kind: "kpi_grid",
                id: "perceive-kpis",
                items: [
                    { id: "backend", label: "Backend", value: summary ? summary.backend.label : "—", tone: "neutral" },
                    {
                        id: "cutoffs",
                        label: "Cutoffs",
                        value: summary ? formatPerceiveCutoffsLabel(summary.calibration) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "local-esc",
                        label: "Local / Esc",
                        value: summary ? formatPerceiveDecisionsRatioLabel(summary.telemetry) : "—",
                        tone: "neutral",
                    },
                    {
                        id: "claims",
                        label: "Claims",
                        value: summary ? formatPerceiveClaimsRatioLabel(summary.telemetry) : "—",
                        tone: "neutral",
                    },
                ],
            },
            {
                kind: "action_row",
                id: "perceive-actions",
                actions: [
                    {
                        id: PERCEIVE_VIEW_ACTIONS.probeBackend,
                        label: "Probe backend",
                        variant: "secondary",
                        disabled: Boolean(state.disabled),
                        loading: probing,
                    },
                    {
                        id: PERCEIVE_VIEW_ACTIONS.reloadCalibration,
                        label: "Reload calibration",
                        variant: "ghost",
                        disabled: Boolean(state.disabled),
                        loading: reloading,
                    },
                ],
            },
        ],
    });
    nodes.push({
        kind: "section",
        id: "perceive-config",
        title: "Pipeline Controls",
        children: [
            {
                kind: "toggle_row",
                id: "inject-turn-context",
                label: "Turn context",
                description: "Inject annotations before turns.",
                checked: summary?.config.injectTurnContext ?? true,
                disabled: controlsDisabled,
                actionId: PERCEIVE_VIEW_ACTIONS.toggleInjectTurnContext,
            },
            {
                kind: "toggle_row",
                id: "observe-turns",
                label: "Observe turns",
                description: "Run perception after turns.",
                checked: summary?.config.observeTurns ?? true,
                disabled: controlsDisabled,
                actionId: PERCEIVE_VIEW_ACTIONS.toggleObserveTurns,
            },
        ],
    });
    if (summary) {
        const shortSha = formatPerceiveShortSha(summary.calibration.calibrationSha256);
        const detailParts = [formatPerceiveGroundingPacketsLabel(summary.grounding)];
        if (summary.grounding.consumers.length > 0) {
            detailParts.push(`Consumers: ${summary.grounding.consumers.join(", ")}`);
        }
        detailParts.push(`α=${summary.calibration.targetRiskAlpha}`);
        detailParts.push(`n=${summary.calibration.calibrationN}`);
        if (shortSha) {
            detailParts.push(shortSha);
        }
        if (summary.artifact.manifestVersion) {
            detailParts.push(`manifest ${summary.artifact.manifestVersion}`);
        }
        if (!summary.grounding.active && summary.grounding.inactiveReason) {
            detailParts.push(summary.grounding.inactiveReason);
        }
        const groundingChildren = [
            {
                kind: "notice",
                id: "perceive-grounding-status",
                tone: summary.grounding.active ? "success" : "neutral",
                title: formatPerceiveGroundingLabel(summary.grounding),
                body: detailParts.join(" · "),
            },
            ...getPerceiveStatusBadges(summary).map((badge) => ({
                kind: "metric_row",
                id: `perceive-badge-${badge.key}`,
                label: badge.key,
                value: badge.label,
                tone: mapBadgeTone(badge.tone),
            })),
        ];
        nodes.push({
            kind: "section",
            id: "perceive-grounding",
            title: "Grounding & Artifacts",
            children: groundingChildren,
        });
    }
    if (probe) {
        const latency = formatPerceiveProbeLatency(probe.backend.latencyMs);
        const probeParts = [];
        if (latency) {
            probeParts.push(latency);
        }
        probeParts.push(`grounding=${String(probe.groundingActive)}`);
        if (probe.artifactError) {
            probeParts.push(probe.artifactError);
        }
        nodes.push({
            kind: "notice",
            id: "perceive-probe-result",
            tone: probe.backend.reachable ? "success" : "warn",
            title: probe.backend.reachable ? "Reachable" : "Unreachable",
            body: probeParts.join(" · "),
        });
    }
    nodes.push({
        kind: "section",
        id: "perceive-reload-form",
        title: "Calibration Reload",
        collapsible: true,
        defaultExpanded: false,
        children: [
            {
                kind: "field",
                id: "manifest-path",
                label: "Manifest path",
                fieldKind: "text",
                value: reloadForm.manifestPath ?? "",
                disabled: Boolean(state.disabled),
                actionId: PERCEIVE_VIEW_ACTIONS.setManifestPath,
            },
            {
                kind: "field",
                id: "calibration-path",
                label: "Calibration path",
                fieldKind: "text",
                value: reloadForm.calibrationPath ?? "",
                disabled: Boolean(state.disabled),
                actionId: PERCEIVE_VIEW_ACTIONS.setCalibrationPath,
            },
            {
                kind: "field",
                id: "model-path",
                label: "GGUF model path",
                fieldKind: "text",
                value: reloadForm.modelPath ?? "",
                disabled: Boolean(state.disabled),
                actionId: PERCEIVE_VIEW_ACTIONS.setModelPath,
            },
            {
                kind: "field",
                id: "expected-sha256",
                label: "Expected SHA-256",
                fieldKind: "text",
                value: reloadForm.expectedSha256 ?? "",
                disabled: Boolean(state.disabled),
                actionId: PERCEIVE_VIEW_ACTIONS.setExpectedSha256,
            },
            {
                kind: "toggle_row",
                id: "reset-online-platt",
                label: "Reset online Platt calibrator",
                checked: Boolean(reloadForm.resetOnlinePlatt),
                disabled: Boolean(state.disabled),
                actionId: PERCEIVE_VIEW_ACTIONS.toggleResetOnlinePlatt,
            },
            {
                kind: "action_row",
                id: "perceive-reload-actions",
                actions: [
                    {
                        id: PERCEIVE_VIEW_ACTIONS.reloadCalibration,
                        label: "Verify & reload",
                        variant: "primary",
                        disabled: Boolean(state.disabled),
                        loading: reloading,
                    },
                ],
            },
        ],
    });
    return {
        id: "perceive.settings",
        title: "Perceive",
        nodes,
    };
}
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`PerceiveSummaryStore`]. */
export function createPerceiveDeclarativeViewProvider(options) {
    const { store, disabled = false, getHttp, onRefresh, onUpdateConfig, onProbe, onReloadCalibration } = options;
    const localListeners = new Set();
    let stateVersion = 0;
    let probing = false;
    let reloading = false;
    let probe = null;
    let actionError = null;
    let reloadForm = {};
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
        const nextDoc = buildPerceiveSettingsView({
            ...snap,
            ...(disabled ? { disabled: true } : {}),
            probing,
            reloading,
            probe,
            actionError,
            reloadForm,
        });
        cachedSnapshot = snap;
        cachedVersion = stateVersion;
        cachedViewDoc = nextDoc;
        return nextDoc;
    };
    const applyConfigPatch = async (patch) => {
        if (onUpdateConfig) {
            const updated = await onUpdateConfig(patch);
            if (updated) {
                store.setConfig(updated);
            }
            return;
        }
        const http = getHttp?.();
        if (!http)
            return;
        const updated = await createPerceiveClient(http).updateConfig(patch);
        store.setConfig(updated);
    };
    const runProbe = async () => {
        probing = true;
        actionError = null;
        notifyLocal();
        try {
            if (onProbe) {
                const result = await onProbe();
                if (result) {
                    probe = result;
                }
                return;
            }
            const http = getHttp?.();
            if (!http)
                return;
            probe = await createPerceiveClient(http).probe();
        }
        catch (err) {
            actionError = formatErrorMessage(err, "Probe failed");
        }
        finally {
            probing = false;
            notifyLocal();
        }
    };
    const runReload = async () => {
        const request = buildPerceiveReloadRequest(reloadForm);
        reloading = true;
        actionError = null;
        notifyLocal();
        try {
            if (onReloadCalibration) {
                await onReloadCalibration(request);
                return;
            }
            const http = getHttp?.();
            if (!http)
                return;
            await createPerceiveClient(http).reloadCalibration(request);
            await store.refresh(http);
        }
        catch (err) {
            actionError = formatErrorMessage(err, "Calibration reload failed");
        }
        finally {
            reloading = false;
            notifyLocal();
        }
    };
    const onAction = (event) => {
        const current = store.getSnapshot().summary;
        switch (event.actionId) {
            case PERCEIVE_VIEW_ACTIONS.refresh: {
                if (onRefresh)
                    return onRefresh();
                const http = getHttp?.();
                return http ? store.refresh(http) : undefined;
            }
            case PERCEIVE_VIEW_ACTIONS.probeBackend: {
                return runProbe();
            }
            case PERCEIVE_VIEW_ACTIONS.reloadCalibration: {
                return runReload();
            }
            case PERCEIVE_VIEW_ACTIONS.toggleInjectTurnContext: {
                const next = typeof event.value === "boolean" ? event.value : !(current?.config.injectTurnContext ?? true);
                return applyConfigPatch({ injectTurnContext: next });
            }
            case PERCEIVE_VIEW_ACTIONS.toggleObserveTurns: {
                const next = typeof event.value === "boolean" ? event.value : !(current?.config.observeTurns ?? true);
                return applyConfigPatch({ observeTurns: next });
            }
            case PERCEIVE_VIEW_ACTIONS.toggleResetOnlinePlatt: {
                const next = typeof event.value === "boolean" ? event.value : !reloadForm.resetOnlinePlatt;
                reloadForm = { ...reloadForm, resetOnlinePlatt: next };
                notifyLocal();
                return;
            }
            case PERCEIVE_VIEW_ACTIONS.setManifestPath: {
                if (typeof event.value !== "string")
                    return;
                reloadForm = { ...reloadForm, manifestPath: event.value };
                notifyLocal();
                return;
            }
            case PERCEIVE_VIEW_ACTIONS.setCalibrationPath: {
                if (typeof event.value !== "string")
                    return;
                reloadForm = { ...reloadForm, calibrationPath: event.value };
                notifyLocal();
                return;
            }
            case PERCEIVE_VIEW_ACTIONS.setModelPath: {
                if (typeof event.value !== "string")
                    return;
                reloadForm = { ...reloadForm, modelPath: event.value };
                notifyLocal();
                return;
            }
            case PERCEIVE_VIEW_ACTIONS.setExpectedSha256: {
                if (typeof event.value !== "string")
                    return;
                reloadForm = { ...reloadForm, expectedSha256: event.value };
                notifyLocal();
                return;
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
