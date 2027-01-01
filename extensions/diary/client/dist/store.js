import { createDiaryClient } from "./api.js";
import { createPreviewDiaryNotes, emptyDiaryBook, hasUnsent, markDiaryNoteRefused, markDiaryNoteSent, notSaved, saveDiaryNote, setDraft, sortDiaryNotesNewestFirst, takeDiaryNotes, toSend, } from "./model.js";
/** Storage key used for offline preview Diary books. */
export const DIARY_PREVIEW_STORAGE_KEY = "opensecond.diary.preview.v1";
/** Storage key used for live offline-first Diary books. */
export const DIARY_LIVE_STORAGE_KEY = "opensecond.diary.live.v1";
/** Storage key used by the persistent offline-first [`DiaryStore`]. */
export const DIARY_OFFLINE_STORAGE_KEY = "opensecond.diary";
const DIARY_OFFLINE_STORAGE_VERSION = 1;
/** How long to wait before sending again what the server could not take. */
export const RETRY_MS = 30_000;
const INITIAL_SNAPSHOT = Object.freeze({
    notes: Object.freeze([]),
    loaded: false,
    loading: false,
    error: null,
});
const FALLBACK_ERROR_MESSAGE = "Failed to load Diary notes";
function keyForMode(isPreview) {
    return isPreview ? DIARY_PREVIEW_STORAGE_KEY : DIARY_LIVE_STORAGE_KEY;
}
function isPlainRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function sanitizeBook(raw, isPreview) {
    const defaultNotes = () => (isPreview ? createPreviewDiaryNotes() : []);
    if (!isPlainRecord(raw)) {
        return { notes: defaultNotes(), outbox: {}, refused: {}, draft: "" };
    }
    const notes = Array.isArray(raw.notes) ? raw.notes : defaultNotes();
    const outbox = isPlainRecord(raw.outbox) ? { ...raw.outbox } : {};
    const refused = isPlainRecord(raw.refused) ? { ...raw.refused } : {};
    const draft = typeof raw.draft === "string" ? raw.draft : "";
    return { notes: [...notes], outbox, refused, draft };
}
/** Creates a zero-global [`DiaryBook`] persistence wrapper backed by injected [`HostStorage`]. */
export function createDiaryBookStorage(storage) {
    return {
        load(isPreview = false) {
            try {
                const stored = storage.get(keyForMode(isPreview));
                if (stored === undefined) {
                    return { notes: isPreview ? createPreviewDiaryNotes() : [], outbox: {}, refused: {}, draft: "" };
                }
                const parsed = typeof stored === "string" ? JSON.parse(stored) : stored;
                return sanitizeBook(parsed, isPreview);
            }
            catch {
                return { notes: isPreview ? createPreviewDiaryNotes() : [], outbox: {}, refused: {}, draft: "" };
            }
        },
        save(book, isPreview = false) {
            try {
                storage.set(keyForMode(isPreview), {
                    notes: book.notes,
                    outbox: book.outbox,
                    refused: book.refused,
                    draft: book.draft,
                });
            }
            catch {
                // Ignore storage quota or serialization errors.
            }
        },
        clear(isPreview = false) {
            storage.remove(keyForMode(isPreview));
        },
    };
}
/** Returns `true` when an error represents an older server without the Diary endpoints (HTTP 404/405/501). */
export function isOlderDiaryServerError(error) {
    if (!isPlainRecord(error))
        return false;
    const status = error.status;
    return status === 404 || status === 405 || status === 501;
}
function readHttpStatus(error) {
    if (typeof error !== "object" || error === null)
        return null;
    const status = error.status;
    return typeof status === "number" && Number.isFinite(status) ? status : null;
}
function isUnreachableHttpError(error) {
    if (typeof error !== "object" || error === null)
        return false;
    const record = error;
    return record.unreachable === true || record.status === 0;
}
/** Whether `error` says the server has no diary: a 404 from a server on older code. */
export const isOlderServer = (error) => readHttpStatus(error) === 404;
/**
 * Classifies a failed note save into a permanent refusal or a retryable deferment.
 * Timeouts, rate limits, and lapsed auth retry later; 404 marks an older server without the diary;
 * any other 4xx (or an `ok: false` 2xx error) is treated as a permanent refusal.
 */
