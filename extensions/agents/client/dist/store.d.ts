import type { Agent, AgentBrainView, AgentInfoResponse, AgentPrincipalKind, AgentRow, AgentsQuery } from "@opensecond/api-types";
import { type AgentsHttpClient } from "./api.js";
/** Namespaced `entities_cache` kinds owned by the Agents extension (`"agents:*"`). */
export declare const AGENTS_MIRROR_ENTITY_KINDS: {
    readonly AGENT: "agents:agent";
    readonly AGENT_INFO: "agents:info";
};
/** Union of `entities_cache` kinds owned by the Agents extension. */
export type AgentsMirrorEntityKind = (typeof AGENTS_MIRROR_ENTITY_KINDS)[keyof typeof AGENTS_MIRROR_ENTITY_KINDS];
/** Write input matching Core's generic `entities_cache` table contract. */
export interface AgentsEntityCacheInput {
    readonly kind: string;
    readonly entityKey: string;
    readonly roomId?: number | null;
    readonly payload: unknown;
    readonly etag?: string | null;
    readonly syncSeq?: number;
    readonly expiresAt?: string | null;
}
/** Read record matching Core's generic `entities_cache` table contract. */
export interface AgentsEntityCacheRecord<T = unknown> {
    readonly serverId: string;
    readonly kind: string;
    readonly entityKey: string;
    readonly roomId: number | null;
    readonly payload: T;
    readonly etag: string | null;
    readonly syncSeq: number;
    readonly updatedAt: string;
    readonly expiresAt: string | null;
}
/**
 * Framework-neutral structural adapter matching Core's `entities_cache` store
 * (`getEntity`, `listEntitiesByKind`, `upsertEntity`, `deleteEntity`) with zero dependency
 * on `@opensecond/client-sync` or SQLite.
 */
export interface AgentsEntityCacheAdapter {
    getEntity<T = unknown>(serverId: string, kind: string, entityKey: string): AgentsEntityCacheRecord<T> | null;
    listEntitiesByKind<T = unknown>(serverId: string, kind?: string, roomId?: number): AgentsEntityCacheRecord<T>[];
    upsertEntity(serverId: string, entry: AgentsEntityCacheInput): void;
    deleteEntity(serverId: string, kind: string, entityKey: string): void;
}
/** Normalized persisted mirror record for an agent, matching `@opensecond/client-sync`'s `MirrorAgentRecord`. */
export interface MirrorAgentRecord {
    readonly serverId: string;
    readonly id: string;
    readonly name: string;
    readonly role: string | null;
    readonly personaSummary: string | null;
    readonly instructions: string | null;
    readonly avatar: string | null;
    readonly homeSpaceId: number;
    readonly principalKind: AgentPrincipalKind;
    readonly active: boolean;
    readonly availabilityStatus: string;
    readonly dmRoomId: number | null;
    readonly brainModel: string | null;
    readonly brainProvider: string | null;
    readonly brain: AgentBrainView | null;
    readonly spaces: readonly number[];
    readonly notificationMode: string | null;
    readonly monthlyLimitCents: number | null;
    readonly budgetSpentCents: number;
    readonly data: Agent | AgentRow | AgentInfoResponse;
    readonly etag: string | null;
    readonly updatedAt: string;
    readonly deletedAt: string | null;
}
/** Optional configuration for [`createAgentsMirrorStore`]. */
export interface AgentsMirrorStoreOptions {
    readonly now?: () => string;
}
/** Pure TypeScript mirror store mirroring `packages/client-sync/src/stores/agents.ts` semantics over an entity cache adapter. */
export interface AgentsMirrorStore {
    listAgents(serverId: string): MirrorAgentRecord[];
    getAgent(serverId: string, agentId: string): MirrorAgentRecord | null;
    upsertAgents(serverId: string, agents: readonly (Agent | AgentRow | AgentInfoResponse)[], etag?: string | null): void;
    deleteAgent(serverId: string, agentId: string): void;
}
/** Immutable snapshot emitted by [`AgentsStore`]. */
export interface AgentsSnapshot {
    readonly agents: readonly Agent[];
    readonly byId: Readonly<Record<string, Agent>>;
    readonly infoById: Readonly<Record<string, AgentInfoResponse>>;
    readonly loading: boolean;
    readonly error: string | null;
    readonly lastUpdatedAt: string | null;
}
/** Function updating the cached [`Agent`] roster optimistically. */
export type AgentsUpdater = (current: readonly Agent[]) => readonly Agent[];
/** Framework-neutral reactive external store caching workspace agents and Agent Info payloads. */
export interface AgentsStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): AgentsSnapshot;
    shouldFetch(http: AgentsHttpClient): boolean;
    refresh(httpOverride?: AgentsHttpClient, query?: AgentsQuery, signal?: AbortSignal): Promise<void>;
    refreshInfo(agentId: string, httpOverride?: AgentsHttpClient, signal?: AbortSignal): Promise<AgentInfoResponse | null>;
    listAgents(): readonly Agent[];
    getAgent(agentId: string): Agent | null;
    getAgentInfo(agentId: string): AgentInfoResponse | null;
    upsertAgents(agents: readonly Agent[]): void;
    upsertAgentInfo(info: AgentInfoResponse): void;
    deleteAgent(agentId: string): void;
    applyOptimisticUpdate(updater: AgentsUpdater): () => void;
    reset(): void;
}
/** Normalizes a principal kind string to a valid [`AgentPrincipalKind`]. */
export declare function normalizePrincipalKind(raw: string | null | undefined): AgentPrincipalKind;
/** Type guard matching a full [`AgentInfoResponse`] payload. */
export declare function isAgentInfoResponse(value: unknown): value is AgentInfoResponse;
/** Type guard matching a full [`Agent`] configuration payload (as opposed to a lightweight `AgentRow` or `AgentInfoResponse`). */
export declare function isFullAgent(value: unknown): value is Agent;
/** Canonical roster ordering: `"main"` first, then case-sensitive ascending by `name`, then `id`. */
export declare function sortAgents<T extends {
    readonly id: string;
    readonly name: string;
}>(items: readonly T[]): T[];
/** Builds or merges a [`MirrorAgentRecord`] from an `Agent`, `AgentRow`, or `AgentInfoResponse`, preserving richer fields on partial updates. */
export declare function buildMirrorAgentRecord(serverId: string, input: Agent | AgentRow | AgentInfoResponse, nowIso: string, previous?: MirrorAgentRecord | null, etag?: string | null): MirrorAgentRecord;
/** Creates an isolated in-memory [`AgentsEntityCacheAdapter`] suitable for unit tests and volatile hosts. */
export declare function createMemoryAgentsEntityCache(now?: () => string): AgentsEntityCacheAdapter;
/**
 * Creates a pure TypeScript Agents mirror store backed by a structural [`AgentsEntityCacheAdapter`].
 * Mirrors the conflict-merge and ordering semantics of `@opensecond/client-sync`'s agents store with zero SQLite dependency.
 */
export declare function createAgentsMirrorStore(cache: AgentsEntityCacheAdapter, options?: AgentsMirrorStoreOptions): AgentsMirrorStore;
/** Creates a deduplicating, stale-client-safe external store for workspace agents and Agent Info. */
export declare function createAgentsStore(getHttp?: () => AgentsHttpClient | undefined, now?: () => string): AgentsStore;
