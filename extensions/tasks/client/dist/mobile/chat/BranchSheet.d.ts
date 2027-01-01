import type { ChatMsg } from "@opensecond/api-types";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
/** Proposes a concise default thread title from a parent message's text. */
export declare function branchTitleFromText(text: string): string;
/** Props for [`BranchSheet`]. */
export interface BranchSheetProps {
    readonly message: ChatMsg | null;
    readonly host?: TasksMobileHostBridge;
    readonly ui?: TasksMobileUiKit;
    readonly onBranch?: (messageId: number, request: {
        readonly title?: string;
        readonly brief?: string;
        readonly start?: boolean;
    }) => Promise<{
        readonly room: number;
    }>;
    readonly onClose: () => void;
    readonly onBranched: (room: number) => void;
}
/** Sheet for branching a chat message into a tracked task and anchored thread. */
export declare function BranchSheet({ message, host, ui, onBranch, onClose, onBranched }: BranchSheetProps): import("react").JSX.Element | null;
export default BranchSheet;
