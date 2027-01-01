import type { AssignmentRole, GoalCompass, IssuesBoardResponse, TaskViews, ThreadSummary, WorkItemDetail, WorkKind, WorkStatus } from "@opensecond/api-types";
import { type MirrorThreadRecord, type MirrorWorkItemAssignmentRecord, type MirrorWorkItemCheckRecord, type MirrorWorkItemEventRecord, type MirrorWorkItemEvidenceRecord, type MirrorWorkItemRelationRecord } from "./model/types.js";
/** Namespaced `entities_cache` kinds owned by the Tasks extension (`"tasks:*"`). */
export declare const TASKS_MIRROR_ENTITY_KINDS: {
    readonly THREAD: "tasks:thread";
    readonly WORK_ITEM_DETAIL: "tasks:work_item_detail";
    readonly WORK_ITEM_ASSIGNMENTS: "tasks:work_item_assignments";
    readonly WORK_ITEM_CHECKS: "tasks:work_item_checks";
    readonly WORK_ITEM_EVIDENCE: "tasks:work_item_evidence";
    readonly WORK_ITEM_RELATIONS: "tasks:work_item_relations";
    readonly WORK_ITEM_EVENTS: "tasks:work_item_events";
    readonly ISSUES_BOARD: "tasks:issues_board";
    readonly GOALS_COMPASS: "tasks:goals_compass";
    readonly TASK_VIEWS: "tasks:task_views";
};
/** Union of `entities_cache` kinds owned by the Tasks extension. */
export type TasksMirrorEntityKind = (typeof TASKS_MIRROR_ENTITY_KINDS)[keyof typeof TASKS_MIRROR_ENTITY_KINDS];
/** Write input matching Core's generic `entities_cache` table contract. */
export interface TasksEntityCacheInput {
    readonly kind: string;
    readonly entityKey: string;
    readonly roomId?: number | null;
    readonly payload: unknown;
    readonly etag?: string | null;
    readonly syncSeq?: number;
    readonly expiresAt?: string | null;
}
/** Read record matching Core's generic `entities_cache` table contract. */
export interface TasksEntityCacheRecord<T = unknown> {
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
 * (`getEntity`, `upsertEntity`, `deleteEntity`, `listEntitiesByKind`) with zero dependency
 * on `@opensecond/client-sync`.
 */
export interface TasksEntityCacheAdapter {
    getEntity<T = unknown>(serverId: string, kind: string, entityKey: string): TasksEntityCacheRecord<T> | null;
    listEntitiesByKind<T = unknown>(serverId: string, kind?: string, roomId?: number): TasksEntityCacheRecord<T>[];
    upsertEntity(serverId: string, entry: TasksEntityCacheInput): void;
    deleteEntity(serverId: string, kind: string, entityKey: string): void;
}
/** Filter parameters accepted by [`TasksMirrorStore.listWorkItems`]. */
export interface WorkItemListFilter {
    readonly spaceId?: number;
    readonly workKind?: WorkKind;
    readonly stages?: readonly WorkStatus[];
    readonly leadAgentId?: string;
    readonly needsYouOnly?: boolean;
    readonly needsDecisionOnly?: boolean;
    readonly blockedOnly?: boolean;
    readonly regressionFoundOnly?: boolean;
}
/** Optional configuration for [`createTasksMirrorStore`]. */
export interface TasksMirrorStoreOptions {
    readonly now?: () => string;
}
/** Projects a [`ThreadSummary`] into a canonical [`MirrorThreadRecord`], optionally preserving cached detail fields. */
export declare function buildMirrorThreadRecord(serverId: string, thread: ThreadSummary, nowIso: string, existing?: MirrorThreadRecord | null): MirrorThreadRecord;
/** Creates an isolated in-memory [`TasksEntityCacheAdapter`] (suitable for unit tests and volatile shells). */
export declare function createMemoryTasksEntityCache(now?: () => string): TasksEntityCacheAdapter;
/**
 * Creates a framework-neutral Tasks & Work-Items mirror store persisted through Core's generic
 * `entities_cache` adapter under `"tasks:*"` entity kinds.
 */
export declare function createTasksMirrorStore(cache: TasksEntityCacheAdapter, options?: TasksMirrorStoreOptions): {
    listThreads: (serverId: string) => MirrorThreadRecord[];
    getThread: (serverId: string, id: number) => MirrorThreadRecord | null;
    upsertThreads: (serverId: string, threads: readonly ThreadSummary[]) => void;
    saveThreadDetail: (serverId: string, id: number, detail: unknown, etag?: string | null, fetchedAt?: string) => void;
    deleteThread: (serverId: string, id: number) => void;
    saveWorkItemDetail: (serverId: string, detail: WorkItemDetail, etag?: string | null, fetchedAt?: string) => void;
    getWorkItemDetail: (serverId: string, threadId: number) => WorkItemDetail | null;
    deleteWorkItem: (serverId: string, threadId: number) => void;
    listWorkItems: (serverId: string, filter?: WorkItemListFilter) => MirrorThreadRecord[];
    listWorkItemAssignments: (serverId: string, threadId: number) => MirrorWorkItemAssignmentRecord[];
    listWorkItemsForAgent: (serverId: string, agentId: string, role?: AssignmentRole) => MirrorWorkItemAssignmentRecord[];
    listWorkItemChecks: (serverId: string, threadId: number) => MirrorWorkItemCheckRecord[];
    listWorkItemEvidence: (serverId: string, threadId: number) => MirrorWorkItemEvidenceRecord[];
    listWorkItemRelations: (serverId: string, threadId: number) => MirrorWorkItemRelationRecord[];
    listWorkItemEvents: (serverId: string, threadId: number) => MirrorWorkItemEventRecord[];
    saveGoalsCompass: (serverId: string, compass: GoalCompass, etag?: string | null) => void;
    getGoalsCompass: (serverId: string) => GoalCompass | null;
    saveTaskViews: (serverId: string, views: TaskViews, etag?: string | null) => void;
    getTaskViews: (serverId: string) => TaskViews | null;
    saveIssuesBoard: (serverId: string, spaceId: number | null, board: IssuesBoardResponse, etag?: string | null) => void;
    getIssuesBoard: (serverId: string, spaceId: number | null) => IssuesBoardResponse | null;
};
/** Tasks & Work-Items generic-cache mirror store returned by [`createTasksMirrorStore`]. */
export type TasksMirrorStore = ReturnType<typeof createTasksMirrorStore>;
