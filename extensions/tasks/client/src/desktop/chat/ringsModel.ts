import type { AgentRow, Approval, Decision, Execution, Issue, RoomRow } from "@opensecond/api-types";
import type { TasksDesktopStateSnapshot } from "../host.js";

/** Ordered issue state displayed as ring segments around each teammate's avatar. */
export type RingIssueState = "needs" | "moving" | "paused" | "waiting";

export const RING_STATE_ORDER: readonly RingIssueState[] = ["needs", "moving", "paused", "waiting"];

export const RING_STATE_WORDS: Readonly<Record<RingIssueState | "done", string>> = {
  needs: "needs you",
  moving: "working",
  paused: "paused",
  waiting: "up next",
  done: "done",
};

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

const MAIN_AGENT_ID = "main";

function isSystemStartFailure(issue: Issue): boolean {
  const action = issue.action?.toLowerCase() ?? "";
  const ctx = issue.decision?.context?.toLowerCase() ?? "";
  return action.includes("failed to start") || ctx.includes("worker start failed");
}

function optionListFor(issue: Issue): RingOption[] {
  const decision = issue.decision;
  if (!decision) {
    return issue.status === "waiting" ? [{ label: "Done", choiceValue: "Done", recommended: true }] : [];
  }
  const rich = decision.choices ?? [];
  if (rich.length > 0) {
    return rich.map((choice, idx) => ({
      label: choice.title?.trim() || choice.label,
      choiceValue: choice.label,
      recommended: decision.recommend === idx,
    }));
  }
  const options = decision.options ?? [];
  if (options.length > 0) {
    return options.map((opt, idx) => ({
      label: opt,
      choiceValue: opt,
      recommended: decision.recommend === idx || (decision.recommend == null && idx === 0),
    }));
  }
  return [{ label: "Done", choiceValue: "Done", recommended: true }];
}

function hostRoom(roomId: number, byId: ReadonlyMap<number, RoomRow>): number {
  let id = roomId;
  for (let hops = 0; hops < 4; hops += 1) {
    const row = byId.get(id);
    if (!row?.task || row.parent == null) return id;
    id = row.parent;
  }
  return id;
}

function planComplete(issue: Pick<Issue, "plan">): boolean {
  const total = issue.plan?.total ?? 0;
  return total > 0 && (issue.plan?.done ?? 0) >= total;
}

function agentDmRoomId(agent: AgentRow): number | null {
  return agent.dmRoomId ?? agent.room ?? null;
}

/** Returns `true` when an open issue has a live active run right now. */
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
  const live = issue.live;
  if (live?.run != null) return true;
  if (live?.threadGroup != null) return live.threadGroup === "working";
  if (live?.threadState != null) return live.threadState === "running";
  const liveState = live?.state;
  if (liveState === "running" || liveState === "queued") {
    return !planComplete(issue) || Boolean(live?.run);
  }
  if (live == null && issue.section === "running") return true;
  return false;
}

