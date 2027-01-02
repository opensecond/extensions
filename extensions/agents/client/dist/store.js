import { createAgentsClient } from "./api.js";
/** Namespaced `entities_cache` kinds owned by the Agents extension (`"agents:*"`). */
export const AGENTS_MIRROR_ENTITY_KINDS = {
    AGENT: "agents:agent",
    AGENT_INFO: "agents:info",
};
function assertServerId(serverId) {
    const trimmed = serverId.trim();
    if (trimmed.length === 0) {
        throw new Error("serverId must be a non-empty string");
    }
    return trimmed;
}
/** Normalizes a principal kind string to a valid [`AgentPrincipalKind`]. */
export function normalizePrincipalKind(raw) {
    return raw === "external_principal" ? "external_principal" : "internal_specialist";
}
/** Type guard matching a full [`AgentInfoResponse`] payload. */
export function isAgentInfoResponse(value) {
    return (typeof value === "object" &&
        value !== null &&
        "approvalsLimits" in value &&
        "appsTools" in value &&
        "modelCompute" in value &&
        "monthlyLimit" in value &&
        "counts" in value);
}
/** Type guard matching a full [`Agent`] configuration payload (as opposed to a lightweight `AgentRow` or `AgentInfoResponse`). */
export function isFullAgent(value) {
    return typeof value === "object" && value !== null && "enabled" in value && !isAgentInfoResponse(value);
}
/** Canonical roster ordering: `"main"` first, then case-sensitive ascending by `name`, then `id`. */
export function sortAgents(items) {
    return [...items].sort((a, b) => {
        const aMain = a.id === "main" ? 0 : 1;
        const bMain = b.id === "main" ? 0 : 1;
        if (aMain !== bMain)
            return aMain - bMain;
        if (a.name < b.name)
            return -1;
        if (a.name > b.name)
            return 1;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}
/** Builds or merges a [`MirrorAgentRecord`] from an `Agent`, `AgentRow`, or `AgentInfoResponse`, preserving richer fields on partial updates. */
export function buildMirrorAgentRecord(serverId, input, nowIso, previous, etag) {
    const sid = assertServerId(serverId);
    if (isAgentInfoResponse(input)) {
        const brain = input.modelCompute.brain ?? null;
        const spaceIds = [...new Set([input.homeSpaceId, ...(input.groupsInCommon ?? []).map((g) => g.spaceId)])];
        return {
            serverId: sid,
            id: input.id,
            name: input.name,
            role: input.role ?? previous?.role ?? null,
            personaSummary: input.role ?? previous?.personaSummary ?? null,
            instructions: input.instructions ?? previous?.instructions ?? null,
            avatar: previous?.avatar ?? null,
            homeSpaceId: input.homeSpaceId,
            principalKind: normalizePrincipalKind(input.principalKind),
            active: input.active,
            availabilityStatus: input.availabilityStatus,
            dmRoomId: input.dmRoomId ?? previous?.dmRoomId ?? null,
            brainModel: brain?.primary?.model ?? input.modelCompute.defaultModel ?? previous?.brainModel ?? null,
            brainProvider: brain?.primary?.driver ?? input.modelCompute.defaultProvider ?? previous?.brainProvider ?? null,
            brain: brain ?? previous?.brain ?? null,
            spaces: spaceIds,
            notificationMode: input.notifications ?? previous?.notificationMode ?? null,
            monthlyLimitCents: input.monthlyLimit.limitCents ?? previous?.monthlyLimitCents ?? null,
            budgetSpentCents: input.monthlyLimit.spentCents ?? 0,
            data: input,
            etag: etag ?? previous?.etag ?? null,
            updatedAt: nowIso,
            deletedAt: null,
        };
    }
    const full = isFullAgent(input) ? input : null;
    const homeSpace = input.homeSpace ?? 1;
    const brain = full?.brain ?? null;
    const persona = full?.persona ?? null;
    const notificationMode = full?.notificationMode ?? null;
    const dmRoomId = input.dmRoomId ?? input.room ?? null;
    const monthlyLimitCents = input.budgetLimitCents ?? input.budget?.limitCents ?? null;
    const budgetSpentCents = input.budgetSpentCents ?? input.budget?.ownSpentCents ?? 0;
    return {
        serverId: sid,
        id: input.id,
        name: input.name,
        role: previous?.role ?? null,
        personaSummary: persona ? persona.slice(0, 240) : (previous?.personaSummary ?? null),
        instructions: persona ?? previous?.instructions ?? null,
        avatar: previous?.avatar ?? null,
        homeSpaceId: homeSpace,
        principalKind: normalizePrincipalKind(input.principalKind),
        active: input.enabled,
        availabilityStatus: input.enabled ? "active" : "offline",
        dmRoomId: dmRoomId ?? previous?.dmRoomId ?? null,
        brainModel: brain?.primary?.model ?? previous?.brainModel ?? null,
        brainProvider: brain?.primary?.driver ?? previous?.brainProvider ?? null,
        brain: brain ?? previous?.brain ?? null,
        spaces: previous ? previous.spaces : [homeSpace],
        notificationMode: notificationMode ?? previous?.notificationMode ?? null,
        monthlyLimitCents: monthlyLimitCents ?? previous?.monthlyLimitCents ?? null,
        budgetSpentCents,
        data: previous && isAgentInfoResponse(previous.data) ? previous.data : input,
        etag: etag ?? previous?.etag ?? null,
        updatedAt: nowIso,
        deletedAt: null,
    };
}
/** Creates an isolated in-memory [`AgentsEntityCacheAdapter`] suitable for unit tests and volatile hosts. */
export function createMemoryAgentsEntityCache(now = () => new Date().toISOString()) {
    const entries = new Map();
    const makeKey = (serverId, kind, entityKey) => `${serverId}\u0000${kind}\u0000${entityKey}`;
    return {
        getEntity(serverId, kind, entityKey) {
            const hit = entries.get(makeKey(serverId, kind, entityKey));
            return hit ? hit : null;
        },
        listEntitiesByKind(serverId, kind, roomId) {
            const out = [];
            for (const record of entries.values()) {
                if (record.serverId !== serverId)
                    continue;
                if (kind !== undefined && record.kind !== kind)
                    continue;
                if (roomId !== undefined && record.roomId !== roomId)
                    continue;
                out.push(record);
            }
            return out;
        },
        upsertEntity(serverId, entry) {
            entries.set(makeKey(serverId, entry.kind, entry.entityKey), {
                serverId,
                kind: entry.kind,
                entityKey: entry.entityKey,
                roomId: entry.roomId ?? null,
                payload: entry.payload,
                etag: entry.etag ?? null,
                syncSeq: entry.syncSeq ?? 0,
                updatedAt: now(),
                expiresAt: entry.expiresAt ?? null,
            });
        },
        deleteEntity(serverId, kind, entityKey) {
            entries.delete(makeKey(serverId, kind, entityKey));
        },
    };
}
/**
 * Creates a pure TypeScript Agents mirror store backed by a structural [`AgentsEntityCacheAdapter`].
 * Mirrors the conflict-merge and ordering semantics of `@opensecond/client-sync`'s agents store with zero SQLite dependency.
 */
export function createAgentsMirrorStore(cache, options) {
    const now = options?.now ?? (() => new Date().toISOString());
    function listAgents(serverId) {
        const sid = assertServerId(serverId);
        const records = cache
            .listEntitiesByKind(sid, AGENTS_MIRROR_ENTITY_KINDS.AGENT)
            .map((entry) => entry.payload)
            .filter((record) => record.deletedAt === null);
        return sortAgents(records);
    }
    function getAgent(serverId, agentId) {
        const sid = assertServerId(serverId);
        const hit = cache.getEntity(sid, AGENTS_MIRROR_ENTITY_KINDS.AGENT, agentId);
        if (!hit || hit.payload.deletedAt !== null)
            return null;
        return hit.payload;
    }
    function upsertAgents(serverId, agents, etag) {
        const sid = assertServerId(serverId);
        const ts = now();
        for (const agent of agents) {
            const existing = cache.getEntity(sid, AGENTS_MIRROR_ENTITY_KINDS.AGENT, agent.id)?.payload ?? null;
            const merged = buildMirrorAgentRecord(sid, agent, ts, existing, etag);
            cache.upsertEntity(sid, {
                kind: AGENTS_MIRROR_ENTITY_KINDS.AGENT,
                entityKey: merged.id,
                roomId: merged.dmRoomId,
                payload: merged,
                etag: merged.etag,
            });
            if (isAgentInfoResponse(agent)) {
                cache.upsertEntity(sid, {
                    kind: AGENTS_MIRROR_ENTITY_KINDS.AGENT_INFO,
                    entityKey: agent.id,
                    roomId: agent.dmRoomId ?? null,
                    payload: agent,
                    etag: etag ?? null,
                });
            }
        }
    }
    function deleteAgent(serverId, agentId) {
        const sid = assertServerId(serverId);
        cache.deleteEntity(sid, AGENTS_MIRROR_ENTITY_KINDS.AGENT, agentId);
        cache.deleteEntity(sid, AGENTS_MIRROR_ENTITY_KINDS.AGENT_INFO, agentId);
    }
    return {
        listAgents,
        getAgent,
        upsertAgents,
        deleteAgent,
    };
}
const INITIAL_SNAPSHOT = Object.freeze({
    agents: Object.freeze([]),
    byId: Object.freeze({}),
    infoById: Object.freeze({}),
    loading: false,
    error: null,
    lastUpdatedAt: null,
});
const FALLBACK_ERROR_MESSAGE = "Failed to load Agents";
function buildRosterMaps(agents) {
    const sorted = sortAgents(agents);
    const byId = {};
    for (const agent of sorted) {
        byId[agent.id] = agent;
    }
    return { agents: sorted, byId };
}
/** Creates a deduplicating, stale-client-safe external store for workspace agents and Agent Info. */
export function createAgentsStore(getHttp, now = () => new Date().toISOString()) {
    let snapshot = INITIAL_SNAPSHOT;
    let lastClient = null;
    let inFlight = null;
    let generation = 0;
    const listeners = new Set();
    const emit = () => {
        for (const listener of [...listeners]) {
            listener();
        }
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };
    const getSnapshot = () => snapshot;
    const shouldFetch = (http) => lastClient !== http || (snapshot.agents.length === 0 && !snapshot.loading && !snapshot.error && snapshot.lastUpdatedAt === null);
    const reset = () => {
        generation += 1;
        lastClient = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const upsertAgents = (incoming) => {
        generation += 1;
        inFlight = null;
        const merged = { ...snapshot.byId };
        for (const agent of incoming) {
            merged[agent.id] = agent;
        }
        const roster = buildRosterMaps(Object.values(merged));
        snapshot = {
            ...snapshot,
            agents: roster.agents,
            byId: roster.byId,
            loading: false,
            error: null,
            lastUpdatedAt: now(),
        };
        emit();
    };
    const upsertAgentInfo = (info) => {
        snapshot = {
            ...snapshot,
            infoById: {
                ...snapshot.infoById,
                [info.id]: info,
            },
        };
        emit();
    };
    const deleteAgent = (agentId) => {
        generation += 1;
        inFlight = null;
        if (!(agentId in snapshot.byId) && !(agentId in snapshot.infoById)) {
            return;
        }
        const nextById = { ...snapshot.byId };
        delete nextById[agentId];
        const nextInfoById = { ...snapshot.infoById };
        delete nextInfoById[agentId];
        const roster = buildRosterMaps(Object.values(nextById));
        snapshot = {
            ...snapshot,
            agents: roster.agents,
            byId: roster.byId,
            infoById: nextInfoById,
            lastUpdatedAt: now(),
        };
        emit();
    };
    const applyOptimisticUpdate = (updater) => {
        const previousAgents = snapshot.agents;
        const previousById = snapshot.byId;
        const baseGeneration = generation;
        const roster = buildRosterMaps(updater(previousAgents));
        snapshot = {
            ...snapshot,
            agents: roster.agents,
            byId: roster.byId,
        };
        emit();
        let reverted = false;
        return () => {
            if (reverted || generation !== baseGeneration)
                return;
            reverted = true;
            snapshot = {
                ...snapshot,
                agents: previousAgents,
                byId: previousById,
            };
            emit();
        };
    };
    const refresh = (httpOverride, query, signal) => {
        const http = httpOverride ?? getHttp?.();
        if (!http) {
            return Promise.resolve();
        }
        if (lastClient !== http) {
            generation += 1;
            lastClient = http;
            inFlight = null;
        }
        if (inFlight) {
            return inFlight;
        }
        generation += 1;
        const requestGen = generation;
        snapshot = { ...snapshot, loading: true, error: null };
        emit();
        let request;
        try {
            request = createAgentsClient(http).list(query, signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
        }
        const pending = request
            .then((agents) => {
            if (requestGen !== generation)
                return;
            const roster = buildRosterMaps(agents);
            snapshot = {
                ...snapshot,
                agents: roster.agents,
                byId: roster.byId,
                loading: false,
                error: null,
                lastUpdatedAt: now(),
            };
            inFlight = null;
            emit();
        })
            .catch((err) => {
            if (requestGen !== generation)
                return;
            snapshot = {
                ...snapshot,
                loading: false,
                error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_ERROR_MESSAGE,
            };
            inFlight = null;
            emit();
        });
        inFlight = pending;
        return pending;
    };
    const refreshInfo = async (agentId, httpOverride, signal) => {
        const http = httpOverride ?? getHttp?.();
        if (!http) {
            return null;
        }
        const requestGen = generation;
        const info = await createAgentsClient(http).getInfo(agentId, signal);
        if (requestGen !== generation) {
            return info;
        }
        upsertAgentInfo(info);
        return info;
    };
    return {
        subscribe,
        getSnapshot,
        shouldFetch,
        refresh,
        refreshInfo,
        listAgents: () => snapshot.agents,
        getAgent: (agentId) => snapshot.byId[agentId] ?? null,
        getAgentInfo: (agentId) => snapshot.infoById[agentId] ?? null,
        upsertAgents,
        upsertAgentInfo,
        deleteAgent,
        applyOptimisticUpdate,
        reset,
    };
}
