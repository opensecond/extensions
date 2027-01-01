import type { BranchTaskReply, ChatMsg } from "@opensecond/api-types";
import { type TasksDesktopHostBridge } from "../host.js";
export interface BranchTaskDialogProps {
    readonly message: ChatMsg | null;
    readonly roomId?: number;
    readonly host?: TasksDesktopHostBridge;
    readonly onClose: () => void;
    readonly onBranched?: (reply: BranchTaskReply) => void;
}
/** Modal dialog branching any room message into a tracked task and anchored thread. */
export declare function BranchTaskDialog({ message, roomId, host: hostProp, onClose, onBranched }: BranchTaskDialogProps): import("react").JSX.Element;
