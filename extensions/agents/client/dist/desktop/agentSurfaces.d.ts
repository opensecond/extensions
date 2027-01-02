import type { AgentRow, Approval, ChatMsg, Live, LiveSubagent, RoomRow, WorkRow } from "@opensecond/api-types";
/** Assistant prose: the 14/22 chat voice, with no avatar (headings stay above it at 20 / 15.5 / 14 semibold). */
export declare const CHAT_PROSE = "text-chat [&_li]:leading-[22px] [&_p]:leading-[22px]";
/** Helper glyph names used by {@link helperIdentity}. */
export type HelperGlyphName = "sparkles" | "sun" | "flame" | "target" | "compass" | "zap";
/** "Worked for 1m 4s": seconds under a minute, minutes and seconds under an hour, then hours and minutes. */
export declare function formatWorkedFor(ms: number): string;
/**
 * How long the assistant worked on the reply at `index`: from the user turn that preceded it to the
 * reply itself. Null when the reply has no trace (a plain answer) or either instant is missing.
 */
export declare function workedDurationMs(messages: readonly ChatMsg[], index: number): number | null;
/** The recap label: "Worked for 1m 4s", or the step count when the duration is unknown. */
export declare function recapLabel(durationMs: number | null, steps: number): string;
/**
 * The one phase word shown while a turn runs: the reasoning heading when there is one, else what
 * the agent says it is doing. When both are generic, it holds the latest concrete step (or step
 * group) rather than snapping back to "Thinking" between fast tool calls; with none, "Thinking".
 * Trailing ellipses are dropped; the shimmer is the motion.
 */
export declare function phaseWord(live: Pick<Live, "doing" | "thinkingHeading" | "steps" | "groups">): string;
/** A helper's identity (hue 1–6 and glyph) is stable per helper id; status never changes it. */
export declare function helperIdentity(id: string): {
    hue: number;
    glyph: HelperGlyphName;
};
/** The plain status word beside a helper chip. */
export declare function helperStatusWord(agent: Pick<LiveSubagent, "status">): string;
/**
 * Money, credentials and account security never approve from a keystroke: the inline card sends
 * them to the full review page instead of offering Enter to approve.
 */
export declare function approvalNeedsFullReview(approval: Pick<Approval, "kind" | "amountCents" | "files">): boolean;
/** Pending approvals whose agent lives in this room (agents without a room ask in the main room). */
export declare function roomApprovals(approvals: readonly Approval[] | null | undefined, agents: readonly Pick<AgentRow, "id" | "room">[] | null | undefined, roomId: number, mainRoomId: number): Approval[];
export interface RoomQuestion {
    id: string;
    taskId: number;
    question: string;
    options: string[];
    title: string;
}
/** Task asks with choices whose project belongs to this room (projects without a room ask in the main room). */
export declare function roomQuestions(working: readonly WorkRow[] | null | undefined, rooms: readonly Pick<RoomRow, "id" | "project">[] | null | undefined, roomId: number, mainRoomId: number): RoomQuestion[];
/** True when a key event belongs to a field the user is typing in (outside the card that owns the shortcut). */
export declare function isTypingTarget(target: EventTarget | null): boolean;
