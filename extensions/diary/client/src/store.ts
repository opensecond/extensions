import type { Note, NoteSave, NoteSaved, NotesPage } from "@opensecond/api-types";
import type { HostHttpClient, HostStorage } from "@opensecond/client-kernel";
import { createDiaryClient } from "./api.js";
import {
  createPreviewDiaryNotes,
  emptyDiaryBook,
  hasUnsent,
  markDiaryNoteRefused,
  markDiaryNoteSent,
  notSaved,
  saveDiaryNote,
  setDraft,
  sortDiaryNotesNewestFirst,
  takeDiaryNotes,
  toSend,
  type DiaryBook,
  type DiaryRefused,
} from "./model.js";

/** Storage key used for offline preview Diary books. */
export const DIARY_PREVIEW_STORAGE_KEY = "opensecond.diary.preview.v1";

/** Storage key used for live offline-first Diary books. */
export const DIARY_LIVE_STORAGE_KEY = "opensecond.diary.live.v1";

/** Storage key used by the persistent offline-first [`DiaryStore`]. */
export const DIARY_OFFLINE_STORAGE_KEY = "opensecond.diary";

const DIARY_OFFLINE_STORAGE_VERSION = 1;

/** How long to wait before sending again what the server could not take. */
export const RETRY_MS = 30_000;

/** What became of a note sent to the server. */
export type DiarySendOutcome =
  /** It took it, keeping this copy (`null` for a deletion). */
  | { readonly kind: "taken"; readonly note: Note | null }
  /** It refused it for good (it will never take that note), saying why. */
  | { readonly kind: "refused"; readonly why: string }
  /** It could not be asked, or may take it later: it is tried again. `older`: a server without the diary. */
  | { readonly kind: "later"; readonly older: boolean };

/** Alias matching client diary store consumers. */
export type Outcome = DiarySendOutcome;

/** String key/value persistence adapter (compatible with Zustand `StateStorage` and React Native `AsyncStorage`). */
export interface DiaryPersistStorage {
  getItem(name: string): string | null | Promise<string | null>;
  setItem(name: string, value: string): unknown;
  removeItem(name: string): unknown;
}

/** Minimal Diary notes transport accepted by [`createDiaryStore`] (matches [`DiaryClient`] and host API clients). */
export interface DiaryNotesTransport {
  list(signal?: AbortSignal): Promise<NotesPage>;
  save(note: NoteSave): Promise<NoteSaved>;
}

/** Injected dependencies for constructing an offline-first [`DiaryStore`]. */
export interface DiaryDeps {
  readonly notes: DiaryNotesTransport;
  readonly storage: DiaryPersistStorage;
  /** A new note's UID (e.g. a random UUID). */
  readonly newId: () => string;
  readonly now?: () => Date;
  readonly retryMs?: number;
  /** Persisted storage key override (defaults to [`DIARY_OFFLINE_STORAGE_KEY`]). */
  readonly storageKey?: string;
  /** Injectable timer scheduler (defaults to `setTimeout`). */
  readonly setTimer?: (run: () => void, ms: number) => unknown;
  /** Injectable timer canceller (defaults to `clearTimeout`). */
  readonly clearTimer?: (handle: unknown) => void;
  /** Optional mirror hook invoked whenever an unsent diary note is added or updated in the local outbox. */
  readonly onOutboxUpsert?: (note: Note) => void;
  /** Optional mirror hook invoked whenever a diary note leaves the local outbox (sent or permanently refused). */
  readonly onOutboxRemove?: (uid: string) => void;
}

/** Reactive state and actions exposed by [`createDiaryStore`]. */
export interface DiaryState {
  book: DiaryBook;
  /** Why the server refused the last note it refused, until that note is saved again or the problem is dismissed. */
  problem: string | null;
  /** The server answered 404: it is on older code without the diary endpoint. */
  older: boolean;
  /**
   * Saves a quick note (`editing` null) or the changes to one (empty text deletes it) locally at once, then syncs.
   * Returns whether anything changed.
   */
  save: (text: string, editing?: string | null) => boolean;
  /** Deletes owner note `uid`. */
  remove: (uid: string) => void;
  /** Keeps the quick-note draft across closes (`""` once saved). */
  keepDraft: (draft: string) => void;
  dismissProblem: () => void;
  /** Sends what waits, then reads the diary again; resolves the server's page, or rejects why it could not be read. */
  sync: () => Promise<NotesPage>;
  /** Sends what waits and reads the diary again in the background. */
  kick: () => void;
  /** Forgets the server's copy (signed out): unsent notes and the draft stay on this device. */
  forgetServer: () => void;
}

