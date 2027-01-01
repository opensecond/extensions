import { type TasksMobileHostBridge } from "../host.js";
/** Props for [`IssueDetailScreen`]. */
export interface IssueDetailScreenProps {
    readonly threadId: number;
    readonly issueKey?: string;
    readonly spaceId?: number | null;
    readonly hostRoomId?: number;
    readonly host?: TasksMobileHostBridge;
}
/**
 * Full Mobile Issue Detail screen powered by `../work-items.js`:
 * stage bar & stage transitions, amber owner action box (Accept / Ask changes / Pick choice / Cancel),
 * finish-line parts & proof checks (add / waive / pass / delete), assignments, relations, PR linking,
 * revert-before-ship, inline message composer, and open thread chat.
 */
export declare function IssueDetailScreen({ threadId, issueKey, host: hostOverride }: IssueDetailScreenProps): import("react").JSX.Element;
export default IssueDetailScreen;
