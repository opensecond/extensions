import type { TaskProposal } from "@opensecond/api-types";
import { type RoomProposalAction, type TasksHttpClient } from "../../api.js";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
/** Props for [`ProposalCards`]. */
export interface ProposalCardsProps {
    readonly room: number;
    readonly proposals: readonly TaskProposal[];
    readonly host?: TasksMobileHostBridge;
    readonly ui?: TasksMobileUiKit;
    readonly http?: Pick<TasksHttpClient, "post">;
    readonly onSettle?: (roomId: number, proposalId: number, action: RoomProposalAction) => Promise<TaskProposal | void>;
    readonly onOpenThread?: (room: number) => void;
    readonly onOpenTask?: (taskId: number, threadRoom: number | null) => void;
}
/**
 * Assistant-proposed tasks rendered under a chat answer: a tile, title and subtitle, a sun Waiting pill while pending,
 * scope preview box, and Not now / Start actions. Start transitions in place to "Started · View thread";
 * Not now folds to a muted "Skipped" line.
 */
export declare function ProposalCards({ room, proposals, host: hostOverride, ui: uiProp, http: httpProp, onSettle, onOpenThread, onOpenTask, }: ProposalCardsProps): import("react").JSX.Element | null;
export default ProposalCards;