/** Persistence lifecycle handle exposed on [`DiaryStore.persist`]. */
export interface DiaryPersistApi {
  rehydrate(): Promise<void>;
  onFinishHydration(listener: (state: DiaryState) => void): () => void;
  hasHydrated(): boolean;
}

/** Framework-neutral offline-first Diary store structurally compatible with Zustand's `StoreApi` + `persist`. */
export interface DiaryStore {
  getState(): DiaryState;
  getInitialState(): DiaryState;
  setState(partial: DiaryState | Partial<DiaryState> | ((state: DiaryState) => DiaryState | Partial<DiaryState>), replace?: boolean): void;
  subscribe(listener: (state: DiaryState, prevState: DiaryState) => void): () => void;
  readonly persist: DiaryPersistApi;
}

/** Immutable snapshot emitted by [`DiaryNotesStore`]. */
export interface DiaryNotesSnapshot {
  readonly notes: readonly Note[];
  readonly loaded: boolean;
  readonly loading: boolean;
  readonly error: string | null;
}

/** Framework-neutral external store caching workspace Diary notes. */
export interface DiaryNotesStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): DiaryNotesSnapshot;
  shouldFetch(http: HostHttpClient): boolean;
  refresh(httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void>;
  upsertNote(note: Note): void;
  removeNote(uid: string): void;
  reset(): void;
}

/** Persistence adapter for an offline-first [`DiaryBook`] backed by injected [`HostStorage`]. */
export interface DiaryBookStorage {
  load(isPreview?: boolean): DiaryBook;
  save(book: DiaryBook, isPreview?: boolean): void;
  clear(isPreview?: boolean): void;
}

const INITIAL_SNAPSHOT: DiaryNotesSnapshot = Object.freeze({
  notes: Object.freeze([]),
  loaded: false,
  loading: false,
  error: null,
});

const FALLBACK_ERROR_MESSAGE = "Failed to load Diary notes";

function keyForMode(isPreview: boolean): string {
  return isPreview ? DIARY_PREVIEW_STORAGE_KEY : DIARY_LIVE_STORAGE_KEY;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeBook(raw: unknown, isPreview: boolean): DiaryBook {
  const defaultNotes = (): Note[] => (isPreview ? createPreviewDiaryNotes() : []);
  if (!isPlainRecord(raw)) {
    return { notes: defaultNotes(), outbox: {}, refused: {}, draft: "" };
  }
  const notes = Array.isArray(raw.notes) ? (raw.notes as Note[]) : defaultNotes();
  const outbox = isPlainRecord(raw.outbox) ? ({ ...raw.outbox } as Record<string, Note>) : {};
  const refused = isPlainRecord(raw.refused) ? ({ ...raw.refused } as Record<string, DiaryRefused>) : {};
  const draft = typeof raw.draft === "string" ? raw.draft : "";
  return { notes: [...notes], outbox, refused, draft };
}

/** Creates a zero-global [`DiaryBook`] persistence wrapper backed by injected [`HostStorage`]. */
export function createDiaryBookStorage(storage: HostStorage): DiaryBookStorage {
  return {
    load(isPreview = false): DiaryBook {
      try {
        const stored = storage.get<unknown>(keyForMode(isPreview));
        if (stored === undefined) {
          return { notes: isPreview ? createPreviewDiaryNotes() : [], outbox: {}, refused: {}, draft: "" };
        }
        const parsed: unknown = typeof stored === "string" ? JSON.parse(stored) : stored;
        return sanitizeBook(parsed, isPreview);
      } catch {
        return { notes: isPreview ? createPreviewDiaryNotes() : [], outbox: {}, refused: {}, draft: "" };
      }
    },
    save(book: DiaryBook, isPreview = false): void {
      try {
        storage.set(keyForMode(isPreview), {
          notes: book.notes,
          outbox: book.outbox,
          refused: book.refused,
          draft: book.draft,
        });
      } catch {
        // Ignore storage quota or serialization errors.
      }
    },
    clear(isPreview = false): void {
      storage.remove(keyForMode(isPreview));
    },
  };
}

/** Returns `true` when an error represents an older server without the Diary endpoints (HTTP 404/405/501). */
export function isOlderDiaryServerError(error: unknown): boolean {
  if (!isPlainRecord(error)) return false;
  const status = error.status;
  return status === 404 || status === 405 || status === 501;
}

function readHttpStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" && Number.isFinite(status) ? status : null;
}

