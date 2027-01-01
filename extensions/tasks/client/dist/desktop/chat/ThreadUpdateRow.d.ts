import type { AnchorThread, ChatMsg, Issue } from "@opensecond/api-types";
import { type TasksDesktopHostBridge } from "../host.js";
import { ThreadStatusGlyph } from "../icons.js";
export { ThreadStatusGlyph };
export interface ThreadUpdateRowProps {
    readonly message: ChatMsg;
    readonly roomId?: number;
    readonly isDirectDm?: boolean;
    readonly isHighlighted?: boolean;
    readonly isLatestAskForThread?: boolean;
    readonly host?: TasksDesktopHostBridge;
    readonly onOpenThread?: (thread: AnchorThread) => void;
    readonly onOpenReport?: (title: string, url: string) => void;
    readonly onOpenExternal?: (url: string) => void;
    readonly onOpenLink?: (href: string) => void;
}
/** Single calm row or amber question card for a parent-chat thread update. */
export declare function ThreadUpdateRow({ message, roomId, isDirectDm, isHighlighted, isLatestAskForThread, host: hostProp, onOpenThread, onOpenReport, onOpenExternal, onOpenLink, }: ThreadUpdateRowProps): import("react").JSX.Element;
export interface ThreadUpdateFoldProps {
    readonly id: string;
    readonly msgs: readonly ChatMsg[];
    readonly issues?: readonly Issue[];
    readonly roomId?: number;
    readonly isDirectDm?: boolean;
    readonly isHighlighted?: boolean;
    readonly highlightedMessageId?: number | null;
    readonly host?: TasksDesktopHostBridge;
    readonly onOpenThread?: (thread: AnchorThread) => void;
}
/** Three or more bare finished thread updates folded into one expandable calm row. */
export declare function ThreadUpdateFold({ id, msgs, issues, roomId, isDirectDm, isHighlighted, highlightedMessageId, host: hostProp, onOpenThread, }: ThreadUpdateFoldProps): import("react").JSX.Element;
