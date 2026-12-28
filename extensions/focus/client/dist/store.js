import { createFocusClient } from "./api.js";
import { previewFocusState } from "./model.js";
/**
 * Creates a platform-neutral store holding one copy of each room's Focus state, with per-room in-flight fetch
 * deduplication, generation-based reset invalidation, and optional preview-mode seeding.
 */
export function createFocusRoomStore(getHttp, options = {}) {
    const byRoom = new Map();
    const inFlight = new Map();
    const roomVersions = new Map();
    const listeners = new Set();
    let generation = 0;
    const isPreview = () => options.preview?.() ?? false;
    const emit = () => {
        for (const listener of listeners) {
            listener();
        }
    };
    const bumpRoomVersion = (roomId) => {
        roomVersions.set(roomId, (roomVersions.get(roomId) ?? 0) + 1);
    };
    const publishRoomState = (roomId, state) => {
        if (state !== null) {
            if (Object.is(byRoom.get(roomId), state))
                return;
            byRoom.set(roomId, state);
            bumpRoomVersion(roomId);
            emit();
            return;
        }
        if (byRoom.delete(roomId)) {
            bumpRoomVersion(roomId);
            emit();
        }
    };
    const refreshRoom = (roomId, signal) => {
        if (isPreview()) {
            const existing = byRoom.get(roomId);
            if (existing !== undefined) {
                return Promise.resolve(existing);
            }
            const seeded = previewFocusState(roomId);
            publishRoomState(roomId, seeded);
            return Promise.resolve(seeded);
        }
        const active = inFlight.get(roomId);
        if (active !== undefined) {
            return active;
        }
        const http = getHttp();
        if (!http) {
            return Promise.resolve(byRoom.get(roomId) ?? null);
        }
        const reqGen = generation;
        const reqRoomVer = roomVersions.get(roomId) ?? 0;
        const task = createFocusClient(http)
            .getState(roomId, signal)
            .then((next) => {
            if (reqGen !== generation)
                return null;
            if ((roomVersions.get(roomId) ?? 0) !== reqRoomVer)
                return byRoom.get(roomId) ?? null;
            if (!Object.is(byRoom.get(roomId), next)) {
                byRoom.set(roomId, next);
                emit();
            }
            return next;
        })
            .catch(() => (reqGen !== generation ? null : (byRoom.get(roomId) ?? null)))
            .finally(() => {
            if (inFlight.get(roomId) === task) {
                inFlight.delete(roomId);
            }
        });
        inFlight.set(roomId, task);
        return task;
    };
    const ensureRoomLoaded = (roomId) => {
        if (isPreview()) {
            if (!byRoom.has(roomId)) {
                publishRoomState(roomId, previewFocusState(roomId));
            }
            return;
        }
        if (byRoom.has(roomId) || inFlight.has(roomId)) {
            return;
        }
        refreshRoom(roomId).catch(() => undefined);
    };
    const reset = () => {
        generation += 1;
        byRoom.clear();
        inFlight.clear();
        roomVersions.clear();
        emit();
    };
    const getLoadedRoomIds = () => [...byRoom.keys()];
    const refreshAllLoaded = async (signal) => {
        const roomIds = [...byRoom.keys()];
        await Promise.all(roomIds.map((roomId) => refreshRoom(roomId, signal)));
    };
    return {
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        getRoomState(roomId) {
            return byRoom.get(roomId) ?? null;
        },
        publishRoomState,
        refreshRoom,
        ensureRoomLoaded,
        reset,
        getLoadedRoomIds,
        refreshAllLoaded,
    };
}
