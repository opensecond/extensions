import type {
  AgentMode,
  AgentPrincipalKind,
  AgentRow,
  ChannelVisibility,
  Live,
  OpenSecondState,
  RoomRow,
  ScopeAgent,
} from "@opensecond/api-types";

export const MAIN_AGENT_ID = "main";
export const OWN_LIVE_KEY = "__own__";

/** Who a live turn belongs to, as its row names it. */
export interface LiveAgentLabel {
  /** The Agent's id (`main` for the person's assistant). */
  id: string;
  /** Its name, as the apps show it. */
  name: string;
}

/** An Agent of the Space, as the Agents section and the roster list it. */
export interface SpaceAgent {
  id: string;
  name: string;
  /** Its direct Channel (Main for the person's assistant; null for headless agents). */
  room: number | null;
  enabled: boolean;
  homeSpace?: number;
  principalKind?: AgentPrincipalKind;
}

export interface RosterEligibility {
  members: SpaceAgent[];
  guests: SpaceAgent[];
  blocked: Array<{ agent: SpaceAgent; reason: string }>;
}

/** The private 1:1 DM room id of an agent, or null when headless. */
export const agentDmRoomId = (agent: Pick<AgentRow, "dmRoomId" | "room">): number | null => agent.dmRoomId ?? agent.room ?? null;

/** True when a room is a private 1:1 Agent DM (`kind === "direct"` or referenced by an agent's `dmRoomId`). */
export function isDirectDmRoom(
  room: Pick<RoomRow, "id" | "kind"> | undefined,
  agents: readonly Pick<AgentRow, "id" | "dmRoomId" | "room">[] | null | undefined,
): boolean {
  if (!room) return false;
  if (room.kind === "direct") return true;
  return (agents ?? []).some((a) => agentDmRoomId(a) === room.id);
}

/** The external agent a room belongs to: its own room, or any room under it. Null for the person's own rooms. */
export function roomAgent(
  roomId: number | null | undefined,
  rooms: readonly RoomRow[],
  agents: readonly AgentRow[] | null | undefined,
): AgentRow | null {
  let id = roomId;
  for (let hops = 0; id != null && hops < 5; hops += 1) {
    const at = id;
    const agent = agents?.find((a) => a.id !== MAIN_AGENT_ID && agentDmRoomId(a) === at);
    if (agent) return agent;
    id = rooms.find((r) => r.id === at)?.parent;
  }
  return null;
}

/** What the apps call the person's assistant: the name the person gave it, else "Your assistant". */
export function assistantName(state: Pick<OpenSecondState, "emberName"> | null | undefined): string {
  const named = state?.emberName;
  const name = named?.name?.trim();
  return named?.custom && name ? name : "Your assistant";
}

type NamingState = Pick<OpenSecondState, "agents" | "emberName" | "rooms"> | null | undefined;

/** The Agent a room's own turns belong to when the server does not name it: the Agent whose room it is, else the assistant. */
export function ownAgentId(state: NamingState, roomId: number): string {
  return roomAgent(roomId, state?.rooms ?? [], state?.agents)?.id ?? MAIN_AGENT_ID;
}

/** The Agent `live` belongs to in `roomId`, with the name its row shows. */
export function liveAgentOf(live: Pick<Live, "agentId" | "agentName">, state: NamingState, roomId: number): LiveAgentLabel {
  const named = live.agentId?.trim();
  const id = named && named !== OWN_LIVE_KEY ? named : ownAgentId(state, roomId);
  if (id === MAIN_AGENT_ID) return { id, name: assistantName(state) };
  const room = state?.rooms?.find((r) => r.id === roomId);
  const name =
    live.agentName?.trim() ||
    state?.agents?.find((a) => a.id === id)?.name?.trim() ||
    room?.agents?.find((a) => a.agent === id)?.name?.trim() ||
    id;
  return { id, name };
}

