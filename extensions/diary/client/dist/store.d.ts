import type { Note } from "@opensecond/api-types";
import type { HostHttpClient, HostStorage } from "@opensecond/client-kernel";
import { type DiaryBook } from "./model.js";
/** Storage key used for offline preview Diary books. */
export declare const DIARY_PREVIEW_STORAGE_KEY = "opensecond.diary.preview.v1";
/** Storage key used for live offline-first Diary books. */
export declare const DIARY_LIVE_STORAGE_KEY = "opensecond.diary.live.v1";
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
/** Creates a deduplicating, generation-guarded store for Diary notes. */
export declare function createDiaryNotesStore(getHttp?: () => HostHttpClient | undefined): DiaryNotesStore;
