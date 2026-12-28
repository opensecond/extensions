import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Note, NoteSaved, NotesPage } from "@opensecond/api-types";
import {
  createMemoryHostStorage,
  createNoopHostUi,
  type HostHttpClient,
  type HostStorage,
  type HostUiBridge,
} from "@opensecond/client-kernel";
import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import {
  DEMO_NOTES,
  DEMO_NOTE_FOLDERS,
  DEMO_NOTE_META,
  DEMO_NOTE_READ_BY,
  DEMO_NOTE_SUGGESTION,
  DEMO_NOTE_VIEWS,
  DIARY_ASSISTANT_AUTHOR,
  DIARY_OWNER_AUTHOR,
  MAX_NOTE_LEN,
  boldRuns,
  formatDayHeading,
  generateNoteUid,
  isRightToLeft,
  localIsoDayNow,
  mergeBookNotes,
  noteDateLine,
  noteListWhen,
  readNote,
  setTodo,
  type DemoFolder,
  type DiaryBook,
} from "../model.js";
import { createDiaryBookStorage } from "../store.js";

/** Props accepted by the colocated desktop [`DiaryPage`] view. */
export interface DiaryPageProps {
  readonly http?: HostHttpClient;
  readonly storage?: HostStorage;
  readonly ui?: HostUiBridge;
  readonly preview?: boolean;
  readonly demo?: boolean;
  readonly assistantName?: string;
  readonly onAskAboutNote?: (prompt: string, title: string, note: Note) => void;
  readonly onDemoModeChange?: (active: boolean) => void;
  readonly onNotesChanged?: (notes: readonly Note[]) => void;
  readonly syncIntervalMs?: number;
}

type NotesView = "all" | "assistant" | (string & {});

interface ListGroup {
  readonly label: string;
  readonly notes: Note[];
}

