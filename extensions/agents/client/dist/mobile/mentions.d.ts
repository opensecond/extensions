import type { AgentAvailabilityStatus, AgentMode, AgentRow, ChatMsg, ExternalConnection, ScopeAgent } from "@opensecond/api-types";
export declare const NBSP = "\u00A0";
export declare const FSI = "\u2068";
export declare const PDI = "\u2069";
export declare const RTL_RE: RegExp;
/** Structural mention tag descriptor used by low-level mention tokenization helpers. */
export interface MentionTagEntry {
    id: string;
    name: string;
    handle?: string;
}
/** Options controlling display formatting for an inline `@mention` token. */
export interface FormatMentionTokenOptions {
    keepTogether?: boolean;
    rtl?: boolean;
}
/** Active `@query` span immediately preceding the composer caret. */
export interface ActiveMentionQuery {
    start: number;
    end: number;
    query: string;
}
/** One name the `@` typeahead offers: an Agent or a person, in the Scope already or elsewhere in the Space. */
export interface MentionCandidate {
    /** The Agent's id, or the person's address. */
    id: string;
    name: string;
    kind: "agent" | "person";
    /** In this Scope already (its roster, or a person let into it); else one of the Space's other Agents. */
    here: boolean;
    /** What goes after the `@`: the name with dashes for spaces, as the server reads a mention. */
    handle: string;
    /** Optional W13 metadata from `/api/rooms/{id}/mention-candidates`. */
    mode?: AgentMode;
    isLead?: boolean;
    isGuest?: boolean;
    homeSpaceName?: string;
    role?: string | null;
    availabilityStatus?: AgentAvailabilityStatus;
    defaultSharePastMessages?: boolean;
    fromServer?: boolean;
}
type MentionEntry = Pick<MentionCandidate, "id" | "name" | "kind" | "handle">;
export interface MentionSpan<T extends MentionEntry = MentionCandidate> {
    start: number;
    end: number;
    raw: string;
    candidate: T;
}
/** Converts spaces in a display name into dashes for the server wire format. */
export declare function handleOf(name: string): string;
/** Wire token sent to the server: `@Product-Designer` for safe names, spaced `@Dr. Ada` otherwise, `@main` for default assistant. */
export declare function wireMentionToken(entry: MentionTagEntry): string;
/** Removes bidi isolate marks and converts non-breaking spaces back to plain spaces. */
export declare function stripMentionMarks(text: string): string;
/** Normalizes `@Name`, `@Name-With-Dashes`, and bidi-isolated NBSP names to one lowercase lookup key. */
export declare function normalizeMentionKey(raw: string): string;
/** Replaces inline and fenced backtick code spans with equal-length backtick runs so indices stay aligned. */
export declare function maskCodeSpans(text: string): string;
/** Exact characters stored in the draft for a tag (NBSP when kept together, FSI/PDI inside RTL text). */
export declare function formatMentionToken(name: string, options?: FormatMentionTokenOptions): string;
/** Returns true when `text` contains any right-to-left script character. */
export declare function isRtlText(text: string): boolean;
/** Extracts the active `@query` immediately before `caret`, ignoring emails and code spans. */
export declare function extractActiveMentionQuery(text: string, caret?: number, candidates?: readonly (Pick<MentionTagEntry, "name"> | string)[]): ActiveMentionQuery | null;
/** Filters mention candidates against `query`, preserving input order with an optional result cap. */
export declare function filterMentionCandidates<T extends MentionTagEntry>(candidates: readonly T[], query: string, limit?: number): T[];
/** Finds all known `@name` / `@handle` spans in `text`, longest name first, ignoring code spans. */
export declare function findMentionSpans<T extends MentionEntry>(text: string, candidates: readonly T[]): MentionSpan<T>[];
/** Rewrites every known tag in `text` to its canonical NBSP / FSI-PDI form, strips orphaned marks, and shifts `caret`. */
export declare function tidyMentionText<T extends MentionEntry>(text: string, candidates: readonly T[], caret?: number, keepTogether?: (name: string) => boolean): {
    text: string;
    caret: number;
};
/** Text direction from the first strong letter after stripping mention tags. */
export declare function mentionDirection(text: string, spans: readonly {
    start: number;
    end: number;
}[]): "rtl" | "ltr";
/** The `@` being typed at the end of `text` (or before `caret`): where it starts and what follows it, or null. */
export declare function mentionAt(text: string, caret?: number, candidates?: readonly Pick<MentionCandidate, "name" | "id">[]): {
    start: number;
    query: string;
} | null;
/**
 * The typeahead's names, best first: the Scope's Agents and the people let into it, then the Space's other Agents (the
 * owner's assistant as `main`, by `assistant`); each matched by `query` against its name, handle or id.
 */
export declare function mentionCandidates(query: string, roster: readonly ScopeAgent[], guests: readonly ExternalConnection[], agents: readonly AgentRow[] | null | undefined, assistant: string): MentionCandidate[];
/** `text` with the `@` typed at `start` (and what follows it, up to `caret`) as the chosen mention and a space after it. */
export declare function insertMention(text: string, start: number, tokenOrHandle: string, caret?: number): string;
/**
 * Computes the next draft text and caret after a text edit in the mobile composer:
 * - One Backspace (or range delete) touching a mention removes the whole tag and collapses an adjacent space.
 * - Typing punctuation right after an auto-inserted trailing space replaces that space with the punctuation.
 * - Normal edits / pastes normalize any typed or legacy hyphenated tags into NBSP / FSI-PDI form.
 */
export declare function applyMentionTextChange<T extends MentionEntry>(prevText: string, nextText: string, candidates: readonly T[], autoSpacePos: number | null, keepTogether?: (name: string) => boolean): {
    text: string;
    selection: number;
    changedOutOfBand: boolean;
    autoSpacePos: number | null;
    removedNames: string[];
};
/** Keeps selection edges outside any mention span so taps/caret never land inside a tag. */
export declare function snapSelectionOutsideMentions(start: number, end: number, prev: [number, number] | null, spans: readonly {
    start: number;
    end: number;
}[]): {
    start: number;
    end: number;
    snapped: boolean;
};
/** Clean text sent to the server: dashed handles for safe names, strips NBSP/FSI/PDI, maps unnamed default assistant to `@main`. */
export declare function prepareMentionTextForSend(text: string, candidates: readonly MentionCandidate[]): string;
/**
 * Who an Agent's reply answers: the person who `@mention`ed it in the message just before (yours: "you"), for the
 * `replying to @…` line; null when nothing mentioned it.
 */
export declare function replyingTo(messages: readonly ChatMsg[], index: number, handles: readonly string[]): string | null;
/** Finds all candidates currently mentioned in `text`, preserving first-seen order without duplicates. */
export declare function extractMentions(text: string, candidates: readonly MentionCandidate[]): MentionCandidate[];
/** Removes `@handle` (and a single adjacent space) from the draft. */
export declare function removeMentionHandle(text: string, handle: string): string;
/** Finds a trailing `@handle` (optionally followed by one space) at the end of `text` for atomic Backspace deletion. */
export declare function trailingMentionToken(text: string, handles: readonly string[]): {
    handle: string;
    start: number;
    end: number;
} | null;
export {};
