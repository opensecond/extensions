import type { Note } from "@opensecond/api-types";
import { createMemoryHostStorage, createNoopHostUi, type HostUiBridge } from "@opensecond/client-kernel";
import { describe, expect, it, vi } from "vitest";
import {
  DEMO_NOTES,
  DEMO_NOTE_FOLDERS,
  DEMO_NOTE_META,
  DEMO_NOTE_READ_BY,
  DEMO_NOTE_SUGGESTION,
  DEMO_NOTE_VIEWS,
  DIARY_ASSISTANT_AUTHOR,
  DIARY_LIVE_STORAGE_KEY,
  DIARY_OWNER_AUTHOR,
  DIARY_PREVIEW_STORAGE_KEY,
  MAX_NOTE_LEN,
  boldRuns,
  canSave,
  createDiaryBookStorage,
  createPreviewDiaryNotes,
  dayOf,
  dayTitle,
  days,
  diaryListItemKey,
  editorTitle,
  emptyDiaryBook,
  emptyText,
  flattenDiaryGroups,
  formatDayHeading,
  generateNoteUid,
  getDiaryListItemType,
  hasUnsent,
  isAssistants,
  isOlderDiaryServerError,
  isRightToLeft,
  isUnsent,
  localIsoDayNow,
  markDiaryNoteRefused,
  markDiaryNoteSent,
  mergeBookNotes,
  noteDateLine,
  noteLength,
  noteListWhen,
  noteOf,
  noteTime,
  olderServerText,
  overLimit,
  ownNotesOf,
  readNote,
  refusal,
  refusedMark,
  roomLeft,
  saveDiaryNote,
  saveLabel,
  setDraft,
  setTodo,
  spokenNote,
  takeDiaryNotes,
  toSend,
  tooLong,
} from "./index.js";
import { DiaryPage, QuickNoteModal, QuickNoteView } from "./desktop/index.js";
import { DiaryScreen, QuickNoteScreen, confirmDeleteNote } from "./mobile/index.js";

function makeNote(uid: string, text: string, extra: Partial<Note> = {}): Note {
  return {
    uid,
    who: DIARY_OWNER_AUTHOR,
    day: "2026-12-25",
    at: "2026-12-25T10:15:00.000Z",
    text,
    created: "2026-12-25T10:15:00.000Z",
    updated: "2026-12-25T10:15:00.000Z",
    ...extra,
  };
}

describe("notesModel pure helpers", () => {
  it("parses title, bold body lines, and checklist to-dos and toggles lines accurately", () => {
    const raw = ["# Studio tiles", "Budget is **$1,400**.", "To do", "- [x] Pick color", "- [ ] Confirm order"].join("\n");
    const doc = readNote(raw);
    expect(doc.title).toBe("Studio tiles");
    expect(doc.body).toEqual(["Budget is **$1,400**."]);
    expect(doc.todos).toEqual([
      { text: "Pick color", done: true, line: 3 },
      { text: "Confirm order", done: false, line: 4 },
    ]);
    expect(doc.preview).toBe("Budget is $1,400.");
    expect(boldRuns("Budget is **$1,400**.")).toEqual(["Budget is ", "$1,400", "."]);

    const toggled = setTodo(raw, 4, true);
    expect(readNote(toggled).todos[1]?.done).toBe(true);
    expect(setTodo(raw, 1, true)).toBe(raw);
    expect(setTodo(raw, 99, true)).toBe(raw);
  });

  it("formats list timestamps and full date lines safely", () => {
    const now = new Date(2026, 11, 28, 15, 0);
    const sameDayIso = new Date(2026, 11, 28, 14, 5).toISOString();
    const yesterdayIso = new Date(2026, 11, 27, 9, 0).toISOString();
    const earlierIso = new Date(2026, 11, 12, 10, 40).toISOString();
    const lastYearIso = new Date(2025, 11, 12, 10, 40).toISOString();

    expect(noteListWhen(sameDayIso, now)).toMatch(/2:05/);
    expect(noteListWhen(yesterdayIso, now)).toBe("Yesterday");
    expect(noteListWhen(earlierIso, now)).toBe("Dec 12");
    expect(noteListWhen(lastYearIso, now)).toBe("Dec 12, 2025");
    expect(noteListWhen("not-a-date", now)).toBe("");
    expect(noteDateLine(earlierIso)).toContain("December 12, 2026 at");
    expect(noteDateLine("invalid")).toBe("");
  });
});

