import { type ReactNode } from "react";
import { type TasksDesktopHostBridge } from "../host.js";
/** A pinned or active work tab shown in the channel strip above chat. */
export interface WorkStripItem {
    readonly id: string;
    readonly kind: "task" | "session";
    readonly taskId?: number;
    readonly sessionId?: string;
    readonly title: string;
    readonly status?: string;
}
export interface WorkStripProps {
    readonly roomId: number;
    readonly activeTabId?: string;
    readonly pinnedItems?: readonly WorkStripItem[];
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectChat?: () => void;
    readonly onSelectItem?: (item: WorkStripItem) => void;
    readonly onDockSplit?: (taskId: number) => void;
    readonly onCloseItem?: (id: string) => void;
    readonly onOpenNewTab?: () => void;
}
/**
 * Channel working strip above chat: Chat tab, active room task tabs, pinned items,
 * dock-to-split button, and New Tab (+) launcher.
 */
export declare function WorkStrip({ roomId, activeTabId, pinnedItems, host: hostProp, onSelectChat, onSelectItem, onDockSplit, onCloseItem, onOpenNewTab, }: WorkStripProps): import("react").JSX.Element;
export interface TaskSplitPaneProps {
    readonly roomId: number;
    readonly taskId: number;
    readonly initialRatio?: number;
    readonly host?: TasksDesktopHostBridge;
    readonly onClose: () => void;
    readonly onExpand?: () => void;
    readonly children: ReactNode;
}
/** Resizable Chat | Task split pane docking a task thread beside a room's chat column. */
export declare function TaskSplitPane({ roomId, taskId, initialRatio, host: hostProp, onClose, onExpand, children }: TaskSplitPaneProps): import("react").JSX.Element;
