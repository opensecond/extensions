import type { ChatMsg, TaskProposal } from "@opensecond/api-types";
import { type TasksDesktopHostBridge } from "../host.js";
export interface ProposalCardsProps {
    readonly message: ChatMsg;
    readonly roomId: number;
    readonly host?: TasksDesktopHostBridge;
    readonly onSettled?: (proposal: TaskProposal) => void;
}
/** Inline cards for assistant-proposed tasks/routines: Start or Not now, then Started · View thread or Skipped. */
export declare function ProposalCards({ message, roomId, host: hostProp, onSettled }: ProposalCardsProps): import("react").JSX.Element | null;
