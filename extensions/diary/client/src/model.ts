import type { Day, Instant, Note, NoteAuthor, NoteSave } from "@opensecond/api-types";

/** Maximum length accepted by the server for a trimmed Diary note in UTF-16 code units. */
export const DIARY_MAX_NOTE_LENGTH = 20_000;

/** Alias matching client diary modules. */
export const MAX_NOTE_LEN = DIARY_MAX_NOTE_LENGTH;

/** Author value for notes written by the workspace owner. */
export const DIARY_OWNER_AUTHOR: NoteAuthor = "owner";

/** Author value for daily diary entries written by the assistant. */
export const DIARY_ASSISTANT_AUTHOR: NoteAuthor = "assistant";

/** How close to the limit a note may come before the editor reports remaining capacity. */
export const NEAR_LIMIT = 1_000;

const DAY_MS = 86_400_000;

// Unicode White_Space matching Rust's str::trim (excludes BOM, unlike String.prototype.trim).
const UNICODE_SPACE = "\\t\\n\\v\\f\\r \\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000";
const TRIM_EDGES_RE = new RegExp(`^[${UNICODE_SPACE}]+|[${UNICODE_SPACE}]+$`, "gu");
const TODO_LINE = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/;
const TODO_HEADING = /^\s*(#+\s*)?to ?do:?\s*$/i;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const two = (n: number): string => String(n).padStart(2, "0");

function clipScalars(text: string, maxLength: number): string {
  if (maxLength <= 0) return "";
  const scalars = Array.from(text);
  if (scalars.length <= maxLength) return text;
  if (maxLength === 1) return "…";
  return `${scalars
    .slice(0, maxLength - 1)
    .join("")
    .trimEnd()}…`;
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function midnight(at: Date): Date {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate());
}

/** Trims Unicode whitespace from the edges of a note, matching server-side Rust `str::trim`. */
export function trimDiaryNoteText(text: string): string {
  return text.replace(TRIM_EDGES_RE, "");
}

/** Trims Unicode whitespace from the edges of a note, matching server-side Rust `str::trim`. */
export function trimNote(text: string): string {
  return trimDiaryNoteText(text);
}

/** Counts UTF-16 code units after trimming, matching what the server counts. */
export function noteLength(text: string): number {
  return trimDiaryNoteText(text).length;
}

/** Returns `true` when `text` contains non-whitespace content after trimming. */
export function isNonEmptyDiaryNote(text: string): boolean {
  return trimDiaryNoteText(text).length > 0;
}

/** Returns how many UTF-16 units exceed `maxLength` after trimming, or `null` when within limit. */
export function diaryNoteOverLimit(text: string, maxLength = DIARY_MAX_NOTE_LENGTH): number | null {
  const over = trimDiaryNoteText(text).length - maxLength;
  return over > 0 ? over : null;
}

/** Returns how many UTF-16 units exceed `MAX_NOTE_LEN` after trimming, or `null` when within limit. */
export function overLimit(text: string): number | null {
  return diaryNoteOverLimit(text, MAX_NOTE_LEN);
}

/** Returns `true` when the note was authored by the assistant. */
export function isAssistantDiaryNote(note: Pick<Note, "who">): boolean {
  return note.who === DIARY_ASSISTANT_AUTHOR;
}

/** Alias matching client diary modules. */
export const isAssistants = (note: Pick<Note, "who">): boolean => isAssistantDiaryNote(note);

/** Returns `true` when the first strong directional letter in `text` belongs to an RTL script. */
export function isRightToLeft(text: string): boolean {
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    if ((code >= 0x0590 && code <= 0x08ff) || (code >= 0xfb1d && code <= 0xfdff) || (code >= 0xfe70 && code <= 0xfeff)) {
      return true;
    }
    if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || (code >= 0xc0 && code <= 0x24f)) {
      return false;
    }
  }
  return false;
}

/** Extracts the first non-empty trimmed line from a note as a concise title. */
export function extractDiaryNoteTitle(note: Pick<Note, "text">, maxLength = 80): string {
  for (const line of note.text.split(/\r?\n/)) {
    const trimmed = trimDiaryNoteText(line);
    if (trimmed.length > 0) {
      return clipScalars(trimmed, maxLength);
    }
  }
  return "";
}

