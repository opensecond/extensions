import type { Day, Instant, Note, NoteAuthor, NoteSave } from "@opensecond/api-types";
/** Maximum length accepted by the server for a trimmed Diary note in UTF-16 code units. */
export declare const DIARY_MAX_NOTE_LENGTH = 20000;
/** Alias matching client diary modules. */
export declare const MAX_NOTE_LEN = 20000;
/** Author value for notes written by the workspace owner. */
export declare const DIARY_OWNER_AUTHOR: NoteAuthor;
/** Author value for daily diary entries written by the assistant. */
export declare const DIARY_ASSISTANT_AUTHOR: NoteAuthor;
/** How close to the limit a note may come before the editor reports remaining capacity. */
export declare const NEAR_LIMIT = 1000;
/** Trims Unicode whitespace from the edges of a note, matching server-side Rust `str::trim`. */
export declare function trimDiaryNoteText(text: string): string;
/** Trims Unicode whitespace from the edges of a note, matching server-side Rust `str::trim`. */
export declare function trimNote(text: string): string;
/** Counts UTF-16 code units after trimming, matching what the server counts. */
export declare function noteLength(text: string): number;
/** Returns `true` when `text` contains non-whitespace content after trimming. */
export declare function isNonEmptyDiaryNote(text: string): boolean;
/** Returns how many UTF-16 units exceed `maxLength` after trimming, or `null` when within limit. */
export declare function diaryNoteOverLimit(text: string, maxLength?: number): number | null;
/** Returns how many UTF-16 units exceed `MAX_NOTE_LEN` after trimming, or `null` when within limit. */
export declare function overLimit(text: string): number | null;
/** Returns `true` when the note was authored by the assistant. */
export declare function isAssistantDiaryNote(note: Pick<Note, "who">): boolean;
/** Alias matching client diary modules. */
export declare const isAssistants: (note: Pick<Note, "who">) => boolean;
/** Returns `true` when the first strong directional letter in `text` belongs to an RTL script. */
export declare function isRightToLeft(text: string): boolean;
/** Extracts the first non-empty trimmed line from a note as a concise title. */
export declare function extractDiaryNoteTitle(note: Pick<Note, "text">, maxLength?: number): string;
/** Extracts a single-line preview snippet by collapsing whitespace runs and clipping to `maxLength`. */
export declare function extractDiaryNotePreview(note: Pick<Note, "text">, maxLength?: number): string;
/** Returns a non-mutating copy of `notes` sorted newest first by `at`, tie-breaking ascending by `uid`. */
export declare function sortDiaryNotesNewestFirst<T extends Pick<Note, "at" | "uid">>(notes: readonly T[]): T[];
/** Counts total, owner, and assistant notes in a Diary note list. */
export declare function countDiaryNotesByAuthor(notes: readonly Pick<Note, "who">[]): {
    readonly total: number;
    readonly owner: number;
    readonly assistant: number;
};
/** A single checkbox to-do parsed from a plain-text note. */
export interface NoteTodo {
    readonly text: string;
    readonly done: boolean;
    /** Zero-based line index inside the note text so toggling rewrites only that line. */
    readonly line: number;
}
/** Structured reading view of a plain-text note. */
export interface NoteDoc {
    readonly title: string;
    /** Body lines in order; `**bold**` markers remain for the renderer. */
    readonly body: readonly string[];
    readonly todos: readonly NoteTodo[];
    /** Single-line summary for list rows. */
    readonly preview: string;
}
/** Parses a plain-text note into title, body paragraphs, checklist to-dos, and a list preview. */
export declare function readNote(text: string): NoteDoc;
/** Rewrites the checkbox state on a single checklist line inside `text`. */
export declare function setTodo(text: string, line: number, done: boolean): string;
/** Splits `**bold**` spans out of a line; odd indices are bold segments. */
export declare function boldRuns(line: string): string[];
/** Formats a timestamp for list rows: "2:05 PM" today, "Yesterday", "Dec 12", or "Dec 12, 2025". */
export declare function noteListWhen(at: string, now?: Date): string;
/** Formats a full note timestamp line such as "December 20, 2026 at 10:40 AM". */
export declare function noteDateLine(at: string): string;
/** Parses a `YYYY-MM-DD` day (or the prefix of an ISO instant) as local midnight. */
export declare function parseDay(day: Day | null | undefined): Date | null;
/** Calendar days from today to `day`'s date (0 today, -1 yesterday, 1 tomorrow). */
export declare function daysFromToday(day: Date, now?: Date): number;
/** Parses an ISO timestamp string into a `Date`, or returns `null` if invalid. */
export declare function parseInstant(at: Instant | null | undefined): Date | null;
/** Returns `at`'s local calendar day formatted as `YYYY-MM-DD`. */
export declare function dayOf(at: Date): Day;
/** Returns the current local calendar day formatted as `YYYY-MM-DD`. */
export declare function localIsoDayNow(now?: Date): Day;
/** Generates a unique client-side note UID between 8 and 64 safe characters. */
export declare function generateNoteUid(randomUuid?: () => string): string;
/** Formats a day section heading (`Today`, `Yesterday`, weekday, or calendar date). */
export declare function dayTitle(day: Day, now?: Date): string;
/** Formats a desktop editor day heading (e.g., "Today", "Yesterday", "Wednesday", or localized date). */
export declare function formatDayHeading(dayIso: string, now?: Date): string;
/** Formats a note's local clock time such as `7:15 AM`, or empty string when invalid. */
export declare function noteTime(note: Pick<Note, "at">): string;
/** Formats an integer count with thousands separators. */
export declare function formatCount(n: number): string;
/** Editor message when a note exceeds `most` UTF-16 units by `over`. */
export declare function tooLong(over: number, most?: number): string;
/** Editor hint when remaining note capacity is at or below `NEAR_LIMIT`, otherwise `null`. */
export declare function roomLeft(length: number, most?: number): string | null;
/** Problem banner text shown when the server refuses a note. */
export declare const notSaved: (why: string) => string;
/** Inline notice shown next to a refused note. */
export declare const refusedMark: (why: string) => string;
/** Notice shown when the connected server predates the Diary API. */
export declare const olderServerText = "OpenSecond's server is on older code: the diary comes with its next update. Your notes wait on this phone.";
/** Empty-state description for the Diary view. */
export declare const emptyText: (assistantName: string) => string;
/** Screen-reader summary for a Diary row. */
export declare function spokenNote(note: Pick<Note, "at" | "text">, unsent: boolean, refusedReason: string | null): string;
/** A note refused permanently by the server, kept locally so text is not lost. */
export interface DiaryRefused {
    readonly note: Note;
    readonly why: string;
}
/** Local offline-first Diary state: server notes, pending outbox edits, refused notes, and quick-note draft. */
export interface DiaryBook {
    notes: Note[];
    outbox: Record<string, Note>;
    refused: Record<string, DiaryRefused>;
    draft: string;
}
/** Empty default [`DiaryBook`]. */
export declare const emptyDiaryBook: DiaryBook;
/** One calendar day group containing notes written on that day (assistant entry last). */
export interface DiaryDay {
    readonly day: Day;
    readonly notes: Note[];
}
/** Parameters required to construct a new owner note offline. */
export interface NewDiaryNote {
    readonly uid: string;
    readonly now: Date;
}
/** Merges server notes with refused notes and pending outbox overrides without sorting. */
export declare function mergeBookNotes(book: DiaryBook): Note[];
/** Notes visible in the Diary, newest first (pending deletions excluded). */
export declare function shownDiaryNotes(book: DiaryBook): Note[];
/** Groups notes by day, newest day first; within each day owner notes appear chronologically with assistant entry last. */
export declare function days(book: DiaryBook): DiaryDay[];
/** Owner notes for `day`, newest first. */
export declare function ownNotesOf(book: DiaryBook, day: Day): Note[];
/** Looks up a visible note in `book` by UID. */
export declare function noteOf(book: DiaryBook, uid: string): Note | undefined;
/** Returns `true` when `uid` has pending unsent changes in the outbox. */
export declare const isUnsent: (book: DiaryBook, uid: string) => boolean;
/** Returns `true` when any note waits in the outbox. */
export declare const hasUnsent: (book: DiaryBook) => boolean;
/** Returns the refusal reason for `uid` as currently displayed, or `null`. */
export declare function refusal(book: DiaryBook, uid: string): string | null;
/** Updates the quick-note draft, returning `null` when unchanged. */
export declare function setDraft(book: DiaryBook, draft: string): DiaryBook | null;
/** Purely records a new or edited note into the outbox; returns `null` when invalid or unchanged. */
export declare function saveDiaryNote(book: DiaryBook, text: string, editing: string | null, fresh: NewDiaryNote): DiaryBook | null;
/** Outbox payloads sorted oldest first for sequential replay. */
export declare function toSend(book: DiaryBook): NoteSave[];
/** Applies a confirmed server save or deletion to `book`, returning `null` if superseded locally. */
export declare function markDiaryNoteSent(book: DiaryBook, sentNote: NoteSave, kept: Note | null): DiaryBook | null;
/** Moves a permanently refused outbox entry into `refused` so text is preserved. */
export declare function markDiaryNoteRefused(book: DiaryBook, sentNote: NoteSave, why: string): DiaryBook | null;
/** Replaces the server snapshot inside `book`, returning `null` when unchanged. */
export declare function takeDiaryNotes(book: DiaryBook, notes: Note[]): DiaryBook | null;
/** Sectioned group rendered by virtualized mobile Diary lists. */
export interface DiaryGroup {
    readonly key: string;
    readonly title: string;
    readonly data: Note[];
}
/** Flattened item shape for virtualized mobile Diary lists. */
export type DiaryListItem = {
    readonly kind: "header";
    readonly dayKey: string;
    readonly title: string;
} | {
    readonly kind: "entry";
    readonly note: Note;
    readonly first: boolean;
} | {
    readonly kind: "note";
    readonly note: Note;
    readonly first: boolean;
    readonly last: boolean;
};
/** Flattens day sections into virtualized list items while preserving rounded-group boundary flags. */
export declare function flattenDiaryGroups(groups: readonly DiaryGroup[]): DiaryListItem[];
/** Stable key extractor for [`DiaryListItem`] rows. */
export declare const diaryListItemKey: (item: DiaryListItem) => string;
/** Recycling item type selector for [`DiaryListItem`] rows. */
export declare const getDiaryListItemType: (item: DiaryListItem) => DiaryListItem["kind"];
/** Whether the note editor Save action is enabled. */
export declare function canSave(text: string, editing: boolean): boolean;
/** Label for the note editor primary action (`Delete` when editing an emptied note). */
export declare function saveLabel(text: string, editing: boolean): "Save" | "Delete";
/** Heading for the note editor (`Quick note` for new notes, formatted day for edits). */
export declare function editorTitle(day: Day | null, now?: Date): string;
/** Metadata for a demo note shown only when demo mode is explicitly active. */
export interface DemoNoteMeta {
    readonly group: "Pinned" | "Today" | "Earlier";
    readonly when: string;
    readonly preview?: string;
    readonly folder: string;
}
/** Navigation view or folder entry rendered in the Diary sidebar. */
export interface DemoFolder {
    readonly id: string;
    readonly label: string;
    readonly count: number;
    readonly icon: "file-text" | "pin" | "message" | "folder" | "lock" | "sparkles";
    readonly detail?: string;
}
/** Static sample notes rendered in desktop demo mode (`?demo=1`). */
export declare const DEMO_NOTES: readonly Note[];
/** Sidebar and list metadata for [`DEMO_NOTES`]. */
export declare const DEMO_NOTE_META: Readonly<Record<string, DemoNoteMeta>>;
/** Built-in smart views displayed in desktop demo mode. */
export declare const DEMO_NOTE_VIEWS: readonly DemoFolder[];
/** Sample folders displayed in desktop demo mode. */
export declare const DEMO_NOTE_FOLDERS: readonly DemoFolder[];
/** Sample proactive suggestion attached to the pinned studio note in demo mode. */
export declare const DEMO_NOTE_SUGGESTION: {
    readonly uid: "demo-studio";
    readonly todo: "Ask if the tiles arrive before Jan 4";
    readonly lead: "Scout read this note.";
    readonly text: "The supplier confirmed the tiles ship on Dec 28, so they’ll arrive before Jan 4.";
    readonly source: "From supplier email, yesterday · only a suggestion, nothing changed";
};
/** Sample read-by footer shown in desktop demo mode. */
export declare const DEMO_NOTE_READ_BY = "Read by Scout 2h ago for the studio quotes \u00B7 by Everyday this morning for your brief";
/** Default seed notes used when running in offline preview mode without stored notes. */
export declare function createPreviewDiaryNotes(now?: Date): Note[];