/** Classifies an open, non-finding issue into a ring state, or `null` when closed or excluded. */
export function ringIssueStateOf(
  issue: Issue,
  pendingApprovalTaskIds: ReadonlySet<number> = new Set(),
  liveRunningTaskIds?: ReadonlySet<number>,
  busyRooms?: ReadonlySet<number>,
  resolvedThreadRoom?: number | null,
): RingIssueState | null {
  if (issue.kind === "finding" || issue.status === "done" || issue.status === "canceled" || issue.section === "archived") {
    return null;
  }
  if (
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

/** Attributes an issue to its accountable agent id. */
export function resolveIssueAgentId(issue: Issue, agents: readonly AgentRow[], rooms: readonly RoomRow[]): string | null {
  const explicit = issue.assigneeAgentId?.trim();
  if (explicit) return explicit;

  const agentHint = issue.agent?.trim().toLowerCase();
  if (agentHint) {
    const matched = agents.find((a) => a.id.toLowerCase() === agentHint || a.name.toLowerCase() === agentHint);
    if (matched) return matched.id;
  }

  const byId = new Map(rooms.map((r) => [r.id, r]));
  const candidateRoom =
    issue.threadRoom != null && byId.has(issue.threadRoom)
      ? hostRoom(issue.threadRoom, byId)
      : issue.channelId != null
        ? hostRoom(issue.channelId, byId)
        : null;
  if (candidateRoom != null) {
    const dmOwner = agents.find((a) => agentDmRoomId(a) === candidateRoom);
    if (dmOwner) return dmOwner.id;
  }

  return issue.owner === "assistant" ? MAIN_AGENT_ID : null;
}

/** Human-readable count summary for a teammate's ring. */
export function formatRingCounts(counts: { needs: number; moving: number; paused?: number; waiting: number }): string {
  const parts: string[] = [];
  if (counts.needs > 0) parts.push(`${counts.needs} ${counts.needs > 1 ? "need" : "needs"} you`);
  if (counts.moving > 0) parts.push(`${counts.moving} ${RING_STATE_WORDS.moving}`);
  if ((counts.paused ?? 0) > 0) parts.push(`${counts.paused} ${RING_STATE_WORDS.paused}`);
  if (counts.waiting > 0) parts.push(`${counts.waiting} ${RING_STATE_WORDS.waiting}`);
  return parts.join(", ") || "Nothing open";
}

/** SVG arc path geometry (viewBox `0 0 48 48`, center 24, radius 22). */
export function ringArcPaths(states: readonly RingIssueState[]): RingArcPath[] {
  if (states.length === 0) return [];
  const sorted = [...states].sort((a, b) => RING_STATE_ORDER.indexOf(a) - RING_STATE_ORDER.indexOf(b));
  const shown = sorted.length > 6 ? RING_STATE_ORDER.filter((s) => sorted.includes(s)) : sorted;
  const r = 22;
  const c = 24;
  const n = shown.length;
  const pt = (angle: number) => `${(c + r * Math.sin(angle)).toFixed(2)} ${(c - r * Math.cos(angle)).toFixed(2)}`;
  const twoPi = 2 * Math.PI;
  const gap = n > 1 ? 0.4 : 0;

  return shown.map((state, k) => {
    const a = (twoPi * k) / n + gap / 2;
    const b = (twoPi * (k + 1)) / n - gap / 2;
    const m = (a + b) / 2;
    return {
      state,
      d: `M${pt(a)}A${r} ${r} 0 0 1 ${pt(m)}A${r} ${r} 0 0 1 ${pt(b)}`,
    };
  });
}

/** Collects live execution, busy thread room, and pending approval task id sets for ring classification. */
export function ringLiveContextOf(input: {
  readonly rooms?: readonly RoomRow[] | null;
  readonly executions?: readonly Execution[] | null;
  readonly approvals?: readonly Approval[] | null;
}): RingLiveContext {
  const pendingApprovalTaskIds = new Set<number>();
  for (const a of input.approvals ?? []) {
    if (a.state === "pending" && a.waitsOnOwner && a.task != null) pendingApprovalTaskIds.add(a.task);
  }
  const busyRooms = new Set<number>();
  for (const r of input.rooms ?? []) if (r.busy) busyRooms.add(r.id);
  const liveRunningTaskIds = new Set<number>();
  for (const e of input.executions ?? []) {
    if (e.task != null && (e.state === "running" || e.state === "queued")) liveRunningTaskIds.add(e.task);
  }
  return { pendingApprovalTaskIds, busyRooms, liveRunningTaskIds };
}

function summarizeIssueBody(issue: Issue, state: RingIssueState): string {
  if (state === "needs") {
    return issue.decision?.question?.trim() || issue.action?.trim() || issue.body?.trim() || "Waiting for your answer";
  }
  if (state === "moving") {
    return issue.live?.doing?.trim() || issue.plan?.current?.title?.trim() || issue.live?.statusSummary?.trim() || issue.body?.trim() || "";
  }
  if (state === "paused") {
    return issue.live?.waitingOn?.trim() || issue.live?.idle?.message?.trim() || issue.last?.trim() || "Paused";
  }
  return issue.body?.trim() || issue.last?.trim() || "";
}

/** Builds per-teammate ring summaries from a [`TasksDesktopStateSnapshot`]. */
export function buildTeammateRings(
  state: TasksDesktopStateSnapshot | null | undefined,
  spaceId: number | null = null,
  hasSharedSpaces = false,
): Map<string, TeammateRingSummary> {
  const result = new Map<string, TeammateRingSummary>();
  if (!state) return result;

  const rooms = state.rooms ?? [];
  const agents = state.agents ?? [];
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const mainRoom = rooms.find((r) => r.id === 1)?.id ?? rooms[0]?.id ?? 1;
  const mainAgent = agents.find((a) => a.id === MAIN_AGENT_ID);
  const leadName = state.emberName?.trim() || mainAgent?.name?.trim() || "OpenSecond";
  const { pendingApprovalTaskIds, busyRooms, liveRunningTaskIds } = ringLiveContextOf(state);

  const meta = new Map<string, { name: string; room: number }>();
  meta.set(MAIN_AGENT_ID, { name: leadName, room: mainRoom });
  for (const agent of agents) {
    if (agent.id === MAIN_AGENT_ID) continue;
    const room = agentDmRoomId(agent);
    if (room == null) continue;
    meta.set(agent.id, { name: agent.name, room });
  }

  const buckets = new Map<string, RingIssue[]>();
  for (const id of meta.keys()) buckets.set(id, []);

  for (const issue of state.issues ?? []) {
    if (hasSharedSpaces && spaceId !== null && issue.spaceId != null && issue.spaceId !== spaceId) continue;
    const threadRoom = issue.threadRoom ?? state.taskThreads?.find((t) => t.task === issue.id)?.room ?? null;
    const ringState = ringIssueStateOf(issue, pendingApprovalTaskIds, liveRunningTaskIds, busyRooms, threadRoom);
    if (!ringState) continue;
    const resolvedId = resolveIssueAgentId(issue, agents, rooms);
    if (!resolvedId) continue;
    const bucketKey = meta.has(resolvedId) ? resolvedId : MAIN_AGENT_ID;
    const info = meta.get(bucketKey);
    if (!info) continue;
    const channelRow = issue.channelId != null ? roomById.get(issue.channelId) : undefined;
    const isChannel = Boolean(channelRow && channelRow.kind !== "direct" && channelRow.id !== info.room && channelRow.id !== mainRoom);

    buckets.get(bucketKey)?.push({
      taskId: issue.id,
      key: issue.key,
      title: issue.title,
      body: summarizeIssueBody(issue, ringState),
      state: ringState,
      agentId: bucketKey,
      agentName: info.name,
      threadRoom,
      channelId: issue.channelId ?? null,
      channelName: isChannel ? (channelRow?.name ?? null) : null,
      chatRoom: threadRoom ?? issue.channelId ?? info.room,
      decision: issue.decision ?? null,
      options: ringState === "needs" ? optionListFor(issue) : [],
    });
  }

  for (const [agentId, info] of meta) {
    const issues = (buckets.get(agentId) ?? []).sort((a, b) => RING_STATE_ORDER.indexOf(a.state) - RING_STATE_ORDER.indexOf(b.state));
    const needsCount = issues.filter((i) => i.state === "needs").length;
    const movingCount = issues.filter((i) => i.state === "moving").length;
    const pausedCount = issues.filter((i) => i.state === "paused").length;
    const waitingCount = issues.filter((i) => i.state === "waiting").length;
    result.set(agentId, {
      agentId,
      name: info.name,
      room: info.room,
      issues,
      needsCount,
      movingCount,
      pausedCount,
      waitingCount,
      countsText: formatRingCounts({ needs: needsCount, moving: movingCount, paused: pausedCount, waiting: waitingCount }),
      signature: issues.map((i) => `${i.taskId}:${i.state}`).join("|"),
    });
  }

  return result;
}

/** Returns the next teammate in sidebar order who still needs the owner and has not been visited. */
export function nextTeammateNeedingYou(
  currentAgentId: string,
  orderedAgentIds: readonly string[],
  rings: ReadonlyMap<string, TeammateRingSummary>,
  visitedIds: ReadonlySet<string> = new Set(),
): string | null {
  const uniqueOrder = orderedAgentIds.filter((id, idx) => orderedAgentIds.indexOf(id) === idx);
  if (uniqueOrder.length === 0) return null;
  const start = uniqueOrder.indexOf(currentAgentId);
  for (let step = 1; step <= uniqueOrder.length; step += 1) {
    const candidate = uniqueOrder[(start + step + uniqueOrder.length) % uniqueOrder.length];
    if (!candidate || candidate === currentAgentId) continue;
    if (visitedIds.has(candidate)) continue;
    const summary = rings.get(candidate);
    if (summary && summary.needsCount > 0) return candidate;
  }
  return null;
}