/** Extracts a single-line preview snippet by collapsing whitespace runs and clipping to `maxLength`. */
export function extractDiaryNotePreview(note: Pick<Note, "text">, maxLength = 140): string {
  const normalized = trimDiaryNoteText(note.text).replace(/\s+/g, " ");
  return clipScalars(normalized, maxLength);
}

/** Returns a non-mutating copy of `notes` sorted newest first by `at`, tie-breaking ascending by `uid`. */
export function sortDiaryNotesNewestFirst<T extends Pick<Note, "at" | "uid">>(notes: readonly T[]): T[] {
  return [...notes].sort((a, b) => {
    if (a.at < b.at) return 1;
    if (a.at > b.at) return -1;
    if (a.uid < b.uid) return -1;
    if (a.uid > b.uid) return 1;
    return 0;
  });
}

/** Counts total, owner, and assistant notes in a Diary note list. */
export function countDiaryNotesByAuthor(notes: readonly Pick<Note, "who">[]): {
  readonly total: number;
  readonly owner: number;
  readonly assistant: number;
} {
  let owner = 0;
  let assistant = 0;
  for (const note of notes) {
    if (isAssistantDiaryNote(note)) {
      assistant += 1;
    } else if (note.who === DIARY_OWNER_AUTHOR) {
      owner += 1;
    }
  }
  return { total: notes.length, owner, assistant };
}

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
export function readNote(text: string): NoteDoc {
  const lines = text.split("\n");
  let title = "";
  const body: string[] = [];
  const todos: NoteTodo[] = [];
  lines.forEach((raw, line) => {
    const todo = TODO_LINE.exec(raw);
    if (todo) {
      todos.push({ text: (todo[2] ?? "").trim(), done: todo[1] !== " ", line });
      return;
    }
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (!title) {
      title = trimmed.replace(/^#+\s*/, "");
      return;
    }
    if (TODO_HEADING.test(trimmed)) return;
    body.push(trimmed);
  });
  const preview = (body[0] ?? todos[0]?.text ?? "").replace(/\*\*/g, "");
  return { title: title || todos[0]?.text || "Untitled note", body, todos, preview };
}

/** Rewrites the checkbox state on a single checklist line inside `text`. */
export function setTodo(text: string, line: number, done: boolean): string {
  const lines = text.split("\n");
  const raw = lines[line];
  if (raw === undefined || !TODO_LINE.test(raw)) return text;
  lines[line] = raw.replace(/\[( |x|X)\]/, done ? "[x]" : "[ ]");
  return lines.join("\n");
}

/** Splits `**bold**` spans out of a line; odd indices are bold segments. */
export function boldRuns(line: string): string[] {
  return line.split(/\*\*(.+?)\*\*/);
}

/** Formats a timestamp for list rows: "2:05 PM" today, "Yesterday", "Dec 12", or "Dec 12, 2025". */
export function noteListWhen(at: string, now: Date = new Date()): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  if (sameDay(d, now)) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(d, yesterday)) return "Yesterday";
  const opts: Intl.DateTimeFormatOptions =
    d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" };
  return d.toLocaleDateString("en-US", opts);
}

