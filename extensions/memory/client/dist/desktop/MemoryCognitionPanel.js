import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatMemoryPercent, formatMemoryRetentionReviewSummary, getMemoryStatusTone } from "../model.js";
import { MemoryBadge, MemoryButton, MemoryCheckbox, MemoryInput, MemorySegmentedControl, MemorySelect, TOKENS, resolveMemoryClient, } from "./primitives.js";
export const INITIAL_LINK_FORM = {
    fromConcept: "",
    fromTitle: "",
    toConcept: "",
    toTitle: "",
    weight: "1.0",
    rationale: "",
};
export const LINK_KINDS = [
    { value: "requires", label: "requires" },
    { value: "solves", label: "solves" },
    { value: "contrasts_with", label: "contrasts with" },
    { value: "part_of", label: "part of" },
    { value: "extends", label: "extends" },
];
export const REVIEW_OUTCOMES = [
    { value: "boost", label: "Boost" },
    { value: "easy", label: "Easy" },
    { value: "good", label: "Good" },
    { value: "hard", label: "Hard" },
    { value: "again", label: "Again" },
    { value: "ignore", label: "Ignore" },
];
const toFilterOptions = (allLabel, values) => [
    { value: "", label: allLabel },
    ...values.map((value) => ({ value, label: value })),
];
export const GROUNDING_OPTIONS = toFilterOptions("All statuses", [
    "grounded",
    "low_trust",
    "ungrounded",
    "held",
    "superseded",
    "contested",
]);
export const REVISION_OPTIONS = toFilterOptions("All outcomes", [
    "superseded",
    "conflict_resolved",
    "rejected_by_entrenchment",
    "contested",
]);
export const HEALTH_OPTIONS = toFilterOptions("All", ["due", "fading", "solid", "new"]);
const ROW_CARD_STYLE = {
    borderRadius: TOKENS.radiusMd,
    border: `1px solid ${TOKENS.borderSubtle}`,
    backgroundColor: TOKENS.bg,
};
/** Clamps a user-entered graph link weight string into `[0.1, 2.0]`, defaulting to `1`. */
export function clampMemoryLinkWeight(raw) {
    return Math.min(2, Math.max(0.1, Number(raw) || 1));
}
/** Builds a normalized graph-link upsert payload, or `null` when either endpoint ID is empty. */
export function buildMemoryGraphLinkPayload(options) {
    const fromConceptId = options.form.fromConcept.trim();
    const toConceptId = options.form.toConcept.trim();
    if (!fromConceptId || !toConceptId)
        return null;
    const rationale = options.form.rationale.trim();
    const fromTitle = options.form.fromTitle.trim();
    const toTitle = options.form.toTitle.trim();
    return {
        fromConceptId,
        toConceptId,
        kind: options.kind,
        weight: clampMemoryLinkWeight(options.form.weight),
        ...(rationale ? { rationale } : {}),
        ...(options.shared ? { shared: true } : options.spaceId ? { spaceId: options.spaceId } : {}),
        ...(fromTitle ? { fromTitle } : {}),
        ...(toTitle ? { toTitle } : {}),
    };
}
/** Inspector for Grounding & Revisions, Space-partitioned Concept Graph, and FSRS-5 Retention. */
export function MemoryCognitionPanel({ tab, client: clientProp, spaceId, onMutated, ui }) {
    const client = useMemo(() => resolveMemoryClient(clientProp), [clientProp]);
    const [groundingFilter, setGroundingFilter] = useState("");
    const [revisionFilter, setRevisionFilter] = useState("");
    const [grounding, setGrounding] = useState(null);
    const [revisions, setRevisions] = useState(null);
    const [resolvingId, setResolvingId] = useState(null);
    const [focusConcept, setFocusConcept] = useState("");
    const [maxHops, setMaxHops] = useState("1");
    const [graph, setGraph] = useState(null);
    const [linkForm, setLinkForm] = useState(INITIAL_LINK_FORM);
    const [linkKind, setLinkKind] = useState("requires");
    const [linkShared, setLinkShared] = useState(false);
    const [healthFilter, setHealthFilter] = useState("");
    const [belowOnly, setBelowOnly] = useState(false);
    const [retention, setRetention] = useState(null);
    const [lastInterval, setLastInterval] = useState({});
    const [error, setError] = useState(null);
    const patchLinkForm = (patch) => setLinkForm((cur) => ({ ...cur, ...patch }));
    const notifyError = (title, err) => {
        const description = err instanceof Error ? err.message : "";
        if (ui) {
            ui.notify({ title, body: description, tone: "danger" });
            return;
        }
        setError(description ? `${title}: ${description}` : title);
    };
    const runLoad = useCallback(async (fallback, load) => {
        setError(null);
        try {
            await load();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : fallback);
        }
    }, []);
    const loadGrounding = useCallback(async () => {
        if (!client)
            return;
        await runLoad("Could not load grounding and revisions", async () => {
            const [g, r] = await Promise.all([
                client.getGrounding({ ...(groundingFilter ? { status: groundingFilter } : {}), limit: 30 }),
                client.getRevisions({ ...(revisionFilter ? { outcome: revisionFilter } : {}), limit: 30 }),
            ]);
            setGrounding(g);
            setRevisions(r);
        });
    }, [client, groundingFilter, revisionFilter, runLoad]);
    const loadGraph = useCallback(async () => {
        if (!client)
            return;
        await runLoad("Could not load concept graph", async () => {
            setGraph(await client.getGraph({
                ...(spaceId ? { spaceId } : {}),
                ...(focusConcept ? { conceptId: focusConcept, maxHops: Number(maxHops) || 1 } : {}),
            }));
        });
    }, [client, focusConcept, maxHops, runLoad, spaceId]);
    const loadRetention = useCallback(async () => {
        if (!client)
            return;
        await runLoad("Could not load retention items", async () => {
            setRetention(await client.getRetention({
                ...(spaceId ? { spaceId } : {}),
                ...(healthFilter ? { health: healthFilter } : {}),
                ...(belowOnly ? { belowThreshold: true } : {}),
                limit: 50,
            }));
        });
    }, [belowOnly, client, healthFilter, runLoad, spaceId]);
    useEffect(() => {
        if (tab === "grounding")
            loadGrounding().catch(() => undefined);
        if (tab === "graph")
            loadGraph().catch(() => undefined);
        if (tab === "retention")
            loadRetention().catch(() => undefined);
    }, [loadGraph, loadGrounding, loadRetention, tab]);
    const handleResolveConflict = async (conflictId, winningClaimId) => {
        if (!client)
            return;
        setResolvingId(`${conflictId}:${winningClaimId}`);
        try {
            await client.resolveConflict({ conflictId, winningClaimId });
            ui?.notify({ title: "Resolved memory conflict", tone: "success" });
            await loadGrounding();
            onMutated();
        }
        catch (err) {
            notifyError("Could not resolve conflict", err);
        }
        finally {
            setResolvingId(null);
        }
    };
    const handleAddLink = async () => {
        const payload = buildMemoryGraphLinkPayload({ form: linkForm, kind: linkKind, shared: linkShared, spaceId });
        if (!client || !payload)
            return;
        try {
            await client.upsertGraphLink(payload);
            setLinkForm(INITIAL_LINK_FORM);
            ui?.notify({ title: "Linked concepts", tone: "success" });
            await loadGraph();
            onMutated();
        }
        catch (err) {
            notifyError("Could not link concepts", err);
        }
    };
    const handleReview = async (itemId, outcome) => {
        if (!client)
            return;
        try {
            const res = await client.reviewRetention(itemId, { outcome, ...(spaceId ? { spaceId } : {}) });
            setRetention((cur) => (cur ? { ...cur, items: cur.items.map((it) => (it.itemId === itemId ? res.item : it)) } : cur));
            setLastInterval((cur) => ({ ...cur, [itemId]: `Next ${res.nextIntervalDays.toFixed(1)}d (${res.rating})` }));
            onMutated();
        }
        catch (err) {
            notifyError("Review failed", err);
        }
    };
    if (!client)
        return null;
    return (_jsxs("div", { style: {
            display: "flex",
            flexDirection: "column",
            gap: TOKENS.spaceMd,
            borderRadius: TOKENS.radiusMd,
            border: `1px solid ${TOKENS.borderSubtle}`,
            backgroundColor: TOKENS.insetBg,
            padding: TOKENS.spaceMd,
        }, children: [error && (_jsx("p", { role: "alert", style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }, children: error })), tab === "grounding" && (_jsxs("div", { "data-testid": "memory-tab-grounding", style: { display: "flex", flexDirection: "column", gap: TOKENS.spaceMd }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm }, children: [_jsx("div", { style: { width: 176 }, children: _jsx(MemorySelect, { label: "Grounding status", value: groundingFilter, onChange: setGroundingFilter, options: GROUNDING_OPTIONS }) }), _jsx("div", { style: { width: 208 }, children: _jsx(MemorySelect, { label: "Revision outcome", value: revisionFilter, onChange: setRevisionFilter, options: REVISION_OPTIONS }) })] }), revisions && revisions.openConflicts.length > 0 && (_jsxs("div", { "data-testid": "memory-open-conflicts", style: { display: "flex", flexDirection: "column", gap: TOKENS.spaceSm }, children: [_jsx("div", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: `Open Conflicts (${revisions.openConflicts.length})` }), revisions.openConflicts.map((conflict) => (_jsxs("div", { style: {
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 6,
                                    borderRadius: TOKENS.radiusMd,
                                    border: `1px solid ${TOKENS.border}`,
                                    padding: 10,
                                }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: TOKENS.spaceSm, fontSize: TOKENS.captionSize }, children: [_jsx("span", { style: { fontFamily: TOKENS.fontMono, fontWeight: 500, color: TOKENS.text }, children: conflict.slotKey }), _jsx(MemoryBadge, { tone: "warn", children: conflict.conflictId })] }), conflict.contenders.map((cont) => (_jsxs("div", { style: {
                                            display: "flex",
                                            flexWrap: "wrap",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            gap: TOKENS.spaceSm,
                                            borderRadius: TOKENS.radiusSm,
                                            backgroundColor: TOKENS.bg,
                                            padding: "6px 8px",
                                            fontSize: TOKENS.captionSize,
                                        }, children: [_jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("span", { style: { fontWeight: 500, color: TOKENS.text }, children: cont.value }), _jsxs("div", { style: {
                                                            display: "flex",
                                                            flexWrap: "wrap",
                                                            alignItems: "center",
                                                            gap: 6,
                                                            fontSize: TOKENS.microSize,
                                                            color: TOKENS.textMuted,
                                                        }, children: [_jsx(MemoryBadge, { tone: "neutral", children: cont.authority }), _jsx("span", { children: formatMemoryPercent(cont.confidence) }), cont.sources.length > 0 && _jsx("span", { children: cont.sources.join(", ") })] })] }), _jsx(MemoryButton, { size: "sm", variant: "secondary", "data-testid": `resolve-conflict-${conflict.conflictId}-${cont.claimId}`, loading: resolvingId === `${conflict.conflictId}:${cont.claimId}`, onClick: () => {
                                                    handleResolveConflict(conflict.conflictId, cont.claimId).catch(() => undefined);
                                                }, children: "Accept claim" })] }, cont.claimId)))] }, conflict.conflictId)))] })), _jsxs("div", { "data-testid": "memory-grounding-list", style: { display: "flex", flexDirection: "column", gap: 6 }, children: [_jsx("div", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: `Grounding Provenance (${grounding?.receipts.length ?? 0})` }), (grounding?.receipts ?? []).length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TOKENS.captionSize, color: TOKENS.textFaint }, children: "No grounding receipts match." })) : ((grounding?.receipts ?? []).map((receipt) => (_jsxs("div", { style: {
                                    ...ROW_CARD_STYLE,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4,
                                    padding: "8px 10px",
                                    fontSize: TOKENS.captionSize,
                                }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [_jsx("span", { style: { fontFamily: TOKENS.fontMono, fontWeight: 500, color: TOKENS.text }, children: receipt.factId ?? receipt.claimId }), _jsx(MemoryBadge, { tone: getMemoryStatusTone(receipt.groundingStatus), children: receipt.groundingStatus }), _jsx(MemoryBadge, { tone: "neutral", children: receipt.authority }), _jsx("span", { style: { color: TOKENS.textMuted }, children: receipt.speaker }), _jsx("span", { style: { fontVariantNumeric: "tabular-nums", color: TOKENS.textMuted }, children: formatMemoryPercent(receipt.confidence) })] }), _jsx("div", { style: { color: TOKENS.text }, children: receipt.value }), _jsx("div", { style: { fontFamily: TOKENS.fontMono, fontSize: TOKENS.microSize, color: TOKENS.textFaint }, children: `${receipt.slotKey} · ${receipt.sourceRef}` })] }, receipt.receiptId))))] }), _jsxs("div", { "data-testid": "memory-revisions-list", style: { display: "flex", flexDirection: "column", gap: 6 }, children: [_jsx("div", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: `Revision & Supersession History (${revisions?.receipts.length ?? 0})` }), (revisions?.receipts ?? []).length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TOKENS.captionSize, color: TOKENS.textFaint }, children: "No revision receipts match." })) : ((revisions?.receipts ?? []).map((rev) => (_jsxs("div", { style: {
                                    ...ROW_CARD_STYLE,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4,
                                    padding: "8px 10px",
                                    fontSize: TOKENS.captionSize,
                                }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [_jsx(MemoryBadge, { tone: getMemoryStatusTone(rev.outcome), children: rev.outcome }), _jsx("span", { style: { fontFamily: TOKENS.fontMono, fontWeight: 500, color: TOKENS.text }, children: rev.factId ?? rev.claimId }), _jsx(MemoryBadge, { tone: "neutral", children: rev.authority }), rev.supersededBy && (_jsx("span", { style: { fontSize: TOKENS.microSize, color: TOKENS.textMuted }, children: `superseded by ${rev.supersededBy}` })), rev.supersededIds.length > 0 && (_jsx("span", { style: { fontSize: TOKENS.microSize, color: TOKENS.textMuted }, children: `replaces ${rev.supersededIds.join(", ")}` })), rev.incumbentId && (_jsx("span", { style: { fontSize: TOKENS.microSize, color: TOKENS.textMuted }, children: `kept ${rev.incumbentId}` }))] }), _jsx("div", { style: { color: TOKENS.textMuted }, children: rev.reason })] }, rev.receiptId))))] })] })), tab === "graph" && (_jsxs("div", { "data-testid": "memory-tab-graph", style: { display: "flex", flexDirection: "column", gap: TOKENS.spaceMd }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: TOKENS.spaceSm }, children: [_jsx(MemorySegmentedControl, { "aria-label": "Neighborhood hops", value: maxHops, onChange: setMaxHops, options: ["1", "2", "3", "4"].map((h) => ({ value: h, label: `${h} hop${h === "1" ? "" : "s"}` })) }), focusConcept && (_jsx(MemoryButton, { size: "sm", variant: "ghost", onClick: () => setFocusConcept(""), children: `Clear focus (${focusConcept})` }))] }), graph?.hasPrerequisiteCycle && (_jsx("p", { style: {
                            margin: 0,
                            borderRadius: TOKENS.radiusMd,
                            border: `1px solid ${TOKENS.border}`,
                            backgroundColor: TOKENS.warnSoft,
                            padding: "6px 10px",
                            fontSize: TOKENS.captionSize,
                            color: TOKENS.warnText,
                        }, children: "Prerequisite cycle detected in visible concepts." })), _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [_jsx("div", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: `Concepts (${graph?.nodes.length ?? 0})` }), (graph?.nodes ?? []).map((node) => (_jsxs("button", { type: "button", "data-testid": `memory-graph-node-${node.conceptId}`, onClick: () => setFocusConcept(node.conceptId), style: {
                                    ...ROW_CARD_STYLE,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4,
                                    padding: "8px 10px",
                                    textAlign: "left",
                                    fontSize: TOKENS.captionSize,
                                    cursor: "pointer",
                                }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [_jsx("span", { style: { fontWeight: 500, color: TOKENS.text }, children: node.title }), _jsx("span", { style: { fontFamily: TOKENS.fontMono, fontSize: TOKENS.microSize, color: TOKENS.textFaint }, children: node.conceptId }), _jsx(MemoryBadge, { tone: "neutral", children: node.shared ? "Shared" : node.scopeId }), _jsx(MemoryBadge, { tone: getMemoryStatusTone(node.health), children: node.health }), _jsx("span", { style: { fontVariantNumeric: "tabular-nums", color: TOKENS.textMuted }, children: formatMemoryPercent(node.retrievability) })] }), node.intuition && _jsx("div", { style: { color: TOKENS.textMuted }, children: node.intuition }), node.formalAnchor && (_jsx("div", { style: { fontFamily: TOKENS.fontMono, fontSize: TOKENS.microSize, color: TOKENS.textFaint }, children: node.formalAnchor })), node.whereItBreaks && (_jsx("div", { style: { fontSize: TOKENS.microSize, color: TOKENS.textMuted }, children: `Breaks: ${node.whereItBreaks}` })), !node.prerequisitesReady && node.unreadyPrerequisites.length > 0 && (_jsxs("div", { style: {
                                            display: "flex",
                                            flexWrap: "wrap",
                                            alignItems: "center",
                                            gap: 4,
                                            fontSize: TOKENS.microSize,
                                            color: TOKENS.warnText,
                                        }, children: [_jsx("span", { children: "Unready prerequisites:" }), node.unreadyPrerequisites.map((prereq) => (_jsx(MemoryBadge, { tone: "warn", children: prereq }, prereq)))] }))] }, node.conceptId)))] }), _jsxs("div", { "data-testid": "memory-graph-links", style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("div", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: `Links (${graph?.links.length ?? 0})` }), (graph?.links ?? []).map((link) => (_jsxs("div", { style: {
                                    display: "flex",
                                    flexWrap: "wrap",
                                    alignItems: "center",
                                    gap: 6,
                                    borderRadius: TOKENS.radiusSm,
                                    border: `1px solid ${TOKENS.borderSubtle}`,
                                    backgroundColor: TOKENS.bg,
                                    padding: "6px 10px",
                                    fontSize: TOKENS.captionSize,
                                }, children: [_jsx("span", { style: { fontFamily: TOKENS.fontMono, color: TOKENS.text }, children: link.fromConceptId }), _jsx(MemoryBadge, { tone: "neutral", children: link.kind }), _jsx("span", { style: { fontFamily: TOKENS.fontMono, color: TOKENS.text }, children: link.toConceptId }), _jsx("span", { style: { fontSize: TOKENS.microSize, color: TOKENS.textFaint }, children: `w=${link.weight.toFixed(1)}` }), link.rationale && _jsx("span", { style: { color: TOKENS.textMuted }, children: `· ${link.rationale}` })] }, `${link.fromConceptId}-${link.kind}-${link.toConceptId}-${link.scopeId}`)))] }), _jsxs("div", { "data-testid": "memory-graph-link-form", style: { ...ROW_CARD_STYLE, display: "flex", flexDirection: "column", gap: TOKENS.spaceSm, padding: 10 }, children: [_jsx("div", { style: { fontSize: TOKENS.captionSize, fontWeight: 600, color: TOKENS.text }, children: "Link concepts" }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: TOKENS.spaceSm }, children: [_jsx(MemoryInput, { label: "From concept ID", monospace: true, value: linkForm.fromConcept, onChange: (val) => patchLinkForm({ fromConcept: val }), placeholder: "e.g. systems/raft" }), _jsx(MemoryInput, { label: "From title (optional)", value: linkForm.fromTitle, onChange: (val) => patchLinkForm({ fromTitle: val }) }), _jsx(MemoryInput, { label: "To concept ID", monospace: true, value: linkForm.toConcept, onChange: (val) => patchLinkForm({ toConcept: val }), placeholder: "e.g. systems/quorums" }), _jsx(MemoryInput, { label: "To title (optional)", value: linkForm.toTitle, onChange: (val) => patchLinkForm({ toTitle: val }) }), _jsx(MemorySelect, { label: "Kind", value: linkKind, onChange: setLinkKind, options: LINK_KINDS }), _jsx(MemoryInput, { label: "Weight (0.1\u20132.0)", value: linkForm.weight, onChange: (val) => patchLinkForm({ weight: val }) })] }), _jsx(MemoryInput, { label: "Rationale (optional)", value: linkForm.rationale, onChange: (val) => patchLinkForm({ rationale: val }) }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceSm }, children: [_jsx(MemoryCheckbox, { label: "Shared across Spaces", checked: linkShared, onCheckedChange: setLinkShared }), _jsx(MemoryButton, { size: "sm", variant: "secondary", disabled: !linkForm.fromConcept.trim() || !linkForm.toConcept.trim(), onClick: () => {
                                            handleAddLink().catch(() => undefined);
                                        }, children: "Add link" })] })] })] })), tab === "retention" && (_jsxs("div", { "data-testid": "memory-tab-retention", style: { display: "flex", flexDirection: "column", gap: TOKENS.spaceMd }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: TOKENS.spaceSm }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: TOKENS.spaceMd }, children: [_jsx("div", { style: { width: 144 }, children: _jsx(MemorySelect, { label: "Health", value: healthFilter, onChange: setHealthFilter, options: HEALTH_OPTIONS }) }), _jsx("div", { style: { paddingBottom: 4 }, children: _jsx(MemoryCheckbox, { label: "Below priority floor only", checked: belowOnly, onCheckedChange: setBelowOnly }) })] }), retention && (_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: TOKENS.captionSize }, children: [_jsx(MemoryBadge, { tone: "neutral", children: `${retention.total} items` }), _jsx(MemoryBadge, { tone: retention.dueCount > 0 ? "warn" : "neutral", children: `${retention.dueCount} due` }), _jsx(MemoryBadge, { tone: retention.belowThresholdCount > 0 ? "warn" : "neutral", children: `${retention.belowThresholdCount} below floor` })] }))] }), (retention?.items ?? []).length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TOKENS.captionSize, color: TOKENS.textFaint }, children: "No retention items match." })) : ((retention?.items ?? []).map((item) => (_jsxs("div", { "data-testid": `memory-retention-item-${item.itemId}`, style: {
                            ...ROW_CARD_STYLE,
                            display: "flex",
                            flexDirection: "column",
                            gap: TOKENS.spaceSm,
                            padding: 10,
                            fontSize: TOKENS.captionSize,
                        }, children: [_jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [_jsx("span", { style: { fontWeight: 500, color: TOKENS.text }, children: item.title }), _jsx(MemoryBadge, { tone: "neutral", children: item.shared ? "Shared" : item.scopeId }), _jsx(MemoryBadge, { tone: getMemoryStatusTone(item.health), children: item.health }), item.belowThreshold && _jsx(MemoryBadge, { tone: "warn", children: "Below floor" }), _jsx("span", { style: { fontVariantNumeric: "tabular-nums", color: TOKENS.textMuted }, children: `R ${formatMemoryPercent(item.retrievability)} / floor ${formatMemoryPercent(item.priorityFloor)}` }), item.stabilityDays != null && _jsx("span", { style: { color: TOKENS.textMuted }, children: `S ${item.stabilityDays.toFixed(1)}d` }), item.difficulty != null && _jsx("span", { style: { color: TOKENS.textMuted }, children: `D ${item.difficulty.toFixed(1)}` }), _jsx("span", { style: { fontSize: TOKENS.microSize, color: TOKENS.textFaint }, children: formatMemoryRetentionReviewSummary(item) })] }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }, children: [REVIEW_OUTCOMES.map((outcome) => (_jsx(MemoryButton, { size: "sm", variant: "ghost", onClick: () => {
                                            handleReview(item.itemId, outcome.value).catch(() => undefined);
                                        }, children: outcome.label }, outcome.value))), lastInterval[item.itemId] && (_jsx("span", { style: { marginLeft: "auto", fontSize: TOKENS.microSize, color: TOKENS.textMuted }, children: lastInterval[item.itemId] }))] })] }, item.itemId))))] }))] }));
}
export default MemoryCognitionPanel;
