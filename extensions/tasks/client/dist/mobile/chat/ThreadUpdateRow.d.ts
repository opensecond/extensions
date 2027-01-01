import type { AgentRow, ChatMsg, DecisionCardBlock, Issue, RoomRow } from "@opensecond/api-types";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
import { type ThreadUpdateAttachment } from "./threadUpdates.js";
/** Status indicator glyph for finished, stuck, or stopped thread updates. */
export declare function ThreadStatusGlyph({ ui: uiProp, kind }: {
    readonly ui?: TasksMobileUiKit;
    readonly kind: "done" | "stuck" | "stopped";
}): import("react").JSX.Element | null;
/** Props for [`ThreadUpdateRow`]. */
export interface ThreadUpdateRowProps {
    readonly message: ChatMsg;
    readonly host?: TasksMobileHostBridge;
    readonly ui?: TasksMobileUiKit;
    readonly issues?: readonly Issue[];
    readonly agents?: readonly AgentRow[];
    readonly rooms?: readonly RoomRow[];
    readonly isDirectDm?: boolean;
    readonly dmAgentId?: string | null;
    readonly isLatestAskForThread?: boolean;
    readonly onLink?: (url: string) => void;
    readonly onOpenFile?: (attachment: ThreadUpdateAttachment) => void;
    readonly onOpenThread?: (room: number) => void;
    readonly onOpenIssueThread?: (taskId: number, key: string, threadRoom: number | null) => void;
    readonly onPickDecision?: (block: DecisionCardBlock, choice: string) => Promise<void> | void;
}
/** Single calm row or amber decision card for a parent-chat thread update on Mobile. */
export declare function ThreadUpdateRow({ message, host: hostOverride, ui: uiProp, issues, agents, rooms, isDirectDm, dmAgentId, isLatestAskForThread, onLink, onOpenFile, onOpenThread, onOpenIssueThread, onPickDecision, }: ThreadUpdateRowProps): import("react").JSX.Element | null;
/** Props for [`ThreadUpdateFold`]. */
export interface ThreadUpdateFoldProps {
    readonly id: string;
    readonly msgs: readonly ChatMsg[];
    readonly host?: TasksMobileHostBridge;
    readonly ui?: TasksMobileUiKit;
    readonly issues?: readonly Issue[];
    readonly agents?: readonly AgentRow[];
    readonly rooms?: readonly RoomRow[];
    readonly isDirectDm?: boolean;
    readonly dmAgentId?: string | null;
    readonly onOpenThread?: (room: number) => void;
    readonly onOpenIssueThread?: (taskId: number, key: string, threadRoom: number | null) => void;
}
/** Three or more bare finished thread updates folded into one expandable calm row. */
export declare function ThreadUpdateFold({ id, msgs, host: hostOverride, ui: uiProp, issues, agents, rooms, isDirectDm, dmAgentId, onOpenThread, onOpenIssueThread, }: ThreadUpdateFoldProps): import("react").JSX.Element | null;
export default ThreadUpdateRow;
