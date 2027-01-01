import { type TasksDesktopHostBridge } from "../host.js";
export interface IssueDetailPanelProps {
    readonly threadId: number;
    readonly hostRoomId: number;
    readonly standalone?: boolean;
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectThread?: (threadId: number) => void;
    readonly onClose?: () => void;
    readonly onMutated?: () => void;
}
/**
 * Full Issue Detail slide-over / standalone panel powered by `projectPr5IssueDetail` and `createWorkItemsEndpoints`:
 * 4-step stage bar, stage transitions, proof checks, assignments, relations, PR linking, accept/ship/revert.
 */
export declare function IssueDetailPanel({ threadId, hostRoomId, standalone, host: hostProp, onSelectThread, onClose, onMutated, }: IssueDetailPanelProps): import("react").JSX.Element;