const C = {
  bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
  bgSecondary: `var(--eh-bg-secondary, ${LIGHT_COLORS.bgSecondary})`,
  surface: `var(--eh-surface, ${LIGHT_COLORS.surfaceL1})`,
  cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL2})`,
  raised: `var(--eh-surface-raised, ${LIGHT_COLORS.surfaceL3})`,
  selected: `var(--eh-selected-bg, ${LIGHT_COLORS.selectedBg})`,
  borderLight: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
  border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
  borderHeavy: `var(--eh-border-heavy, ${LIGHT_COLORS.borderHeavy})`,
  text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
  textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
  textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
  cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
  ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
  sun: `var(--eh-sun, ${LIGHT_COLORS.sun})`,
  sunSoft: `var(--eh-sun-soft, ${LIGHT_COLORS.sunSoft})`,
  sunInk: `var(--eh-sun-ink, ${LIGHT_COLORS.sunInk})`,
  success: `var(--eh-success, ${LIGHT_COLORS.statusSuccess})`,
  warningBg: `var(--eh-warning-soft, ${LIGHT_COLORS.statusWarningBg})`,
  warningText: `var(--eh-warning-text, ${LIGHT_COLORS.statusWarningText})`,
  danger: `var(--eh-danger, ${LIGHT_COLORS.statusError})`,
  dangerSoft: `var(--eh-danger-soft, ${LIGHT_COLORS.statusErrorBg})`,
  dangerText: `var(--eh-danger-text, ${LIGHT_COLORS.statusErrorText})`,
  scrim: `var(--eh-scrim, ${LIGHT_COLORS.bgScrim})`,
} as const;

const TRANSITION = `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.standard}`;

const S = {
  page: {
    display: "flex",
    flexDirection: "row",
    flex: "1 1 0%",
    minHeight: 0,
    width: "100%",
    height: "100%",
    backgroundColor: C.bg,
    color: C.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: `${TYPOGRAPHY.body.lineHeight}px`,
  } satisfies CSSProperties,
  folders: {
    width: 252,
    flexShrink: 0,
    borderRight: `1px solid ${C.borderLight}`,
    padding: `${SPACING.lg}px 10px`,
    display: "flex",
    flexDirection: "column",
    gap: SPACING.xxs,
    overflowY: "auto",
    backgroundColor: C.bgSecondary,
  } satisfies CSSProperties,
  folderBtn: (on: boolean, tall: boolean): CSSProperties => ({
    display: "flex",
    alignItems: tall ? "flex-start" : "center",
    gap: 10,
    minHeight: 34,
    padding: tall ? "4px 10px" : "0 10px",
    borderRadius: RADII.md,
    border: "none",
    backgroundColor: on ? C.surface : "transparent",
    boxShadow: on ? `0 0 0 1px ${C.borderLight}` : "none",
    color: C.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    fontWeight: on ? 600 : 400,
    textAlign: "left",
    width: "100%",
    cursor: "pointer",
    transition: `background-color ${TRANSITION}`,
  }),
  sectionLabel: {
    fontSize: TYPOGRAPHY.micro.fontSize,
    lineHeight: `${TYPOGRAPHY.micro.lineHeight}px`,
    fontWeight: 600,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: C.textFaint,
  } satisfies CSSProperties,
  listPane: {
    width: 332,
    flexShrink: 0,
    borderRight: `1px solid ${C.borderLight}`,
    padding: `14px 10px`,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    backgroundColor: C.bg,
  } satisfies CSSProperties,
  inputShell: {
    display: "flex",
    alignItems: "center",
    gap: SPACING.sm,
    height: 38,
    padding: `0 ${SPACING.md}px`,
    borderRadius: RADII.lg,
    border: `1px solid ${C.border}`,
    backgroundColor: C.raised,
    color: C.textMuted,
    flex: "1 1 0%",
    minWidth: 0,
  } satisfies CSSProperties,
  bareInput: {
    border: "none",
    outline: "none",
    backgroundColor: "transparent",
    color: C.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    width: "100%",
    minWidth: 0,
  } satisfies CSSProperties,
  newBtn: {
    width: 38,
    height: 38,
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    borderRadius: 12,
    border: `1px solid ${C.border}`,
    backgroundColor: C.surface,
    color: C.textMuted,
    cursor: "pointer",
  } satisfies CSSProperties,
  listItem: (on: boolean): CSSProperties => ({
    display: "block",
    width: "100%",
    textAlign: "left",
    padding: "9px 12px",
    border: "none",
    borderBottom: on ? "1px solid transparent" : `1px solid ${C.borderLight}`,
    borderRadius: on ? 12 : 0,
    backgroundColor: on ? C.selected : "transparent",
    color: C.text,
    cursor: "pointer",
    transition: `background-color ${TRANSITION}`,
  }),
  pane: {
    flex: "1 1 0%",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    backgroundColor: C.bg,
  } satisfies CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
    minHeight: 56,
    padding: `${SPACING.sm}px ${SPACING.xl}px`,
    borderBottom: `1px solid ${C.borderLight}`,
    flexShrink: 0,
  } satisfies CSSProperties,
  button: (variant: "default" | "primary" | "sun" | "ghost" | "danger" = "default"): CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 32,
    padding: variant === "ghost" ? "0 8px" : `0 ${SPACING.md}px`,
    borderRadius: RADII.full,
    border: variant === "default" ? `1px solid ${C.border}` : "1px solid transparent",
    backgroundColor:
      variant === "primary"
        ? C.cta
        : variant === "sun"
          ? C.sun
          : variant === "danger"
            ? C.dangerSoft
            : variant === "ghost"
              ? "transparent"
              : C.surface,
    color: variant === "primary" ? C.ctaFg : variant === "sun" ? C.sunInk : variant === "danger" ? C.dangerText : C.text,
    fontSize: TYPOGRAPHY.caption.fontSize + 1,
    fontWeight: 500,
    cursor: "pointer",
    whiteSpace: "nowrap",
  }),
  badge: (tone: "warn" | "danger"): CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "3px 8px",
    borderRadius: RADII.full,
    backgroundColor: tone === "danger" ? C.dangerSoft : C.warningBg,
    color: tone === "danger" ? C.dangerText : C.warningText,
    fontSize: TYPOGRAPHY.caption.fontSize,
    fontWeight: 500,
  }),
  readScroll: {
    flex: "1 1 0%",
    minHeight: 0,
    overflowY: "auto",
  } satisfies CSSProperties,
  readInner: {
    padding: "30px 56px 40px",
    maxWidth: 820,
    margin: "0 auto",
  } satisfies CSSProperties,
  suggestionCard: {
    marginTop: 22,
    border: `1.5px dashed ${C.border}`,
    borderRadius: 16,
    padding: "14px 16px",
    display: "flex",
    gap: SPACING.md,
    alignItems: "flex-start",
    backgroundColor: C.bgSecondary,
  } satisfies CSSProperties,
  problemBanner: {
    margin: `${SPACING.md}px 28px 0`,
    display: "flex",
    alignItems: "center",
    gap: SPACING.sm,
    borderRadius: 12,
    padding: `${SPACING.sm}px ${SPACING.md}px`,
    backgroundColor: C.dangerSoft,
    color: C.dangerText,
    fontSize: TYPOGRAPHY.caption.fontSize,
  } satisfies CSSProperties,
  dialogBackdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 50,
    backgroundColor: C.scrim,
    display: "grid",
    placeItems: "center",
    padding: SPACING.xl,
  } satisfies CSSProperties,
  dialogPanel: {
    width: "min(560px, 100%)",
    borderRadius: RADII.xl,
    border: `1px solid ${C.border}`,
    backgroundColor: C.cardBg,
    color: C.text,
    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.22)",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
  } satisfies CSSProperties,
} as const;

type IconKind =
  DemoFolder["icon"] | "search" | "plus" | "chevron-down" | "more" | "edit" | "trash" | "cloud-off" | "alert" | "eye" | "check";

function DiaryIcon({ name, size = 15, label }: { name: IconKind; size?: number; label?: string }) {
  const paths: Record<IconKind, React.ReactNode> = {
    "file-text": (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="8" y1="13" x2="16" y2="13" />
        <line x1="8" y1="17" x2="14" y2="17" />
      </>
    ),
    pin: (
      <>
        <path d="M12 17v5" />
        <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1 1 1 0 0 1 1 1z" />
      </>
    ),
    message: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
    folder: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />,
    lock: (
      <>
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </>
    ),
    sparkles: (
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM5 18l.7 1.8L7.5 20.5l-1.8.7L5 23l-.7-1.8-1.8-.7 1.8-.7L5 18z" />
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </>
    ),
    plus: (
      <>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </>
    ),
    "chevron-down": <polyline points="6 9 12 15 18 9" />,
    more: (
      <>
        <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
      </>
    ),
    edit: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
      </>
    ),
    trash: (
      <>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </>
    ),
    "cloud-off": (
      <>
        <path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6" />
        <path d="M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </>
    ),
    alert: (
      <>
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </>
    ),
    eye: (
      <>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    check: <polyline points="20 6 9 17 4 12" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ flexShrink: 0 }}
    >
      {paths[name]}
    </svg>
  );
}

function Bolded({ line }: { line: string }) {
  return (
    <>
      {boldRuns(line).map((part, i) =>
        i % 2 === 1 ? (
          <b key={i} style={{ fontWeight: 600 }}>
            {part}
          </b>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function FolderRow({ folder, on, onSelect }: { folder: DemoFolder; on: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      style={S.folderBtn(on, Boolean(folder.detail))}
      aria-current={on ? "true" : undefined}
      data-testid={`notes-folder-${folder.id}`}
      onClick={onSelect}
    >
      <span style={{ color: C.textMuted, marginTop: folder.detail ? 2 : 0, display: "inline-flex" }}>
        <DiaryIcon name={folder.icon} size={15} />
      </span>
      <span style={{ flex: "1 1 0%", minWidth: 0 }}>
        {folder.label}
        {folder.detail && (
          <span
            style={{
              display: "block",
              fontSize: TYPOGRAPHY.caption.fontSize,
              color: C.textFaint,
              fontWeight: 400,
              marginTop: 1,
            }}
          >
            {folder.detail}
          </span>
        )}
      </span>
      <span style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint, fontWeight: 400 }}>{folder.count}</span>
    </button>
  );
}

function readDemoQueryFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("demo") === "1";
  } catch {
    return false;
  }
}

function readClientHttpStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) return null;
  const status = error.status;
  return typeof status === "number" ? status : null;
}

/**
 * Desktop Notes/Diary page: folder rail, grouped note list, reading pane with interactive to-dos, offline-first outbox
 * sync through injected `HostHttpClient`/`HostStorage`, search, Go to day, `⌘N`, and editor dialog.
 */
export function DiaryPage({
  http,
  storage,
  ui,
  preview,
  demo: demoProp,
  assistantName = "OpenSecond",
  onAskAboutNote,
  onDemoModeChange,
  onNotesChanged,
  syncIntervalMs = 30_000,
}: DiaryPageProps) {
  const fallbackStorageRef = useRef<HostStorage | null>(null);
  if (!fallbackStorageRef.current) fallbackStorageRef.current = createMemoryHostStorage();
  const fallbackUiRef = useRef<HostUiBridge | null>(null);
  if (!fallbackUiRef.current) fallbackUiRef.current = createNoopHostUi();

  const resolvedStorage = storage ?? fallbackStorageRef.current;
  const resolvedUi = ui ?? fallbackUiRef.current;
  const bookStorage = useMemo(() => createDiaryBookStorage(resolvedStorage), [resolvedStorage]);

  const isPreview = preview ?? !http;
  const demo = demoProp ?? readDemoQueryFlag();

  const [book, setBook] = useState<DiaryBook>(() => bookStorage.load(isPreview));
  const [search, setSearch] = useState("");
  const [jumpDay, setJumpDay] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [editorTarget, setEditorTarget] = useState<{ mode: "new" } | { mode: "edit"; note: Note } | null>(null);
  const [editorText, setEditorText] = useState("");
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<NotesView>("all");
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [demoNotes, setDemoNotes] = useState<Note[]>(() => [...DEMO_NOTES]);
  const [suggestionOpen, setSuggestionOpen] = useState(true);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!demo || !onDemoModeChange) return undefined;
    onDemoModeChange(true);
    return () => {
      onDemoModeChange(false);
    };
  }, [demo, onDemoModeChange]);

  const persist = useCallback(
    (updater: (prev: DiaryBook) => DiaryBook) => {
      setBook((prev) => {
        const next = updater(prev);
        bookStorage.save(next, isPreview);
        return next;
      });
    },
    [bookStorage, isPreview],
  );

  useEffect(() => {
    setBook(bookStorage.load(isPreview));
  }, [bookStorage, isPreview]);

  const syncOutboxAndReload = useCallback(async () => {
    if (!http || isPreview) return;

    let current = bookStorage.load(false);
    const pending = Object.values(current.outbox).sort((a, b) => a.at.localeCompare(b.at));
    for (const entry of pending) {
      try {
        await http.post<NoteSaved>("/api/notes", { uid: entry.uid, text: entry.text, at: entry.at });
        current = bookStorage.load(false);
        if (current.outbox[entry.uid]?.text === entry.text) {
          delete current.outbox[entry.uid];
          delete current.refused[entry.uid];
          bookStorage.save(current, false);
        }
      } catch (err: unknown) {
        const status = readClientHttpStatus(err);
        if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429) {
          const message = err instanceof Error && err.message ? err.message : `HTTP ${status}`;
          current = bookStorage.load(false);
          delete current.outbox[entry.uid];
          current.refused[entry.uid] = { note: entry, why: message };
          bookStorage.save(current, false);
          setBook(current);
          setProblem(`A note wasn't saved: ${message}`);
        } else {
          return;
        }
      }
    }

    try {
      const remote = await http.get<NotesPage>("/api/notes");
      persist((prev) => ({ ...prev, notes: remote.notes }));
      setProblem(null);
    } catch {
      // Keep local snapshot when offline.
    }
  }, [bookStorage, http, isPreview, persist]);

  useEffect(() => {
    syncOutboxAndReload().catch(() => undefined);
    if (isPreview || !http || syncIntervalMs <= 0) return undefined;
    const id = setInterval(() => {
      syncOutboxAndReload().catch(() => undefined);
    }, syncIntervalMs);
    return () => clearInterval(id);
  }, [http, isPreview, syncIntervalMs, syncOutboxAndReload]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setEditorText(book.draft);
        setEditorTarget({ mode: "new" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [book.draft]);

  const allNotes = useMemo(() => mergeBookNotes(book), [book]);

  useEffect(() => {
    onNotesChanged?.(allNotes);
  }, [allNotes, onNotesChanged]);

  const today = localIsoDayNow();
  const groups = useMemo<ListGroup[]>(() => {
    const q = search.trim().toLowerCase();
    const matches = (n: Note) => !q || n.text.toLowerCase().includes(q) || n.day.includes(q);
    if (demo) {
      const shown = demoNotes.filter((n) => {
        const meta = DEMO_NOTE_META[n.uid];
        if (!meta || !matches(n)) return false;
        if (view === "all") return true;
        if (view === "pinned") return meta.group === "Pinned";
        const folder = DEMO_NOTE_FOLDERS.find((f) => f.id === view);
        return Boolean(folder && folder.label === meta.folder);
      });
      return (["Pinned", "Today", "Earlier"] as const)
        .map((label) => ({ label, notes: shown.filter((n) => DEMO_NOTE_META[n.uid]?.group === label) }))
        .filter((g) => g.notes.length > 0);
    }
    const shown = allNotes
      .filter((n) => matches(n) && (view !== "assistant" || n.who === DIARY_ASSISTANT_AUTHOR))
      .sort((a, b) => b.at.localeCompare(a.at));
    return [
      { label: "Today", notes: shown.filter((n) => n.day === today) },
      { label: "Earlier", notes: shown.filter((n) => n.day !== today) },
    ].filter((g) => g.notes.length > 0);
  }, [allNotes, demo, demoNotes, search, today, view]);

  const listed = useMemo(() => groups.flatMap((g) => g.notes), [groups]);
  const selected = listed.find((n) => n.uid === selectedUid) ?? listed[0] ?? null;
  const doc = useMemo(() => (selected ? readNote(selected.text) : null), [selected]);
  const assistantCount = useMemo(() => allNotes.filter((n) => n.who === DIARY_ASSISTANT_AUTHOR).length, [allNotes]);

  const scrollToDay = (targetDay: string) => {
    setJumpDay(targetDay);
    if (!targetDay) return;
    const match = listed.find((n) => n.day <= targetDay) ?? listed[listed.length - 1];
    if (match) {
      setSelectedUid(match.uid);
      itemRefs.current[match.uid]?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    }
  };

  const overCount = editorText.trim().length - MAX_NOTE_LEN;

  const saveText = async (base: Note | null, trimmed: string, fromDraft: boolean) => {
    const nowIso = new Date().toISOString();
    const uid = base ? base.uid : generateNoteUid();
    const updatedNote: Note = {
      uid,
      who: DIARY_OWNER_AUTHOR,
      day: base ? base.day : localIsoDayNow(),
      at: base ? base.at : nowIso,
      text: trimmed,
      created: base ? base.created : nowIso,
      updated: nowIso,
    };

    if (!http || isPreview) {
      persist((prev) => ({
        ...prev,
        notes: trimmed === "" ? prev.notes.filter((n) => n.uid !== uid) : [...prev.notes.filter((n) => n.uid !== uid), updatedNote],
        draft: fromDraft ? "" : prev.draft,
      }));
    } else {
      persist((prev) => ({
        ...prev,
        outbox: { ...prev.outbox, [uid]: updatedNote },
        draft: fromDraft ? "" : prev.draft,
      }));
      await syncOutboxAndReload();
    }
    return uid;
  };

  const closeEditor = () => {
    if (editorTarget?.mode === "new") {
      persist((prev) => ({ ...prev, draft: editorText }));
    }
    setEditorTarget(null);
  };

  const commitEditor = async () => {
    if (!editorTarget || overCount > 0) return;
    const trimmed = editorText.trim();
    if (editorTarget.mode === "new" && !trimmed) return;

    setSaving(true);
    try {
      const uid = await saveText(editorTarget.mode === "edit" ? editorTarget.note : null, trimmed, editorTarget.mode === "new");
      if (trimmed) setSelectedUid(uid);
      setEditorTarget(null);
      resolvedUi.notify({ title: trimmed ? "Note saved" : "Note deleted", tone: "success" });
    } finally {
      setSaving(false);
    }
  };

  const tickTodo = (note: Note, line: number, done: boolean) => {
    const text = setTodo(note.text, line, done);
    if (demo && DEMO_NOTE_META[note.uid]) {
      setDemoNotes((prev) => prev.map((n) => (n.uid === note.uid ? { ...n, text } : n)));
      return;
    }
    saveText(note, text, false).catch(() => undefined);
  };

  const openNew = () => {
    setEditorText(book.draft);
    setEditorTarget({ mode: "new" });
  };

  const askAbout = (title: string, note: Note) => {
    const prompt = `About my note “${title}”: `;
    if (onAskAboutNote) {
      onAskAboutNote(prompt, title, note);
      return;
    }
    resolvedUi.notify({ title: `Prepared prompt for “${title}”`, tone: "neutral" });
  };

  const share = (note: Note) => {
    resolvedUi
      .copyText(note.text)
      .then((copied) => {
        if (copied) {
          resolvedUi.notify({ title: "Copied the note", tone: "success" });
          return;
        }
        if (typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function") {
          navigator.clipboard
            .writeText(note.text)
            .then(() => resolvedUi.notify({ title: "Copied the note", tone: "success" }))
            .catch(() => resolvedUi.notify({ title: "Couldn't copy the note", tone: "danger" }));
        }
      })
      .catch(() => resolvedUi.notify({ title: "Couldn't copy the note", tone: "danger" }));
  };

  const deleteNote = async (note: Note) => {
    setMenuOpen(false);
    if (!http || isPreview) {
      persist((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.uid !== note.uid) }));
      resolvedUi.notify({ title: "Note deleted", tone: "neutral" });
      return;
    }
    persist((prev) => ({ ...prev, outbox: { ...prev.outbox, [note.uid]: { ...note, text: "" } } }));
    await syncOutboxAndReload();
  };

  const demoMeta = selected && demo ? DEMO_NOTE_META[selected.uid] : undefined;
  const suggestion =
    demo && suggestionOpen && selected?.uid === DEMO_NOTE_SUGGESTION.uid
      ? doc?.todos.find((t) => t.text === DEMO_NOTE_SUGGESTION.todo && !t.done)
      : undefined;
  const unsent = selected ? Boolean(book.outbox[selected.uid]) : false;
  const refused = selected ? book.refused[selected.uid] : undefined;

  return (
    <div data-testid="diary-page" style={S.page}>
      <nav aria-label="Notes folders" data-testid="notes-folders" style={S.folders}>
        {demo ? (
          <>
            {DEMO_NOTE_VIEWS.map((f) => (
              <FolderRow key={f.id} folder={f} on={view === f.id} onSelect={() => setView(f.id)} />
            ))}
            <div style={{ ...S.sectionLabel, padding: "16px 10px 6px" }}>Folders</div>
            {DEMO_NOTE_FOLDERS.map((f) => (
              <FolderRow key={f.id} folder={f} on={view === f.id} onSelect={() => setView(f.id)} />
            ))}
            <button
              type="button"
              style={{
                marginTop: "auto",
                display: "flex",
                alignItems: "center",
                gap: SPACING.sm,
                padding: "8px 10px",
                border: "none",
                backgroundColor: "transparent",
                color: C.textMuted,
                fontSize: TYPOGRAPHY.body.fontSize,
                cursor: "pointer",
              }}
              onClick={() => resolvedUi.notify({ title: "Folders are coming soon", tone: "neutral" })}
            >
              <DiaryIcon name="plus" size={14} /> New folder
            </button>
          </>
        ) : (
          <>
            <FolderRow
              folder={{ id: "all", label: "All notes", count: allNotes.length, icon: "file-text" }}
              on={view === "all"}
              onSelect={() => setView("all")}
            />
            {assistantCount > 0 && (
              <FolderRow
                folder={{ id: "assistant", label: `From ${assistantName}`, count: assistantCount, icon: "sparkles" }}
                on={view === "assistant"}
                onSelect={() => setView("assistant")}
              />
            )}
            <label style={{ marginTop: SPACING.md, padding: "0 10px", display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={S.sectionLabel}>Go to day</span>
              <span style={{ ...S.inputShell, height: 34 }}>
                <input
                  type="date"
                  aria-label="Go to day"
                  max={today}
                  value={jumpDay}
                  onChange={(e) => scrollToDay(e.target.value)}
                  style={S.bareInput}
                />
              </span>
            </label>
          </>
        )}
      </nav>

      <section aria-label="Notes" style={S.listPane}>
        <div style={{ display: "flex", gap: SPACING.sm }}>
          <label style={S.inputShell}>
            <DiaryIcon name="search" size={15} />
            <input
              type="search"
              aria-label="Search notes"
              placeholder="Search notes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && search) {
                  e.stopPropagation();
                  setSearch("");
                }
              }}
              style={S.bareInput}
            />
          </label>
          <button type="button" aria-label="New note" title="New note (⌘N)" data-testid="notes-new" style={S.newBtn} onClick={openNew}>
            <DiaryIcon name="plus" size={16} />
          </button>
        </div>

        <div data-testid="notes-list" style={{ flex: "1 1 0%", minHeight: 0, overflowY: "auto", marginTop: SPACING.xs }}>
          {groups.map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              <div style={{ ...S.sectionLabel, padding: "12px 10px 4px" }}>{group.label}</div>
              {group.notes.map((note) => {
                const read = readNote(note.text);
                const meta = demo ? DEMO_NOTE_META[note.uid] : undefined;
                const on = note.uid === selected?.uid;
                const rtl = isRightToLeft(note.text);
                return (
                  <button
                    key={note.uid}
                    type="button"
                    ref={(el) => {
                      itemRefs.current[note.uid] = el;
                    }}
                    style={S.listItem(on)}
                    aria-current={on ? "true" : undefined}
                    data-testid={`note-item-${note.uid}`}
                    onClick={() => {
                      setSelectedUid(note.uid);
                      setMenuOpen(false);
                    }}
                    onDoubleClick={() => {
                      setEditorText(note.text);
                      setEditorTarget({ mode: "edit", note });
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: TYPOGRAPHY.body.fontSize,
                        fontWeight: 600,
                        direction: rtl ? "rtl" : "ltr",
                      }}
                    >
                      {note.who === DIARY_ASSISTANT_AUTHOR && <DiaryIcon name="sparkles" size={14} label={`From ${assistantName}`} />}
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{read.title}</span>
                      {book.outbox[note.uid] && <DiaryIcon name="cloud-off" size={14} label="Not sent yet" />}
                    </div>
                    <div
                      style={{
                        fontSize: TYPOGRAPHY.caption.fontSize,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        marginTop: 2,
                      }}
                    >
                      <b style={{ fontWeight: 500 }}>{meta?.when ?? noteListWhen(note.at)}</b>{" "}
                      <span style={{ color: C.textFaint }}>{meta?.preview ?? read.preview}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
          {groups.length === 0 && allNotes.length > 0 && (
            <p style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint, padding: "16px 10px" }}>No notes match.</p>
          )}
        </div>
      </section>

      <div style={S.pane}>
        <header data-testid="notes-header" style={S.header}>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: TYPOGRAPHY.body.fontSize,
              color: C.textMuted,
              minWidth: 0,
            }}
          >
            <span>{demoMeta?.folder ?? (selected?.who === DIARY_ASSISTANT_AUTHOR ? `From ${assistantName}` : "All notes")}</span>
            {demoMeta && (
              <>
                <span style={{ color: C.textFaint }}>·</span>
                <button
                  type="button"
                  aria-label="Who can read this note"
                  style={{ ...S.button("default"), height: 30, fontSize: TYPOGRAPHY.caption.fontSize }}
                >
                  <span style={{ width: 7, height: 7, borderRadius: RADII.full, backgroundColor: C.success }} aria-hidden="true" />
                  Your teammates can read this
                  <DiaryIcon name="chevron-down" size={12} />
                </button>
              </>
            )}
          </span>

          {selected && doc && (
            <div style={{ display: "flex", alignItems: "center", gap: SPACING.sm, position: "relative" }}>
              <button type="button" style={S.button("default")} onClick={() => askAbout(doc.title, selected)}>
                <DiaryIcon name="sparkles" size={14} />
                Ask about this note
              </button>
              <button type="button" style={S.button("default")} onClick={() => share(selected)}>
                Share
              </button>
              {selected.who !== DIARY_ASSISTANT_AUTHOR && (
                <>
                  <button
                    type="button"
                    style={S.button("ghost")}
                    aria-label="More for this note"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    data-testid="note-more"
                    onClick={() => setMenuOpen((prev) => !prev)}
                  >
                    <DiaryIcon name="more" size={16} />
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      aria-label="Note actions"
                      style={{
                        position: "absolute",
                        top: 38,
                        right: 0,
                        minWidth: 164,
                        padding: 4,
                        borderRadius: 12,
                        border: `1px solid ${C.border}`,
                        backgroundColor: C.cardBg,
                        boxShadow: "0 10px 28px rgba(0, 0, 0, 0.14)",
                        zIndex: 20,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        style={{ ...S.button("ghost"), justifyContent: "flex-start", width: "100%", borderRadius: 8 }}
                        onClick={() => {
                          setMenuOpen(false);
                          setEditorText(selected.text);
                          setEditorTarget({ mode: "edit", note: selected });
                        }}
                      >
                        <DiaryIcon name="edit" size={14} />
                        Edit note
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        style={{ ...S.button("danger"), justifyContent: "flex-start", width: "100%", borderRadius: 8 }}
                        onClick={() => {
                          deleteNote(selected).catch(() => undefined);
                        }}
                      >
                        <DiaryIcon name="trash" size={14} />
                        Delete note
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </header>

        {problem && (
          <div style={S.problemBanner} role="alert">
            <DiaryIcon name="alert" size={16} />
            <span>{problem}</span>
          </div>
        )}

        {selected && doc ? (
          <article style={S.readScroll} data-testid="note-reader">
            <div style={{ ...S.readInner, direction: isRightToLeft(selected.text) ? "rtl" : "ltr" }}>
              <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint, textAlign: "center" }}>
                {noteDateLine(selected.at)}
                {selected.who === DIARY_ASSISTANT_AUTHOR ? ` · from ${assistantName}` : ""}
              </div>

              {(unsent || refused) && (
                <div style={{ display: "flex", justifyContent: "center", gap: SPACING.sm, marginTop: SPACING.sm }}>
                  {unsent && (
                    <span style={S.badge("warn")}>
                      <DiaryIcon name="cloud-off" size={12} />
                      Not sent yet
                    </span>
                  )}
                  {refused && (
                    <span style={S.badge("danger")}>
                      <DiaryIcon name="alert" size={12} />
                      {refused.why}
                    </span>
                  )}
                </div>
              )}

              <h1
                style={{
                  fontSize: TYPOGRAPHY.heading.fontSize + 2,
                  lineHeight: 1.4,
                  fontWeight: 600,
                  letterSpacing: "-0.03em",
                  marginTop: 18,
                  marginBottom: 0,
                  color: C.text,
                }}
              >
                {doc.title}
              </h1>

              {doc.body.map((line, i) => (
                <p
                  key={i}
                  style={{
                    fontSize: TYPOGRAPHY.title.fontSize,
                    lineHeight: 1.65,
                    marginTop: SPACING.md,
                    marginBottom: 0,
                    color: C.text,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  <Bolded line={line} />
                </p>
              ))}

              {doc.todos.length > 0 && (
                <>
                  <h2
                    style={{
                      fontSize: TYPOGRAPHY.title.fontSize,
                      fontWeight: 600,
                      marginTop: 20,
                      marginBottom: 0,
                      color: C.text,
                    }}
                  >
                    To do
                  </h2>
                  <div data-testid="note-todos" style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                    {doc.todos.map((todo) => {
                      const readOnly = selected.who === DIARY_ASSISTANT_AUTHOR;
                      return (
                        <div
                          key={todo.line}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: SPACING.md,
                            minHeight: 34,
                            fontSize: TYPOGRAPHY.body.fontSize + 1,
                            color: todo.done ? C.textFaint : C.text,
                          }}
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={todo.done}
                            aria-label={todo.text}
                            disabled={readOnly}
                            onClick={() => tickTodo(selected, todo.line, !todo.done)}
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: RADII.xs + 2,
                              border: todo.done ? `1.5px solid ${C.cta}` : `1.5px solid ${C.borderHeavy}`,
                              backgroundColor: todo.done ? C.cta : C.surface,
                              color: C.ctaFg,
                              display: "grid",
                              placeItems: "center",
                              padding: 0,
                              cursor: readOnly ? "default" : "pointer",
                              flexShrink: 0,
                            }}
                          >
                            {todo.done && <DiaryIcon name="check" size={12} />}
                          </button>
                          <span style={{ textDecoration: todo.done ? "line-through" : "none" }}>{todo.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {suggestion && (
                <div style={S.suggestionCard} data-testid="note-suggestion">
                  <div
                    aria-hidden="true"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: C.sunSoft,
                      color: C.sunInk,
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    S
                  </div>
                  <div style={{ flex: "1 1 0%", minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: TYPOGRAPHY.body.fontSize, lineHeight: 1.5 }}>
                      <b style={{ fontWeight: 600 }}>{DEMO_NOTE_SUGGESTION.lead}</b> {DEMO_NOTE_SUGGESTION.text}
                    </p>
                    <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint, marginTop: 3 }}>
                      {DEMO_NOTE_SUGGESTION.source}
                    </div>
                  </div>
                  <button type="button" style={S.button("default")} onClick={() => setSuggestionOpen(false)}>
                    Dismiss
                  </button>
                  <button
                    type="button"
                    style={S.button("sun")}
                    onClick={() => {
                      tickTodo(selected, suggestion.line, true);
                      setSuggestionOpen(false);
                    }}
                  >
                    Yes, tick it off
                  </button>
                </div>
              )}

              {demoMeta && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: SPACING.sm,
                    marginTop: 14,
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    color: C.textFaint,
                  }}
                >
                  <DiaryIcon name="eye" size={14} /> {DEMO_NOTE_READ_BY}
                </div>
              )}
            </div>
          </article>
        ) : (
          <div style={{ flex: "1 1 0%", display: "grid", placeItems: "center", padding: SPACING.xxl }}>
            <div style={{ textAlign: "center", maxWidth: 360, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: RADII.full,
                  border: `1px solid ${C.borderLight}`,
                  backgroundColor: C.raised,
                  display: "grid",
                  placeItems: "center",
                  color: C.text,
                }}
              >
                <DiaryIcon name="edit" size={18} />
              </div>
              <h2 style={{ margin: 0, fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 600, color: C.text }}>No notes yet</h2>
              <p style={{ margin: 0, fontSize: TYPOGRAPHY.body.fontSize, color: C.textMuted }}>
                Jot down quick thoughts anytime; they sync with your notes on every device.
              </p>
              <button
                type="button"
                style={S.button("primary")}
                onClick={() => {
                  setEditorText("");
                  setEditorTarget({ mode: "new" });
                }}
              >
                New note
              </button>
            </div>
          </div>
        )}
      </div>

      {editorTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editorTarget.mode === "edit" ? formatDayHeading(editorTarget.note.day) : "Quick note"}
          data-testid="notes-editor-dialog"
          style={S.dialogBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditor();
          }}
        >
          <div style={S.dialogPanel}>
            <div
              style={{
                padding: `${SPACING.lg}px ${SPACING.xl}px ${SPACING.md}px`,
                borderBottom: `1px solid ${C.borderLight}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <h2 style={{ margin: 0, fontSize: TYPOGRAPHY.title.fontSize, fontWeight: 600 }}>
                {editorTarget.mode === "edit" ? formatDayHeading(editorTarget.note.day) : "Quick note"}
              </h2>
            </div>
            <div style={{ padding: `${SPACING.lg}px ${SPACING.xl}px`, display: "flex", flexDirection: "column", gap: SPACING.sm }}>
              <textarea
                rows={7}
                autoFocus
                data-testid="notes-editor-textarea"
                aria-label={editorTarget.mode === "edit" ? "Edit note" : "Quick note"}
                value={editorText}
                onChange={(e) => setEditorText(e.target.value)}
                placeholder={editorTarget.mode === "edit" ? "Note (clear text to delete)" : "What's on your mind?"}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    closeEditor();
                    return;
                  }
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    commitEditor().catch(() => undefined);
                  }
                }}
                style={{
                  width: "100%",
                  resize: "vertical",
                  minHeight: 140,
                  padding: SPACING.md,
                  borderRadius: RADII.md,
                  border: `1px solid ${C.border}`,
                  backgroundColor: C.bg,
                  color: C.text,
                  fontFamily: "inherit",
                  fontSize: TYPOGRAPHY.body.fontSize,
                  lineHeight: 1.55,
                  outline: "none",
                  boxSizing: "border-box",
                  direction: isRightToLeft(editorText) ? "rtl" : "ltr",
                }}
              />
              {overCount > 0 && (
                <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: C.danger }}>
                  Too long to save: remove {overCount} character(s) ({MAX_NOTE_LEN} max).
                </p>
              )}
            </div>
            <div
              style={{
                padding: `${SPACING.md}px ${SPACING.xl}px ${SPACING.lg}px`,
                borderTop: `1px solid ${C.borderLight}`,
                display: "flex",
                justifyContent: "flex-end",
                gap: SPACING.sm,
              }}
            >
              <button type="button" style={S.button("ghost")} onClick={closeEditor}>
                Cancel
              </button>
              <button
                type="button"
                data-testid="notes-save-btn"
                style={{
                  ...S.button("primary"),
                  opacity: saving || overCount > 0 || (editorTarget.mode === "new" && !editorText.trim()) ? 0.5 : 1,
                }}
                disabled={saving || overCount > 0 || (editorTarget.mode === "new" && !editorText.trim())}
                onClick={() => {
                  commitEditor().catch(() => undefined);
                }}
              >
                Save (⌘↵)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
