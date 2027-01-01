import { extractWorkItemDetailFromThreadDetail, extractWorkItemDetailRelations, extractWorkItemSummaryFromDetail, extractWorkItemSummaryRelations, isWorkItemDetail, } from "./model/types.js";
/** Namespaced `entities_cache` kinds owned by the Tasks extension (`"tasks:*"`). */
export const TASKS_MIRROR_ENTITY_KINDS = {
    THREAD: "tasks:thread",
    WORK_ITEM_DETAIL: "tasks:work_item_detail",
    WORK_ITEM_ASSIGNMENTS: "tasks:work_item_assignments",
    WORK_ITEM_CHECKS: "tasks:work_item_checks",
    WORK_ITEM_EVIDENCE: "tasks:work_item_evidence",
    WORK_ITEM_RELATIONS: "tasks:work_item_relations",
    WORK_ITEM_EVENTS: "tasks:work_item_events",
    ISSUES_BOARD: "tasks:issues_board",
    GOALS_COMPASS: "tasks:goals_compass",
    TASK_VIEWS: "tasks:task_views",
};
function assertServerId(serverId) {
    const trimmed = serverId.trim();
    if (trimmed.length === 0) {
        throw new Error("serverId must be a non-empty string");
    }
    return trimmed;
}
function safeJsonStringify(value) {
    return JSON.stringify(value);
}
function parseJsonSafe(raw, fallback) {
    if (!raw)
        return fallback;
    try {
        return JSON.parse(raw);
    }
    catch {
        return fallback;
    }
}
function isWorkItemSummaryLike(value) {
    if (typeof value !== "object" || value === null)
        return false;
    const obj = value;
    return typeof obj.threadId === "number" && typeof obj.stage === "string" && typeof obj.workKind === "string";
}
function deduplicateAssignments(lead, helpers) {
    const seenIds = new Set();
    let hasLead = false;
    const result = [];
    const candidates = [...(lead ? [lead] : []), ...(helpers ?? [])];
    for (const assignment of candidates) {
        if (seenIds.has(assignment.id))
            continue;
        if (assignment.role === "lead") {
            if (hasLead)
                continue;
            hasLead = true;
        }
        seenIds.add(assignment.id);
        result.push(assignment);
    }
    return result;
}
function toAssignmentRecord(serverId, threadId, assignment, ts) {
    return {
        serverId,
        threadId,
        id: assignment.id,
        principalKind: assignment.principalKind,
        agentId: assignment.agentId ?? null,
        displayName: assignment.displayName,
        role: assignment.role,
        assignedAt: assignment.assignedAt || ts,
        data: assignment,
        updatedAt: ts,
    };
}
function toCheckRecord(serverId, threadId, check, ts) {
    return {
        serverId,
        threadId,
        id: check.id,
        kind: check.kind,
        label: check.label,
        targetRef: check.targetRef ?? null,
        required: check.required,
        status: check.status,
        satisfiedByEvidenceId: check.satisfiedByEvidenceId ?? null,
        satisfiedAt: check.satisfiedAt ?? null,
        waiveReason: check.waiveReason ?? null,
        data: check,
        updatedAt: ts,
    };
}
function toEvidenceRecord(serverId, threadId, evidence, ts) {
    return {
        serverId,
        threadId,
        id: evidence.id,
        kind: evidence.kind,
        externalUri: evidence.externalUri,
        externalId: evidence.externalId ?? null,
        commitSha: evidence.commitSha ?? null,
        state: evidence.state,
        trustLevel: evidence.trustLevel,
        sourcePlugin: evidence.sourcePlugin,
        observedAt: evidence.observedAt || ts,
        updatedAt: evidence.updatedAt || ts,
        data: evidence,
    };
}
function toRelationRecord(serverId, threadId, entry, ts) {
    const { direction, relation } = entry;
    return {
        serverId,
        threadId,
        id: relation.id,
        direction,
        kind: relation.kind,
        relatedThreadId: relation.threadId,
        relatedKey: relation.key,
        relatedTitle: relation.title,
        relatedStage: relation.stage,
        note: relation.note ?? null,
        createdAt: relation.createdAt || ts,
        data: relation,
        updatedAt: ts,
    };
}
function toEventRecord(serverId, threadId, event, ts) {
    return {
        serverId,
        threadId,
        id: event.id,
        kind: event.kind,
        fromStatus: event.fromStatus ?? null,
        toStatus: event.toStatus ?? null,
        actorKind: event.actor.kind,
        actorId: event.actor.id ?? null,
        reason: event.reason ?? null,
        evidenceId: event.evidenceId ?? null,
        at: event.at || ts,
        data: event,
        updatedAt: ts,
    };
}
function compareThreads(a, b) {
    const needsDiff = (b.needsYou ? 1 : 0) - (a.needsYou ? 1 : 0);
    if (needsDiff !== 0)
        return needsDiff;
    if (a.updatedAt !== b.updatedAt)
        return b.updatedAt.localeCompare(a.updatedAt);
    return b.id - a.id;
}
/** Projects a [`ThreadSummary`] into a canonical [`MirrorThreadRecord`], optionally preserving cached detail fields. */
export function buildMirrorThreadRecord(serverId, thread, nowIso, existing) {
    const sid = assertServerId(serverId);
    const phaseKind = thread.phase?.kind ?? null;
    const urgency = thread.urgencyTier ?? null;
    const taskId = thread.work?.taskId ?? null;
    const wi = thread.workItem ?? null;
    const legacyNeedsYou = thread.surface === "needs_you" || urgency === "high" || urgency === "urgent" || phaseKind === "waiting" || thread.status === "waiting";
    const needsYou = wi ? wi.needsYou : legacyNeedsYou;
    const assigneeAgentId = wi ? (wi.lead?.agentId ?? null) : (thread.assigneeAgentId ?? thread.work?.assigneeAgentId ?? null);
    return {
        serverId: sid,
        id: thread.id,
        roomId: thread.id,
        spaceId: thread.spaceId ?? null,
        parentRoomId: thread.parentThreadId ?? thread.channelId ?? null,
        taskId,
        title: thread.title,
        status: thread.status,
        phase: phaseKind,
        urgencyTier: urgency,
        assigneeAgentId,
        needsYou,
        workStage: wi?.stage ?? null,
        workKind: wi?.workKind ?? null,
        closureKind: wi?.closureKind ?? null,
        firstDoneAt: wi?.firstDoneAt ?? null,
        needsDecision: wi?.needsDecision ?? false,
        blocked: wi?.blocked ?? false,
        shippedLabel: wi?.shippedLabel ?? null,
        regressionFound: wi?.regressionFound ?? false,
        leadKind: wi?.lead?.principalKind ?? null,
        leadAgentId: wi?.lead?.agentId ?? null,
        summary: thread,
        detailJson: existing?.detailJson ?? null,
        etag: existing?.etag ?? null,
        detailFetchedAt: existing?.detailFetchedAt ?? null,
        updatedAt: thread.lastAt ?? thread.updatedAt ?? thread.createdAt ?? nowIso,
        deletedAt: null,
    };
}
function applySummaryProjectionToThread(existing, summary, ts) {
    const mergedSummary = {
        ...existing.summary,
        workItem: summary,
    };
    const assigneeAgentId = summary.lead
        ? (summary.lead.agentId ?? null)
        : (existing.summary.assigneeAgentId ?? existing.summary.work?.assigneeAgentId ?? null);
    return {
        ...existing,
        assigneeAgentId,
        needsYou: summary.needsYou,
        workStage: summary.stage,
        workKind: summary.workKind,
        closureKind: summary.closureKind ?? null,
        firstDoneAt: summary.firstDoneAt ?? null,
        needsDecision: summary.needsDecision,
        blocked: summary.blocked,
        shippedLabel: summary.shippedLabel ?? null,
        regressionFound: summary.regressionFound,
        leadKind: summary.lead?.principalKind ?? null,
        leadAgentId: summary.lead?.agentId ?? null,
        summary: mergedSummary,
        updatedAt: ts,
    };
}
/** Creates an isolated in-memory [`TasksEntityCacheAdapter`] (suitable for unit tests and volatile shells). */
export function createMemoryTasksEntityCache(now = () => new Date().toISOString()) {
    const records = new Map();
    const makeKey = (serverId, kind, entityKey) => `${serverId}\0${kind}\0${entityKey}`;
    return {
        getEntity(serverId, kind, entityKey) {
            const sid = assertServerId(serverId);
            const found = records.get(makeKey(sid, kind, entityKey));
            return found ? found : null;
        },
        listEntitiesByKind(serverId, kind, roomId) {
            const sid = assertServerId(serverId);
            const out = [];
            for (const rec of records.values()) {
                if (rec.serverId !== sid)
                    continue;
                if (kind !== undefined && rec.kind !== kind)
                    continue;
                if (roomId !== undefined && rec.roomId !== roomId)
                    continue;
                out.push(rec);
            }
            out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            return out;
        },
        upsertEntity(serverId, entry) {
            const sid = assertServerId(serverId);
            const k = makeKey(sid, entry.kind, entry.entityKey);
            const prev = records.get(k);
            records.set(k, {
                serverId: sid,
                kind: entry.kind,
                entityKey: entry.entityKey,
                roomId: entry.roomId ?? null,
                payload: entry.payload,
                etag: entry.etag ?? prev?.etag ?? null,
                syncSeq: entry.syncSeq ?? 0,
                updatedAt: now(),
                expiresAt: entry.expiresAt ?? null,
            });
        },
        deleteEntity(serverId, kind, entityKey) {
            const sid = assertServerId(serverId);
            records.delete(makeKey(sid, kind, entityKey));
        },
    };
}
/**
 * Creates a framework-neutral Tasks & Work-Items mirror store persisted through Core's generic
 * `entities_cache` adapter under `"tasks:*"` entity kinds.
 */
