import type { Note, NoteSave, NoteSaved, NotesPage } from "@opensecond/api-types";
import type { HostHttpClient, HostStorage } from "@opensecond/client-kernel";
import { type DiaryBook } from "./model.js";
/** Storage key used for offline preview Diary books. */
export declare const DIARY_PREVIEW_STORAGE_KEY = "opensecond.diary.preview.v1";
/** Storage key used for live offline-first Diary books. */
export declare const DIARY_LIVE_STORAGE_KEY = "opensecond.diary.live.v1";
/** Storage key used by the persistent offline-first [`DiaryStore`]. */
export declare const DIARY_OFFLINE_STORAGE_KEY = "opensecond.diary";
/** How long to wait before sending again what the server could not take. */
export declare const RETRY_MS = 30000;
/** What became of a note sent to the server. */
export type DiarySendOutcome = 
/** It took it, keeping this copy (`null` for a deletion). */
{
    readonly kind: "taken";
    readonly note: Note | null;
}
/** It refused it for good (it will never take that note), saying why. */
 | {
    readonly kind: "refused";
    readonly why: string;
}
/** It could not be asked, or may take it later: it is tried again. `older`: a server without the diary. */
 | {
    readonly kind: "later";
    readonly older: boolean;
};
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
/** Creates a zero-global [`DiaryBook`] persistence wrapper backed by injected [`HostStorage`]. */
export declare function createDiaryBookStorage(storage: HostStorage): DiaryBookStorage;
/** Returns `true` when an error represents an older server without the Diary endpoints (HTTP 404/405/501). */
export declare function isOlderDiaryServerError(error: unknown): boolean;
/** Whether `error` says the server has no diary: a 404 from a server on older code. */
export declare const isOlderServer: (error: unknown) => boolean;
/**
 * Classifies a failed note save into a permanent refusal or a retryable deferment.
 * Timeouts, rate limits, and lapsed auth retry later; 404 marks an older server without the diary;
 * any other 4xx (or an `ok: false` 2xx error) is treated as a permanent refusal.
 */
export declare function outcomeOf(error: unknown): DiarySendOutcome;
/** Adapts a kernel [`HostStorage`] into a [`DiaryPersistStorage`] suitable for [`createDiaryStore`]. */
export declare function adaptHostStorageToDiaryPersistStorage(storage: HostStorage): DiaryPersistStorage;
/**
 * Creates the offline-first, persistent Diary store backed by injected notes transport and storage adapters.
 * Pending outbox changes are replayed sequentially (oldest first) with periodic retries, then reconciled
 * against `GET /api/notes`.
 */
export declare function createDiaryStore(deps: DiaryDeps): DiaryStore;
/** Creates a deduplicating, generation-guarded store for Diary notes. */
export declare function createDiaryNotesStore(getHttp?: () => HostHttpClient | undefined): DiaryNotesStore;
