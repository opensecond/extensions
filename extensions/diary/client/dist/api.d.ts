import type { NoteSave, NoteSaved, NotesPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Creates a typed, zero-I/O Diary API client backed by the host-injected HTTP port. */
export declare function createDiaryClient(http: HostHttpClient): {
    list(signal?: AbortSignal): Promise<NotesPage>;
    save(note: NoteSave): Promise<NoteSaved>;
};
/** Typed Diary API client returned by [`createDiaryClient`]. */
export type DiaryClient = ReturnType<typeof createDiaryClient>;