function isUnreachableHttpError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const record = error as { unreachable?: unknown; status?: unknown };
  return record.unreachable === true || record.status === 0;
}

/** Whether `error` says the server has no diary: a 404 from a server on older code. */
export const isOlderServer = (error: unknown): boolean => readHttpStatus(error) === 404;

/**
 * Classifies a failed note save into a permanent refusal or a retryable deferment.
 * Timeouts, rate limits, and lapsed auth retry later; 404 marks an older server without the diary;
 * any other 4xx (or an `ok: false` 2xx error) is treated as a permanent refusal.
 */
export function outcomeOf(error: unknown): DiarySendOutcome {
  const status = readHttpStatus(error);
  if (status === null) return { kind: "later", older: false };
  if (status === 404) return { kind: "later", older: true };
  const refusal = (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) || (status >= 200 && status < 300);
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown }).message === "string"
        ? (error as { message: string }).message
        : "";
  return refusal ? { kind: "refused", why: rawMessage || `HTTP ${status}` } : { kind: "later", older: false };
}

/** Adapts a kernel [`HostStorage`] into a [`DiaryPersistStorage`] suitable for [`createDiaryStore`]. */
export function adaptHostStorageToDiaryPersistStorage(storage: HostStorage): DiaryPersistStorage {
  return {
    getItem(name: string): string | null {
      const value = storage.get<unknown>(name);
      if (value === undefined || value === null) return null;
      return typeof value === "string" ? value : JSON.stringify(value);
    },
    setItem(name: string, value: string): void {
      storage.set(name, value);
    },
    removeItem(name: string): void {
      storage.remove(name);
    },
  };
}

function parsePersistedBook(raw: string | null | undefined): DiaryBook | null {
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return null;
    const candidate =
      isPlainRecord(parsed.state) && isPlainRecord(parsed.state.book)
        ? parsed.state.book
        : "notes" in parsed || "outbox" in parsed || "draft" in parsed || "refused" in parsed
          ? parsed
          : null;
    if (!candidate) return null;
    return {
      notes: Array.isArray(candidate.notes) ? [...(candidate.notes as Note[])] : [...emptyDiaryBook.notes],
      outbox: isPlainRecord(candidate.outbox) ? ({ ...candidate.outbox } as Record<string, Note>) : {},
      refused: isPlainRecord(candidate.refused) ? ({ ...candidate.refused } as Record<string, DiaryRefused>) : {},
      draft: typeof candidate.draft === "string" ? candidate.draft : "",
    };
  } catch {
    return null;
  }
}

function isPromiseLike<T>(value: unknown): value is PromiseLike<T> {
  return typeof value === "object" && value !== null && typeof (value as PromiseLike<T>).then === "function";
}

/**
 * Creates the offline-first, persistent Diary store backed by injected notes transport and storage adapters.
 * Pending outbox changes are replayed sequentially (oldest first) with periodic retries, then reconciled
 * against `GET /api/notes`.
 */
