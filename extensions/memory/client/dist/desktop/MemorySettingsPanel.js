import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { formatMemoryActiveCuesKpi, formatMemoryFactsKpi, formatMemoryLearningKpi } from "../model.js";
import { MemoryCognitionPanel } from "./MemoryCognitionPanel.js";
import { MemoryBadge, MemoryButton, MemoryIcon, MemorySegmentedControl, MemorySelect, MemorySwitch, TOKENS, isHostHttpClient, pluginHealthTone, resolveMemoryClient, useMemorySummaryState, } from "./primitives.js";
/** Filters out the Personal Space and Agent Spaces for the Space filter dropdown. */
export function getNonAgentSpaces(spaces) {
    return spaces.filter((space) => space.id !== 1 && space.kind !== "agent");
}
/** Builds dropdown options for the Space filter when non-agent shared Spaces exist. */
export function buildMemorySpaceOptions(spaces) {
    return [
        { value: "", label: "All Spaces" },
        { value: "1", label: "Personal Space" },
        ...getNonAgentSpaces(spaces).map((space) => ({ value: String(space.id), label: space.name })),
    ];
}
/** Builds the 4 KPI tiles shown in Memory settings. */
export function buildMemorySettingsKpis(summary) {
    return [
        { label: "Confirmed Facts", value: summary ? formatMemoryFactsKpi(summary.facts) : "—" },
        { label: "Learning Rules", value: summary ? formatMemoryLearningKpi(summary.learning) : "—" },
        { label: "Recall Index", value: summary ? summary.recall.indexedDocs : "—" },
        { label: "Active Cues", value: summary ? formatMemoryActiveCuesKpi(summary) : "—" },
    ];
}
/** Builds footer summary badges reflecting budget, conflicts, graph size, and FSRS-5 due counts. */
export function buildMemorySettingsBadges(summary) {
    if (!summary)
        return [];
    const cognition = summary.cognition;
    const mnemonic = summary.mnemonic;
    return [
        { key: "budget", label: `Budget: ${summary.config.contextTokenBudget} tok`, tone: "accent" },
        ...(summary.facts.pending > 0 ? [{ key: "pending", label: `Pending facts: ${summary.facts.pending}`, tone: "warn" }] : []),
        ...(summary.facts.tombstones > 0
            ? [{ key: "tombstones", label: `Forgotten: ${summary.facts.tombstones}`, tone: "neutral" }]
            : []),
        ...((summary.facts.superseded ?? 0) > 0
            ? [{ key: "superseded", label: `Superseded: ${summary.facts.superseded}`, tone: "neutral" }]
            : []),
        ...(cognition && cognition.openConflicts > 0
            ? [{ key: "conflicts", label: `Open conflicts: ${cognition.openConflicts}`, tone: "warn" }]
            : []),
        ...(mnemonic
            ? [{ key: "concepts", label: `Concepts: ${mnemonic.concepts} · Links: ${mnemonic.links}`, tone: "neutral" }]
            : []),
        ...(mnemonic && mnemonic.dueItems > 0 ? [{ key: "due", label: `FSRS-5 due: ${mnemonic.dueItems}`, tone: "warn" }] : []),
        ...(mnemonic?.hasPrerequisiteCycle ? [{ key: "cycle", label: "Prerequisite cycle", tone: "danger" }] : []),
    ];
}
/** Desktop `settings.panel` card inside Settings -> Connections displaying Memory & Cognition controls. */
export function MemorySettingsPanel({ plugin, client = null, summaryStore, summary: summaryProp, loading: loadingProp, spaces = [], events, onRefresh, onRefreshPlugins, ui, }) {
    const { summary, loading } = useMemorySummaryState({
        summaryStore,
        summary: summaryProp,
        loading: loadingProp,
        client,
        events,
    });
    const [previewing, setPreviewing] = useState(false);
    const [profilePreview, setProfilePreview] = useState(null);
    const [spaceFilter, setSpaceFilter] = useState("");
    const [activeTab, setActiveTab] = useState("");
    const [updatingKey, setUpdatingKey] = useState(null);
    const [error, setError] = useState(null);
    const resolvedClient = resolveMemoryClient(client);
    const numericSpaceId = spaceFilter ? Number(spaceFilter) : undefined;
    const nonAgentSpaces = getNonAgentSpaces(spaces);
    const triggerRefresh = () => {
        if (onRefresh) {
            onRefresh();
            return;
        }
        if (summaryStore) {
            summaryStore.refresh(isHostHttpClient(client) ? client : undefined).catch(() => undefined);
        }
    };
    const applyConfigToggle = async (key, patch) => {
        if (!resolvedClient)
            return;
        setUpdatingKey(key);
        setError(null);
        try {
            const updated = await resolvedClient.updateConfig(patch);
            summaryStore?.setConfig(updated);
            triggerRefresh();
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Failed to update Memory setting";
            setError(message);
            ui?.notify({ title: "Could not update Memory setting", body: message, tone: "danger" });
        }
        finally {
            setUpdatingKey(null);
        }
    };
    const handlePreviewProfile = async () => {
        if (!resolvedClient)
            return;
        setPreviewing(true);
        setError(null);
        try {
            setProfilePreview(await resolvedClient.getProfile({
                persistSnapshot: false,
                ...(numericSpaceId !== undefined ? { spaceId: numericSpaceId } : {}),
            }));
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Could not preview Memory profile";
            setError(message);
            ui?.notify({ title: "Could not preview profile", body: message, tone: "danger" });
        }
        finally {
            setPreviewing(false);
        }
    };
    const toggles = [
        {
            key: "turnContext",
            label: "Turn-context injection",
            description: "Inject active memory cues and matched facts cleanly within the turn budget.",
            checked: summary?.config.turnContextEnabled ?? true,
            patch: (turnContextEnabled) => ({ turnContextEnabled }),
        },
        {
            key: "afterTurn",
            label: "After-turn observation",
            description: "Record turn summaries and correction signals without blocking turn delivery.",
            checked: summary?.config.afterTurnLearningEnabled ?? true,
            patch: (afterTurnLearningEnabled) => ({ afterTurnLearningEnabled }),
        },
        {
            key: "signalObs",
            label: "Inbound signal tracking",
            description: "Refresh fact cache on fact updates and log high-urgency memory signals.",
            checked: summary?.config.signalObservationEnabled ?? true,
            patch: (signalObservationEnabled) => ({ signalObservationEnabled }),
        },
        {
            key: "autoMatch",
            label: "Auto-match confirmed facts",
            description: "Match confirmed, non-sensitive facts by title or keywords on turn start.",
            checked: summary?.config.autoMatchFacts ?? true,
            patch: (autoMatchFacts) => ({ autoMatchFacts }),
        },
        ...(summary?.config.autoMatchEpisodes !== undefined
            ? [
                {
                    key: "autoMatchEpisodes",
                    label: "Auto-match past episodes",
                    description: "Recall relevant excerpts from prior rooms and sessions on turn start.",
                    checked: summary.config.autoMatchEpisodes,
                    patch: (autoMatchEpisodes) => ({ autoMatchEpisodes }),
                },
            ]
            : []),
    ];
    const kpis = buildMemorySettingsKpis(summary);
    const badges = buildMemorySettingsBadges(summary);
    return (_jsxs("section", { "data-testid": "memory-settings-panel", style: {
            display: "flex",
            flexDirection: "column",
            gap: TOKENS.spaceMd,
            borderRadius: TOKENS.radiusLg,
            border: `1px solid ${TOKENS.border}`,
            backgroundColor: TOKENS.cardBg,
            padding: TOKENS.spaceLg,
            color: TOKENS.text,
        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceMd, flexWrap: "wrap" }, children: [_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: TOKENS.spaceSm, flexWrap: "wrap" }, children: [_jsx(MemoryIcon, { name: "layers", size: 16, color: TOKENS.text }), _jsx("h3", { style: { margin: 0, fontSize: TOKENS.titleSize, lineHeight: TOKENS.titleLine, fontWeight: 600 }, children: plugin.name }), _jsx(MemoryBadge, { tone: pluginHealthTone(plugin.health.status), dot: true, children: plugin.health.status }), _jsxs(MemoryBadge, { tone: "neutral", children: ["v", plugin.version] })] }), _jsx("p", { style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }, children: plugin.description })] }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm, flexShrink: 0 }, children: [nonAgentSpaces.length > 0 && (_jsx("div", { "data-testid": "memory-space-select", style: { width: 144 }, children: _jsx(MemorySelect, { "aria-label": "Filter by Space", value: spaceFilter, onChange: setSpaceFilter, options: buildMemorySpaceOptions(spaces) }) })), _jsx(MemoryButton, { size: "sm", variant: "secondary", loading: previewing, disabled: !resolvedClient, iconLeft: _jsx(MemoryIcon, { name: "file-search", size: 14, color: TOKENS.textMuted }), onClick: () => {
                                    handlePreviewProfile().catch(() => undefined);
                                }, children: "Preview profile" }), _jsx(MemoryButton, { size: "sm", variant: "secondary", loading: loading, iconLeft: _jsx(MemoryIcon, { name: "refresh", size: 13, color: TOKENS.textMuted }), onClick: () => {
                                    if (onRefreshPlugins) {
                                        Promise.resolve(onRefreshPlugins()).catch(() => undefined);
                                    }
                                    triggerRefresh();
                                }, children: "Refresh" })] })] }), plugin.health.message && (_jsx("div", { style: {
                    borderRadius: TOKENS.radiusMd,
                    border: `1px solid ${TOKENS.borderSubtle}`,
                    backgroundColor: TOKENS.insetBg,
                    padding: "8px 12px",
                    fontSize: TOKENS.captionSize,
                    lineHeight: TOKENS.captionLine,
                    color: TOKENS.textMuted,
                }, children: plugin.health.message })), _jsx("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: TOKENS.spaceSm }, children: kpis.map((item) => (_jsxs("div", { style: {
                        borderRadius: TOKENS.radiusMd,
                        border: `1px solid ${TOKENS.borderSubtle}`,
                        backgroundColor: TOKENS.insetBg,
                        padding: 10,
                    }, children: [_jsx("div", { style: { fontSize: TOKENS.microSize, lineHeight: TOKENS.microLine, color: TOKENS.textFaint }, children: item.label }), _jsx("div", { style: {
                                marginTop: 2,
                                fontSize: TOKENS.bodySize,
                                lineHeight: TOKENS.bodyLine,
                                fontWeight: 600,
                                fontVariantNumeric: "tabular-nums",
                                color: TOKENS.text,
                            }, children: item.value })] }, item.label))) }), _jsx("div", { style: {
                    display: "flex",
                    flexDirection: "column",
                    borderRadius: TOKENS.radiusMd,
                    border: `1px solid ${TOKENS.borderSubtle}`,
                    padding: "0 12px",
                }, children: toggles.map((item, idx) => (_jsxs("div", { style: {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: TOKENS.spaceMd,
                        padding: "10px 0",
                        borderTop: idx > 0 ? `1px solid ${TOKENS.borderSubtle}` : "none",
                    }, children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("div", { style: { fontSize: TOKENS.listSize, lineHeight: TOKENS.listLine, fontWeight: 500, color: TOKENS.text }, children: item.label }), _jsx("div", { style: { fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.textMuted }, children: item.description })] }), _jsx(MemorySwitch, { checked: item.checked, disabled: !resolvedClient || !summary || updatingKey === item.key, "aria-label": item.label, onCheckedChange: (next) => {
                                applyConfigToggle(item.key, item.patch(next)).catch(() => undefined);
                            } })] }, item.key))) }), error && (_jsx("p", { role: "alert", style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }, children: error })), profilePreview && (_jsxs("div", { "data-testid": "memory-profile-preview", style: {
                    borderRadius: TOKENS.radiusMd,
                    border: `1px solid ${TOKENS.borderSubtle}`,
                    backgroundColor: TOKENS.insetBg,
                    padding: 10,
                }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceSm }, children: [_jsx("span", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: `Owner Profile (${profilePreview.day})` }), _jsx(MemoryBadge, { tone: "accent", children: `${profilePreview.estimatedTokens} tok` })] }), _jsx("pre", { style: {
                            margin: "6px 0 0",
                            maxHeight: 144,
                            overflow: "auto",
                            whiteSpace: "pre-wrap",
                            fontSize: TOKENS.captionSize,
                            lineHeight: 1.5,
                            color: TOKENS.textMuted,
                            fontFamily: TOKENS.fontMono,
                        }, children: profilePreview.profileMarkdown || "No eligible facts yet." })] })), resolvedClient && (_jsxs("div", { style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    borderTop: `1px solid ${TOKENS.borderSubtle}`,
                    paddingTop: TOKENS.spaceMd,
                }, children: [_jsx("div", { "data-testid": "memory-cognition-tabs", style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm }, children: _jsx(MemorySegmentedControl, { "aria-label": "Inspect Memory & Cognition", value: activeTab, onChange: setActiveTab, options: [
                                { value: "", label: "Summary" },
                                { value: "grounding", label: "Grounding & Revisions" },
                                { value: "graph", label: "Concept Graph" },
                                { value: "retention", label: "FSRS-5 Retention" },
                            ] }) }), activeTab && (_jsx(MemoryCognitionPanel, { tab: activeTab, client: resolvedClient, spaceId: numericSpaceId, spaces: spaces, onMutated: triggerRefresh, ui: ui }))] })), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [(plugin.uiSlots ?? []).map((slot) => (_jsx(MemoryBadge, { tone: "neutral", variant: "outline", children: slot.slot }, slot.slotId))), badges.map((badge) => (_jsx(MemoryBadge, { tone: badge.tone, children: badge.label }, badge.key)))] })] }));
}
export default MemorySettingsPanel;
