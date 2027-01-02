import type { AnchorThread, AttentionSurface, CanonicalThreadGroup, Execution, Issue, RoomRow, RunnerSession, SuperviseWorkState, TaskLiveEvent } from "@opensecond/api-types";
export type WorkState = "running" | "queued" | "waiting" | "finished";
/**
 * One piece of agent work, wherever it runs (a worker, a coding session, your own session): the one model the sidebar's
 * live pill and each room's island read (ADR 0044). A session working on a task is that task's item, shown once.
 */
export interface LiveAgentWorkItem {
    /** `task:<id>`, or `session:<id>` for a session no task covers. */
    id: string;
    taskId: number | null;
    /** The session doing it, when one is. */
    sessionId: string | null;
    /** The room it belongs to (never a thread room: the room the thread sits in). */
    roomId: number;
    roomName: string;
    title: string;
    /** `guarded`, `coding` or `direct`. */
    policy: string;
    state: WorkState;
    /** Running or queued. */
    running: boolean;
    waiting: boolean;
    /** Just finished (ready for review, or done a moment ago): shown until cleared. */
    finished: boolean;
    planDone: number | null;
    planTotal: number | null;
    /** What it is on now: its plan's step, else its session's live line. */
    step: string | null;
    place: string | null;
    since: string | null;
    updated: string;
    workState?: SuperviseWorkState | null;
    threadGroup?: CanonicalThreadGroup | null;
    surface?: AttentionSurface | null;
    drawerLead?: string | null;
    statusSummary?: string | null;
}
/** A room's island shows the same items as the pill, only its own. */
export type RoomAgentThread = LiveAgentWorkItem;
/** How long a finished thread stays on the island. */
export declare const FINISHED_SHOWN_MS: number;
export interface LiveWorkInput {
    issues: readonly Issue[];
    sessions: readonly RunnerSession[];
    rooms: readonly RoomRow[];
    /** The server's own list; older servers send none, and it is built here by the same rules. */
    executions?: readonly Execution[] | null;
    taskThreads?: readonly AnchorThread[] | null;
    taskLiveById?: Readonly<Record<number, TaskLiveEvent>>;
    mainName?: string;
}
/** Structural desktop route matching extension task/session routes without coupling to host router types. */
export interface DesktopRouteLike {
    readonly kind: string;
    readonly routeId?: string;
    readonly params?: Readonly<Record<string, string>>;
}
/** The room a task belongs to: the room its thread sits in, else its channel, else its project's room, else the main room. */
export declare function agentTaskRoomId(issue: Pick<Issue, "id" | "pid" | "threadRoom" | "channelId">, rooms: readonly RoomRow[], taskThreads?: readonly AnchorThread[] | null): number;
/** All agent work going on, waiting on you or just finished: under way first, then waiting, then finished; newest first. */
export declare function collectAgentWork(input: LiveWorkInput, nowMs?: number): LiveAgentWorkItem[];
/** Everything running right now, wherever it lives (the sidebar's pill). */
export declare function collectLiveAgentWork(input: LiveWorkInput, nowMs?: number): LiveAgentWorkItem[];
/**
 * A room's live agent work, for its island: running, waiting on you, or just finished — never the backlog of unstarted
 * or paused work. Running first, then waiting, then finished; newest first within each.
 */
export declare function collectRoomAgentThreads(roomId: number, input: LiveWorkInput, limit?: number, nowMs?: number): RoomAgentThread[];
/** The label the pill shows: "2 working", or "1 working · <step>" when there is one. */
export declare function livePillLabel(items: readonly LiveAgentWorkItem[], maxStep?: number): string;
/** How long a piece of work has been running, short: "now", "12m", "1h 4m". */
export declare function formatRunningFor(since: string | null, nowMs?: number): string;
/**
 * The room the open page belongs to in the sidebar: an assistant's task thread (or a run on a device) lives in its room;
 * the person's own tasks live in Tasks (null).
 */
export declare function navRoomOf(route: DesktopRouteLike, input: LiveWorkInput): number | null;