describe("words, editor, and RTL helpers", () => {
  it("formats days, times, limits, spoken summaries, and editor labels", () => {
    const now = new Date(2026, 11, 28, 12, 0);
    expect(dayOf(now)).toBe("2026-12-28");
    expect(localIsoDayNow(now)).toBe("2026-12-28");
    expect(dayTitle("2026-12-28", now)).toBe("Today");
    expect(dayTitle("2026-12-27", now)).toBe("Yesterday");
    expect(dayTitle("2026-12-25", now)).toBe("Friday");
    expect(dayTitle("2026-11-18", now)).toBe("Wednesday 18 November");
    expect(dayTitle("2025-03-03", now)).toBe("3 March 2025");
    expect(dayTitle("bad", now)).toBe("bad");
    expect(formatDayHeading("2026-12-28", now)).toBe("Today");
    expect(formatDayHeading("2026-12-27", now)).toBe("Yesterday");

    const sample = makeNote("u1", "Buy milk", { at: new Date(2026, 11, 28, 7, 15).toISOString() });
    expect(noteTime(sample)).toBe("7:15 AM");
    expect(noteTime({ at: "invalid" })).toBe("");
    expect(tooLong(1, MAX_NOTE_LEN)).toBe("Too long to save: take out 1 character (a note holds 20,000 at most).");
    expect(roomLeft(MAX_NOTE_LEN - 10, MAX_NOTE_LEN)).toBe("10 characters left");
    expect(roomLeft(MAX_NOTE_LEN - 2_000, MAX_NOTE_LEN)).toBeNull();
    expect(refusedMark("too long")).toBe("Not saved: too long. Change it to try again.");
    expect(olderServerText).toContain("OpenSecond's server");
    expect(emptyText("Scout")).toContain("Scout reads them");
    expect(spokenNote(sample, true, "offline")).toContain("not sent yet");

    expect(canSave("   ", false)).toBe(false);
    expect(canSave("   ", true)).toBe(true);
    expect(saveLabel("   ", true)).toBe("Delete");
    expect(saveLabel("hello", true)).toBe("Save");
    expect(editorTitle(null, now)).toBe("Quick note");
    expect(editorTitle("2026-12-27", now)).toBe("Yesterday");

    expect(isRightToLeft("12 مرحبا")).toBe(true);
    expect(isRightToLeft("Hello مرحبا")).toBe(false);
    expect(isRightToLeft("12345")).toBe(false);
  });
});

