import type {
  AgentRow,
  AttentionSurface,
  CanonicalThreadGroup,
  Execution,
  Issue,
  OpenSecondState,
  RoomRow,
  RunnerSession,
  SuperviseWorkState,
} from "@opensecond/api-types";
import { ASSISTANT } from "../../api.js";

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
export const RING_STATE_ORDER: readonly RingIssueState[] = ["needs", "moving", "paused", "waiting"];

/** Maximum ring segments rendered around an avatar. */
export const MAX_RING_SEGMENTS = 12;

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
export const FINISHED_MS = 30 * 60_000;

const RANK: Readonly<Record<WorkState, number>> = { running: 0, queued: 0, waiting: 1, finished: 2 };
const FAILED_LIVE = new Set(["failed", "error", "crashed"]);

function nonEmptyText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Parses an ISO timestamp string into a valid `Date`, or `null` when missing/invalid. */
export function parseInstant(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed) : null;
}

/** Returns `true` when every step of a task's plan is done. */
export function planComplete(task: Pick<Issue, "plan">): boolean {
  const total = task.plan?.total ?? 0;
  return total > 0 && (task.plan?.done ?? 0) >= total;
}

/** Returns `true` when the task currently has an attached live session or worker run. */
export function hasActiveRun(task: Pick<Issue, "live">): boolean {
  return Boolean(task.live?.run);
}

/** Returns `true` when a working task is actively carried by a watch or detached unit runner. */
export function hasActiveRunner(task: Pick<Issue, "status" | "live">): boolean {
  if (task.status !== "working") return false;
  if (task.live?.watch) return true;
  const runner = task.live?.runner ?? "";
  if (/^unit:.+/.test(runner)) return true;
  return /^watch:.+/.test(runner) && (task.live?.state === "running" || task.live?.state === "scheduled");
}

function canonicalThreadState(value: string | null | undefined): ThreadState | null {
  if (value === "running" || value === "waiting" || value === "ready" || value === "done" || value === "failed") {
    return value;
  }
  return null;
}

/** Derives a task thread's unified state, trusting the server's canonical projection when present. */
export function threadState(task: Pick<Issue, "status" | "live" | "plan">): ThreadState {
  const canonical = canonicalThreadState(task.live?.threadState);
  if (canonical) return canonical;
  if (task.status === "done") return "done";
  const live = task.live?.state ?? "";
  if (FAILED_LIVE.has(live)) return "failed";
  if (task.status === "waiting") return "waiting";
  if (hasActiveRunner(task)) return "running";
  if (
    (live === "running" || live === "queued") &&
    (task.status === "todo" || task.status === "working") &&
    (!planComplete(task) || hasActiveRun(task))
  ) {
    return "running";
  }
  return "ready";
}

/** Human-readable badge label for a task thread's state. */
export function threadStateLabel(task: Pick<Issue, "status" | "live" | "plan">): string {
  const canonical = task.live?.statusLabel?.trim();
  if (canonical) return canonical;
  switch (threadState(task)) {
    case "running":
      return "Working";
    case "waiting":
      return "Needs you";
    case "done":
      return "Done";
    case "failed":
      return "Failed";
    default:
      return planComplete(task) ? "Ready for review" : "Not running";
  }
}

/** Resolves the hosting room a thread room sits inside (walking up through thread rooms only). */
export function hostRoom(id: number, byId: ReadonlyMap<number, RoomRow>): number {
  let at = id;
  for (let hops = 0; hops < 4; hops += 1) {
    const row = byId.get(at);
    if (!row?.task || row.parent == null) return at;
    at = row.parent;
  }
  return at;
}

function mainRoom(rooms: readonly RoomRow[]): number {
  return rooms.find((r) => r.id === 1)?.id ?? rooms.find((r) => !r.task && r.parent == null)?.id ?? 1;
}

/** Resolves the thread room id for a task, when state names one. */
export function threadRoomOf(task: Pick<Issue, "id" | "threadRoom">, state: Pick<OpenSecondState, "taskThreads" | "rooms">): number | null {
  return (
    task.threadRoom ?? state.taskThreads?.find((t) => t.task === task.id)?.room ?? state.rooms?.find((r) => r.task === task.id)?.id ?? null
  );
}

