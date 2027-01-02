import { useEffect, useMemo, useState } from "react";
import { collectLiveAgentWork, formatRunningFor, livePillLabel, type LiveAgentWorkItem, type LiveWorkInput } from "./liveAgentWork.js";
import { cn, useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

export { formatRunningFor };

function BreathingDot({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative inline-flex h-2 w-2 shrink-0", className)}>
      <span className="eh-breathe-dot absolute inset-0 rounded-full bg-[var(--eh-text)] opacity-40" />
      <span className="relative m-auto h-1.5 w-1.5 rounded-full bg-[var(--eh-text)]" />
    </span>
  );
}

function LiveRing({
  items,
  size = 16,
  ui: uiOverride,
}: {
  items: readonly LiveAgentWorkItem[];
  size?: number;
  ui?: Partial<AgentsDesktopUiKit>;
}) {
  const { CircularProgressRing } = useAgentsDesktopUiKit(uiOverride);
  const done = items.reduce((n, i) => n + (i.planTotal ? (i.planDone ?? 0) : 0), 0);
  const total = items.reduce((n, i) => n + (i.planTotal ?? 0), 0);
  return <CircularProgressRing done={done} total={total} state="running" size={size} />;
}

function LiveWorkRow({
  item,
  nowMs,
  onOpen,
  host,
  ui: uiOverride,
}: {
  item: LiveAgentWorkItem;
  nowMs: number;
  onOpen: () => void;
  host: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}) {
  const { Icon, RoomIconBadge } = useAgentsDesktopUiKit(uiOverride);
  const rooms = host.rooms ?? host.state?.rooms ?? [];
  const icon = host.roomIconsByRoom?.[item.roomId] ?? rooms.find((r) => r.id === item.roomId)?.notifications?.icon;
  const plan = item.planTotal ? `${item.planDone ?? 0}/${item.planTotal}` : null;
  const elapsed = formatRunningFor(item.since, nowMs);
  return (
    <button
      type="button"
      data-testid={`live-work-${item.id}`}
      onClick={onOpen}
      className="group flex w-full min-w-0 flex-col gap-1 rounded-[var(--eh-radius-row)] px-2.5 py-2 text-left transition-colors hover:bg-[var(--eh-nav-hover)] focus-visible:outline-2 focus-visible:outline-[var(--eh-focus-ring)]"
    >
      <span className="flex min-w-0 items-center gap-1.5 text-caption text-[var(--eh-text-faint)]">
        <RoomIconBadge icon={icon} roomName={item.roomName} roomKey={String(item.roomId)} size="xs" />
        <span className="min-w-0 truncate">{item.roomName}</span>
        {elapsed && <span className="ml-auto shrink-0 tabular-nums">{elapsed}</span>}
      </span>
      <span className="min-w-0 truncate text-list font-medium text-[var(--eh-text)]">{item.title}</span>
      {(plan || item.step) && (
        <span className="flex min-w-0 items-center gap-1.5 text-caption text-[var(--eh-text-muted)]">
          <LiveRing items={[item]} ui={uiOverride} />
          {plan && <span className="shrink-0 font-medium tabular-nums text-[var(--eh-text-muted)]">{plan}</span>}
          {item.step && <span className="min-w-0 truncate">{item.step}</span>}
          <Icon
            name="arrow-right"
            aria-hidden="true"
            className="ml-auto h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </span>
      )}
    </button>
  );
}

function LiveWorkPopoverBody({
  items,
  close,
  host,
  ui: uiOverride,
}: {
  items: readonly LiveAgentWorkItem[];
  close: () => void;
  host: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const open = (item: LiveAgentWorkItem) => {
    close();
    if (item.taskId != null && host.openThread) host.openThread({ kind: "task", taskId: item.taskId, roomId: item.roomId });
    else if (item.sessionId && host.openThread) host.openThread({ kind: "session", sessionId: item.sessionId, roomId: item.roomId });
    else host.openRoom?.(item.roomId);
  };

  return (
    <div data-testid="live-work-popover" className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--eh-border-subtle)] px-3 py-2.5">
        <BreathingDot />
        <span className="text-caption font-semibold text-[var(--eh-text)]">Working now</span>
        <span className="text-caption tabular-nums text-[var(--eh-text-faint)]">{items.length}</span>
      </div>
      <div className="flex max-h-[360px] flex-col gap-px overflow-y-auto p-1.5">
        {items.map((item) => (
          <LiveWorkRow key={item.id} item={item} nowMs={nowMs} onOpen={() => open(item)} host={host} ui={uiOverride} />
        ))}
      </div>
      <div className="flex justify-end border-t border-[var(--eh-border-subtle)] px-3 py-2">
        <button
          type="button"
          data-testid="live-work-all-activity"
          onClick={() => {
            close();
            host.openSettings?.("activity");
          }}
          className="rounded-[var(--eh-radius-sm)] text-caption font-medium text-[var(--eh-text-muted)] hover:text-[var(--eh-text)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--eh-focus-ring)]"
        >
          All activity →
        </button>
      </div>
    </div>
  );
}

