import type { AgentRow, Approval, ChatMsg, LiveActivityGroup, LiveStep, LiveSubagent } from "@opensecond/api-types";
import type { AgentsMobileViewStyle } from "./types.js";
/** The space after your turn: generous, so each exchange reads as one. */
export declare const USER_TURN_GAP = 40;
/** Your bubble: r22 (the house bubble radius), at most 70% of the column, 14.5/22 words. */
export declare function userBubbleSurface(colors: {
    readonly bubbleMine: string;
}, radius: {
    readonly bubble: number;
}): AgentsMobileViewStyle;
/** The inline "Needs you" card above the composer: an r28 capsule card on the composer's tone. */
export declare function needsYouCardSurface(colors: {
    readonly surfaceRaised: string;
    readonly border: string;
}, radius: {
    readonly composer: number;
}, hairline: number): AgentsMobileViewStyle;
/** "1m 4s": seconds under a minute, minutes and seconds under an hour, then hours and minutes. */
export declare function formatWorkedFor(ms: number): string;
/** The recap's words: "Worked for 1m 4s", or the step count when the time is not known. */
export declare function recapLabel(workedMs: number | null | undefined, steps: number): string;
/** How long the reply at `index` took: from your turn before it to the reply. Only for replies with a trace. */
export declare function workedDurationMs(chat: readonly ChatMsg[], index: number): number | null;
/**
 * The one word shown while a turn runs (no timer beside it): the reasoning heading, else what it is
 * doing. When both are generic it holds the latest concrete step (or step group) instead of snapping
 * back to "Thinking" between fast tool calls; with none, "Thinking".
 */
export declare function phaseWord(doing: string | null | undefined, thinkingHeading: string | null | undefined, steps?: readonly Pick<LiveStep, "kind" | "label">[], groups?: readonly Pick<LiveActivityGroup, "summary">[]): string;
export declare const HELPER_GLYPHS: readonly ["sparkles-outline", "sunny-outline", "flame-outline", "bulb-outline", "heart", "flag"];
export type HelperGlyph = (typeof HELPER_GLYPHS)[number];
/** A helper's identity (hue 1–6 and glyph), stable per id; its status never changes it. */
export declare function helperIdentity(id: string): {
    hue: 1 | 2 | 3 | 4 | 5 | 6;
    glyph: HelperGlyph;
};
export declare function helperHueColor(colors: {
    readonly agentHue1: string;
    readonly agentHue2: string;
    readonly agentHue3: string;
    readonly agentHue4: string;
    readonly agentHue5: string;
    readonly agentHue6: string;
}, hue: number): string;
/** The plain word beside a helper chip. */
export declare function helperStatusWord(status: LiveSubagent["status"]): string;
/** Money, credentials, account security and files open the full request instead of deciding from the card. */
export declare function approvalNeedsFullReview(approval: Pick<Approval, "kind" | "amountCents" | "files">): boolean;
/** Returns whether an approval request is pending and waiting on the owner. */
export declare function waitsOnYou(approval: Pick<Approval, "state" | "waitsOnOwner">): boolean;
/** The oldest request waiting on you that asks in this room (an agent's room, else the main room). */
export declare function roomApprovalAsk(approvals: readonly Approval[] | null | undefined, agents: readonly Pick<AgentRow, "id" | "room">[] | null | undefined, room: number, mainRoom: number | undefined): Approval | undefined;
