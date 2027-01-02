import { useSyncExternalStore } from "react";
const byRoom = new Map();
const listeners = new Set();
const emit = () => {
    for (const listener of listeners)
        listener();
};
const subscribe = (listener) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
export function setTeammateChatContext(roomId, ctx) {
    byRoom.set(roomId, ctx);
    emit();
}
export function clearTeammateChatContext(roomId) {
    if (!byRoom.delete(roomId))
        return;
    emit();
}
export function resetTeammateChatContexts() {
    byRoom.clear();
    emit();
}
export function getTeammateChatContext(roomId) {
    return byRoom.get(roomId) ?? null;
}
export function useTeammateChatContext(roomId) {
    return useSyncExternalStore(subscribe, () => byRoom.get(roomId) ?? null, () => byRoom.get(roomId) ?? null);
}
