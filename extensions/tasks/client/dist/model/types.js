/** Type guard verifying that an unknown value is a canonical [`WorkItemDetail`]. */
export function isWorkItemDetail(value) {
    if (typeof value !== "object" || value === null)
        return false;
    const obj = value;
    return (typeof obj.threadId === "number" &&
        typeof obj.stage === "string" &&
        typeof obj.workKind === "string" &&
        Array.isArray(obj.children) &&
        Array.isArray(obj.proofChecks) &&
        Array.isArray(obj.evidence) &&
        Array.isArray(obj.regressionLinks) &&
        Array.isArray(obj.statusHistory));
}
/** Extracts a [`WorkItemDetail`] from a canonical `ThreadDetail`-shaped payload, or `null` when absent. */
export function extractWorkItemDetailFromThreadDetail(detail) {
    if (typeof detail !== "object" || detail === null || !("workItemDetail" in detail))
        return null;
    const candidate = detail.workItemDetail;
    return isWorkItemDetail(candidate) ? candidate : null;
}
/** Projects a [`WorkItemSummary`] down from a full [`WorkItemDetail`]. */
export function extractWorkItemSummaryFromDetail(detail) {
    const summary = {
        threadId: detail.threadId,
        key: detail.key,
        workKind: detail.workKind,
        stage: detail.stage,
        childRequired: detail.childRequired,
        needsYou: detail.needsYou,
        needsDecision: detail.needsDecision,
        blocked: detail.blocked,
        buildTrackingEnabled: detail.buildTrackingEnabled,
        regressionFound: detail.regressionFound,
        proofSummary: detail.proofSummary,
        statusLine: detail.statusLine,
    };
    if (detail.closureKind !== undefined)
        summary.closureKind = detail.closureKind;
    if (detail.firstDoneAt !== undefined)
        summary.firstDoneAt = detail.firstDoneAt;
    if (detail.needsDecisionReason !== undefined)
        summary.needsDecisionReason = detail.needsDecisionReason;
    if (detail.blockedReason !== undefined)
        summary.blockedReason = detail.blockedReason;
    if (detail.blockedSince !== undefined)
        summary.blockedSince = detail.blockedSince;
    if (detail.buildLabel !== undefined)
        summary.buildLabel = detail.buildLabel;
    if (detail.shippedLabel !== undefined)
        summary.shippedLabel = detail.shippedLabel;
    if (detail.regressions !== undefined)
        summary.regressions = detail.regressions;
    if (detail.regressionOf !== undefined)
        summary.regressionOf = detail.regressionOf;
    if (detail.lead !== undefined)
        summary.lead = detail.lead;
    if (detail.helpers !== undefined)
        summary.helpers = detail.helpers;
    if (detail.startsAfter !== undefined)
        summary.startsAfter = detail.startsAfter;
    if (detail.blocks !== undefined)
        summary.blocks = detail.blocks;
    if (detail.latestStatusEvent !== undefined)
        summary.latestStatusEvent = detail.latestStatusEvent;
    return summary;
}
/** Extracts deduplicated directed relation edges from a [`WorkItemSummary`]. */
export function extractWorkItemSummaryRelations(summary) {
    const byId = new Map();
    const add = (direction, relation) => {
        if (!relation || byId.has(relation.id))
            return;
        byId.set(relation.id, { direction, relation });
    };
    for (const rel of summary.startsAfter ?? []) {
        add(rel.kind === "depends_on" ? "outgoing" : "incoming", rel);
    }
    for (const rel of summary.blocks ?? []) {
        add(rel.kind === "blocks" ? "outgoing" : "incoming", rel);
    }
    for (const rel of summary.regressions ?? []) {
        add("incoming", rel);
    }
    add("outgoing", summary.regressionOf);
    return [...byId.values()];
}
/** Extracts deduplicated directed relation edges from a full [`WorkItemDetail`]. */
export function extractWorkItemDetailRelations(detail) {
    const byId = new Map();
    for (const entry of extractWorkItemSummaryRelations(detail)) {
        byId.set(entry.relation.id, entry);
    }
    for (const rel of detail.regressionLinks ?? []) {
        if (byId.has(rel.id))
            continue;
        const direction = detail.regressionOf?.id === rel.id ? "outgoing" : "incoming";
        byId.set(rel.id, { direction, relation: rel });
    }
    return [...byId.values()];
}
