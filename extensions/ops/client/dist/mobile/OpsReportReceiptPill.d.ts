import type { OpsReportReceiptBlock } from "@opensecond/api-types";
import type { OpsOutboxEntry } from "../model.js";
import type { OpsMobileUiKit } from "./types.js";
export interface OpsReportReceiptPillProps {
    receipt?: OpsReportReceiptBlock | null;
    localEntry?: OpsOutboxEntry | null;
    serverUnreachable?: boolean;
    align?: "left" | "right";
    ui: OpsMobileUiKit;
    onPress?: (roomId: number, messageId: number) => void;
    onOpenReview?: () => void;
    onRetryLocal?: () => void;
}
/** Platform-neutral Mobile receipt pill showing device-local outbox state or server `#ops` status. */
export declare function OpsReportReceiptPill({ receipt, localEntry, serverUnreachable, align, ui, onPress, onOpenReview, onRetryLocal, }: OpsReportReceiptPillProps): import("react").JSX.Element | null;