export interface LiveAgentPillProps {
  items?: readonly LiveAgentWorkItem[];
  workInput?: LiveWorkInput;
  activeRoomId?: number | null;
  islandVisible?: boolean;
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

function LiveAgent({
  rail,
  items: itemsProp,
  workInput,
  activeRoomId: activeRoomIdProp,
  islandVisible: islandVisibleProp,
  host: hostOverride,
  ui: uiOverride,
}: LiveAgentPillProps & { rail?: boolean }) {
  const host = useAgentsDesktopHost(hostOverride);
  const { Icon, Popover, Tooltip } = useAgentsDesktopUiKit(uiOverride);

  const items = useMemo(() => {
    if (itemsProp) return itemsProp;
    const input: LiveWorkInput | null =
      workInput ??
      host.liveWorkInput ??
      (host.state
        ? {
            issues: host.state.issues ?? [],
            sessions: [...(host.state.sessions ?? []), ...(host.state.mySessions ?? [])],
            executions: host.state.executions ?? null,
            rooms: host.rooms ?? host.state.rooms ?? [],
            taskThreads: host.state.taskThreads ?? [],
            mainName: host.state.emberName?.name?.trim() || "Main",
          }
        : null);
    return input ? collectLiveAgentWork(input) : [];
  }, [host.liveWorkInput, host.rooms, host.state, itemsProp, workInput]);

  const activeRoomId = activeRoomIdProp ?? host.activeRoomId ?? null;
  const islandVisible = islandVisibleProp ?? Boolean(host.activeRoomIslandVisible);

  if (items.length === 0) return null;
  if (activeRoomId !== null && islandVisible && items.every((item) => item.roomId === activeRoomId)) return null;
  const label = livePillLabel(items);
  return (
    <Popover
      side="top"
      align="start"
      className="w-[320px] p-0"
      triggerClassName={rail ? undefined : "flex w-full min-w-0"}
      trigger={({ toggle, ...aria }) => {
        const props = { type: "button" as const, "aria-label": `Agent work: ${label}`, onClick: toggle, ...aria };
        return rail ? (
          <Tooltip content={label} side="right" delayMs={300}>
            <button
              data-testid="rail-live-agent"
              className="relative flex h-[36px] w-[36px] items-center justify-center rounded-[var(--eh-radius-row)] hover:bg-[var(--eh-nav-hover)]"
              {...props}
            >
              <BreathingDot className="h-2.5 w-2.5" />
              <span className="absolute right-1 bottom-1 text-micro font-semibold text-[var(--eh-text-faint)]">{items.length}</span>
            </button>
          </Tooltip>
        ) : (
          <button
            data-testid="live-agent-pill"
            className="mb-1 flex h-[30px] w-full max-w-full min-w-0 items-center overflow-hidden gap-2 rounded-full border border-[var(--eh-border-subtle)] bg-[var(--eh-control-fill)] px-3 text-left text-caption text-[var(--eh-text-muted)] hover:bg-[var(--eh-control-fill-hover)] hover:text-[var(--eh-text)]"
            {...props}
          >
            <LiveRing items={items} ui={uiOverride} />
            <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
            <Icon name="chevron-up" aria-hidden="true" className="ml-auto h-3 w-3 shrink-0 text-[var(--eh-text-faint)]" />
          </button>
        );
      }}
    >
      {(close) => <LiveWorkPopoverBody items={items} close={close} host={host} ui={uiOverride} />}
    </Popover>
  );
}

/** The sidebar's ambient pill showing currently running agent work. */
export function LiveAgentPill(props: LiveAgentPillProps) {
  return <LiveAgent {...props} />;
}

/** Compact rail dot variant of {@link LiveAgentPill}. */
export function LiveAgentRailDot(props: LiveAgentPillProps) {
  return <LiveAgent {...props} rail />;
}
