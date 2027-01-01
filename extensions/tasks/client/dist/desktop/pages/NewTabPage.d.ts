import type { Issue } from "@opensecond/api-types";
import { type TasksDesktopHostBridge } from "../host.js";
/** A task as NewTabPage ranks it: whether it belongs to the active channel breaks ties. */
export interface NewTabTask {
    readonly issue: Issue;
    readonly here: boolean;
}
export interface NewTabGroup {
    readonly id: "needs" | "working" | "recent";
    readonly label: string;
    readonly tasks: readonly Issue[];
}
export declare const NEW_TAB_CLEAN_SCORE = 40;
export declare const NEW_TAB_GROUP_LIMIT = 4;
export declare const NEW_TAB_RESULT_LIMIT = 8;
/** Scores how well one task matches a NewTab search query by key, title, or project. */
export declare function matchNewTabScore(issue: Issue, query: string): number;
/** Searches workspace tasks by key, title, or project for the channel strip New Tab. */
export declare function searchNewTabTasks(tasks: readonly NewTabTask[], query: string, limit?: number): {
    readonly issue: Issue;
    readonly score: number;
}[];
/** Builds Needs you / Working / Recent shortcut groups for an empty New Tab query. */
export declare function buildNewTabShortcutGroups(tasks: readonly NewTabTask[], recentIds: readonly number[], limit?: number): NewTabGroup[];
/** Mood indicator for a New Tab task row. */
export declare function newTabTaskMood(issue: Issue): "needs" | "working" | "done" | "idle";
export interface NewTabPageProps {
    readonly roomId: number;
    readonly isMac?: boolean;
    readonly host?: TasksDesktopHostBridge;
    readonly onOpenTask?: (issue: Issue, beside: boolean) => void;
}
/**
 * Channel strip New Tab page: search tasks by key/title/project, jump to Needs you / Working / Recent
 * shortcuts, open a task in a tab or docked split pane, or start a new task right from the search box.
 */
export declare function NewTabPage({ roomId, isMac, host: hostProp, onOpenTask }: NewTabPageProps): import("react").JSX.Element;