/** Resolves the hosting room a task's work belongs to: its thread's host, else channel, else project room, else Main. */
export function taskRoom(
  task: Pick<Issue, "id" | "threadRoom" | "channelId" | "pid">,
  state: Pick<OpenSecondState, "taskThreads" | "rooms">,
): number {
  const rooms = state.rooms ?? [];
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const thread = threadRoomOf(task, state);
  if (thread != null && byId.has(thread)) return hostRoom(thread, byId);
  if (task.channelId != null && byId.has(task.channelId)) return hostRoom(task.channelId, byId);
  const main = mainRoom(rooms);
  const project = task.pid == null ? undefined : rooms.find((r) => !r.task && r.id !== main && r.project === task.pid);
  return project?.id ?? main;
}

function taskWorkState(task: Issue, now: Date): WorkState | null {
  if (task.status === "canceled" || task.section === "archived") return null;
  const assistant = task.owner === ASSISTANT;
  if (task.status === "done") {
    const at = parseInstant(task.doneAt ?? task.updated);
    return assistant && at && now.getTime() - at.getTime() < FINISHED_MS ? "finished" : null;
  }
  if (task.status === "waiting" || task.live?.state === "waiting") return assistant ? "waiting" : null;
  if (hasActiveRunner(task)) return "running";
  const complete = planComplete(task);
  const activeRun = hasActiveRun(task);
  if (threadState(task) === "running" || (task.section === "running" && (!complete || activeRun))) return "running";
  if (task.live?.state === "queued" && (!complete || activeRun)) return "queued";
  return complete && assistant ? "finished" : null;
}

function runnerStep(task: Issue): string | null {
  const doing = nonEmptyText(task.live?.doing);
  if (doing) return doing;
  const watch = task.live?.watch;
  if (watch) {
    const title = nonEmptyText(watch.title);
    const note = nonEmptyText(watch.note);
    if (title && note) return `Watching: ${title} · ${note}`;
    if (title) return `Watching: ${title}`;
    if (note) return `Watching #${watch.id}: ${note}`;
    return `Watching #${watch.id}`;
  }
  const runner = nonEmptyText(task.live?.runner);
  if (!runner) return null;
  if (runner.startsWith("unit:")) return `Unit: ${runner.slice(5)}`;
  if (runner.startsWith("watch:")) return `Watching #${runner.slice(6)}`;
  return runner;
}

function sessionState(session: RunnerSession): WorkState | null {
  const status = session.status.toLowerCase();
  if (status === "running" || status === "working" || status === "busy") return "running";
  if (status === "queued") return "queued";
  return status === "waiting" || session.question ? "waiting" : null;
}

