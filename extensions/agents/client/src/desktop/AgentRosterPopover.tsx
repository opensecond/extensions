import { useMemo, useState, type ReactNode } from "react";
import type { AgentMode, Live, RosterAgent, ScopeAgent } from "@opensecond/api-types";
import { AgentEmblem } from "./AgentEmblem.js";
import { phaseWord } from "./agentSurfaces.js";
import {
  AGENT_MODE_LABEL,
  AGENT_MODE_LINE,
  MAIN_AGENT_ID,
  channelVisibility,
  eligibleRosterAgents,
  isBoundedScope,
  normalizeAgentMode,
  roomRoster,
  rosterName,
  spaceAgents,
  type SpaceAgent,
} from "./liveAgents.js";
import { cn, useAgentsDesktopHost, useAgentsDesktopUiKit, type AgentsDesktopHost, type AgentsDesktopUiKit } from "./types.js";

const EMPTY_LIVE_MAP: ReadonlyMap<string, Live> = new Map();

const MODES = (["active", "listen", "mention"] as const).map((m) => ({
  value: m,
  label: m === "mention" ? "Mention" : AGENT_MODE_LABEL[m],
}));

function AgentFace({ agent, size = 20, active = false }: { agent: { id: string; name: string }; size?: number; active?: boolean }) {
  return <AgentEmblem id={agent.id} name={agent.name} size={size} active={active} className="rounded-full bg-[var(--eh-bg)]" />;
}

function StackedFace({ agent, working }: { agent: { id: string; name: string }; working: boolean }) {
  return (
    <span data-testid={`roster-pill-face-${agent.id}`} data-working={working ? "true" : undefined} className="inline-flex">
      <AgentEmblem id={agent.id} name={agent.name} size={22} cutout />
    </span>
  );
}

const toRoster = (entries: readonly ScopeAgent[]): RosterAgent[] =>
  entries.map((e) => ({
    agent: e.agent,
    mode: e.mode,
    lanePolicy: e.lanePolicy === "per_agent" ? "per_agent" : "per_channel",
    ...(e.role === "thread_guest" ? { role: "thread_guest" as const } : {}),
  }));

/** What a custom roster trigger gets: the popover's toggle and aria, who works now and a ready label. */
export interface RosterTriggerProps {
  toggle: () => void;
  aria: { "aria-expanded": boolean; "aria-controls": string };
  working: boolean;
  label: string;
}

export interface AgentRosterPopoverProps {
  roomId: number;
  /** Draws the trigger in place of the default pill (the W1 header's cast stack). */
  renderTrigger?: (props: RosterTriggerProps) => ReactNode;
  /** Adds "What they own & routines" at the foot of the roster. */
  onShowRoutines?: () => void;
  /** Optional map of currently working agents in this room (overrides `host.liveAgentsByRoom`). */
  workingAgents?: ReadonlyMap<string, Live>;
  host?: AgentsDesktopHost;
  ui?: Partial<AgentsDesktopUiKit>;
}

/**
 * The Channel header's Agents: an avatar stack that opens the roster. Each Agent with its mode (Active, Smart, Mention
 * only), its lane, Remove; `+ Add agent`; and in a Thread or Task, `Invite agent as guest` and `Invite someone outside…`.
 */
