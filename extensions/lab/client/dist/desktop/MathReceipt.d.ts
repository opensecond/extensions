import { promptOf, type LabChatMsgLike } from "../model.js";
import { type LabDesktopHost, type LabDesktopUiKit } from "./types.js";
export { promptOf };
export interface MathReceiptProps {
    readonly messageId: number;
    readonly chat?: readonly LabChatMsgLike[];
    readonly promptMessageId?: number | null;
    readonly host?: Pick<LabDesktopHost, "api" | "preview">;
    readonly ui?: Pick<LabDesktopUiKit, "Badge" | "Icon">;
}
/** Developer Mode: a quiet disclosure under a message's trace with the gates' math for the turn. */
export declare function MathReceipt({ messageId, chat, promptMessageId, host, ui }: MathReceiptProps): import("react").JSX.Element;
