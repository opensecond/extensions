import type { Live, LiveActivityGroup, LiveStep, LiveSubagent, LiveTypingState, ThinkingStep } from "@opensecond/api-types";
import type { LiveAgentLabel } from "./liveAgents.js";

/** Avoids flicker on instant cache/ack replies before showing the typing bubble. */
export const TYPING_DEBOUNCE_MS = 150;

/** Shows a plain muted tool hint line beneath the typing dots after this delay. */
export const TOOL_HINT_DELAY_MS = 400;

/** Shows elapsed reassurance after 20s on long-running turns. */
export const LONG_TURN_MS = 20_000;

/** How many Agents' faces the working pill stacks before folding the rest into a `+N` disc. */
export const MAX_STACKED_FACES = 3;

/** Desktop alias for {@link MAX_STACKED_FACES}. */
export const WORKING_FACES = MAX_STACKED_FACES;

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
export function shouldStreamLiveTurn(text: string, options?: SplitLiveTurnsOptions): boolean {
  return options?.streamLive === true && text.trim().length > 0;
}

/**
 * Desktop-compatible attributed turn splitter:
 * - In 1:1 direct chats (`streamLive: true`), turns with non-empty reply text stream live while
 *   turns still thinking/tooling stay in `working`.
 * - In multi-agent group channels (`streamLive: false`, default), every attributed turn stays buffered
 *   in `working` until its complete message lands; unattributed turns (`agent: null`) remain in `streaming`.
 */
export function splitLiveTurns<TAgent extends LiveAgentLabel = LiveAgentLabel>(
  turns: readonly AttributedLive<TAgent>[],
  options?: SplitLiveTurnsOptions,
): { streaming: AttributedLive<TAgent>[]; working: WorkingTurn<TAgent>[] } {
  const streaming: AttributedLive<TAgent>[] = [];
  const working: WorkingTurn<TAgent>[] = [];
  for (const turn of turns) {
    if (shouldStreamLiveTurn(turn.live.text, options)) {
      streaming.push(turn);
    } else if (turn.agent) {
      working.push({ live: turn.live, agent: turn.agent, typingState: turn.typingState ?? null });
    } else {
      streaming.push(turn);
    }
  }
  return { streaming, working };
}

/** The faces a stack shows, and how many more the `+N` disc stands for. */
export function stackFaces<T>(items: readonly T[], max = WORKING_FACES): { shown: T[]; more: number } {
  if (items.length <= max) return { shown: [...items], more: 0 };
  return { shown: items.slice(0, max), more: items.length - max };
}

/** WhatsApp-style typing caption: `"Maya is typing…"`, `"Maya and Designer are typing…"`, `"Maya, Designer, and 2 others are typing…"`. */
export function typingCaption(names: readonly string[]): string {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) return "Typing…";
  if (clean.length === 1) return `${clean[0]} is typing…`;
  if (clean.length === 2) return `${clean[0]} and ${clean[1]} are typing…`;
  const rest = clean.length - 2;
  return `${clean[0]}, ${clean[1]}, and ${rest} ${rest === 1 ? "other" : "others"} are typing…`;
}

/** Who is working, said short: `""`, `A`, `A & B`, or `A, B +N`. */
export function workingNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

const GENERIC_PHASES = new Set(["", "working", "working…", "working...", "thinking", "thinking…", "thinking..."]);

function stripEllipsis(value: string | null | undefined): string {
  return (value?.trim() ?? "").replace(/(?:…|\.\.\.)$/, "").trim();
}

function concrete(value: string | null | undefined): string | null {
  const word = stripEllipsis(value);
  return GENERIC_PHASES.has(word.toLowerCase()) ? null : word;
}

function latestConcrete(values: readonly (string | null | undefined)[]): string | null {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const word = concrete(values[i]);
    if (word) return word;
  }
  return null;
}

/**
 * The one phase word shown while a turn runs: the reasoning heading when there is one, else what
 * the agent says it is doing. When both are generic, it holds the latest concrete step (or step
 * group) rather than snapping back to "Thinking" between fast tool calls; with none, "Thinking".
 */
export function turnPhase(turn: TurnPhaseInput): string {
  return (
    concrete(turn.thinkingHeading) ??
    concrete(turn.doing) ??
    latestConcrete((turn.steps ?? []).filter((s) => s.kind !== "thinking").map((s) => s.label)) ??
    latestConcrete((turn.groups ?? []).map((g) => g.summary)) ??
    "Thinking"
  );
}

/** Plain lowercase tool hint shown after >400ms, or null when only generic `"Thinking"` / `"Working"` is present. */
export function toolHintFor(live: TurnPhaseInput & { text?: string }): string | null {
  const word = turnPhase(live);
  if (!word || word.toLowerCase() === "thinking" || word.toLowerCase() === "working") return null;
  const clean = word.trim().replace(/(?:…|\.\.\.)$/, "");
  return clean ? `${clean.charAt(0).toLowerCase()}${clean.slice(1)}…` : null;
}

/** The pill's words: one Agent says what it does (`Your assistant · Thinking`); several say who (`A & B`). */
export function groupLabel(turns: readonly ({ agent: Pick<LiveAgentLabel, "name"> } & TurnPhaseInput)[]): string {
  const only = turns.length === 1 ? turns[0] : undefined;
  if (only) return `${only.agent.name} · ${turnPhase(only)}`;
  return workingNames(turns.map((t) => t.agent.name));
}

/** Filters out legacy `thinking` filler rows that duplicate the primary thinking header. */
export function visibleTrailSteps(steps: readonly LiveStep[] | undefined): LiveStep[] {
  return (steps ?? []).filter((step) => step.kind !== "thinking");
}

/** Desktop disclosure summary: prefers server `groups.length` first, else non-thinking `steps.length`. */
export function liveDetails(live: Live): LiveDetails {
  const thinking = live.thinking?.trim() ?? "";
  const groups = live.groups ?? [];
  const steps = visibleTrailSteps(live.steps);
  const count = groups.length > 0 ? groups.length : steps.length;
  return { thinking, groups, steps, count, hasDetails: Boolean(thinking) || count > 0 };
}
