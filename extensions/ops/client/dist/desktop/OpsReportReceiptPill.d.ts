import type { OpsReportReceiptBlock } from "@opensecond/api-types";
import type { HostUiBridge } from "@opensecond/client-kernel";
import type { OpsOutboxEntry } from "../model.js";
export interface OpsReportReceiptPillProps {
    receipt?: OpsReportReceiptBlock | null;
    localEntry?: OpsOutboxEntry | null;
    serverUnreachable?: boolean;
    align?: "start" | "end";
    ui?: Pick<HostUiBridge, "notify">;
    onJumpToMessage?: (roomId: number, messageId: number) => Promise<boolean>;
    onOpenReview?: () => void;
    onRetryLocal?: () => void;
}
/** Quiet Desktop receipt pill linking a reported message to `#ops` or showing local outbox state. */
export declare function OpsReportReceiptPill({ receipt, localEntry, serverUnreachable, align, ui, onJumpToMessage, onOpenReview, onRetryLocal, }: OpsReportReceiptPillProps): import("react").JSX.Element | null;