function buildFallbackAgentWork(state: OpenSecondState, now: Date): AgentWork[] {
  const rooms = state.rooms ?? [];
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const live = new Map<string, RunnerSession>();
  for (const s of [...(state.sessions ?? []), ...(state.mySessions ?? [])]) {
    if (!live.has(s.id) && sessionState(s)) live.set(s.id, s);
  }
  const named = new Set([...live.values()].flatMap((s) => s.tasks ?? []));
  const tasks: { item: AgentWork; shown: boolean; parent: number | null }[] = [];

  for (const t of state.issues ?? []) {
    if (t.kind === "finding") continue;
    const st = taskWorkState(t, now);
    if (!st && !named.has(t.id)) continue;
    const run = t.live?.run;
    const session = run?.session ?? null;
    const plan = t.plan && t.plan.total > 0 ? t.plan : null;
    tasks.push({
      shown: st != null,
      parent: t.parent ?? null,
      item: {
        id: `task:${t.id}`,
        task: t.id,
        session,
        title: t.title,
        policy: run?.worker ? "guarded" : session?.startsWith("r-") ? "coding" : t.owner === ASSISTANT ? "guarded" : "direct",
        state: st ?? "finished",
        room: taskRoom(t, state),
        threadRoom: threadRoomOf(t, state),
        planDone: plan?.done ?? null,
        planTotal: plan?.total ?? null,
        step:
          hasActiveRunner(t) && !run
            ? (runnerStep(t) ?? nonEmptyText(t.plan?.current?.title))
            : (nonEmptyText(t.plan?.current?.title) ?? nonEmptyText(t.live?.doing) ?? nonEmptyText(run?.title)),
        place: nonEmptyText(run?.place),
        since: parseInstant(run?.started ?? t.live?.since ?? null),
        updated: parseInstant(t.updated),
      },
    });
  }

  // Fold subtasks into their listed parent unless a subtask runs while its parent does not.
  const isLive = (w: AgentWork) => w.state === "running" || w.state === "queued";
  const listed = new Map(tasks.filter((t) => t.shown).map((t) => [t.item.task, t.item]));
  const kept = tasks.filter((t) => {
    const parent = t.parent == null ? undefined : listed.get(t.parent);
    return !parent || (!isLive(parent) && t.shown && isLive(t.item));
  });

  const extra: AgentWork[] = [];
  for (const s of live.values()) {
    const st = sessionState(s);
    if (!st) continue;
    const doing = nonEmptyText(s.doing) ?? nonEmptyText(s.statusLine);
    const policy = s.direct ? "direct" : "coding";
    const entry = (s.tasks ?? []).map((id) => kept.find((t) => t.item.task === id)).find(Boolean);
    if (entry) {
      const it = entry.item;
      const runs = st === "running" || st === "queued";
      entry.item = {
        ...it,
        state: !entry.shown || (runs && it.state === "finished") ? st : it.state,
        policy,
        session: s.id,
        place: nonEmptyText(s.place),
        step: it.step ?? doing,
        since: it.since ?? parseInstant(s.since),
      };
      entry.shown = true;
      continue;
    }
    extra.push({
      id: `session:${s.id}`,
      task: s.tasks?.[0] ?? null,
      session: s.id,
      title: s.title,
      policy,
      state: st,
      room: hostRoom(s.threadRoom ?? (s.room || mainRoom(rooms)), byId),
      threadRoom: s.threadRoom ?? null,
      planDone: null,
      planTotal: null,
      step: doing,
      place: nonEmptyText(s.place),
      since: parseInstant(s.since),
      updated: parseInstant(s.updatedAt),
    });
  }

  return [...kept.filter((t) => t.shown).map((t) => t.item), ...extra];
}

function fromServerExecutions(state: OpenSecondState, executions: readonly Execution[]): AgentWork[] {
  const issues = new Map((state.issues ?? []).map((t) => [t.id, t]));
  return executions.map((e) => {
    const task = e.task != null ? issues.get(e.task) : undefined;
    return {
      id: e.id,
      task: e.task ?? null,
      session: e.session ?? null,
      title: e.title,
      policy: e.policy,
      state: e.state in RANK ? (e.state as WorkState) : "finished",
      room: e.room,
      threadRoom: e.threadId ?? (task ? threadRoomOf(task, state) : null),
      planDone: e.planTotal ? (e.planDone ?? 0) : null,
      planTotal: e.planTotal || null,
      step: nonEmptyText(e.step),
      place: nonEmptyText(e.place),
      since: parseInstant(e.since ?? null),
      updated: parseInstant(e.updated),
      workState: e.workState ?? null,
      threadGroup: e.threadGroup ?? null,
      surface: e.surface ?? null,
      drawerLead: nonEmptyText(e.drawerLead),
      statusSummary: nonEmptyText(e.statusSummary),
    };
  });
}

/** Projects every piece of live agent work (running/queued first, then waiting, then recently finished). */
export function agentWork(state: OpenSecondState | null | undefined, now: Date = new Date()): AgentWork[] {
  if (!state) return [];
  const items = state.executions ? fromServerExecutions(state, state.executions) : buildFallbackAgentWork(state, now);
  return items.sort((a, b) => RANK[a.state] - RANK[b.state] || (b.updated?.getTime() ?? 0) - (a.updated?.getTime() ?? 0));
}

function isSystemStartFailure(issue: Issue): boolean {
  const action = issue.action?.toLowerCase() ?? "";
  const ctx = issue.decision?.context?.toLowerCase() ?? "";
  return action.includes("failed to start") || ctx.includes("worker start failed");
}

