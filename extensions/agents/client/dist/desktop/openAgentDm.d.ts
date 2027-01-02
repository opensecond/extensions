import type { AgentDmRequest, AgentDmResponse, AgentRow, SpinOutThreadRequest } from "@opensecond/api-types";
export interface OpenAgentDmOptions {
    spinOutThread?: SpinOutThreadRequest;
    message?: string;
}
/** Host adapter interface required by {@link openOrCreateAgentDm}. */
export interface OpenAgentDmHost {
    readonly preview?: boolean;
    readonly openDm?: (agentId: string, request?: AgentDmRequest) => Promise<AgentDmResponse>;
    readonly openRoom: (roomId: number) => void;
    readonly openThread?: (target: {
        kind: "threadRoom";
        threadRoomId: number;
        hostRoomId?: number;
    }) => void;
    readonly refreshRoomState?: (roomId?: number) => Promise<void>;
}
/**
 * Opens an Agent's private 1:1 `direct` DM room, lazily calling `POST /api/agents/{id}/dm`
 * when `dmRoomId` is null or when spinning out a bounded Thread under the DM.
 */
export declare function openOrCreateAgentDm(host: OpenAgentDmHost, agent: Pick<AgentRow, "id" | "name" | "dmRoomId" | "room">, options?: OpenAgentDmOptions): Promise<AgentDmResponse | null>;