describe("DiaryBook offline outbox reducer and HostStorage persistence", () => {
  it("tracks drafts, saves, sends, refusals, merges, day grouping, and list flattening", () => {
    const now = new Date(2026, 11, 25, 9, 0);
    const drafted = setDraft(emptyDiaryBook, "WIP");
    expect(drafted?.draft).toBe("WIP");
    expect(setDraft(drafted!, "WIP")).toBeNull();

    const savedBook = saveDiaryNote(emptyDiaryBook, "  First note  ", null, { uid: "note-0001", now });
    expect(savedBook).not.toBeNull();
    expect(isUnsent(savedBook!, "note-0001")).toBe(true);
    expect(hasUnsent(savedBook!)).toBe(true);
    expect(noteLength("  First note  ")).toBe(10);
    expect(overLimit("ok")).toBeNull();
    expect(overLimit("x".repeat(MAX_NOTE_LEN + 2))).toBe(2);
    expect(saveDiaryNote(emptyDiaryBook, "x".repeat(MAX_NOTE_LEN + 1), null, { uid: "note-0002", now })).toBeNull();

    const payload = toSend(savedBook!);
    expect(payload).toEqual([{ uid: "note-0001", text: "First note", at: now.toISOString() }]);

    const serverCopy = makeNote("note-0001", "First note", { at: now.toISOString(), day: "2026-12-25" });
    const afterSent = markDiaryNoteSent(savedBook!, payload[0]!, serverCopy);
    expect(afterSent).not.toBeNull();
    expect(hasUnsent(afterSent!)).toBe(false);
    expect(noteOf(afterSent!, "note-0001")?.text).toBe("First note");

    const assistantNote = makeNote("entry-01", "Calm day", {
      who: DIARY_ASSISTANT_AUTHOR,
      at: new Date(2026, 11, 25, 8, 0).toISOString(),
    });
    expect(isAssistants(assistantNote)).toBe(true);
    const withEntry = takeDiaryNotes(afterSent!, [serverCopy, assistantNote]);
    expect(withEntry).not.toBeNull();
    expect(takeDiaryNotes(withEntry!, [serverCopy, assistantNote])).toBeNull();
    expect(ownNotesOf(withEntry!, "2026-12-25").map((n) => n.uid)).toEqual(["note-0001"]);

    const groupedDays = days(withEntry!);
    expect(groupedDays).toHaveLength(1);
    expect(groupedDays[0]?.notes.map((n) => n.uid)).toEqual(["note-0001", "entry-01"]);

    const flat = flattenDiaryGroups([{ key: "2026-12-25", title: "Today", data: groupedDays[0]!.notes }]);
    expect(flat.map((item) => diaryListItemKey(item))).toEqual(["header:2026-12-25", "note-0001", "entry-01"]);
    expect(flat.map((item) => getDiaryListItemType(item))).toEqual(["header", "note", "entry"]);
    expect(flat[1]).toMatchObject({ kind: "note", first: true, last: true });
    expect(flat[2]).toMatchObject({ kind: "entry", first: false });

    const editForRefusal = saveDiaryNote(withEntry!, "Bad note", null, { uid: "note-bad", now })!;
    const refusedBook = markDiaryNoteRefused(editForRefusal, toSend(editForRefusal)[0]!, "Too long")!;
    expect(refusal(refusedBook, "note-bad")).toBe("Too long");
    expect(mergeBookNotes(refusedBook).some((n) => n.uid === "note-bad")).toBe(true);

    const fixedBook = saveDiaryNote(refusedBook, "Fixed note", "note-bad", { uid: "ignored", now })!;
    expect(refusal(fixedBook, "note-bad")).toBeNull();
    expect(isUnsent(fixedBook, "note-bad")).toBe(true);
  });

  it("persists live and preview books via injected HostStorage and recovers from corrupt payloads", () => {
    const storage = createMemoryHostStorage();
    const bookStorage = createDiaryBookStorage(storage);

    const previewInitial = bookStorage.load(true);
    expect(previewInitial.notes).toHaveLength(createPreviewDiaryNotes().length);
    expect(bookStorage.load(false).notes).toEqual([]);

    const saved = { ...previewInitial, draft: "remember milk" };
    bookStorage.save(saved, true);
    expect(bookStorage.load(true).draft).toBe("remember milk");
    expect(storage.keys()).toEqual([DIARY_PREVIEW_STORAGE_KEY]);

    storage.set(DIARY_LIVE_STORAGE_KEY, "{not valid json");
    expect(bookStorage.load(false)).toEqual({ notes: [], outbox: {}, refused: {}, draft: "" });

    bookStorage.clear(true);
    expect(storage.get(DIARY_PREVIEW_STORAGE_KEY)).toBeUndefined();
    expect(generateNoteUid(() => "custom-uid-1234")).toBe("custom-uid-1234");
    expect(generateNoteUid().length).toBeGreaterThanOrEqual(8);
    expect(isOlderDiaryServerError({ status: 404 })).toBe(true);
    expect(isOlderDiaryServerError({ status: 500 })).toBe(false);
  });

  it("exposes demo fixtures and confirms deletion through HostUiBridge", async () => {
    expect(DEMO_NOTES.length).toBeGreaterThanOrEqual(6);
    expect(DEMO_NOTE_VIEWS.length).toBe(3);
    expect(DEMO_NOTE_FOLDERS.length).toBe(5);
    expect(DEMO_NOTE_META["demo-studio"]?.folder).toBe("Toronto studio");
    expect(DEMO_NOTE_SUGGESTION.uid).toBe("demo-studio");
    expect(DEMO_NOTE_READ_BY).toContain("Scout");

    const onRemove = vi.fn();
    const confirm = vi.fn<HostUiBridge["confirm"]>().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const ui: HostUiBridge = { ...createNoopHostUi(), confirm };

    await expect(confirmDeleteNote("n1", ui, onRemove)).resolves.toBe(false);
    expect(onRemove).not.toHaveBeenCalled();

    await expect(confirmDeleteNote("n1", ui, onRemove)).resolves.toBe(true);
    expect(onRemove).toHaveBeenCalledWith("n1");

    expect(typeof DiaryPage).toBe("function");
    expect(typeof QuickNoteModal).toBe("function");
    expect(typeof QuickNoteView).toBe("function");
    expect(typeof DiaryScreen).toBe("function");
    expect(typeof QuickNoteScreen).toBe("function");
  });
});
