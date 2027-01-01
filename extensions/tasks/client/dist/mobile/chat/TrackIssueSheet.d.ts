import type { ChatMsg, Issue, TaskStatus } from "@opensecond/api-types";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
/** Duplicate issue candidate shown inside [`TrackIssueSheet`]. */
export interface DuplicateCandidateView {
    readonly id: number;
    readonly key: string;
    readonly title: string;
    readonly status: TaskStatus;
}
/** Parameters passed when tracking a chat message in `# issues`. */
export interface TrackIssueSubmitParams {
    readonly messageId: number;
    readonly text: string;
    readonly spaceId: number | null;
    readonly channelId: number;
    readonly mergeIntoTaskId?: number;
    readonly forceNew?: boolean;
}
/** Props for [`TrackIssueSheet`]. */
export interface TrackIssueSheetProps {
    readonly message: ChatMsg | null;
    readonly spaceId: number | null;
    readonly roomId: number;
    readonly existingIssues?: readonly Issue[];
    readonly host?: TasksMobileHostBridge;
    readonly ui?: TasksMobileUiKit;
    readonly checkDuplicate?: (text: string, spaceId: number | null) => Promise<readonly DuplicateCandidateView[]>;
    readonly onTrack?: (params: TrackIssueSubmitParams) => Promise<void>;
    readonly onClose: () => void;
}
/**
 * Sheet opened when holding a chat message to track it in `# issues`.
 * Runs a duplicate check first (server endpoint with local stem-overlap fallback) so the owner can
 * choose "Same thing" (merge) or "It is new" instead of creating duplicate tickets.
 */
export declare function TrackIssueSheet({ message, spaceId, roomId, existingIssues, host: hostOverride, ui: uiProp, checkDuplicate, onTrack, onClose, }: TrackIssueSheetProps): import("react").JSX.Element | null;
export default TrackIssueSheet;
