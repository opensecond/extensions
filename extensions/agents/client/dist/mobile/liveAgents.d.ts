import type { AgentRow, Live, ScopeAgent } from "@opensecond/api-types";
/** The key a live turn is kept under in its room: its Agent, or `assistant` when the server does not name one. */
export declare const OWN_LIVE_KEY = "assistant";
/** The owner's assistant's Agent id. */
export declare const MAIN_AGENT_ID = "main";
/** The key `live` is kept under in its room: its Agent's id, or `assistant` when unnamed. */
export declare function liveAgentKey(live: Pick<Live, "agentId"> | null | undefined): string;
/** Who a live turn belongs to, as its row names it. */
export interface LiveAgentLabel {
    /** Its Agent's id (`main` for the person's assistant). */
    id: string;
    /** Its name, as the row shows it. */
    name: string;
    /** It is the person's assistant. */
    assistant: boolean;
}
export interface LiveAgentNames {
    /** The person's assistant's name (`Your assistant` unless they gave it one). */
    assistant: string;
    /** The Channel's own Agent, for a turn the server sent without one; the assistant when left out. */
    ownAgent?: string | null;
    /** The configured Agents. */
    agents?: readonly AgentRow[] | null;
    /** The Channel's roster, with any names it gives. */
    roster?: readonly Pick<ScopeAgent, "agent" | "name">[] | null;
}
/** The Agent of `live` (the Channel's own when it names none), named the way the app names it everywhere else. */
export declare function liveAgentLabel(live: Pick<Live, "agentId" | "agentName"> | null | undefined, names: LiveAgentNames): LiveAgentLabel;
/** What a live row says: the Agent, then what it is doing (`Research Analyst · Reading files`). */
export declare function liveRowText(name: string, phase: string): string;
/** The roster ids of the Agents working in a Channel, its own unnamed turn read as its own Agent's. */
export declare function workingRosterIds(active: Iterable<string>, ownAgent: string | null | undefined): Set<string>;
/** A roster with the Agents working now first, each group in its own order: the faces a stack leads with. */
export declare function workingFirst<T extends {
    agent: string;
}>(roster: readonly T[], working: ReadonlySet<string>): T[];
/** Every Agent taking a turn anywhere, from the rooms list (`RoomRow.working`). */
export declare function workingAgentsAnywhere(rooms: readonly {
    working?: readonly string[] | null;
}[] | null | undefined): Set<string>;
/**
 * The initials an Agent's emblem shows: the first two words' first letters for a name of several words
 * (`Research Analyst` → `RA`), one letter for a single word (`Researcher` → `R`), `A` for no name.
 */
export declare function agentInitial(name: string): string;
