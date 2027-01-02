/** How long a finished thread stays on the island. */
export const FINISHED_SHOWN_MS = 30 * 60_000;
const TASK_DETAIL_ROUTE_ID = "tasks.taskDetail";
const SESSION_ROUTE_ID = "tasks.session";
const RANK = { running: 0, queued: 0, waiting: 1, finished: 2 };
const FAILED_LIVE = new Set(["failed", "error", "crashed"]);
function text(s) {
    return s?.trim() || null;
}
function hasActiveRun(record) {
    return Boolean(record.live?.run);
}
function hasActiveRunner(record) {
    if (record.status !== "working")
        return false;
    if (record.live?.watch)
        return true;
    const r = record.live?.runner ?? "";
    if (r.startsWith("unit:") && r.length > 5)
        return true;
    return r.startsWith("watch:") && r.length > 6 && (record.live?.state === "running" || record.live?.state === "scheduled");
}
function canonicalThreadState(value) {
    if (value === "running" || value === "waiting" || value === "ready" || value === "done" || value === "failed")
        return value;
    return null;
}
function threadStateOf(record) {
    const planTotal = record.plan?.total ?? 0;
    const planDone = Math.min(record.plan?.done ?? 0, planTotal || Infinity);
    const complete = planTotal > 0 && planDone >= planTotal;
    const canonical = canonicalThreadState(record.live?.threadState);
    const liveState = record.live?.state ?? "";
    const open = record.status === "todo" || record.status === "working";
    const activeRun = hasActiveRun(record);
    const activeRunner = hasActiveRunner(record);
    let state;
    if (canonical)
        state = canonical;
    else if (record.status === "done")
        state = "done";
    else if (record.status === "canceled" || record.section === "archived")
        state = "done";
    else if (record.status === "waiting")
        state = "waiting";
    else if (activeRunner)
        state = "running";
    else if (open && (liveState === "running" || liveState === "queued") && (!complete || activeRun))
        state = "running";
    else if (FAILED_LIVE.has(liveState))
        state = "failed";
    else
        state = "ready";
    return { state, complete };
}
function sectionFromLiveEvent(issue, evt, nextLive) {
    if (evt.status === "done")
        return "done";
    if (evt.status === "canceled")
        return "archived";
    if (evt.status === "waiting")
        return issue.agent ? "waiting_others" : "needs_you";
    if (evt.state === "running" || evt.state === "queued")
        return "running";
    if (evt.state === "holding" || evt.state === "held" || evt.state === "parked" || evt.state === "scheduled") {
        return "waiting_others";
    }
    if (nextLive.blocked || issue.plan?.blocker)
        return "blocked";
    if (evt.state === "stalled" || nextLive.idle)
        return "idle";
    return "not_started";
}
function applyTaskLiveOverlay(issue, evt) {
    if (!evt || evt.taskId !== issue.id)
        return issue;
    const issueUpdated = Date.parse(issue.updated);
    const evtUpdated = Date.parse(evt.updatedAt);
    if (Number.isFinite(issueUpdated) && Number.isFinite(evtUpdated) && issueUpdated > evtUpdated) {
        return issue;
    }
    const prevLive = issue.live;
    const isRunning = evt.state === "running";
    const stateChanged = evt.status !== issue.status || evt.state !== prevLive?.state;
    const pickCanonical = (incoming, prev) => incoming !== undefined ? incoming : stateChanged ? null : (prev ?? null);
    const nextLive = {
        ...(prevLive ?? { alarm: false }),
        state: evt.state,
        alarm: prevLive?.alarm ?? false,
        doing: evt.doing !== undefined ? evt.doing : isRunning ? (prevLive?.doing ?? null) : null,
        idle: evt.idle !== undefined ? evt.idle : isRunning ? null : (prevLive?.idle ?? null),
        workState: pickCanonical(evt.workState, prevLive?.workState),
        threadState: pickCanonical(evt.threadState, prevLive?.threadState),
        threadGroup: pickCanonical(evt.threadGroup, prevLive?.threadGroup),
        surface: pickCanonical(evt.surface, prevLive?.surface),
        drawerLead: pickCanonical(evt.drawerLead, prevLive?.drawerLead),
        statusLabel: pickCanonical(evt.statusLabel, prevLive?.statusLabel),
        statusSummary: pickCanonical(evt.statusSummary, prevLive?.statusSummary),
    };
    const nextPlan = evt.planStep !== undefined
        ? evt.planStep
            ? {
                ...(issue.plan ?? { done: 0, total: 1 }),
                current: {
                    id: issue.plan?.current?.id ?? 0,
                    title: evt.planStep,
                    state: "doing",
                },
            }
            : issue.plan
                ? { ...issue.plan, current: null }
                : issue.plan
        : issue.plan;
    const updatedIssue = {
        ...issue,
        status: evt.status,
        live: nextLive,
        ...(nextPlan !== undefined ? { plan: nextPlan } : {}),
    };
    return {
        ...updatedIssue,
        section: sectionFromLiveEvent(updatedIssue, evt, nextLive),
    };
}
/** The room a thread room sits in: up through thread rooms only (every top-level room's parent is Main). */
function hostRoomId(roomId, roomsById) {
    let id = roomId;
    for (let hops = 0; hops < 4; hops += 1) {
        const row = roomsById.get(id);
        if (!row?.task || row.parent == null)
            return id;
        id = row.parent;
    }
    return id;
}
function mainRoomId(rooms) {
    return rooms.find((r) => r.id === 1)?.id ?? rooms.find((r) => !r.task && r.parent == null)?.id ?? 1;
}
/** The room a task belongs to: the room its thread sits in, else its channel, else its project's room, else the main room. */
export function agentTaskRoomId(issue, rooms, taskThreads) {
    const roomsById = new Map(rooms.map((r) => [r.id, r]));
    const threadRoom = issue.threadRoom ?? taskThreads?.find((t) => t.task === issue.id)?.room ?? rooms.find((r) => r.task === issue.id)?.id;
    if (threadRoom != null && roomsById.has(threadRoom))
        return hostRoomId(threadRoom, roomsById);
    if (issue.channelId != null && roomsById.has(issue.channelId))
        return hostRoomId(issue.channelId, roomsById);
    const main = mainRoomId(rooms);
    if (issue.pid != null) {
        const projectRoom = rooms.find((r) => !r.task && r.id !== main && r.project === issue.pid);
        if (projectRoom)
            return projectRoom.id;
    }
    return main;
}
function roomName(roomId, rooms, mainName) {
    return rooms.find((r) => r.id === roomId)?.name ?? (roomId === 1 ? mainName : `Room ${roomId}`);
}
function withState(item) {
    const s = item.state;
    return { ...item, running: s === "running" || s === "queued", waiting: s === "waiting", finished: s === "finished" };
}
/** Where a task's work stands, or null when nothing about it is live (never the backlog). */
function taskState(issue, nowMs) {
    if (issue.status === "canceled" || issue.section === "archived")
        return null;
    const assistant = issue.owner === "assistant";
    const { state, complete } = threadStateOf(issue);
    if (issue.status === "done") {
        const doneAt = Date.parse(issue.doneAt ?? issue.updated);
        return assistant && Number.isFinite(doneAt) && nowMs - doneAt < FINISHED_SHOWN_MS ? "finished" : null;
    }
    if (state === "waiting" || issue.live?.state === "waiting")
        return assistant ? "waiting" : null;
    if (hasActiveRunner(issue))
        return "running";
    if (state === "running")
        return "running";
    if (issue.live?.state === "queued" && (!complete || hasActiveRun(issue)))
        return "queued";
    return complete && assistant ? "finished" : null;
}
function runnerStep(issue) {
    const doing = text(issue.live?.doing);
    if (doing)
        return doing;
    const watch = issue.live?.watch;
    if (watch) {
        const title = text(watch.title);
        const note = text(watch.note);
        return title ? `Watching: ${title}${note ? ` · ${note}` : ""}` : `Watching #${watch.id}${note ? `: ${note}` : ""}`;
    }
    const runner = text(issue.live?.runner);
    return runner
        ? runner.startsWith("unit:")
            ? `Unit: ${runner.slice(5)}`
            : runner.startsWith("watch:")
                ? `Watching #${runner.slice(6)}`
                : runner
        : null;
}
function sessionState(session) {
    const s = session.status.toLowerCase();
    if (s === "running" || s === "working" || s === "busy")
        return "running";
    if (s === "queued")
        return "queued";
    return s === "waiting" || session.question ? "waiting" : null;
}
function policyOf(session) {
    return session.direct ? "direct" : "coding";
}
/** The list built here, by the server's rules, for a server that sends none. */
function buildWork(input, nowMs) {
    const { rooms, taskThreads, taskLiveById = {}, mainName = "Main" } = input;
    const roomsById = new Map(rooms.map((r) => [r.id, r]));
    const byId = new Map();
    for (const s of input.sessions)
        if (!byId.has(s.id) && sessionState(s))
            byId.set(s.id, s);
    const sessions = [...byId.values()];
    const named = new Set(sessions.flatMap((s) => s.tasks));
    const tasks = [];
    for (const raw of input.issues) {
        if (raw.kind === "finding")
            continue;
        const issue = applyTaskLiveOverlay(raw, taskLiveById[raw.id]);
        const state = taskState(issue, nowMs);
        if (!state && !named.has(issue.id))
            continue;
        const roomId = agentTaskRoomId(issue, rooms, taskThreads);
        const run = issue.live?.run;
        const total = issue.plan?.total ?? 0;
        const session = run?.session ?? null;
        tasks.push({
            shown: state != null,
            parent: issue.parent ?? null,
            item: withState({
                id: `task:${issue.id}`,
                taskId: issue.id,
                sessionId: session,
                roomId,
                roomName: roomName(roomId, rooms, mainName),
                title: issue.title,
                policy: run?.worker ? "guarded" : session?.startsWith("r-") ? "coding" : issue.owner === "assistant" ? "guarded" : "direct",
                state: state ?? "finished",
                planDone: total > 0 ? (issue.plan?.done ?? 0) : null,
                planTotal: total > 0 ? total : null,
                step: hasActiveRunner(issue) && !run
                    ? (runnerStep(issue) ?? text(issue.plan?.current?.title))
                    : (text(issue.plan?.current?.title) ?? text(issue.live?.doing)),
                place: run?.place ?? null,
                since: issue.live?.since ?? run?.started ?? null,
                updated: issue.updated,
            }),
        });
    }
    const listed = new Map(tasks.filter((t) => t.shown).map((t) => [t.item.taskId, t.item]));
    const kept = tasks.filter((t) => {
        const parent = t.parent == null ? undefined : listed.get(t.parent);
        return !parent || (!parent.running && t.shown && t.item.running);
    });
    const extra = [];
    for (const s of sessions) {
        const state = sessionState(s);
        const doing = text(s.doing) ?? text(s.statusLine);
        const sessionTasks = s.tasks ?? [];
        const entry = sessionTasks.map((id) => kept.find((t) => t.item.taskId === id)).find(Boolean);
        if (entry) {
            const it = entry.item;
            const live = state === "running" || state === "queued";
            entry.item = withState({
                ...it,
                state: !entry.shown || (live && it.finished) ? state : it.state,
                policy: policyOf(s),
                sessionId: s.id,
                place: text(s.place),
                step: it.step ?? doing,
                since: it.since ?? s.since ?? null,
            });
            entry.shown = true;
            continue;
        }
        const roomId = hostRoomId(s.threadRoom ?? (s.room || mainRoomId(rooms)), roomsById);
        extra.push(withState({
            id: `session:${s.id}`,
            taskId: sessionTasks[0] ?? null,
            sessionId: s.id,
            roomId,
            roomName: roomName(roomId, rooms, mainName),
            title: s.title,
            policy: policyOf(s),
            state,
            planDone: null,
            planTotal: null,
            step: doing,
            place: text(s.place),
            since: s.since ?? null,
            updated: s.updatedAt,
        }));
    }
    return [...kept.filter((t) => t.shown).map((t) => t.item), ...extra];
}
/** The server's list, with the newer live word of a task it lists laid over it. */
function fromServer(input, executions) {
    const { rooms, taskLiveById = {}, mainName = "Main" } = input;
    return executions.map((e) => {
        const evt = e.task != null ? taskLiveById[e.task] : undefined;
        const fresh = evt && !(Date.parse(evt.updatedAt) < Date.parse(e.updated));
        const listed = e.state in RANK ? e.state : "finished";
        const state = !fresh
            ? listed
            : evt.status === "waiting"
                ? "waiting"
                : evt.status === "done"
                    ? "finished"
                    : evt.state === "running"
                        ? "running"
                        : listed;
        const stateChanged = Boolean(fresh && state !== listed);
        const pick = (incoming, prev) => fresh && incoming !== undefined ? incoming : stateChanged ? null : (prev ?? null);
        return withState({
            id: e.id,
            taskId: e.task ?? null,
            sessionId: e.session ?? null,
            roomId: e.room,
            roomName: roomName(e.room, rooms, mainName),
            title: e.title,
            policy: e.policy,
            state,
            planDone: e.planTotal ? (e.planDone ?? 0) : null,
            planTotal: e.planTotal || null,
            step: (fresh ? (text(evt.planStep) ?? text(evt.doing)) : null) ?? text(e.step),
            place: text(e.place),
            since: e.since ?? null,
            updated: e.updated,
            workState: pick(evt?.workState, e.workState),
            threadGroup: pick(evt?.threadGroup, e.threadGroup),
            surface: pick(evt?.surface, e.surface),
            drawerLead: text(pick(evt?.drawerLead, e.drawerLead)),
            statusSummary: text(pick(evt?.statusSummary, e.statusSummary)),
        });
    });
}
/** All agent work going on, waiting on you or just finished: under way first, then waiting, then finished; newest first. */
export function collectAgentWork(input, nowMs = Date.now()) {
    const items = input.executions ? fromServer(input, input.executions) : buildWork(input, nowMs);
    return items.sort((a, b) => RANK[a.state] - RANK[b.state] || b.updated.localeCompare(a.updated));
}
/** Everything running right now, wherever it lives (the sidebar's pill). */
export function collectLiveAgentWork(input, nowMs = Date.now()) {
    return collectAgentWork(input, nowMs).filter((i) => i.running);
}
/**
 * A room's live agent work, for its island: running, waiting on you, or just finished — never the backlog of unstarted
 * or paused work. Running first, then waiting, then finished; newest first within each.
 */