/** Formats a full note timestamp line such as "December 20, 2026 at 10:40 AM". */
export function noteDateLine(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${day} at ${time}`;
}

/** Parses a `YYYY-MM-DD` day (or the prefix of an ISO instant) as local midnight. */
export function parseDay(day: Day | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  return new Date(year, month - 1, date);
}

/** Calendar days from today to `day`'s date (0 today, -1 yesterday, 1 tomorrow). */
export function daysFromToday(day: Date, now: Date = new Date()): number {
  return Math.round((midnight(day).getTime() - midnight(now).getTime()) / DAY_MS);
}

/** Parses an ISO timestamp string into a `Date`, or returns `null` if invalid. */
export function parseInstant(at: Instant | null | undefined): Date | null {
  if (!at) return null;
  const time = Date.parse(at);
  return Number.isNaN(time) ? null : new Date(time);
}

/** Returns `at`'s local calendar day formatted as `YYYY-MM-DD`. */
export function dayOf(at: Date): Day {
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** Returns the current local calendar day formatted as `YYYY-MM-DD`. */
export function localIsoDayNow(now: Date = new Date()): Day {
  return dayOf(now);
}

/** Generates a unique client-side note UID between 8 and 64 safe characters. */
export function generateNoteUid(randomUuid?: () => string): string {
  if (randomUuid) return randomUuid();
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoApi?.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  return `n-${Date.now().toString(16)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Formats a day section heading (`Today`, `Yesterday`, weekday, or calendar date). */
export function dayTitle(day: Day, now: Date = new Date()): string {
  const date = parseDay(day);
  if (date === null || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const back = -daysFromToday(date, now);
  if (back === 0) return "Today";
  if (back === 1) return "Yesterday";
  const weekday = WEEKDAYS[date.getDay()] ?? "";
  if (back > 1 && back < 6) return weekday;
  const month = MONTHS[date.getMonth()] ?? "";
  if (date.getFullYear() === now.getFullYear()) return `${weekday} ${date.getDate()} ${month}`;
  return `${date.getDate()} ${month} ${date.getFullYear()}`;
}

/** Formats a desktop editor day heading (e.g., "Today", "Yesterday", "Wednesday", or localized date). */
export function formatDayHeading(dayIso: string, now: Date = new Date()): string {
  const today = localIsoDayNow(now);
  if (dayIso === today) return "Today";
  const date = parseDay(dayIso);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(dayIso)) return dayIso;
  const diffDays = -daysFromToday(date, now);
  if (diffDays === 1) return "Yesterday";
  if (diffDays > 1 && diffDays < 6) return date.toLocaleDateString(undefined, { weekday: "long" });
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  }
  return date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/** Formats a note's local clock time such as `7:15 AM`, or empty string when invalid. */
export function noteTime(note: Pick<Note, "at">): string {
  const at = parseInstant(note.at);
  if (at === null) return "";
  const hours = at.getHours();
  return `${hours % 12 === 0 ? 12 : hours % 12}:${two(at.getMinutes())} ${hours < 12 ? "AM" : "PM"}`;
}

/** Formats an integer count with thousands separators. */
export function formatCount(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Editor message when a note exceeds `most` UTF-16 units by `over`. */
export function tooLong(over: number, most = MAX_NOTE_LEN): string {
  const words = over === 1 ? "1 character" : `${formatCount(over)} characters`;
  return `Too long to save: take out ${words} (a note holds ${formatCount(most)} at most).`;
}

/** Editor hint when remaining note capacity is at or below `NEAR_LIMIT`, otherwise `null`. */
export function roomLeft(length: number, most = MAX_NOTE_LEN): string | null {
  const left = most - length;
  if (left < 0 || left > NEAR_LIMIT) return null;
  return left === 1 ? "1 character left" : `${formatCount(left)} characters left`;
}

/** Problem banner text shown when the server refuses a note. */
export const notSaved = (why: string): string => `A note wasn't saved: ${why}`;

/** Inline notice shown next to a refused note. */
export const refusedMark = (why: string): string => `Not saved: ${why}. Change it to try again.`;

/** Notice shown when the connected server predates the Diary API. */
export const olderServerText = "OpenSecond's server is on older code: the diary comes with its next update. Your notes wait on this phone.";

/** Empty-state description for the Diary view. */
export const emptyText = (assistantName: string): string =>
  `Write a quick note any time: a thought, what happened, an idea, a to-do. ${assistantName} reads them and adds a few lines each evening.`;

/** Screen-reader summary for a Diary row. */
export function spokenNote(note: Pick<Note, "at" | "text">, unsent: boolean, refusedReason: string | null): string {
  return [noteTime(note), note.text, unsent ? "not sent yet" : "", refusedReason ? refusedMark(refusedReason) : ""]
    .filter((part) => part !== "")
    .join(", ");
}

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
export const emptyDiaryBook: DiaryBook = { notes: [], outbox: {}, draft: "", refused: {} };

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

const byNewest = (a: Note, b: Note): number => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
const byUid = (a: Note, b: Note): number => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0);

/** Merges server notes with refused notes and pending outbox overrides without sorting. */
export function mergeBookNotes(book: DiaryBook): Note[] {
  const map = new Map<string, Note>();
  for (const n of book.notes) map.set(n.uid, n);
  for (const [uid, entry] of Object.entries(book.refused)) {
    map.set(uid, entry.note);
  }
  for (const [uid, n] of Object.entries(book.outbox)) {
    if (!n.text.trim()) map.delete(uid);
    else map.set(uid, n);
  }
  return [...map.values()];
}

/** Notes visible in the Diary, newest first (pending deletions excluded). */
export function shownDiaryNotes(book: DiaryBook): Note[] {
  return mergeBookNotes(book).sort(byUid).sort(byNewest);
}

/** Groups notes by day, newest day first; within each day owner notes appear chronologically with assistant entry last. */
export function days(book: DiaryBook): DiaryDay[] {
  const byDay = new Map<Day, Note[]>();
  for (const note of shownDiaryNotes(book)) {
    const existing = byDay.get(note.day);
    if (existing) existing.push(note);
    else byDay.set(note.day, [note]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, notes]) => ({
      day,
      notes: notes.sort((a, b) => Number(isAssistants(a)) - Number(isAssistants(b)) || (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)),
    }));
}

/** Owner notes for `day`, newest first. */
export function ownNotesOf(book: DiaryBook, day: Day): Note[] {
  return shownDiaryNotes(book).filter((note) => note.day === day && !isAssistants(note));
}

/** Looks up a visible note in `book` by UID. */
export function noteOf(book: DiaryBook, uid: string): Note | undefined {
  return shownDiaryNotes(book).find((note) => note.uid === uid);
}

/** Returns `true` when `uid` has pending unsent changes in the outbox. */
export const isUnsent = (book: DiaryBook, uid: string): boolean => uid in book.outbox;

/** Returns `true` when any note waits in the outbox. */
export const hasUnsent = (book: DiaryBook): boolean => Object.keys(book.outbox).length > 0;

/** Returns the refusal reason for `uid` as currently displayed, or `null`. */
export function refusal(book: DiaryBook, uid: string): string | null {
  if (uid in book.outbox) return null;
  return book.refused[uid]?.why ?? null;
}

/** Updates the quick-note draft, returning `null` when unchanged. */
export function setDraft(book: DiaryBook, draft: string): DiaryBook | null {
  return book.draft === draft ? null : { ...book, draft };
}

/** Purely records a new or edited note into the outbox; returns `null` when invalid or unchanged. */
export function saveDiaryNote(book: DiaryBook, text: string, editing: string | null, fresh: NewDiaryNote): DiaryBook | null {
  if (overLimit(text) !== null) return null;
  const words = trimNote(text);
  let note: Note;
  if (editing !== null) {
    const known = noteOf(book, editing);
    if (!known || known.text === words || isAssistants(known)) return null;
    note = { ...known, text: words };
  } else {
    if (words === "") return null;
    const at = fresh.now.toISOString();
    note = { uid: fresh.uid, who: DIARY_OWNER_AUTHOR, day: dayOf(fresh.now), at, text: words, created: at, updated: at };
  }
  const restRefused: Record<string, DiaryRefused> = {};
  for (const [key, value] of Object.entries(book.refused)) {
    if (key !== note.uid) restRefused[key] = value;
  }
  return { ...book, refused: restRefused, outbox: { ...book.outbox, [note.uid]: note } };
}

/** Outbox payloads sorted oldest first for sequential replay. */
export function toSend(book: DiaryBook): NoteSave[] {
  return Object.values(book.outbox)
    .sort(byUid)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .map((note) => ({ uid: note.uid, text: note.text, at: note.at }));
}

function leaveOutbox(book: DiaryBook, sentNote: NoteSave): { book: DiaryBook; note: Note } | null {
  const note = book.outbox[sentNote.uid];
  if (!note || note.text !== sentNote.text) return null;
  const restOutbox: Record<string, Note> = {};
  for (const [key, value] of Object.entries(book.outbox)) {
    if (key !== sentNote.uid) restOutbox[key] = value;
  }
  return { book: { ...book, outbox: restOutbox }, note };
}

/** Applies a confirmed server save or deletion to `book`, returning `null` if superseded locally. */
export function markDiaryNoteSent(book: DiaryBook, sentNote: NoteSave, kept: Note | null): DiaryBook | null {
  const left = leaveOutbox(book, sentNote);
  if (!left) return null;
  const note = kept && kept.uid === left.note.uid ? kept : left.note;
  const idx = left.book.notes.findIndex((known) => known.uid === note.uid);
  let notes = left.book.notes;
  if (idx >= 0) {
    notes = note.text === "" ? notes.filter((_, i) => i !== idx) : notes.map((known, i) => (i === idx ? note : known));
  } else if (note.text !== "") {
    notes = [note, ...notes];
  }
  return { ...left.book, notes };
}

/** Moves a permanently refused outbox entry into `refused` so text is preserved. */
export function markDiaryNoteRefused(book: DiaryBook, sentNote: NoteSave, why: string): DiaryBook | null {
  const left = leaveOutbox(book, sentNote);
  if (!left) return null;
  if (left.note.text === "") return left.book;
  return { ...left.book, refused: { ...left.book.refused, [left.note.uid]: { note: left.note, why } } };
}

/** Replaces the server snapshot inside `book`, returning `null` when unchanged. */
export function takeDiaryNotes(book: DiaryBook, notes: Note[]): DiaryBook | null {
  return JSON.stringify(book.notes) === JSON.stringify(notes) ? null : { ...book, notes };
}

/** Sectioned group rendered by virtualized mobile Diary lists. */
export interface DiaryGroup {
  readonly key: string;
  readonly title: string;
  readonly data: Note[];
}

/** Flattened item shape for virtualized mobile Diary lists. */
export type DiaryListItem =
  | { readonly kind: "header"; readonly dayKey: string; readonly title: string }
  | { readonly kind: "entry"; readonly note: Note; readonly first: boolean }
  | { readonly kind: "note"; readonly note: Note; readonly first: boolean; readonly last: boolean };

/** Flattens day sections into virtualized list items while preserving rounded-group boundary flags. */
export function flattenDiaryGroups(groups: readonly DiaryGroup[]): DiaryListItem[] {
  if (groups.length === 0) return [];
  const items: DiaryListItem[] = [];
  for (const group of groups) {
    items.push({ kind: "header", dayKey: group.key, title: group.title });
    const ownCount = group.data.filter((n) => !isAssistants(n)).length;
    group.data.forEach((note, index) => {
      if (isAssistants(note)) {
        items.push({ kind: "entry", note, first: index === 0 });
      } else {
        items.push({ kind: "note", note, first: index === 0, last: index === ownCount - 1 });
      }
    });
  }
  return items;
}

/** Stable key extractor for [`DiaryListItem`] rows. */
export const diaryListItemKey = (item: DiaryListItem): string => (item.kind === "header" ? `header:${item.dayKey}` : item.note.uid);

/** Recycling item type selector for [`DiaryListItem`] rows. */
export const getDiaryListItemType = (item: DiaryListItem): DiaryListItem["kind"] => item.kind;

/** Whether the note editor Save action is enabled. */
export function canSave(text: string, editing: boolean): boolean {
  return overLimit(text) === null && (editing || trimNote(text) !== "");
}

/** Label for the note editor primary action (`Delete` when editing an emptied note). */
export function saveLabel(text: string, editing: boolean): "Save" | "Delete" {
  return editing && trimNote(text) === "" ? "Delete" : "Save";
}

/** Heading for the note editor (`Quick note` for new notes, formatted day for edits). */
export function editorTitle(day: Day | null, now: Date = new Date()): string {
  return day === null ? "Quick note" : dayTitle(day, now);
}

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

const demoAt = (day: number, h: number, m: number): string => new Date(2026, 11, day, h, m).toISOString();
const demoNote = (uid: string, day: number, h: number, m: number, text: string): Note => ({
  uid,
  who: DIARY_OWNER_AUTHOR,
  day: `2026-12-${two(day)}`,
  at: demoAt(day, h, m),
  text,
  created: demoAt(day, h, m),
  updated: demoAt(day, h, m),
});

/** Static sample notes rendered in desktop demo mode (`?demo=1`). */
export const DEMO_NOTES: readonly Note[] = [
  demoNote(
    "demo-studio",
    20,
    10,
    40,
    [
      "Toronto studio: tiles and dates",
      "Tiles: matte white, 6×6 in, about 95 sq ft. Order needs confirmation by Friday so the crew can start on Jan 4. Budget for tile is **$1,400**.",
      "To do",
      "- [x] Pick the tile color",
      "- [ ] Confirm the order with the supplier",
      "- [ ] Ask if the tiles arrive before Jan 4",
      "- [ ] Book a dumpster for the old cabinets",
    ].join("\n"),
  ),
  demoNote(
    "demo-half",
    20,
    7,
    30,
    "Seattle half: training plan\nLong run Sundays, 6 → 11 miles by race week. Tempo on Wednesdays, easy otherwise.",
  ),
  demoNote("demo-launch", 21, 14, 5, "Launch email\nShould come from me, not the product team. Short, one link, no feature list."),
  demoNote("demo-groceries", 21, 9, 12, "Groceries\nOat milk, eggs, pizza dough for Friday"),
  demoNote("demo-q4", 12, 16, 20, "Q4 numbers to check\nChurn by plan, not overall. Ask for the November export."),
  demoNote("demo-quotes", 9, 19, 45, "Overheard notes\n“Clouds are just sky that’s tired.”"),
];

/** Sidebar and list metadata for [`DEMO_NOTES`]. */
export const DEMO_NOTE_META: Readonly<Record<string, DemoNoteMeta>> = {
  "demo-studio": {
    group: "Pinned",
    when: "10:40 AM",
    preview: "Tiles: matte white, 6×6 in. Order needs confirmation",
    folder: "Toronto studio",
  },
  "demo-half": { group: "Pinned", when: "Yesterday", preview: "Long run Sundays, 6 → 11 miles…", folder: "Home" },
  "demo-launch": { group: "Today", when: "2:05 PM", preview: "Should come from me, not the product…", folder: "Northstar" },
  "demo-groceries": { group: "Today", when: "9:12 AM", folder: "Home" },
  "demo-q4": { group: "Earlier", when: "Dec 12", preview: "Churn by plan, not overall. Ask for…", folder: "Northstar" },
  "demo-quotes": { group: "Earlier", when: "Dec 9", folder: "Home" },
};

/** Built-in smart views displayed in desktop demo mode. */
export const DEMO_NOTE_VIEWS: readonly DemoFolder[] = [
  { id: "all", label: "All notes", count: 48, icon: "file-text" },
  { id: "pinned", label: "Pinned", count: 3, icon: "pin" },
  { id: "saved", label: "Saved from chats", count: 4, icon: "message" },
];

/** Sample folders displayed in desktop demo mode. */
export const DEMO_NOTE_FOLDERS: readonly DemoFolder[] = [
  { id: "home", label: "Home", count: 12, icon: "folder" },
  { id: "northstar", label: "Northstar", count: 18, icon: "folder" },
  { id: "studio", label: "Toronto studio", count: 7, icon: "folder" },
  { id: "recipes", label: "Recipes", count: 5, icon: "folder" },
  { id: "private", label: "Private", count: 6, icon: "lock", detail: "Your teammates can’t read this folder" },
];

/** Sample proactive suggestion attached to the pinned studio note in demo mode. */
export const DEMO_NOTE_SUGGESTION = {
  uid: "demo-studio",
  todo: "Ask if the tiles arrive before Jan 4",
  lead: "Scout read this note.",
  text: "The supplier confirmed the tiles ship on Dec 28, so they’ll arrive before Jan 4.",
  source: "From supplier email, yesterday · only a suggestion, nothing changed",
} as const;

/** Sample read-by footer shown in desktop demo mode. */
export const DEMO_NOTE_READ_BY = "Read by Scout 2h ago for the studio quotes · by Everyday this morning for your brief";

/** Default seed notes used when running in offline preview mode without stored notes. */
export function createPreviewDiaryNotes(now: Date = new Date()): Note[] {
  const day = dayOf(now);
  const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 45).toISOString();
  const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0).toISOString();
  return [
    {
      uid: "note-today-1",
      who: DIARY_OWNER_AUTHOR,
      day,
      at: morning,
      text: "Keep preview notes self-contained inside the extension.",
      created: morning,
      updated: morning,
    },
    {
      uid: "assistant-today",
      who: DIARY_ASSISTANT_AUTHOR,
      day,
      at: noon,
      text: "Closed 4 steps across Desktop Shell and Design System.",
      created: noon,
      updated: noon,
    },
  ];
}
