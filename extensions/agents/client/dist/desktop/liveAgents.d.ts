import type { AgentMode, AgentPrincipalKind, AgentRow, ChannelVisibility, Live, OpenSecondState, RoomRow, ScopeAgent } from "@opensecond/api-types";
export declare const MAIN_AGENT_ID = "main";
export declare const OWN_LIVE_KEY = "__own__";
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
    blocked: Array<{
        agent: SpaceAgent;
        reason: string;
    }>;
}
/** The private 1:1 DM room id of an agent, or null when headless. */
export declare const agentDmRoomId: (agent: Pick<AgentRow, "dmRoomId" | "room">) => number | null;
/** True when a room is a private 1:1 Agent DM (`kind === "direct"` or referenced by an agent's `dmRoomId`). */
export declare function isDirectDmRoom(room: Pick<RoomRow, "id" | "kind"> | undefined, agents: readonly Pick<AgentRow, "id" | "dmRoomId" | "room">[] | null | undefined): boolean;
/** The external agent a room belongs to: its own room, or any room under it. Null for the person's own rooms. */
export declare function roomAgent(roomId: number | null | undefined, rooms: readonly RoomRow[], agents: readonly AgentRow[] | null | undefined): AgentRow | null;
/** What the apps call the person's assistant: the name the person gave it, else "Your assistant". */
export declare function assistantName(state: Pick<OpenSecondState, "emberName"> | null | undefined): string;
type NamingState = Pick<OpenSecondState, "agents" | "emberName" | "rooms"> | null | undefined;
/** The Agent a room's own turns belong to when the server does not name it: the Agent whose room it is, else the assistant. */
export declare function ownAgentId(state: NamingState, roomId: number): string;
/** The Agent `live` belongs to in `roomId`, with the name its row shows. */
export declare function liveAgentOf(live: Pick<Live, "agentId" | "agentName">, state: NamingState, roomId: number): LiveAgentLabel;
/**
 * An Agent's initials for its emblem: the first letters of its first two words for a multi-word name (`Research
 * Analyst` -> `RA`), else its first letter (`Researcher` -> `R`).
 */
export declare function agentInitials(name: string): string;
/** `#` or lock: private unless the server says public. */
export declare const channelVisibility: (room: Pick<RoomRow, "visibility">) => ChannelVisibility;
/** A bounded Scope: a Thread or a Task (not a Channel row). */
export declare const isBoundedScope: (room: Pick<RoomRow, "kind" | "task">) => boolean;
/** The Space's Agents: the person's assistant first, then every configured Agent. */
export declare function spaceAgents(state: Pick<OpenSecondState, "agents" | "emberName"> | null | undefined, mainRoom?: number): SpaceAgent[];
/** Classifies non-roster Agents by Space ownership, principal kind, and ongoing vs bounded Scope isolation. */
export declare function eligibleRosterAgents(agents: readonly SpaceAgent[], room: Pick<RoomRow, "space" | "kind" | "task"> | undefined, roster: readonly ScopeAgent[]): RosterEligibility;
/** A room's roster; a room the server sent without one has the person's assistant, active. */
export declare function roomRoster(room: Pick<RoomRow, "agents"> | null | undefined): ScopeAgent[];
export declare const AGENT_MODE_LABEL: Record<AgentMode, string>;
/** Narrows an open-set server mode string to a known {@link AgentMode}. */
export declare function normalizeAgentMode(mode: string): AgentMode;
/** What each mode does, in one line. */
export declare const AGENT_MODE_LINE: Record<AgentMode, string>;
/** A roster Agent's name: the roster's own, else the Space's. */
export declare function rosterName(entry: ScopeAgent, agents: readonly SpaceAgent[]): string;
export {};
