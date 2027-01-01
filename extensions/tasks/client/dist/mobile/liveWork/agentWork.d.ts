import type { AgentRow, AttentionSurface, CanonicalThreadGroup, Issue, OpenSecondState, RoomRow, SuperviseWorkState } from "@opensecond/api-types";
/** Live execution state for an agent work item. */
export type WorkState = "running" | "queued" | "waiting" | "finished";
/** Unified projection of live agent work (workers, device sessions, and recently finished tasks). */
export interface AgentWork {
    /** `task:<id>`, or `session:<id>` for a session no task covers. */
    readonly id: string;
    readonly task: number | null;
    /** The session doing it, when one is attached. */
    readonly session: string | null;
    readonly title: string;
    /** `guarded`, `coding`, or `direct`. */
    readonly policy: string;
    readonly state: WorkState;
    /** The hosting room it belongs to (never the thread room itself). */
    readonly room: number;
    /** The thread room to jump into, when the task has one. */
    readonly threadRoom: number | null;
    readonly planDone: number | null;
    readonly planTotal: number | null;
    /** Active step label or live session line. */
    readonly step: string | null;
    /** Device or machine label where it runs. */
    readonly place: string | null;
    readonly since: Date | null;
    readonly updated: Date | null;
    readonly workState?: SuperviseWorkState | null;
    readonly threadGroup?: CanonicalThreadGroup | null;
    readonly surface?: AttentionSurface | null;
    readonly drawerLead?: string | null;
    readonly statusSummary?: string | null;
}
/** Unified thread state derived from canonical task live status. */
export type ThreadState = "running" | "waiting" | "ready" | "done" | "failed";
/** Ordered issue state displayed as ring segments around teammate or room avatars. */
export type RingIssueState = "needs" | "moving" | "paused" | "waiting";
/** Display priority order for avatar ring states. */
export declare const RING_STATE_ORDER: readonly RingIssueState[];
/** Maximum ring segments rendered around an avatar. */
export declare const MAX_RING_SEGMENTS = 12;
/** SVG dash geometry for one avatar ring arc segment. */
export interface RingArcSegment {
    readonly state: RingIssueState;
    readonly dashArray: string;
    readonly dashOffset: number;
}
/** Compact live-work summary for a room or teammate avatar decorator. */
export interface LiveWorkBadgeSummary {
    readonly runningCount: number;
    readonly waitingCount: number;
    readonly finishedCount: number;
    readonly totalActiveCount: number;
    readonly label: string | null;
    readonly tone: "neutral" | "accent" | "success" | "warn" | "danger";
}
/** How long a task closed as done stays listed as recently finished (30 minutes). */
export declare const FINISHED_MS: number;
/** Parses an ISO timestamp string into a valid `Date`, or `null` when missing/invalid. */
export declare function parseInstant(raw: string | null | undefined): Date | null;
/** Returns `true` when every step of a task's plan is done. */
export declare function planComplete(task: Pick<Issue, "plan">): boolean;
/** Returns `true` when the task currently has an attached live session or worker run. */
export declare function hasActiveRun(task: Pick<Issue, "live">): boolean;
/** Returns `true` when a working task is actively carried by a watch or detached unit runner. */
export declare function hasActiveRunner(task: Pick<Issue, "status" | "live">): boolean;
/** Derives a task thread's unified state, trusting the server's canonical projection when present. */
export declare function threadState(task: Pick<Issue, "status" | "live" | "plan">): ThreadState;
/** Human-readable badge label for a task thread's state. */
export declare function threadStateLabel(task: Pick<Issue, "status" | "live" | "plan">): string;
/** Resolves the hosting room a thread room sits inside (walking up through thread rooms only). */
export declare function hostRoom(id: number, byId: ReadonlyMap<number, RoomRow>): number;
/** Resolves the thread room id for a task, when state names one. */
export declare function threadRoomOf(task: Pick<Issue, "id" | "threadRoom">, state: Pick<OpenSecondState, "taskThreads" | "rooms">): number | null;
/** Resolves the hosting room a task's work belongs to: its thread's host, else channel, else project room, else Main. */
export declare function taskRoom(task: Pick<Issue, "id" | "threadRoom" | "channelId" | "pid">, state: Pick<OpenSecondState, "taskThreads" | "rooms">): number;
/** Projects every piece of live agent work (running/queued first, then waiting, then recently finished). */
export declare function agentWork(state: OpenSecondState | null | undefined, now?: Date): AgentWork[];
/** Returns `true` only when an open issue genuinely has a live active run right now. */
export declare function isIssueLiveRunning(issue: Pick<Issue, "id" | "status" | "live" | "plan" | "section" | "threadRoom">, liveRunningTaskIds?: ReadonlySet<number>, busyRooms?: ReadonlySet<number>, resolvedThreadRoom?: number | null): boolean;
/** Classifies an open, non-finding issue into a ring state, or `null` when closed or archived. */
export declare function ringIssueStateOf(issue: Issue, gone: ReadonlySet<number>, pendingApprovalTaskIds?: ReadonlySet<number>, liveRunningTaskIds?: ReadonlySet<number>, busyRooms?: ReadonlySet<number>, resolvedThreadRoom?: number | null): RingIssueState | null;
/** Attributes an issue to its accountable agent id (`"main"` or configured agent slug), or `null`. */
export declare function resolveIssueAgentId(issue: Issue, agents: readonly AgentRow[], rooms: readonly RoomRow[], state?: Pick<OpenSecondState, "taskThreads" | "rooms">): string | null;
/** Human-readable status summary shared by teammate and group avatar ring labels. */
export declare function ringStatusText(counts: {
    readonly needs: number;
    readonly moving: number;
    readonly paused?: number;
    readonly waiting: number;
}): string;
/** Spoken label for screen readers so avatar ring status never relies on color alone. */
export declare function ringAccessibilityLabel(name: string, counts: {
    readonly needs: number;
    readonly moving: number;
    readonly paused?: number;
    readonly waiting: number;
}): string;
/** Caps ring segments at `MAX_RING_SEGMENTS` while preserving at least one segment per active state. */
export declare function compressRingStates(states: readonly RingIssueState[], max?: number): RingIssueState[];
/** Computes SVG circle `strokeDasharray` and `strokeDashoffset` segments for an avatar ring. */
export declare function ringArcSegments(states: readonly RingIssueState[], radius: number): RingArcSegment[];
/** Summarizes live agent work for a specific room or teammate row (used by `avatarDecorators`). */
export declare function summarizeRoomAgentWork(items: readonly AgentWork[], roomId: number): LiveWorkBadgeSummary;
