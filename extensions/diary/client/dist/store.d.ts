import type { Note } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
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
/** Creates a deduplicating, generation-guarded store for Diary notes. */
export declare function createDiaryNotesStore(getHttp?: () => HostHttpClient | undefined): DiaryNotesStore;
