import type { Live, LiveActivityGroup, LiveStep, LiveSubagent, LiveTypingState, ThinkingStep } from "@opensecond/api-types";
import type { LiveAgentLabel } from "./liveAgents.js";
/** Avoids flicker on instant cache/ack replies before showing the typing bubble. */
export declare const TYPING_DEBOUNCE_MS = 150;
/** Shows a plain muted tool hint line beneath the typing dots after this delay. */
export declare const TOOL_HINT_DELAY_MS = 400;
/** Shows elapsed reassurance after 20s on long-running turns. */
export declare const LONG_TURN_MS = 20000;
/** How many Agents' faces the working pill stacks before folding the rest into a `+N` disc. */
export declare const MAX_STACKED_FACES = 3;
/** Desktop alias for {@link MAX_STACKED_FACES}. */
export declare const WORKING_FACES = 3;
/** A live turn and the Agent whose it is (`null` when the list was not told whose). */
export interface AttributedLive<TAgent extends LiveAgentLabel = LiveAgentLabel> {
    live: Live;
    agent: TAgent | null;
    typingState?: LiveTypingState | null;
}
/** An attributed live turn known to belong to a named Agent. */
export interface WorkingTurn<TAgent extends LiveAgentLabel = LiveAgentLabel> {
    live: Live;
    agent: TAgent;
    typingState?: LiveTypingState | null;
}
/** Flattened live turn shape used by shared working-turn helpers. */
export interface FlattenedWorkingTurn {
    key: string;
    agent: LiveAgentLabel;
    doing: string | null;
    doingSeq?: number;
    steps: readonly LiveStep[];
    groups: readonly LiveActivityGroup[];
    subagents: readonly LiveSubagent[];
    thinkingSteps: readonly ThinkingStep[];
    thinking: string | null;
    thinkingHeading: string | null;
    startedAt: string | null;
    turnId: number | null;
    text: string;
    typingState?: LiveTypingState | null;
}
export interface SplitLiveTurnsOptions {
    /** True in 1:1 direct chats to stream non-empty reply text live; false/omitted in multi-agent group channels. */
    streamLive?: boolean;
}
export interface TurnPhaseInput {
    doing?: string | null;
    thinkingHeading?: string | null;
    steps?: readonly Pick<LiveStep, "kind" | "label">[];
    groups?: readonly Pick<LiveActivityGroup, "summary">[];
}
/** What a live turn can show beneath its phase: its thinking, its activity groups, else its steps. */
export interface LiveDetails {
    thinking: string;
    groups: readonly LiveActivityGroup[];
    steps: readonly LiveStep[];
    /** The groups, else the steps: what `· N` counts. */
    count: number;
    hasDetails: boolean;
}
/** Shared channel delivery policy: stream live only in direct 1:1 chats once non-whitespace text has arrived. */
export declare function shouldStreamLiveTurn(text: string, options?: SplitLiveTurnsOptions): boolean;
/**
 * Desktop-compatible attributed turn splitter:
 * - In 1:1 direct chats (`streamLive: true`), turns with non-empty reply text stream live while
 *   turns still thinking/tooling stay in `working`.
 * - In multi-agent group channels (`streamLive: false`, default), every attributed turn stays buffered
 *   in `working` until its complete message lands; unattributed turns (`agent: null`) remain in `streaming`.
 */
export declare function splitLiveTurns<TAgent extends LiveAgentLabel = LiveAgentLabel>(turns: readonly AttributedLive<TAgent>[], options?: SplitLiveTurnsOptions): {
    streaming: AttributedLive<TAgent>[];
    working: WorkingTurn<TAgent>[];
};
/** The faces a stack shows, and how many more the `+N` disc stands for. */
export declare function stackFaces<T>(items: readonly T[], max?: number): {
    shown: T[];
    more: number;
};
/** WhatsApp-style typing caption: `"Maya is typing…"`, `"Maya and Designer are typing…"`, `"Maya, Designer, and 2 others are typing…"`. */
export declare function typingCaption(names: readonly string[]): string;
/** Who is working, said short: `""`, `A`, `A & B`, or `A, B +N`. */
export declare function workingNames(names: readonly string[]): string;
/**
 * The one phase word shown while a turn runs: the reasoning heading when there is one, else what
 * the agent says it is doing. When both are generic, it holds the latest concrete step (or step
 * group) rather than snapping back to "Thinking" between fast tool calls; with none, "Thinking".
 */
export declare function turnPhase(turn: TurnPhaseInput): string;
/** Plain lowercase tool hint shown after >400ms, or null when only generic `"Thinking"` / `"Working"` is present. */
export declare function toolHintFor(live: TurnPhaseInput & {
    text?: string;
}): string | null;
/** The pill's words: one Agent says what it does (`Your assistant · Thinking`); several say who (`A & B`). */
export declare function groupLabel(turns: readonly ({
    agent: Pick<LiveAgentLabel, "name">;
} & TurnPhaseInput)[]): string;
/** Filters out legacy `thinking` filler rows that duplicate the primary thinking header. */
export declare function visibleTrailSteps(steps: readonly LiveStep[] | undefined): LiveStep[];
/** Desktop disclosure summary: prefers server `groups.length` first, else non-thinking `steps.length`. */
export declare function liveDetails(live: Live): LiveDetails;