/** Returns `true` only when an open issue genuinely has a live active run right now. */
export function isIssueLiveRunning(
  issue: Pick<Issue, "id" | "status" | "live" | "plan" | "section" | "threadRoom">,
  liveRunningTaskIds?: ReadonlySet<number>,
  busyRooms?: ReadonlySet<number>,
  resolvedThreadRoom?: number | null,
): boolean {
  if (issue.status === "done" || issue.status === "canceled" || issue.section === "archived" || issue.status === "waiting") {
    return false;
  }
  const threadRoom = resolvedThreadRoom ?? issue.threadRoom ?? null;
  if (threadRoom != null && busyRooms?.has(threadRoom)) return true;
  if (liveRunningTaskIds?.has(issue.id)) return true;
  if (hasActiveRunner(issue)) return true;
  const live = issue.live;
  if (live?.threadGroup != null) return live.threadGroup === "working";
  if (live?.threadState != null) return live.threadState === "running";
  const liveState = live?.state;
  if (liveState === "running" || liveState === "queued") {
    return !planComplete(issue) || Boolean(live?.run);
  }
  if (live == null && issue.section === "running") return true;
  return false;
}

/** Classifies an open, non-finding issue into a ring state, or `null` when closed or archived. */
export function ringIssueStateOf(
  issue: Issue,
  gone: ReadonlySet<number>,
  pendingApprovalTaskIds: ReadonlySet<number> = new Set(),
  liveRunningTaskIds?: ReadonlySet<number>,
  busyRooms?: ReadonlySet<number>,
  resolvedThreadRoom?: number | null,
): RingIssueState | null {
  if (issue.kind === "finding" || issue.status === "done" || issue.status === "canceled" || issue.section === "archived") {
    return null;
  }
  if (
    !gone.has(issue.id) &&
    !isSystemStartFailure(issue) &&
    (issue.status === "waiting" || issue.live?.state === "waiting" || pendingApprovalTaskIds.has(issue.id))
  ) {
    return "needs";
  }
  if (isIssueLiveRunning(issue, liveRunningTaskIds, busyRooms, resolvedThreadRoom)) {
    return "moving";
  }
  if (issue.status === "working") {
    return "paused";
  }
  return "waiting";
}

/** Attributes an issue to its accountable agent id (`"main"` or configured agent slug), or `null`. */
export function resolveIssueAgentId(
  issue: Issue,
  agents: readonly AgentRow[],
  rooms: readonly RoomRow[],
  state?: Pick<OpenSecondState, "taskThreads" | "rooms">,
): string | null {
  const explicit = issue.assigneeAgentId?.trim();
  if (explicit) return explicit;

  const agentHint = issue.agent?.trim().toLowerCase();
  if (agentHint) {
    const matched = agents.find((a) => a.id.toLowerCase() === agentHint || a.name.trim().toLowerCase() === agentHint);
    if (matched) return matched.id;
  }

  const byId = new Map(rooms.map((r) => [r.id, r]));
  const threadRoom = state ? threadRoomOf(issue, state) : (issue.threadRoom ?? null);
  const candidateRoom =
    threadRoom != null && byId.has(threadRoom)
      ? hostRoom(threadRoom, byId)
      : issue.channelId != null
        ? hostRoom(issue.channelId, byId)
        : null;
  if (candidateRoom != null) {
    const dmOwner = agents.find((a) => (a.dmRoomId ?? a.room) === candidateRoom);
    if (dmOwner) return dmOwner.id;
  }

  return issue.owner === ASSISTANT ? "main" : null;
}

/** Human-readable status summary shared by teammate and group avatar ring labels. */
export function ringStatusText(counts: {
  readonly needs: number;
  readonly moving: number;
  readonly paused?: number;
  readonly waiting: number;
}): string {
  const parts: string[] = [];
  if (counts.needs > 0) parts.push(`${counts.needs} needs you`);
  if (counts.moving > 0) parts.push(`${counts.moving} working`);
  if ((counts.paused ?? 0) > 0) parts.push(`${counts.paused} paused`);
  if (counts.waiting > 0) parts.push(`${counts.waiting} up next`);
  return parts.length === 0 ? "no open issues" : parts.join(", ");
}