export function AgentRosterPopover({
  roomId,
  renderTrigger,
  onShowRoutines,
  workingAgents,
  host: hostOverride,
  ui: uiOverride,
}: AgentRosterPopoverProps) {
  const host = useAgentsDesktopHost(hostOverride);
  const { DropdownMenu, Icon, Popover, SegmentedControl, Tooltip } = useAgentsDesktopUiKit(uiOverride);
  const state = host.state ?? null;
  const rooms = host.rooms ?? state?.rooms ?? [];
  const room = rooms.find((r) => r.id === roomId);
  const [inviting, setInviting] = useState(false);
  const [guestMode, setGuestMode] = useState<AgentMode>("mention");
  const mainRoom = rooms.find((r) => r.id === 1)?.id ?? 1;
  const agents = useMemo(() => spaceAgents(state, mainRoom), [state, mainRoom]);
  const roster = roomRoster(room);
  const bounded = room ? isBoundedScope(room) : false;
  const isPrivate = room ? channelVisibility(room) === "private" : true;
  const guests = room?.externalConnections ?? [];
  const eligibility = useMemo(() => eligibleRosterAgents(agents, room, roster), [agents, room, roster]);
  const faces: SpaceAgent[] = roster.map((r) => ({ id: r.agent, name: rosterName(r, agents), room: 0, enabled: true }));
  const working = workingAgents ?? host.liveAgentsByRoom?.[roomId] ?? EMPTY_LIVE_MAP;

  const stack = [...faces]
    .sort((a, b) => Number(working.has(b.id)) - Number(working.has(a.id)))
    .slice(0, 3)
    .sort((a, b) => Number(b.id === MAIN_AGENT_ID) - Number(a.id === MAIN_AGENT_ID));
  const workingNames = faces.filter((f) => working.has(f.id)).map((f) => f.name);

  const save = (next: RosterAgent[]) => {
    if (host.setRoomRoster) host.setRoomRoster(roomId, next).catch(() => undefined);
  };
  const setMode = (agent: string, mode: AgentMode) => save(toRoster(roster).map((r) => (r.agent === agent ? { ...r, mode } : r)));
  const remove = (agent: string) => save(toRoster(roster).filter((r) => r.agent !== agent));
  const add = (agent: string) => save([...toRoster(roster), { agent, mode: "active" }]);
  const inviteAgentGuest = (agent: string) => {
    if (host.inviteRoomGuest) host.inviteRoomGuest(roomId, { agent, mode: guestMode }).catch(() => undefined);
  };

  return (
    <>
      <Popover
        align="start"
        trigger={({ toggle, ...props }) => {
          const label = `Agents: ${faces.map((f) => f.name).join(", ")}${workingNames.length > 0 ? `. Working now: ${workingNames.join(", ")}` : ""}`;
          const aria = { "aria-expanded": props["aria-expanded"], "aria-controls": props["aria-controls"] };
          if (renderTrigger) return renderTrigger({ toggle, aria, working: workingNames.length > 0, label });
          return (
            <Tooltip content={workingNames.length > 0 ? `Working now: ${workingNames.join(", ")}` : "Agents in this channel"}>
              <button
                type="button"
                data-testid="room-roster-pill"
                data-working={workingNames.length > 0 ? "true" : undefined}
                aria-label={label}
                onClick={toggle}
                {...aria}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[var(--eh-border-subtle)] py-0.5 pr-2 pl-1 text-caption text-[var(--eh-text-muted)] transition-colors hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
              >
                <span className="flex -space-x-1 pl-0.5">
                  {stack.map((f) => (
                    <StackedFace key={f.id} agent={f} working={working.has(f.id)} />
                  ))}
                </span>
                <span className="tabular-nums">{faces.length + guests.length}</span>
                {workingNames.length > 0 && (
                  <span
                    aria-hidden="true"
                    data-testid="room-roster-pill-working"
                    className="eh-working-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--eh-text-muted)]"
                  />
                )}
              </button>
            </Tooltip>
          );
        }}
        className="w-[380px] p-0"
      >
        {(close) => (
          <div data-testid="room-roster" className="flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--eh-border-subtle)] px-3.5 py-2.5">
              <span className="text-list font-semibold text-[var(--eh-text)]">Agents</span>
              <span className="text-caption text-[var(--eh-text-muted)]">
                {bounded ? "This thread" : isPrivate ? "Private channel" : "Public channel"}
              </span>
            </div>
            <ul className="flex flex-col py-1">
              {roster.map((entry) => {
                const name = rosterName(entry, agents);
                const shared = entry.lanePolicy === "per_agent";
                const isWorking = working.has(entry.agent);
                const live = working.get(entry.agent) ?? null;
                const isExternal =
                  entry.principalKind === "external_principal" ||
                  agents.find((a) => a.id === entry.agent)?.principalKind === "external_principal";
                return (
                  <li
                    key={entry.agent}
                    data-testid={`roster-agent-${entry.agent}`}
                    data-working={isWorking ? "true" : undefined}
                    className="flex flex-col gap-1.5 px-3.5 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <AgentFace agent={{ id: entry.agent, name }} active={isWorking} />
                      <span className="min-w-0 flex-1 truncate text-list font-medium text-[var(--eh-text)]">
                        {name}
                        {isWorking && (
                          <span
                            data-testid={`roster-agent-status-${entry.agent}`}
                            className="ml-2 font-normal text-caption text-[var(--eh-text-muted)]"
                          >
                            {live ? phaseWord(live) : "Working"}
                          </span>
                        )}
                      </span>
                      {isExternal && <span className="text-caption text-[var(--eh-text-muted)]">External</span>}
                      {entry.role === "thread_guest" && <span className="text-caption text-[var(--eh-text-muted)]">Guest</span>}
                      <Tooltip content={`Remove ${name}`}>
                        <button
                          type="button"
                          aria-label={`Remove ${name}`}
                          disabled={roster.length <= 1}
                          onClick={() => remove(entry.agent)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--eh-radius-sm)] text-[var(--eh-text-faint)] hover:bg-[var(--eh-control-fill)] hover:text-[var(--eh-text)] disabled:opacity-40"
                        >
                          <Icon name="x" className="h-3.5 w-3.5" />
                        </button>
                      </Tooltip>
                    </div>
                    <div className="flex items-center gap-2 pl-7">
                      <SegmentedControl
                        aria-label={`${name} mode`}
                        size="sm"
                        value={normalizeAgentMode(entry.mode)}
                        onChange={(mode) => setMode(entry.agent, normalizeAgentMode(mode))}
                        options={MODES}
                      />
                      <span
                        title={isPrivate && !shared ? "A private channel keeps its own session." : undefined}
                        className={cn("truncate text-caption text-[var(--eh-text-muted)]")}
                      >
                        {shared ? "Shared across channels" : "This channel"}
                      </span>
                    </div>
                    <span className="pl-7 text-caption text-[var(--eh-text-muted)]">{AGENT_MODE_LINE[normalizeAgentMode(entry.mode)]}</span>
                  </li>
                );
              })}
              {guests.map((g) => (
                <li key={`g-${g.id}`} data-testid={`roster-person-${g.id}`} className="flex items-center gap-2 px-3.5 py-2">
                  <Icon name="user" className="h-4 w-4 text-[var(--eh-text-muted)]" />
                  <span className="min-w-0 flex-1 truncate text-list text-[var(--eh-text)]">{g.name?.trim() || g.address}</span>
                  <span className="text-caption text-[var(--eh-text-muted)]">{g.role === "thread_guest" ? "Guest" : "External"}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${g.name ?? g.address}`}
                    onClick={() => {
                      if (host.removeExternalFromRoom) host.removeExternalFromRoom(roomId, g.id).catch(() => undefined);
                    }}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[var(--eh-radius-sm)] text-[var(--eh-text-faint)] hover:bg-[var(--eh-control-fill)] hover:text-[var(--eh-text)]"
                  >
                    <Icon name="x" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-px border-t border-[var(--eh-border-subtle)] p-1.5">
              <DropdownMenu
                align="start"
                aria-label="Add agent"
                items={
                  eligibility.members.length > 0
                    ? eligibility.members.map((a) => ({
                        id: a.id,
                        label: a.principalKind === "external_principal" ? `${a.name} (External)` : a.name,
                        icon: <Icon name="bot" className="h-3.5 w-3.5" />,
                        onSelect: () => add(a.id),
                      }))
                    : [{ kind: "label" as const, id: "none", label: "Every Space agent is here" }]
                }
                trigger={({ toggle, ...aria }) => (
                  <button
                    type="button"
                    data-testid="roster-add-agent"
                    onClick={toggle}
                    {...aria}
                    className="flex h-8 w-full items-center gap-2 rounded-[var(--eh-radius-row)] px-2 text-list text-[var(--eh-text-muted)] hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
                  >
                    <Icon name="plus" className="h-3.5 w-3.5" />
                    Add agent
                  </button>
                )}
              />
              {!bounded && eligibility.blocked.length > 0 && (
                <div data-testid="roster-isolation-note" className="px-2 py-1 text-micro text-[var(--eh-text-faint)]">
                  {eligibility.blocked.length} agent{eligibility.blocked.length === 1 ? "" : "s"} isolated from this channel (invite inside
                  a Thread or Task).
                </div>
              )}
              {bounded && eligibility.guests.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-[var(--eh-border-subtle)] pt-1">
                  <div className="flex items-center justify-between px-2">
                    <span className="text-micro text-[var(--eh-text-faint)]">Guest mode</span>
                    <SegmentedControl aria-label="Guest agent mode" size="sm" value={guestMode} onChange={setGuestMode} options={MODES} />
                  </div>
                  <DropdownMenu
                    align="start"
                    aria-label="Invite agent as guest"
                    items={eligibility.guests.map((a) => ({
                      id: a.id,
                      label: `${a.name}${a.principalKind === "external_principal" ? " (External)" : " (Other Space)"}`,
                      icon: <Icon name="user-plus" className="h-3.5 w-3.5" />,
                      onSelect: () => inviteAgentGuest(a.id),
                    }))}
                    trigger={({ toggle, ...aria }) => (
                      <button
                        type="button"
                        data-testid="roster-invite-agent-guest"
                        onClick={toggle}
                        {...aria}
                        className="flex h-8 w-full items-center gap-2 rounded-[var(--eh-radius-row)] px-2 text-list text-[var(--eh-text-muted)] hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
                      >
                        <Icon name="user-plus" className="h-3.5 w-3.5" />
                        Invite agent as guest…
                      </button>
                    )}
                  />
                </div>
              )}
              {bounded && (
                <button
                  type="button"
                  data-testid="roster-invite-outside"
                  onClick={() => {
                    close();
                    setInviting(true);
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-[var(--eh-radius-row)] px-2 text-list text-[var(--eh-text-muted)] hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
                >
                  <Icon name="user-plus" className="h-3.5 w-3.5" />
                  Invite someone outside…
                </button>
              )}
              {onShowRoutines && (
                <button
                  type="button"
                  data-testid="roster-show-routines"
                  onClick={() => {
                    close();
                    onShowRoutines();
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-[var(--eh-radius-row)] px-2 text-list text-[var(--eh-text-muted)] hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
                >
                  <Icon name="clock" className="h-3.5 w-3.5" />
                  What they own &amp; routines
                </button>
              )}
              <button
                type="button"
                data-testid="roster-group-info"
                onClick={() => {
                  close();
                  host.openGroupInfo?.(roomId);
                }}
                className="flex h-8 w-full items-center gap-2 rounded-[var(--eh-radius-row)] px-2 text-list text-[var(--eh-text-muted)] hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
              >
                <Icon name="info" className="h-3.5 w-3.5" />
                Group info &amp; settings…
              </button>
              <button
                type="button"
                data-testid="roster-all-teammates"
                onClick={() => {
                  close();
                  host.openTeammates?.();
                }}
                className="flex h-8 w-full items-center gap-2 rounded-[var(--eh-radius-row)] px-2 text-list text-[var(--eh-text-muted)] hover:bg-[var(--eh-nav-hover)] hover:text-[var(--eh-text)]"
              >
                <Icon name="users" className="h-3.5 w-3.5" />
                All teammates
              </button>
            </div>
          </div>
        )}
      </Popover>
      {inviting && host.renderInviteOutsideDialog?.({ open: inviting, onOpenChange: setInviting, roomId })}
    </>
  );
}
