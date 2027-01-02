import { useSyncExternalStore } from "react";

export interface TeammateChatContext {
  kind: "adjust" | "create";
  agentId?: string;
  agentName?: string;
  spaceName: string;
}

const byRoom = new Map<number, TeammateChatContext>();
const listeners = new Set<() => void>();

const emit = () => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function setTeammateChatContext(roomId: number, ctx: TeammateChatContext): void {
  byRoom.set(roomId, ctx);
  emit();
}

export function clearTeammateChatContext(roomId: number): void {
  if (!byRoom.delete(roomId)) return;
  emit();
}

export function resetTeammateChatContexts(): void {
  byRoom.clear();
  emit();
}

export function getTeammateChatContext(roomId: number): TeammateChatContext | null {
  return byRoom.get(roomId) ?? null;
}

export function useTeammateChatContext(roomId: number): TeammateChatContext | null {
  return useSyncExternalStore(
    subscribe,
    () => byRoom.get(roomId) ?? null,
    () => byRoom.get(roomId) ?? null,
  );
}
