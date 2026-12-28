import type { FocusConfigUpdate, FocusConfigView, FocusFrameActionRequest, FocusRoomStateResponse, FocusStepMutationRequest, FocusSummaryResponse } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel/host";
/** Creates a typed HTTP client for `/api/plugins/focus/*` backed by a host-injected [`HostHttpClient`]. */
export declare function createFocusClient(http: HostHttpClient): {
    getState(room?: number, signal?: AbortSignal): Promise<FocusRoomStateResponse>;
    getSummary(signal?: AbortSignal): Promise<FocusSummaryResponse>;
    getConfig(signal?: AbortSignal): Promise<FocusConfigView>;
    setConfig(update: FocusConfigUpdate): Promise<FocusConfigView>;
    mutateFrame(request: FocusFrameActionRequest): Promise<FocusRoomStateResponse>;
    mutateStep(request: FocusStepMutationRequest): Promise<FocusRoomStateResponse>;
};
/** Typed client interface returned by [`createFocusClient`]. */
export type FocusClient = ReturnType<typeof createFocusClient>;