export function collectRoomAgentThreads(roomId, input, limit = 12, nowMs = Date.now()) {
    return collectAgentWork(input, nowMs)
        .filter((i) => i.roomId === roomId)
        .slice(0, limit);
}
/** A step as the pill shows it: a leading "Running:" adds nothing next to "1 working". */
function pillStep(step) {
    return (step ?? "").replace(/^\s*running:/i, "").trim();
}
/** The label the pill shows: "2 working", or "1 working · <step>" when there is one. */
export function livePillLabel(items, maxStep = 28) {
    if (items.length === 0)
        return "";
    if (items.length === 1) {
        const step = pillStep(items[0]?.step);
        if (step)
            return `1 working · ${step.length > maxStep ? `${step.slice(0, maxStep - 1).trimEnd()}…` : step}`;
    }
    return `${items.length} working`;
}
/** How long a piece of work has been running, short: "now", "12m", "1h 4m". */
export function formatRunningFor(since, nowMs = Date.now()) {
    if (!since)
        return "";
    const ts = Date.parse(since);
    if (!Number.isFinite(ts))
        return "";
    const min = Math.max(0, Math.floor((nowMs - ts) / 60_000));
    if (min < 1)
        return "now";
    if (min < 60)
        return `${min}m`;
    const hr = Math.floor(min / 60);
    if (hr < 24)
        return min % 60 ? `${hr}h ${min % 60}m` : `${hr}h`;
    return `${Math.floor(hr / 24)}d`;
}
/**
 * The room the open page belongs to in the sidebar: an assistant's task thread (or a run on a device) lives in its room;
 * the person's own tasks live in Tasks (null).
 */
export function navRoomOf(route, input) {
    if (route.kind === "extension" && route.routeId === TASK_DETAIL_ROUTE_ID) {
        const taskId = Number.parseInt(route.params?.taskId ?? "", 10);
        if (!Number.isFinite(taskId))
            return null;
        const issue = input.issues.find((i) => i.id === taskId);
        if (!issue || issue.owner === "owner")
            return null;
        return input.executions?.find((e) => e.task === issue.id)?.room ?? agentTaskRoomId(issue, input.rooms, input.taskThreads);
    }
    if (route.kind === "extension" && route.routeId === SESSION_ROUTE_ID) {
        const sessionId = route.params?.sessionId;
        if (!sessionId)
            return null;
        const listed = input.executions?.find((e) => e.session === sessionId)?.room;
        if (listed != null)
            return listed;
        const session = input.sessions.find((s) => s.id === sessionId);
        const room = session?.threadRoom ?? session?.room;
        return room ? hostRoomId(room, new Map(input.rooms.map((r) => [r.id, r]))) : null;
    }
    return null;
}