export function outcomeOf(error) {
    const status = readHttpStatus(error);
    if (status === null)
        return { kind: "later", older: false };
    if (status === 404)
        return { kind: "later", older: true };
    const refusal = (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) || (status >= 200 && status < 300);
    const rawMessage = error instanceof Error
        ? error.message
        : typeof error.message === "string"
            ? error.message
            : "";
    return refusal ? { kind: "refused", why: rawMessage || `HTTP ${status}` } : { kind: "later", older: false };
}
/** Adapts a kernel [`HostStorage`] into a [`DiaryPersistStorage`] suitable for [`createDiaryStore`]. */
export function adaptHostStorageToDiaryPersistStorage(storage) {
    return {
        getItem(name) {
            const value = storage.get(name);
            if (value === undefined || value === null)
                return null;
            return typeof value === "string" ? value : JSON.stringify(value);
        },
        setItem(name, value) {
            storage.set(name, value);
        },
        removeItem(name) {
            storage.remove(name);
        },
    };
}
function parsePersistedBook(raw) {
    if (typeof raw !== "string" || raw.length === 0)
        return null;
    try {
        const parsed = JSON.parse(raw);
        if (!isPlainRecord(parsed))
            return null;
        const candidate = isPlainRecord(parsed.state) && isPlainRecord(parsed.state.book)
            ? parsed.state.book
            : "notes" in parsed || "outbox" in parsed || "draft" in parsed || "refused" in parsed
                ? parsed
                : null;
        if (!candidate)
            return null;
        return {
            notes: Array.isArray(candidate.notes) ? [...candidate.notes] : [...emptyDiaryBook.notes],
            outbox: isPlainRecord(candidate.outbox) ? { ...candidate.outbox } : {},
            refused: isPlainRecord(candidate.refused) ? { ...candidate.refused } : {},
            draft: typeof candidate.draft === "string" ? candidate.draft : "",
        };
    }
    catch {
        return null;
    }
}
function isPromiseLike(value) {
    return typeof value === "object" && value !== null && typeof value.then === "function";
}
/**
 * Creates the offline-first, persistent Diary store backed by injected notes transport and storage adapters.
 * Pending outbox changes are replayed sequentially (oldest first) with periodic retries, then reconciled
 * against `GET /api/notes`.
 */
