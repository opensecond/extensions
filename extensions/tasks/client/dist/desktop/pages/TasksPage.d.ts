import { type TasksDesktopHostBridge } from "../host.js";
export type TasksOwnerTab = "owner" | "assistant" | "all";
export type TasksLens = "today" | "upcoming" | "anytime" | "done";
export interface TasksPageProps {
    readonly initialViewId?: string;
    readonly initialOwner?: TasksOwnerTab;
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectTask?: (taskId: number) => void;
}
/**
 * Full Desktop Tasks page: owner/assistant/all tabs, saved views filter bar, search & natural-language
 * query parse, Today/Upcoming/Anytime/Done sections, quick-create, and complete/snooze/delete controls.
 */
export declare function TasksPage({ initialViewId, initialOwner, host: hostProp, onSelectTask }: TasksPageProps): import("react").JSX.Element;