export function createDiaryStore(deps: DiaryDeps): DiaryStore {
  const now = deps.now ?? (() => new Date());
  const retryMs = deps.retryMs ?? RETRY_MS;
  const storageKey = deps.storageKey ?? DIARY_OFFLINE_STORAGE_KEY;
  const setTimer = deps.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = deps.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));

  let running: Promise<NotesPage> | null = null;
  let again = false;
  let timer: unknown = null;
  let hydrated = false;

  const listeners = new Set<(state: DiaryState, prevState: DiaryState) => void>();
  const hydrationListeners = new Set<(state: DiaryState) => void>();

  const persistBook = (book: DiaryBook): void => {
    try {
      const payload = JSON.stringify({ state: { book }, version: DIARY_OFFLINE_STORAGE_VERSION });
      const result = deps.storage.setItem(storageKey, payload);
      if (isPromiseLike(result)) {
        void Promise.resolve(result).catch(() => undefined);
      }
    } catch {
      // Ignore storage quota or serialization errors so local state stays usable.
    }
  };

  let state!: DiaryState;

  const get = (): DiaryState => state;

  const applyState = (
    partial: DiaryState | Partial<DiaryState> | ((current: DiaryState) => DiaryState | Partial<DiaryState>),
    replace = false,
    shouldPersist = true,
  ): void => {
    const nextPartial = typeof partial === "function" ? partial(state) : partial;
    if (Object.is(nextPartial, state)) return;
    const prevState = state;
    const nextState = replace ? (nextPartial as DiaryState) : Object.assign({}, state, nextPartial);
    state = nextState;
    if (shouldPersist && state.book !== prevState.book) {
      persistBook(state.book);
    }
    for (const listener of [...listeners]) {
      listener(state, prevState);
    }
  };

  const set: DiaryStore["setState"] = (partial, replace) => {
    applyState(partial, replace === true, true);
  };

  const mirrorOutboxDiff = (prevOutbox: Record<string, Note>, nextOutbox: Record<string, Note>): void => {
    if ((!deps.onOutboxUpsert && !deps.onOutboxRemove) || prevOutbox === nextOutbox) return;
    for (const [uid, note] of Object.entries(nextOutbox)) {
      if (prevOutbox[uid] !== note) {
        deps.onOutboxUpsert?.(note);
      }
    }
    for (const uid of Object.keys(prevOutbox)) {
      if (!(uid in nextOutbox)) {
        deps.onOutboxRemove?.(uid);
      }
    }
  };

  const change = (next: DiaryBook | null): boolean => {
    if (next === null) return false;
    const prevOutbox = get().book.outbox;
    set({ book: next });
    mirrorOutboxDiff(prevOutbox, next.outbox);
    return true;
  };

  /** One pass: pending outbox changes one by one, then refresh the server diary snapshot. */
  const pass = async (): Promise<NotesPage> => {
    for (const send of toSend(get().book)) {
      let outcome: DiarySendOutcome;
      let failure: unknown = null;
      try {
        const saved = await deps.notes.save(send);
        outcome = { kind: "taken", note: saved.note ?? null };
      } catch (cause) {
        failure = cause;
        outcome = outcomeOf(cause);
      }
      if (outcome.kind === "later") {
        if (outcome.older) set({ older: true });
        if (outcome.older || isUnreachableHttpError(failure)) throw failure;
        break;
      }
      if (outcome.kind === "taken") change(markDiaryNoteSent(get().book, send, outcome.note));
      else if (change(markDiaryNoteRefused(get().book, send, outcome.why))) set({ problem: notSaved(outcome.why) });
    }
    try {
      const page = await deps.notes.list();
      change(takeDiaryNotes(get().book, page.notes));
      set({ older: false });
      return page;
    } catch (cause) {
      if (isOlderServer(cause)) set({ older: true });
      throw cause;
    }
  };

  const schedule = (): void => {
    if (timer !== null) clearTimer(timer);
    timer = hasUnsent(get().book)
      ? setTimer(() => {
          timer = null;
          get().kick();
        }, retryMs)
      : null;
  };

  const initialState: DiaryState = {
    book: emptyDiaryBook,
    problem: null,
    older: false,
    save: (text, editing = null) => {
      if (!change(saveDiaryNote(get().book, text, editing, { uid: deps.newId(), now: now() }))) return false;
      set({ problem: null });
      get().kick();
      return true;
    },
    remove: (uid) => {
      get().save("", uid);
    },
    keepDraft: (draft) => {
      change(setDraft(get().book, draft));
    },
    dismissProblem: () => set({ problem: null }),
    sync: () => {
      if (running) {
        again = true;
        return running;
      }
      const run = async (): Promise<NotesPage> => {
        try {
          let page: NotesPage;
          do {
            again = false;
            page = await pass();
          } while (again);
          return page;
        } finally {
          running = null;
          schedule();
        }
      };
      running = run();
      return running;
    },
    kick: () => {
      void get()
        .sync()
        .catch(() => undefined);
    },
    forgetServer: () => {
      const { book } = get();
      set({ book: { ...book, notes: [] }, problem: null, older: false });
    },
  };

  state = initialState;

  const finishHydration = (raw: string | null | undefined, failed: boolean): void => {
    if (!failed) {
      const restored = parsePersistedBook(raw);
      if (restored) {
        applyState({ book: restored }, false, false);
      }
      if (deps.onOutboxUpsert) {
        for (const note of Object.values(state.book.outbox)) {
          deps.onOutboxUpsert(note);
        }
      }
    }
    hydrated = true;
    for (const listener of [...hydrationListeners]) {
      listener(state);
    }
  };

  const rehydrate = (): Promise<void> => {
    let rawOrPromise: string | null | Promise<string | null>;
    try {
      rawOrPromise = deps.storage.getItem(storageKey);
    } catch {
      finishHydration(null, true);
      return Promise.resolve();
    }
    if (isPromiseLike<string | null>(rawOrPromise)) {
      return Promise.resolve(rawOrPromise).then(
        (raw) => {
          finishHydration(raw, false);
        },
        () => {
          finishHydration(null, true);
        },
      );
    }
    finishHydration(rawOrPromise, false);
    return Promise.resolve();
  };

  rehydrate().catch(() => undefined);

  return {
    getState: get,
    getInitialState: () => initialState,
    setState: set,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    persist: {
      rehydrate,
      onFinishHydration(listener) {
        hydrationListeners.add(listener);
        return () => {
          hydrationListeners.delete(listener);
        };
      },
      hasHydrated: () => hydrated,
    },
  };
}

