import { type TasksDesktopHostBridge } from "../host.js";
import { type RingIssue, type RingIssueState, type TeammateRingSummary } from "./ringsModel.js";
export interface DesktopGroupFace {
    readonly id: string;
    readonly name: string;
}
/** Circular group avatar displaying up to 4 teammate faces inside a segmented issue status ring. */
export declare function DesktopGroupAvatar({ faces, states, size, showRing, testId, }: {
    readonly faces: readonly DesktopGroupFace[];
    readonly states?: readonly RingIssueState[];
    readonly size?: number;
    readonly showRing?: boolean;
    readonly testId?: string;
}): import("react").JSX.Element;
export interface TeammateFaceRingProps {
    readonly name: string;
    readonly agentId?: string;
    readonly ring: TeammateRingSummary | null | undefined;
    readonly size?: "md" | "sm";
    readonly interactive?: boolean;
    readonly expanded?: boolean;
    readonly onClick?: () => void;
    readonly testId?: string;
}
/** Round teammate avatar wearing their segmented issue status ring. */
export declare function TeammateFaceRing({ name, agentId, ring, size, interactive, expanded, onClick, testId, }: TeammateFaceRingProps): import("react").JSX.Element;
export interface TeammateIssuesPopoverProps {
    readonly agentId: string;
    readonly orderedAgentIds?: readonly string[];
    readonly rings: ReadonlyMap<string, TeammateRingSummary>;
    readonly visitedIds?: ReadonlySet<string>;
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectAgent?: (nextAgentId: string) => void;
    readonly onOpenChat?: (roomId: number) => void;
    readonly onOpenThread?: (issue: RingIssue) => void;
    readonly onClose?: () => void;
}
/** Interactive issues popover for a teammate avatar decorator. */
export declare function TeammateIssuesPopover({ agentId, orderedAgentIds, rings, visitedIds, host: hostProp, onSelectAgent, onOpenChat, onOpenThread, onClose, }: TeammateIssuesPopoverProps): import("react").JSX.Element | null;
