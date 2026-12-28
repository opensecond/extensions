import type { ChatMsg, CreateOpsReportRequest, CreateOpsReportResponse, OpsClientTelemetry, OpsReportPreviewResponse } from "@opensecond/api-types";
import type { HostHttpClient, HostUiBridge } from "@opensecond/client-kernel";
import { type OpsDigestBridge, type OpsOutboxEntry, type OpsOutboxPayload } from "../model.js";
export type OpsConnectionMode = "live" | "preview" | "no_internet" | "offline" | "degraded";
export interface ReportToOpsDialogProps {
    message: ChatMsg | null;
    roomId?: number;
    roomName?: string;
    spaceName?: string;
    localEntry?: OpsOutboxEntry | null;
    previousReportId?: number | null;
    connectionMode: OpsConnectionMode;
    activeRoomId?: number;
    ownerName?: string | null;
    http?: HostHttpClient | null;
    ui?: Pick<HostUiBridge, "notify">;
    digest: OpsDigestBridge;
    telemetry?: OpsClientTelemetry | null;
    appVersion?: string;
    collectTelemetry?: (connectionMode: OpsConnectionMode, appVersion?: string) => OpsClientTelemetry;
    previewReport?: (messageId: number) => Promise<OpsReportPreviewResponse>;
    createReport?: (request: CreateOpsReportRequest) => Promise<CreateOpsReportResponse>;
    onJumpToMessage?: (roomId: number, messageId: number) => Promise<boolean>;
    onReportSent?: (roomId: number, messageId: number, response: CreateOpsReportResponse) => void;
    onEnqueueOffline?: (payload: OpsOutboxPayload) => void;
    onUpdateAndResendOffline?: (messageId: number, payload: OpsOutboxPayload) => void;
    onDiscardOffline?: (messageId: number) => void;
    onHoldReport?: (messageId: number, held: boolean) => void;
    onDrainOutbox?: () => Promise<void> | void;
    onClose: () => void;
}
/** Pure React DOM confirmation dialog showing exact content sent to `#ops`, expandable detail chips, offline queue, and 409 review UX. */
export declare function ReportToOpsDialog({ message, roomId, roomName, spaceName, localEntry, previousReportId, connectionMode, activeRoomId, ownerName, http, ui, digest, telemetry: injectedTelemetry, appVersion, collectTelemetry, previewReport, createReport, onJumpToMessage, onReportSent, onEnqueueOffline, onUpdateAndResendOffline, onDiscardOffline, onHoldReport, onDrainOutbox, onClose, }: ReportToOpsDialogProps): import("react").JSX.Element | null;
