import type { Agent, AgentRow, OpenSecondState, Policy, RoomRow, SpaceView } from "@opensecond/api-types";
import { type BotCastRole } from "../icons/index.js";
import type { AgentsChatTeammateContext } from "./types.js";
export type ChatTeammateContext = AgentsChatTeammateContext;
export interface ChiefOfStaff {
    id: string;
    name: string;
    room: number;
}
export interface SpaceTeammateGroup {
    spaceId: number;
    spaceName: string;
    personal: boolean;
    accent?: string | null;
    teammates: Agent[];
}
export type CalmStatus = {
    tone: "needs" | "paused";
    label: string;
} | null;
export declare const PERSONAL_SPACE_ID = 1;
export declare const MONTHLY_LIMIT_PRESETS: readonly {
    label: string;
    cents: number | null;
}[];
/** Resolves an agent's private 1:1 DM room id, or null when headless. */
export declare function agentDmRoomId(agent: Pick<AgentRow, "dmRoomId" | "room">): number | null;
/** Resolves the Space's/Personal Chief of Staff name and direct room for conversational setup. */
export declare function chiefOfStaffOf(state?: OpenSecondState | null, agents?: readonly AgentRow[]): ChiefOfStaff;
/** Pre-filled Chief of Staff composer prompt scoped to adjusting an existing teammate. */
export declare function adjustTeammatePrompt(agent: Pick<AgentRow, "id" | "name">): string;
/** Pre-filled Chief of Staff composer prompt for creating a new teammate inside a Space. */
export declare function newTeammatePrompt(spaceName: string): string;
/** Conversational context banner metadata when asking the Chief of Staff to adjust an existing teammate. */
export declare function adjustTeammateContext(agent: Pick<AgentRow, "id" | "name">, spaceName: string): ChatTeammateContext;
/** Conversational context banner metadata when asking the Chief of Staff to create a teammate in a Space. */
export declare function newTeammateContext(spaceName: string): ChatTeammateContext;
/** Warm rounded-square tile tint behind each teammate's avatar matching W11.1/W11.2. */
export declare function avatarTileBg(role: BotCastRole, scheme: "light" | "dark"): string;
/** Generates a safe slug id from a human teammate name. */
export declare function teammateSlugFromName(name: string): string;
/** Returns user-visible Spaces (excluding pseudo `agent` spaces), Personal first. */
export declare function userSpaces(spaces: readonly SpaceView[]): SpaceView[];
/** Resolves which Space a teammate belongs to (`main` always lives in Personal). */
export declare function resolveAgentSpaceId(agent: Pick<AgentRow, "id" | "homeSpace" | "room" | "dmRoomId">, rooms: readonly RoomRow[]): number;
/** Human-friendly label for a Space ID. */
export declare function spaceNameOf(spaceId: number, spaces: readonly SpaceView[]): string;
/** Groups teammates cleanly by Space (Personal first with Chief of Staff calmly at the top). */
export declare function groupTeammatesBySpace(agents: readonly Agent[], spaces: readonly SpaceView[], rooms: readonly RoomRow[], selectedSpaceId?: number | null): SpaceTeammateGroup[];
/** One short plain-English summary line for a teammate (never dumps raw multi-line system prompts). */
export declare function humanRoleSummary(agent: Pick<Agent, "id" | "name" | "persona">, spaceName?: string): string;
/** Subtle calm status indicator — returns null when active and quiet (no badge clutter). */
export declare function calmStatus(agent: Pick<AgentRow, "enabled" | "pendingApprovals" | "escalationNote" | "budget">): CalmStatus;
/** Formats integer USD cents concisely (`$25`, `$12.50`). */
export declare function formatCompactUsd(cents: number): string;
/** One calm summary line for the teammate profile's Monthly limit row. */
export declare function monthlyLimitSummary(agent: Pick<AgentRow, "budget" | "budgetLimitCents" | "budgetSpentCents">): string;
/** One calm summary line for the teammate profile's Approvals row. */
export declare function approvalsSummary(agent: Pick<AgentRow, "id" | "pendingApprovals">, policies: readonly Policy[]): string;
