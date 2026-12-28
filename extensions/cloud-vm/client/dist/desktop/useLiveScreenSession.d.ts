import type { ScreenControlState, ScreenSessionSnapshot } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import { type LiveScreenTransportCallbacks } from "../api.js";
export type LiveScreenStatus = "idle" | "connecting" | "connected" | "disconnected" | "error";
export interface LiveScreenSessionState {
    status: LiveScreenStatus;
    session: ScreenSessionSnapshot | null;
    controlState: ScreenControlState;
    transport: string;
    tokenRedeemed: boolean;
    answerReceived: boolean;
    remoteStream: MediaStream | null;
    error: string | null;
    busy: boolean;
    takeOver: () => Promise<void>;
    handBack: () => Promise<void>;
    disconnect: () => Promise<void>;
}
/** Manages a Selkies WebRTC Live Screen session over `HostHttpClient` or injected transport callbacks. */
export declare function useLiveScreenSession(http: HostHttpClient | null, vmId: string | null, active: boolean, callbacks?: LiveScreenTransportCallbacks): LiveScreenSessionState;