export function createDiaryStore(deps) {
    const now = deps.now ?? (() => new Date());
    const retryMs = deps.retryMs ?? RETRY_MS;
    const storageKey = deps.storageKey ?? DIARY_OFFLINE_STORAGE_KEY;
    const setTimer = deps.setTimer ?? ((run, ms) => setTimeout(run, ms));
    const clearTimer = deps.clearTimer ?? ((handle) => clearTimeout(handle));
    let running = null;
    let again = false;
    let timer = null;
    let hydrated = false;
    const listeners = new Set();
    const hydrationListeners = new Set();
    const persistBook = (book) => {
        try {
            const payload = JSON.stringify({ state: { book }, version: DIARY_OFFLINE_STORAGE_VERSION });
            const result = deps.storage.setItem(storageKey, payload);
            if (isPromiseLike(result)) {
                void Promise.resolve(result).catch(() => undefined);
            }
        }
        catch {
            // Ignore storage quota or serialization errors so local state stays usable.
        }
    };
    let state;
    const get = () => state;
    const applyState = (partial, replace = false, shouldPersist = true) => {
        const nextPartial = typeof partial === "function" ? partial(state) : partial;
        if (Object.is(nextPartial, state))
            return;
        const prevState = state;
        const nextState = replace ? nextPartial : Object.assign({}, state, nextPartial);
        state = nextState;
        if (shouldPersist && state.book !== prevState.book) {
            persistBook(state.book);
        }
        for (const listener of [...listeners]) {
            listener(state, prevState);
        }
    };
    const set = (partial, replace) => {
        applyState(partial, replace === true, true);
    };
    const mirrorOutboxDiff = (prevOutbox, nextOutbox) => {
        if ((!deps.onOutboxUpsert && !deps.onOutboxRemove) || prevOutbox === nextOutbox)
            return;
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
    const change = (next) => {
        if (next === null)
            return false;
        const prevOutbox = get().book.outbox;
        set({ book: next });
        mirrorOutboxDiff(prevOutbox, next.outbox);
        return true;
    };
    /** One pass: pending outbox changes one by one, then refresh the server diary snapshot. */
    const pass = async () => {
        for (const send of toSend(get().book)) {
            let outcome;
            let failure = null;
            try {
                const saved = await deps.notes.save(send);
                outcome = { kind: "taken", note: saved.note ?? null };
            }
            catch (cause) {
                failure = cause;
                outcome = outcomeOf(cause);
            }
            if (outcome.kind === "later") {
                if (outcome.older)
                    set({ older: true });
                if (outcome.older || isUnreachableHttpError(failure))
                    throw failure;
                break;
            }
            if (outcome.kind === "taken")
                change(markDiaryNoteSent(get().book, send, outcome.note));
            else if (change(markDiaryNoteRefused(get().book, send, outcome.why)))
                set({ problem: notSaved(outcome.why) });
        }
        try {
            const page = await deps.notes.list();
            change(takeDiaryNotes(get().book, page.notes));
            set({ older: false });
            return page;
        }
        catch (cause) {
            if (isOlderServer(cause))
                set({ older: true });
            throw cause;
        }
    };
    const schedule = () => {
        if (timer !== null)
            clearTimer(timer);
        timer = hasUnsent(get().book)
            ? setTimer(() => {
                timer = null;
                get().kick();
            }, retryMs)
            : null;
    };
    const initialState = {
        book: emptyDiaryBook,
        problem: null,
        older: false,
        save: (text, editing = null) => {
            if (!change(saveDiaryNote(get().book, text, editing, { uid: deps.newId(), now: now() })))
                return false;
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
            const run = async () => {
                try {
                    let page;
                    do {
                        again = false;
                        page = await pass();
                    } while (again);
                    return page;
                }
                finally {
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
    const finishHydration = (raw, failed) => {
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
    const rehydrate = () => {
        let rawOrPromise;
        try {
            rawOrPromise = deps.storage.getItem(storageKey);
        }
        catch {
            finishHydration(null, true);
            return Promise.resolve();
        }
        if (isPromiseLike(rawOrPromise)) {
            return Promise.resolve(rawOrPromise).then((raw) => {
                finishHydration(raw, false);
            }, () => {
                finishHydration(null, true);
            });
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
export function createDiaryNotesStore(getHttp) {
    let snapshot = INITIAL_SNAPSHOT;
    let lastClient = null;
    let inFlight = null;
    let generation = 0;
    let dataVersion = 0;
    const listeners = new Set();
    const emit = () => {
        for (const listener of [...listeners]) {
            listener();
        }
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };
    const getSnapshot = () => snapshot;
    const shouldFetch = (http) => lastClient !== http || (!snapshot.loaded && !snapshot.loading && !snapshot.error);
    const reset = () => {
        generation += 1;
        dataVersion += 1;
        lastClient = null;
        inFlight = null;
        snapshot = INITIAL_SNAPSHOT;
        emit();
    };
    const upsertNote = (note) => {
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
    const removeNote = (uid) => {
        if (!snapshot.notes.some((item) => item.uid === uid))
            return;
        dataVersion += 1;
        snapshot = {
            ...snapshot,
            notes: snapshot.notes.filter((item) => item.uid !== uid),
        };
        emit();
    };
    const refresh = (httpOverride, signal) => {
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
        let request;
        try {
            request = createDiaryClient(http).list(signal);
        }
        catch (err) {
            request = Promise.reject(err instanceof Error ? err : new Error(FALLBACK_ERROR_MESSAGE));
        }
        const pending = request
            .then((page) => {
            if (requestGen !== generation)
                return;
            inFlight = null;
            if (requestDataVersion !== dataVersion) {
                snapshot = { ...snapshot, loading: false, error: null };
            }
            else {
                snapshot = { notes: sortDiaryNotesNewestFirst(page.notes), loaded: true, loading: false, error: null };
            }
            emit();
        })
            .catch((err) => {
            if (requestGen !== generation)
                return;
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
