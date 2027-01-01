import type { AgentRow, Approval, Decision, Execution, Issue, RoomRow } from "@opensecond/api-types";
import type { TasksDesktopStateSnapshot } from "../host.js";
/** Ordered issue state displayed as ring segments around each teammate's avatar. */
export type RingIssueState = "needs" | "moving" | "paused" | "waiting";
export declare const RING_STATE_ORDER: readonly RingIssueState[];
export declare const RING_STATE_WORDS: Readonly<Record<RingIssueState | "done", string>>;
export interface RingOption {
    readonly label: string;
    readonly choiceValue: string;
    readonly recommended: boolean;
}
export interface RingIssue {
    readonly taskId: number;
    readonly key: string;
    readonly title: string;
    readonly body: string;
    readonly state: RingIssueState;
    readonly agentId: string;
    readonly agentName: string;
    readonly threadRoom: number | null;
    readonly channelId: number | null;
    readonly channelName: string | null;
    readonly chatRoom: number;
    readonly decision: Decision | null;
    readonly options: readonly RingOption[];
}
export interface TeammateRingSummary {
    readonly agentId: string;
    readonly name: string;
    readonly room: number;
    readonly issues: readonly RingIssue[];
    readonly needsCount: number;
    readonly movingCount: number;
    readonly pausedCount: number;
    readonly waitingCount: number;
    readonly countsText: string;
    readonly signature: string;
}
export interface RingArcPath {
    readonly state: RingIssueState;
    readonly d: string;
}
export interface RingLiveContext {
    readonly pendingApprovalTaskIds: Set<number>;
    readonly busyRooms: Set<number>;
    readonly liveRunningTaskIds: Set<number>;
}
/** Returns `true` when an open issue has a live active run right now. */
export declare function isIssueLiveRunning(issue: Pick<Issue, "id" | "status" | "live" | "plan" | "section" | "threadRoom">, liveRunningTaskIds?: ReadonlySet<number>, busyRooms?: ReadonlySet<number>, resolvedThreadRoom?: number | null): boolean;
/** Classifies an open, non-finding issue into a ring state, or `null` when closed or excluded. */
export declare function ringIssueStateOf(issue: Issue, pendingApprovalTaskIds?: ReadonlySet<number>, liveRunningTaskIds?: ReadonlySet<number>, busyRooms?: ReadonlySet<number>, resolvedThreadRoom?: number | null): RingIssueState | null;
/** Attributes an issue to its accountable agent id. */
export declare function resolveIssueAgentId(issue: Issue, agents: readonly AgentRow[], rooms: readonly RoomRow[]): string | null;
/** Human-readable count summary for a teammate's ring. */
export declare function formatRingCounts(counts: {
    needs: number;
    moving: number;
    paused?: number;
    waiting: number;
}): string;
/** SVG arc path geometry (viewBox `0 0 48 48`, center 24, radius 22). */
export declare function ringArcPaths(states: readonly RingIssueState[]): RingArcPath[];
/** Collects live execution, busy thread room, and pending approval task id sets for ring classification. */
export declare function ringLiveContextOf(input: {
    readonly rooms?: readonly RoomRow[] | null;
    readonly executions?: readonly Execution[] | null;
    readonly approvals?: readonly Approval[] | null;
}): RingLiveContext;
/** Builds per-teammate ring summaries from a [`TasksDesktopStateSnapshot`]. */
export declare function buildTeammateRings(state: TasksDesktopStateSnapshot | null | undefined, spaceId?: number | null, hasSharedSpaces?: boolean): Map<string, TeammateRingSummary>;
/** Returns the next teammate in sidebar order who still needs the owner and has not been visited. */
export declare function nextTeammateNeedingYou(currentAgentId: string, orderedAgentIds: readonly string[], rings: ReadonlyMap<string, TeammateRingSummary>, visitedIds?: ReadonlySet<string>): string | null;
