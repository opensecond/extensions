import type { FocusRoomStateResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel/host";
/** Shared room-scoped Focus state provider exposed to host rails and work strips. */
export interface RoomFocusStateProvider {
    subscribe(listener: () => void): () => void;
    getRoomState(roomId: number): FocusRoomStateResponse | null;
    publishRoomState(roomId: number, state: FocusRoomStateResponse | null): void;
    refreshRoom(roomId: number, signal?: AbortSignal): Promise<FocusRoomStateResponse | null>;
    ensureRoomLoaded(roomId: number): void;
    reset(): void;
    readonly getLoadedRoomIds?: () => readonly number[];
    readonly refreshAllLoaded?: (signal?: AbortSignal) => Promise<void>;
}
/** Configuration options for [`createFocusRoomStore`]. */
export interface FocusRoomStoreOptions {
    readonly preview?: () => boolean;
}
/**
 * Creates a platform-neutral store holding one copy of each room's Focus state, with per-room in-flight fetch
 * deduplication, generation-based reset invalidation, and optional preview-mode seeding.
 */
export declare function createFocusRoomStore(getHttp: () => HostHttpClient | undefined, options?: FocusRoomStoreOptions): RoomFocusStateProvider;
