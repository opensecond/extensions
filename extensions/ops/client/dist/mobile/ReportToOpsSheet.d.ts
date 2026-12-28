import type { ChatMsg, CreateOpsReportRequest, CreateOpsReportResponse, OpsClientTelemetry, OpsReportPreviewResponse } from "@opensecond/api-types";
import type { HostHttpClient, HostUiBridge } from "@opensecond/client-kernel";
import { type OpsDigestBridge, type OpsOutboxEntry, type OpsOutboxPayload } from "../model.js";
import type { OpsMobileUiKit } from "./types.js";
export interface ReportToOpsSheetProps {
    message: ChatMsg | null;
    roomId: number;
    roomName?: string;
    spaceName?: string;
    localEntry?: OpsOutboxEntry | null;
    previousReportId?: number | null;
    noInternet: boolean;
    serverUnreachable: boolean;
    onFallback: boolean;
    http?: HostHttpClient | null;
    ui: OpsMobileUiKit;
    hostUi?: Pick<HostUiBridge, "notify">;
    digest: OpsDigestBridge;
    telemetry?: OpsClientTelemetry | null;
    collectTelemetry?: (opts: {
        noInternet: boolean;
        serverUnreachable: boolean;
        onFallback: boolean;
    }) => OpsClientTelemetry;
    previewReport?: (messageId: number) => Promise<OpsReportPreviewResponse>;
    createReport?: (request: CreateOpsReportRequest) => Promise<CreateOpsReportResponse>;
    onHoldOpsReport?: (clientId: string, held: boolean) => void;
    onEnqueueOpsReport?: (payload: OpsOutboxPayload) => void;
    onUpdateAndResendOpsReport?: (clientId: string, payload: OpsOutboxPayload) => void;
    onDiscardOpsReport?: (clientId: string) => void;
    onRecordOpsReportSent?: (roomId: number, messageId: number, response: CreateOpsReportResponse) => void;
    onClose: () => void;
    onJumpToRoomMessage: (roomId: number, messageId: number) => void;
    onAlreadyReported?: (targetRoomId: number, reportMessageId: number) => void;
}
/** Platform-neutral Mobile confirmation sheet for reporting a message to `#ops`. */
export declare function ReportToOpsSheet(props: ReportToOpsSheetProps): import("react").JSX.Element | null;
