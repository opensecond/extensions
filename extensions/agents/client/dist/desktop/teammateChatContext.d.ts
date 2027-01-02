export interface TeammateChatContext {
    kind: "adjust" | "create";
    agentId?: string;
    agentName?: string;
    spaceName: string;
}
export declare function setTeammateChatContext(roomId: number, ctx: TeammateChatContext): void;
export declare function clearTeammateChatContext(roomId: number): void;
export declare function resetTeammateChatContexts(): void;
export declare function getTeammateChatContext(roomId: number): TeammateChatContext | null;
export declare function useTeammateChatContext(roomId: number): TeammateChatContext | null;