/** Creates a deduplicating, generation-guarded store for Diary notes. */
export function createDiaryNotesStore(getHttp?: () => HostHttpClient | undefined): DiaryNotesStore {
  let snapshot: DiaryNotesSnapshot = INITIAL_SNAPSHOT;
  let lastClient: HostHttpClient | null = null;
  let inFlight: Promise<void> | null = null;
  let generation = 0;
  let dataVersion = 0;
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of [...listeners]) {
      listener();
    }
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const getSnapshot = (): DiaryNotesSnapshot => snapshot;

  const shouldFetch = (http: HostHttpClient): boolean => lastClient !== http || (!snapshot.loaded && !snapshot.loading && !snapshot.error);

  const reset = (): void => {
    generation += 1;
    dataVersion += 1;
    lastClient = null;
    inFlight = null;
    snapshot = INITIAL_SNAPSHOT;
    emit();
  };

  const upsertNote = (note: Note): void => {
    dataVersion += 1;
    const exists = snapshot.notes.some((item) => item.uid === note.uid);
    const updated = exists ? snapshot.notes.map((item) => (item.uid === note.uid ? note : item)) : [note, ...snapshot.notes];
    snapshot = {
      ...snapshot,
      notes: sortDiaryNotesNewestFirst(updated),
      loaded: true,
    };
    emit();
  };

  const removeNote = (uid: string): void => {
    if (!snapshot.notes.some((item) => item.uid === uid)) return;
    dataVersion += 1;
    snapshot = {
      ...snapshot,
      notes: snapshot.notes.filter((item) => item.uid !== uid),
    };
    emit();
  };

  const refresh = (httpOverride?: HostHttpClient, signal?: AbortSignal): Promise<void> => {
    const http = httpOverride ?? getHttp?.();
    if (!http) {
      return Promise.resolve();
    }
    if (lastClient !== http) {
      generation += 1;
      lastClient = http;
      inFlight = null;
    }
    if (inFlight) {
      return inFlight;
    }

    generation += 1;
    const requestGen = generation;
    const requestDataVersion = dataVersion;
    snapshot = { ...snapshot, loading: true, error: null };
    emit();

    let request: Promise<NotesPage>;
    try {
      request = createDiaryClient(http).list(signal);
    } catch (err: unknown) {
      request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
    }

    const pending = request
      .then((page) => {
        if (requestGen !== generation) return;
        inFlight = null;
        if (requestDataVersion !== dataVersion) {
          snapshot = { ...snapshot, loading: false, error: null };
        } else {
          snapshot = { notes: sortDiaryNotesNewestFirst(page.notes), loaded: true, loading: false, error: null };
        }
        emit();
      })
      .catch((err: unknown) => {
        if (requestGen !== generation) return;
        inFlight = null;
        snapshot = {
          ...snapshot,
          loading: false,
          error: err instanceof Error && err.message.length > 0 ? err.message : FALLBACK_ERROR_MESSAGE,
        };
        emit();
      });

    inFlight = pending;
    return pending;
  };

  return {
    subscribe,
    getSnapshot,
    shouldFetch,
    refresh,
    upsertNote,
    removeNote,
    reset,
  };
}
