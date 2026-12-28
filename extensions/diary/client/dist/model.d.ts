import type { Note, NoteAuthor } from "@opensecond/api-types";
/** Maximum length accepted by the server for a trimmed Diary note in UTF-16 code units. */
export declare const DIARY_MAX_NOTE_LENGTH = 20000;
/** Author value for notes written by the workspace owner. */
export declare const DIARY_OWNER_AUTHOR: NoteAuthor;
/** Author value for daily diary entries written by the assistant. */
export declare const DIARY_ASSISTANT_AUTHOR: NoteAuthor;
/** Trims Unicode whitespace from the edges of a note, matching server-side Rust `str::trim`. */
export declare function trimDiaryNoteText(text: string): string;
/** Returns `true` when `text` contains non-whitespace content after trimming. */
export declare function isNonEmptyDiaryNote(text: string): boolean;
/** Returns how many UTF-16 units exceed `maxLength` after trimming, or `null` when within limit. */
export declare function diaryNoteOverLimit(text: string, maxLength?: number): number | null;
/** Returns `true` when the note was authored by the assistant. */
export declare function isAssistantDiaryNote(note: Pick<Note, "who">): boolean;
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
