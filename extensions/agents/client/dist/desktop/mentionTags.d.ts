export declare const NBSP = "\u00A0";
export declare const FSI = "\u2068";
export declare const PDI = "\u2069";
export declare const RTL_RE: RegExp;
export interface MentionTagEntry {
    id: string;
    name: string;
    handle?: string;
}
export interface MentionSpan<T extends MentionTagEntry = MentionTagEntry> {
    start: number;
    end: number;
    raw: string;
    entry: T;
}
export interface FormatMentionTokenOptions {
    keepTogether?: boolean;
    rtl?: boolean;
}
export interface ActiveMentionQuery {
    start: number;
    end: number;
    query: string;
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
/** Finds all known mention spans in `text`, longest name first, ignoring code spans. */
export declare function findMentionSpans<T extends MentionTagEntry>(text: string, entries: readonly T[]): MentionSpan<T>[];
/** Exact characters stored in the draft for a tag (NBSP when kept together, FSI/PDI inside RTL text). */
export declare function formatMentionToken(name: string, options?: FormatMentionTokenOptions): string;
/** Returns true when `text` contains any right-to-left script character. */
export declare function isRtlText(text: string): boolean;
/** Extracts the active `@query` immediately before `caret`, ignoring emails and code spans. */
export declare function extractActiveMentionQuery(text: string, caret?: number, candidates?: readonly (Pick<MentionTagEntry, "name"> | string)[]): ActiveMentionQuery | null;
/** Filters mention candidates against `query`, preserving input order with an optional result cap. */
export declare function filterMentionCandidates<T extends MentionTagEntry>(candidates: readonly T[], query: string, limit?: number): T[];
/** Keeps every known mention tag in its canonical NBSP / FSI-PDI form, strips orphaned marks, and shifts `caret`. */
export declare function tidyMentionText<T extends MentionTagEntry>(text: string, entries: readonly T[], caret?: number, keepTogether?: (name: string) => boolean): {
    text: string;
    caret: number;
};
/** Direction from the first strong letter after removing mention tags. */
export declare function mentionDirection(text: string, spans: readonly {
    start: number;
    end: number;
}[]): "rtl" | "ltr";
/** Finds a mention hit immediately before `caret` (or separated by one space) for single Backspace removal. */
export declare function hitMentionBackward<T extends MentionTagEntry>(text: string, caret: number, spans: readonly MentionSpan<T>[]): MentionSpan<T> | null;
/** Finds a mention starting right at `caret` for single Forward Delete removal. */
export declare function hitMentionForward<T extends MentionTagEntry>(caret: number, spans: readonly MentionSpan<T>[]): MentionSpan<T> | null;
/** Removes `[start, end)` and collapses an adjacent double/leading space cleanly. */
export declare function cutMentionRange(text: string, start: number, end: number): {
    text: string;
    caret: number;
};
/** Snaps caret/selection edges out of any mention interior. */
export declare function snapSelectionOutsideMentions(start: number, end: number, prev: [number, number] | null, spans: readonly {
    start: number;
    end: number;
}[], direction?: "forward" | "backward" | "none"): {
    start: number;
    end: number;
    snapped: boolean;
};
/** Plain text sent to `/api/talk`: dashed handles for safe names, strips NBSP/FSI/PDI, maps unnamed default assistant to `@main`. */
export declare function prepareMentionTextForSend(text: string, entries?: readonly MentionTagEntry[]): string;