/**
 * An Agent's initials for its emblem: the first letters of its first two words for a multi-word name (`Research
 * Analyst` -> `RA`), else its first letter (`Researcher` -> `R`).
 */
export function agentInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s_-]+/u)
    .filter(Boolean);
  const out = words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
  return out || "A";
}

/** `#` or lock: private unless the server says public. */
export const channelVisibility = (room: Pick<RoomRow, "visibility">): ChannelVisibility =>
  room.visibility === "public" ? "public" : "private";

/** A bounded Scope: a Thread or a Task (not a Channel row). */
export const isBoundedScope = (room: Pick<RoomRow, "kind" | "task">): boolean => room.kind === "bounded" || room.task != null;

/** The Space's Agents: the person's assistant first, then every configured Agent. */
export function spaceAgents(state: Pick<OpenSecondState, "agents" | "emberName"> | null | undefined, mainRoom = 1): SpaceAgent[] {
  const others = (state?.agents ?? [])
    .filter((a: AgentRow) => a.id !== MAIN_AGENT_ID)
    .map((a) => ({
      id: a.id,
      name: a.name,
      room: a.dmRoomId ?? a.room ?? null,
      enabled: a.enabled,
      homeSpace: a.homeSpace ?? 1,
      principalKind: a.principalKind ?? "internal_specialist",
    }));
  return [
    { id: MAIN_AGENT_ID, name: assistantName(state), room: mainRoom, enabled: true, homeSpace: 1, principalKind: "internal_specialist" },
    ...others,
  ];
}

/** Classifies non-roster Agents by Space ownership, principal kind, and ongoing vs bounded Scope isolation. */
export function eligibleRosterAgents(
  agents: readonly SpaceAgent[],
  room: Pick<RoomRow, "space" | "kind" | "task"> | undefined,
  roster: readonly ScopeAgent[],
): RosterEligibility {
  const roomSpace = room?.space ?? 1;
  const bounded = room ? isBoundedScope(room) : false;
  const members: SpaceAgent[] = [];
  const guests: SpaceAgent[] = [];
  const blocked: Array<{ agent: SpaceAgent; reason: string }> = [];

  for (const agent of agents) {
    if (roster.some((r) => r.agent === agent.id)) continue;
    const homeSpace = agent.homeSpace ?? 1;
    const isExternal = agent.principalKind === "external_principal";
    const sameSpace = homeSpace === roomSpace;
    if (sameSpace && !(roomSpace === 1 && isExternal)) {
      members.push(agent);
    } else if (bounded) {
      guests.push(agent);
    } else {
      blocked.push({
        agent,
        reason:
          isExternal && roomSpace === 1
            ? "External principal barred from Personal Space"
            : "Belongs to another Space — invite as guest in a Thread",
      });
    }
  }
  return { members, guests, blocked };
}

/** A room's roster; a room the server sent without one has the person's assistant, active. */
export function roomRoster(room: Pick<RoomRow, "agents"> | null | undefined): ScopeAgent[] {
  if (Array.isArray(room?.agents)) return room.agents;
  return [{ agent: MAIN_AGENT_ID, mode: "active", lanePolicy: "per_channel", role: "member" }];
}

export const AGENT_MODE_LABEL: Record<AgentMode, string> = { active: "Active", listen: "Smart", mention: "Mention only" };

/** Narrows an open-set server mode string to a known {@link AgentMode}. */
export function normalizeAgentMode(mode: string): AgentMode {
  return mode === "active" || mode === "listen" || mode === "mention" ? mode : "mention";
}

/** What each mode does, in one line. */
export const AGENT_MODE_LINE: Record<AgentMode, string> = {
  active: "Answers every message",
  listen: "Answers when relevant",
  mention: "Answers only when @mentioned",
};

/** A roster Agent's name: the roster's own, else the Space's. */
export function rosterName(entry: ScopeAgent, agents: readonly SpaceAgent[]): string {
  return entry.name?.trim() || agents.find((a) => a.id === entry.agent)?.name || entry.agent;
}
