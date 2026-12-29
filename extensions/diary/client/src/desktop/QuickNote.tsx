import { useEffect, useState, type CSSProperties } from "react";
import type { Note } from "@opensecond/api-types";
import {
  createMemoryHostStorage,
  createNoopHostUi,
  type HostHttpClient,
  type HostStorage,
  type HostUiBridge,
} from "@opensecond/client-kernel";
import { LIGHT_COLORS, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { MAX_NOTE_LEN, generateNoteUid, localIsoDayNow, mergeBookNotes } from "../model.js";
import { createDiaryBookStorage } from "../store.js";

/** Props accepted by the colocated desktop [`QuickNoteModal`] component. */
export interface QuickNoteModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onOpenNotes?: () => void;
  readonly http?: HostHttpClient;
  readonly storage?: HostStorage;
  readonly ui?: HostUiBridge;
  readonly preview?: boolean;
}

/** Props accepted by the colocated desktop [`QuickNoteView`] route component. */
export interface QuickNoteViewProps {
  readonly onOpenNotes?: () => void;
  readonly http?: HostHttpClient;
  readonly storage?: HostStorage;
  readonly ui?: HostUiBridge;
  readonly preview?: boolean;
}

const C = {
  bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
  surface: `var(--eh-surface, ${LIGHT_COLORS.surfaceL1})`,
  cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL2})`,
  borderLight: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
  border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
  text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
  textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
  textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
  cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
  ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
  danger: `var(--eh-danger, ${LIGHT_COLORS.statusError})`,
  scrim: `var(--eh-scrim, ${LIGHT_COLORS.bgScrim})`,
} as const;

const S = {
  btn: (variant: "ghost" | "secondary" | "primary"): CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: 30,
    padding: "0 12px",
    borderRadius: RADII.md,
    border: variant === "ghost" ? "1px solid transparent" : `1px solid ${variant === "primary" ? C.cta : C.border}`,
    backgroundColor: variant === "primary" ? C.cta : variant === "secondary" ? C.surface : "transparent",
    color: variant === "primary" ? C.ctaFg : C.text,
    fontSize: TYPOGRAPHY.caption.fontSize,
    fontWeight: 500,
    cursor: "pointer",
  }),
  textarea: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: RADII.md,
    border: `1px solid ${C.border}`,
    backgroundColor: C.bg,
    color: C.text,
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: `${TYPOGRAPHY.body.lineHeight}px`,
    resize: "vertical",
    boxSizing: "border-box",
    fontFamily: "inherit",
  } satisfies CSSProperties,
};

function useQuickNoteController(deps: { http?: HostHttpClient; storage: HostStorage; ui: HostUiBridge; preview: boolean }) {
  const { http, storage, ui, preview } = deps;
  const bookStorage = createDiaryBookStorage(storage);

  const [text, setText] = useState(() => bookStorage.load(preview).draft);
  const [todayNotes, setTodayNotes] = useState<Note[]>(() =>
    mergeBookNotes(bookStorage.load(preview)).filter((n) => n.who !== "assistant" && n.day === localIsoDayNow()),
  );
  const [saving, setSaving] = useState(false);

  const reload = () => {
    const book = bookStorage.load(preview);
    setText(book.draft);
    setTodayNotes(mergeBookNotes(book).filter((n) => n.who !== "assistant" && n.day === localIsoDayNow()));
  };

  const persistDraft = (val: string) => {
    const book = bookStorage.load(preview);
    bookStorage.save({ ...book, draft: val }, preview);
  };

  const save = async (): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > MAX_NOTE_LEN) return false;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const note: Note = {
        uid: generateNoteUid(),
        who: "owner",
        day: localIsoDayNow(),
        at: nowIso,
        text: trimmed,
        created: nowIso,
        updated: nowIso,
      };
      const book = bookStorage.load(preview);
      if (!http || preview) {
        bookStorage.save({ ...book, notes: [...book.notes, note], draft: "" }, preview);
      } else {
        bookStorage.save({ ...book, outbox: { ...book.outbox, [note.uid]: note }, draft: "" }, false);
        try {
          await http.post("/api/notes", { uid: note.uid, text: note.text, at: note.at });
          const after = bookStorage.load(false);
          delete after.outbox[note.uid];
          delete after.refused[note.uid];
          const deduped = [...after.notes.filter((n) => n.uid !== note.uid), note];
          bookStorage.save({ ...after, notes: deduped }, false);
        } catch {
          // Leave queued in outbox so DiaryPage syncs when reachable.
        }
      }
      setText("");
      reload();
      ui.notify({ title: "Saved to today’s notes", tone: "success" });
      return true;
    } finally {
      setSaving(false);
    }
  };

  return { text, setText, todayNotes, saving, reload, persistDraft, save };
}

/** Global Quick Note capture modal (`Cmd/Ctrl+Shift+N`). */
export function QuickNoteModal(props: QuickNoteModalProps) {
  const { open, onClose, onOpenNotes, http, storage = createMemoryHostStorage(), ui = createNoopHostUi(), preview = false } = props;
  const ctrl = useQuickNoteController({ http, storage, ui, preview });

  useEffect(() => {
    if (open) ctrl.reload();
  }, [open]);

  if (!open) return null;

  const overCount = ctrl.text.trim().length - MAX_NOTE_LEN;
  const close = () => {
    ctrl.persistDraft(ctrl.text);
    onClose();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: C.scrim,
        padding: SPACING.lg,
      }}
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick note"
        style={{
          width: "100%",
          maxWidth: 480,
          borderRadius: RADII.lg,
          border: `1px solid ${C.border}`,
          backgroundColor: C.cardBg,
          boxShadow: "0 24px 60px -18px rgba(0, 0, 0, 0.35)",
          padding: SPACING.lg,
          display: "flex",
          flexDirection: "column",
          gap: SPACING.md,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: TYPOGRAPHY.title.fontSize, color: C.text }}>Quick note</h2>
          <p style={{ margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted }}>
            Capture a thought straight into today’s notes.
          </p>
        </div>

        <textarea
          rows={4}
          autoFocus
          value={ctrl.text}
          onChange={(e) => ctrl.setText(e.target.value)}
          placeholder="What's on your mind?"
          style={S.textarea}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              ctrl
                .save()
                .then((ok) => {
                  if (ok) onClose();
                })
                .catch(() => undefined);
            }
          }}
        />
        {overCount > 0 && (
          <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: C.danger }}>Remove {overCount} character(s) to save.</p>
        )}
        {ctrl.todayNotes.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: `1px solid ${C.borderLight}`, paddingTop: 8 }}>
            <div
              style={{
                fontSize: TYPOGRAPHY.micro.fontSize,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: 0.4,
                color: C.textFaint,
              }}
            >
              Today ({ctrl.todayNotes.length})
            </div>
            {ctrl.todayNotes
              .slice()
              .reverse()
              .slice(0, 4)
              .map((n) => (
                <div
                  key={n.uid}
                  style={{
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    color: C.textMuted,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  · {n.text}
                </div>
              ))}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" style={S.btn("ghost")} onClick={close}>
            Close
          </button>
          <button
            type="button"
            style={S.btn("secondary")}
            onClick={() => {
              close();
              onOpenNotes?.();
            }}
          >
            Open notes
          </button>
          <button
            type="button"
            disabled={ctrl.saving || !ctrl.text.trim() || overCount > 0}
            style={{ ...S.btn("primary"), opacity: ctrl.saving || !ctrl.text.trim() || overCount > 0 ? 0.5 : 1 }}
            onClick={() => {
              ctrl
                .save()
                .then((ok) => {
                  if (ok) onClose();
                })
                .catch(() => undefined);
            }}
          >
            Save (⌘↵)
          </button>
        </div>
      </div>
    </div>
  );
}

/** Dedicated Quick Note route (`opensecond://note` / sidebar Quick Note). */
export function QuickNoteView(props: QuickNoteViewProps) {
  const { onOpenNotes, http, storage = createMemoryHostStorage(), ui = createNoopHostUi(), preview = false } = props;
  const ctrl = useQuickNoteController({ http, storage, ui, preview });
  const overCount = ctrl.text.trim().length - MAX_NOTE_LEN;

  return (
    <div
      data-testid="quick-note-page"
      style={{
        display: "flex",
        flexDirection: "column",
        flex: "1 1 0%",
        minHeight: 0,
        backgroundColor: C.bg,
        color: C.text,
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `${SPACING.sm}px ${SPACING.lg}px`,
          borderBottom: `1px solid ${C.borderLight}`,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <b style={{ fontSize: TYPOGRAPHY.title.fontSize }}>Quick note</b>
          <span style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted }}>· saved to today’s notes</span>
        </div>
        <button type="button" style={S.btn("secondary")} onClick={() => onOpenNotes?.()}>
          Open all notes
        </button>
      </header>
      <div style={{ flex: "1 1 0%", overflowY: "auto", padding: SPACING.xl }}>
        <div style={{ margin: "0 auto", width: "100%", maxWidth: 680, display: "flex", flexDirection: "column", gap: SPACING.lg }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: SPACING.md,
              padding: SPACING.lg,
              borderRadius: RADII.lg,
              border: `1px solid ${C.borderLight}`,
              backgroundColor: C.cardBg,
            }}
          >
            <textarea
              rows={6}
              autoFocus
              value={ctrl.text}
              onChange={(e) => {
                ctrl.setText(e.target.value);
                ctrl.persistDraft(e.target.value);
              }}
              placeholder="Capture a quick note (⌘/Ctrl+Enter to add it to today’s notes)…"
              style={S.textarea}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  ctrl.save().catch(() => undefined);
                }
              }}
            />
            {overCount > 0 && (
              <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: C.danger }}>Remove {overCount} character(s) to save.</p>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                disabled={ctrl.saving || !ctrl.text.trim() || overCount > 0}
                style={{ ...S.btn("primary"), opacity: ctrl.saving || !ctrl.text.trim() || overCount > 0 ? 0.5 : 1 }}
                onClick={() => {
                  ctrl.save().catch(() => undefined);
                }}
              >
                Save note (⌘↵)
              </button>
            </div>
          </div>

          {ctrl.todayNotes.length > 0 && (
            <section aria-label="Today’s notes" style={{ display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  fontSize: TYPOGRAPHY.micro.fontSize,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: 0.4,
                  color: C.textFaint,
                  padding: "0 4px 4px",
                }}
              >
                Today · {ctrl.todayNotes.length}
              </div>
              {ctrl.todayNotes
                .slice()
                .reverse()
                .map((n) => (
                  <div key={n.uid} style={{ padding: "10px 4px", borderBottom: `1px solid ${C.borderLight}` }}>
                    <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: C.textFaint, fontVariantNumeric: "tabular-nums" }}>
                      {new Date(n.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                    </div>
                    <div style={{ whiteSpace: "pre-wrap", fontSize: TYPOGRAPHY.body.fontSize, color: C.text }}>{n.text}</div>
                  </div>
                ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