/** Spoken label for screen readers so avatar ring status never relies on color alone. */
export function ringAccessibilityLabel(
  name: string,
  counts: { readonly needs: number; readonly moving: number; readonly paused?: number; readonly waiting: number },
): string {
  return `${name}, ${ringStatusText(counts)}`;
}

/** Caps ring segments at `MAX_RING_SEGMENTS` while preserving at least one segment per active state. */
export function compressRingStates(states: readonly RingIssueState[], max = MAX_RING_SEGMENTS): RingIssueState[] {
  const sorted = [...states].sort((a, b) => RING_STATE_ORDER.indexOf(a) - RING_STATE_ORDER.indexOf(b));
  if (sorted.length <= max) return sorted;

  const counts: Record<RingIssueState, number> = { needs: 0, moving: 0, paused: 0, waiting: 0 };
  for (const s of sorted) counts[s] += 1;

  const present = RING_STATE_ORDER.filter((s) => counts[s] > 0);
  const alloc: Record<RingIssueState, number> = { needs: 0, moving: 0, paused: 0, waiting: 0 };
  let remaining = max;
  for (const s of present) {
    alloc[s] = 1;
    remaining -= 1;
  }
  const extraTotal = present.reduce((sum, s) => sum + Math.max(0, counts[s] - 1), 0);
  if (extraTotal > 0 && remaining > 0) {
    let distributed = 0;
    for (const s of present) {
      const share = Math.floor(((counts[s] - 1) / extraTotal) * remaining);
      alloc[s] += share;
      distributed += share;
    }
    let leftover = remaining - distributed;
    for (const s of present) {
      while (leftover > 0 && alloc[s] < counts[s]) {
        alloc[s] += 1;
        leftover -= 1;
      }
    }
  }
  const result: RingIssueState[] = [];
  for (const s of present) {
    for (let i = 0; i < alloc[s]; i += 1) result.push(s);
  }
  return result;
}

/** Computes SVG circle `strokeDasharray` and `strokeDashoffset` segments for an avatar ring. */
export function ringArcSegments(states: readonly RingIssueState[], radius: number): RingArcSegment[] {
  const shown = compressRingStates(states);
  const count = shown.length;
  if (count === 0) return [];
  const circumference = 2 * Math.PI * radius;
  if (count === 1) {
    return [{ state: shown[0]!, dashArray: `${circumference} ${circumference}`, dashOffset: 0 }];
  }
  const slice = circumference / count;
  const gap = Math.min(radius * 0.27, slice * 0.35);
  const dashLen = Math.max(2, slice - gap);
  return shown.map((state, index) => ({
    state,
    dashArray: `${dashLen} ${circumference}`,
    dashOffset: -(index * slice + gap / 2),
  }));
}

/** Summarizes live agent work for a specific room or teammate row (used by `avatarDecorators`). */
export function summarizeRoomAgentWork(items: readonly AgentWork[], roomId: number): LiveWorkBadgeSummary {
  const matching = items.filter((item) => item.room === roomId || item.threadRoom === roomId);
  let runningCount = 0;
  let waitingCount = 0;
  let finishedCount = 0;
  for (const item of matching) {
    if (item.state === "running" || item.state === "queued") runningCount += 1;
    else if (item.state === "waiting") waitingCount += 1;
    else finishedCount += 1;
  }
  const totalActiveCount = runningCount + waitingCount;
  if (waitingCount > 0) {
    return {
      runningCount,
      waitingCount,
      finishedCount,
      totalActiveCount,
      label: `${waitingCount} need${waitingCount === 1 ? "s" : ""} you`,
      tone: "warn",
    };
  }
  if (runningCount > 0) {
    return {
      runningCount,
      waitingCount,
      finishedCount,
      totalActiveCount,
      label: `${runningCount} working`,
      tone: "accent",
    };
  }
  if (finishedCount > 0) {
    return {
      runningCount,
      waitingCount,
      finishedCount,
      totalActiveCount,
      label: `${finishedCount} finished`,
      tone: "success",
    };
  }
  return {
    runningCount: 0,
    waitingCount: 0,
    finishedCount: 0,
    totalActiveCount: 0,
    label: null,
    tone: "neutral",
  };
}