export function createTasksMirrorStore(cache, options) {
    const now = options?.now ?? (() => new Date().toISOString());
    function writeAssignments(sid, threadId, lead, helpers, ts) {
        const list = deduplicateAssignments(lead, helpers)
            .map((assignment) => toAssignmentRecord(sid, threadId, assignment, ts))
            .sort((a, b) => a.id - b.id);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_ASSIGNMENTS,
            entityKey: String(threadId),
            roomId: threadId,
            payload: list,
        });
    }
    function writeRelations(sid, threadId, entries, ts) {
        const list = entries.map((entry) => toRelationRecord(sid, threadId, entry, ts)).sort((a, b) => a.id - b.id);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_RELATIONS,
            entityKey: String(threadId),
            roomId: threadId,
            payload: list,
        });
    }
    function upsertEvent(sid, threadId, event, ts) {
        const existing = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVENTS, String(threadId))?.payload ?? [];
        const nextRecord = toEventRecord(sid, threadId, event, ts);
        const byId = new Map();
        for (const rec of existing) {
            byId.set(rec.id, rec);
        }
        byId.set(nextRecord.id, nextRecord);
        const sorted = [...byId.values()].sort((a, b) => (a.at !== b.at ? a.at.localeCompare(b.at) : a.id - b.id));
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVENTS,
            entityKey: String(threadId),
            roomId: threadId,
            payload: sorted,
        });
    }
    function syncFromSummary(sid, summary, ts) {
        const threadId = summary.threadId;
        writeAssignments(sid, threadId, summary.lead, summary.helpers, ts);
        writeRelations(sid, threadId, extractWorkItemSummaryRelations(summary), ts);
        if (summary.latestStatusEvent) {
            upsertEvent(sid, threadId, summary.latestStatusEvent, ts);
        }
    }
    function syncFromDetail(sid, detail, ts) {
        const threadId = detail.threadId;
        writeAssignments(sid, threadId, detail.lead, detail.helpers, ts);
        const checks = detail.proofChecks.map((check) => toCheckRecord(sid, threadId, check, ts)).sort((a, b) => a.id - b.id);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_CHECKS,
            entityKey: String(threadId),
            roomId: threadId,
            payload: checks,
        });
        const evidence = detail.evidence
            .map((item) => toEvidenceRecord(sid, threadId, item, ts))
            .sort((a, b) => (a.observedAt !== b.observedAt ? a.observedAt.localeCompare(b.observedAt) : a.id - b.id));
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVIDENCE,
            entityKey: String(threadId),
            roomId: threadId,
            payload: evidence,
        });
        writeRelations(sid, threadId, extractWorkItemDetailRelations(detail), ts);
        const events = detail.statusHistory
            .map((event) => toEventRecord(sid, threadId, event, ts))
            .sort((a, b) => (a.at !== b.at ? a.at.localeCompare(b.at) : a.id - b.id));
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVENTS,
            entityKey: String(threadId),
            roomId: threadId,
            payload: events,
        });
    }
    function updateThreadProjectionFromSummary(sid, summary, ts) {
        const existing = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD, String(summary.threadId))?.payload;
        if (!existing)
            return;
        const updated = applySummaryProjectionToThread(existing, summary, ts);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.THREAD,
            entityKey: String(summary.threadId),
            roomId: summary.threadId,
            payload: updated,
            etag: updated.etag,
        });
    }
    function listThreads(serverId) {
        const sid = assertServerId(serverId);
        return cache
            .listEntitiesByKind(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD)
            .map((rec) => rec.payload)
            .filter((rec) => rec.deletedAt === null)
            .sort(compareThreads);
    }
    function getThread(serverId, id) {
        const sid = assertServerId(serverId);
        const rec = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD, String(id));
        if (!rec || rec.payload.deletedAt !== null)
            return null;
        return rec.payload;
    }
    function upsertThreads(serverId, threads) {
        const sid = assertServerId(serverId);
        const ts = now();
        for (const thread of threads) {
            const existing = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD, String(thread.id))?.payload;
            const record = buildMirrorThreadRecord(sid, thread, ts, existing);
            cache.upsertEntity(sid, {
                kind: TASKS_MIRROR_ENTITY_KINDS.THREAD,
                entityKey: String(thread.id),
                roomId: thread.id,
                payload: record,
                etag: record.etag,
            });
            if (thread.workItem) {
                syncFromSummary(sid, thread.workItem, ts);
            }
        }
    }
    function saveThreadDetail(serverId, id, detail, etag, fetchedAt) {
        const sid = assertServerId(serverId);
        const ts = fetchedAt ?? now();
        const detailJson = safeJsonStringify(detail);
        const existing = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD, String(id))?.payload;
        if (existing) {
            cache.upsertEntity(sid, {
                kind: TASKS_MIRROR_ENTITY_KINDS.THREAD,
                entityKey: String(id),
                roomId: id,
                payload: {
                    ...existing,
                    detailJson,
                    etag: etag ?? null,
                    detailFetchedAt: ts,
                    updatedAt: ts,
                },
                etag: etag ?? null,
            });
        }
        const workItemDetail = extractWorkItemDetailFromThreadDetail(detail);
        const summaryCandidate = !workItemDetail && typeof detail === "object" && detail !== null && "workItem" in detail
            ? detail.workItem
            : undefined;
        if (workItemDetail) {
            cache.upsertEntity(sid, {
                kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_DETAIL,
                entityKey: String(workItemDetail.threadId),
                roomId: workItemDetail.threadId,
                payload: workItemDetail,
                etag: etag ?? null,
            });
            syncFromDetail(sid, workItemDetail, ts);
            updateThreadProjectionFromSummary(sid, extractWorkItemSummaryFromDetail(workItemDetail), ts);
        }
        else if (isWorkItemSummaryLike(summaryCandidate)) {
            syncFromSummary(sid, summaryCandidate, ts);
            updateThreadProjectionFromSummary(sid, summaryCandidate, ts);
        }
    }
    function deleteWorkItem(serverId, threadId) {
        const sid = assertServerId(serverId);
        const key = String(threadId);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_DETAIL, key);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_ASSIGNMENTS, key);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_CHECKS, key);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVIDENCE, key);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_RELATIONS, key);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVENTS, key);
    }
    function deleteThread(serverId, id) {
        const sid = assertServerId(serverId);
        cache.deleteEntity(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD, String(id));
        deleteWorkItem(sid, id);
    }
    function saveWorkItemDetail(serverId, detail, etag, fetchedAt) {
        const sid = assertServerId(serverId);
        const ts = fetchedAt ?? now();
        const summary = extractWorkItemSummaryFromDetail(detail);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_DETAIL,
            entityKey: String(detail.threadId),
            roomId: detail.threadId,
            payload: detail,
            etag: etag ?? null,
        });
        syncFromDetail(sid, detail, ts);
        const existing = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.THREAD, String(detail.threadId))?.payload;
        if (existing) {
            let nextDetailJson = existing.detailJson;
            if (existing.detailJson) {
                const parsed = parseJsonSafe(existing.detailJson, null);
                if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
                    nextDetailJson = safeJsonStringify({
                        ...parsed,
                        workItem: summary,
                        workItemDetail: detail,
                    });
                }
            }
            const updated = {
                ...applySummaryProjectionToThread(existing, summary, ts),
                detailJson: nextDetailJson,
            };
            cache.upsertEntity(sid, {
                kind: TASKS_MIRROR_ENTITY_KINDS.THREAD,
                entityKey: String(detail.threadId),
                roomId: detail.threadId,
                payload: updated,
                etag: updated.etag,
            });
        }
    }
    function getWorkItemDetail(serverId, threadId) {
        const sid = assertServerId(serverId);
        const cached = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_DETAIL, String(threadId));
        if (cached && isWorkItemDetail(cached.payload)) {
            return cached.payload;
        }
        const thread = getThread(sid, threadId);
        if (thread?.detailJson) {
            return extractWorkItemDetailFromThreadDetail(parseJsonSafe(thread.detailJson, null));
        }
        return null;
    }
    function listWorkItems(serverId, filter = {}) {
        const sid = assertServerId(serverId);
        const stageSet = filter.stages !== undefined ? new Set(filter.stages) : null;
        if (stageSet !== null && stageSet.size === 0)
            return [];
        return listThreads(sid).filter((thread) => {
            if (thread.workKind === null)
                return false;
            if (filter.spaceId !== undefined && thread.spaceId !== filter.spaceId)
                return false;
            if (filter.workKind !== undefined && thread.workKind !== filter.workKind)
                return false;
            if (stageSet !== null && (thread.workStage === null || !stageSet.has(thread.workStage)))
                return false;
            if (filter.leadAgentId !== undefined && thread.leadAgentId !== filter.leadAgentId)
                return false;
            if (filter.needsYouOnly && !thread.needsYou)
                return false;
            if (filter.needsDecisionOnly && !thread.needsDecision)
                return false;
            if (filter.blockedOnly && !thread.blocked)
                return false;
            if (filter.regressionFoundOnly && !thread.regressionFound)
                return false;
            return true;
        });
    }
    function listWorkItemAssignments(serverId, threadId) {
        const sid = assertServerId(serverId);
        const cached = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_ASSIGNMENTS, String(threadId));
        return cached ? [...cached.payload] : [];
    }
    function listWorkItemsForAgent(serverId, agentId, role) {
        const sid = assertServerId(serverId);
        const all = cache.listEntitiesByKind(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_ASSIGNMENTS);
        const matches = [];
        for (const entry of all) {
            for (const assignment of entry.payload) {
                if (assignment.agentId !== agentId)
                    continue;
                if (role !== undefined && assignment.role !== role)
                    continue;
                matches.push(assignment);
            }
        }
        matches.sort((a, b) => (a.threadId !== b.threadId ? a.threadId - b.threadId : a.id - b.id));
        return matches;
    }
    function listWorkItemChecks(serverId, threadId) {
        const sid = assertServerId(serverId);
        const cached = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_CHECKS, String(threadId));
        return cached ? [...cached.payload] : [];
    }
    function listWorkItemEvidence(serverId, threadId) {
        const sid = assertServerId(serverId);
        const cached = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVIDENCE, String(threadId));
        return cached ? [...cached.payload] : [];
    }
    function listWorkItemRelations(serverId, threadId) {
        const sid = assertServerId(serverId);
        const cached = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_RELATIONS, String(threadId));
        return cached ? [...cached.payload] : [];
    }
    function listWorkItemEvents(serverId, threadId) {
        const sid = assertServerId(serverId);
        const cached = cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.WORK_ITEM_EVENTS, String(threadId));
        return cached ? [...cached.payload] : [];
    }
    function saveGoalsCompass(serverId, compass, etag) {
        const sid = assertServerId(serverId);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.GOALS_COMPASS,
            entityKey: "compass",
            payload: compass,
            etag: etag ?? null,
        });
    }
    function getGoalsCompass(serverId) {
        const sid = assertServerId(serverId);
        return cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.GOALS_COMPASS, "compass")?.payload ?? null;
    }
    function saveTaskViews(serverId, views, etag) {
        const sid = assertServerId(serverId);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.TASK_VIEWS,
            entityKey: "views",
            payload: views,
            etag: etag ?? null,
        });
    }
    function getTaskViews(serverId) {
        const sid = assertServerId(serverId);
        return cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.TASK_VIEWS, "views")?.payload ?? null;
    }
    function saveIssuesBoard(serverId, spaceId, board, etag) {
        const sid = assertServerId(serverId);
        cache.upsertEntity(sid, {
            kind: TASKS_MIRROR_ENTITY_KINDS.ISSUES_BOARD,
            entityKey: spaceId === null ? "all" : `space:${spaceId}`,
            payload: board,
            etag: etag ?? null,
        });
    }
    function getIssuesBoard(serverId, spaceId) {
        const sid = assertServerId(serverId);
        return (cache.getEntity(sid, TASKS_MIRROR_ENTITY_KINDS.ISSUES_BOARD, spaceId === null ? "all" : `space:${spaceId}`)
            ?.payload ?? null);
    }
    return {
        listThreads,
        getThread,
        upsertThreads,
        saveThreadDetail,
        deleteThread,
        saveWorkItemDetail,
        getWorkItemDetail,
        deleteWorkItem,
        listWorkItems,
        listWorkItemAssignments,
        listWorkItemsForAgent,
        listWorkItemChecks,
        listWorkItemEvidence,
        listWorkItemRelations,
        listWorkItemEvents,
        saveGoalsCompass,
        getGoalsCompass,
        saveTaskViews,
        getTaskViews,
        saveIssuesBoard,
        getIssuesBoard,
    };
}
