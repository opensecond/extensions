import type { Agent, AgentRow, OpenSecondState, Policy, RoomRow, SpaceView } from "@opensecond/api-types";
import { type TeammateChatContext } from "./teammateChatContext.js";
export interface DraftStoreLike {
    getState(): {
        setDraft(roomId: number, text: string): void;
        selectRoom(roomId: number): void;
    };
}
export declare const PERSONAL_SPACE_ID = 1;
export declare const EXT_PERSONAL_MSG = "External-principal agents cannot belong to the Personal Space. Select a Shared or External Space.";
export interface ChiefOfStaff {
    id: string;
    name: string;
    room: number;
}
export interface SpaceTeammateGroup {
    spaceId: number;
    spaceName: string;
    personal: boolean;
    teammates: Agent[];
}
export type CalmStatus = {
    tone: "needs" | "paused";
    label: string;
} | null;
export declare const CORE_LOCKED_POLICIES: readonly [{
    readonly kind: "payment";
    readonly label: "Payments & billing";
}, {
    readonly kind: "credential_read";
    readonly label: "Passwords & secrets";
}, {
    readonly kind: "auth_change";
    readonly label: "Account security";
}, {
    readonly kind: "as_owner";
    readonly label: "Acting as you";
}];
export declare const CONFIGURABLE_POLICY_KINDS: readonly [{
    readonly kind: "post";
    readonly label: "Post publicly";
    readonly verb: "posting";
}, {
    readonly kind: "send";
    readonly label: "Send message / email";
    readonly verb: "messaging";
}, {
    readonly kind: "deploy";
    readonly label: "Deploy or push";
    readonly verb: "deploying";
}, {
    readonly kind: "create";
    readonly label: "Create PR / issue";
    readonly verb: "creating";
}, {
    readonly kind: "schedule";
    readonly label: "Schedule jobs";
    readonly verb: "scheduling";
}, {
    readonly kind: "file_export";
    readonly label: "Export files";
    readonly verb: "exporting";
}];
export declare const MONTHLY_LIMIT_PRESETS: readonly {
    label: string;
    cents: number | null;
}[];
/** Resolves the Space's/Personal Chief of Staff name and direct room for conversational setup. */
export declare function chiefOfStaffOf(state: Pick<OpenSecondState, "agents" | "emberName" | "rooms"> | null | undefined, agents?: readonly AgentRow[]): ChiefOfStaff;
/** Pre-filled Chief of Staff composer prompt scoped to adjusting an existing teammate. */
export declare function adjustTeammatePrompt(agent: Pick<AgentRow, "id" | "name">): string;
/** Pre-filled Chief of Staff composer prompt for creating a new teammate in a Space. */
export declare function newTeammatePrompt(spaceName: string): string;
export declare function adjustTeammateContext(agent: Pick<AgentRow, "id" | "name">, spaceName: string): TeammateChatContext;
export declare function newTeammateContext(spaceName: string): TeammateChatContext;
/** Prefills the Chief of Staff's chat composer and navigates to their room without auto-sending. */
export declare function openChiefWithDraft(store: DraftStoreLike, chief: ChiefOfStaff, prompt: string, onAfter?: () => void, context?: TeammateChatContext): void;
/** Returns user-visible Spaces (excluding pseudo `agent` spaces), Personal first. */
export declare function userSpaces(spaces: readonly SpaceView[]): SpaceView[];
/** Resolves which Space a teammate belongs to (`main` always lives in Personal). */
export declare function resolveAgentSpaceId(agent: Pick<AgentRow, "id" | "homeSpace" | "room" | "dmRoomId">, rooms: readonly RoomRow[]): number;
/** Human-friendly label for a Space ID. */
export declare function spaceNameOf(spaceId: number, spaces: readonly SpaceView[]): string;
/** Groups teammates cleanly by Space (Personal first with Chief of Staff at top). */
export declare function groupAgentsBySpace(agents: readonly Agent[], spaces: readonly SpaceView[], rooms: readonly RoomRow[], selectedSpaceId?: number | null): SpaceTeammateGroup[];
/** One short plain-English summary line for a teammate (never dumps raw multi-line system prompts). */
export declare function humanRoleSummary(agent: Pick<Agent, "id" | "name" | "persona">, spaceName?: string): string;
/** Amber waiting banner copy for the teammate profile when something awaits the owner's OK. */
export declare function waitingSummaryOf(agent: Pick<AgentRow, "pendingApprovals">, room?: Pick<RoomRow, "needs" | "ask">): {
    label: string;
    detail: string | null;
} | null;
/** Subtle calm status indicator — null when active and quiet. */
export declare function calmStatusOf(agent: Pick<AgentRow, "enabled" | "pendingApprovals" | "escalationNote" | "budget">, room?: Pick<RoomRow, "needs">): CalmStatus;
/** Formats integer USD cents concisely (`$25`, `$12.50`). */
export declare function formatCompactUsd(cents: number): string;
/** One calm summary line for the Monthly limit row. */
export declare function monthlyLimitSummary(agent: Pick<AgentRow, "budget" | "budgetLimitCents" | "budgetSpentCents">): string;
/** One calm summary line for the Approvals row. */
export declare function approvalsSummary(agent: Pick<AgentRow, "id" | "pendingApprovals">, policies: readonly Policy[]): string;
