import type { AgentRow, Issue, RoomNotificationIcon, RoomRow } from "@opensecond/api-types";
/** Canonical channel name for a Space's issues tracker. */
export declare const ISSUES_CHANNEL_NAME = "issues";
/** Default concentric Sky emblem (`#0284C7` light / `#38BDF8` dark). */
export declare const ISSUES_CHANNEL_DEFAULT_ICON: RoomNotificationIcon;
/** Returns `true` when `room` is an ongoing `# issues` channel (never a task thread or DM). */
export declare function isIssuesChannel(room: Pick<RoomRow, "name" | "task" | "kind"> | null | undefined): boolean;
/** Live Space-level issue counts and preview line for the `# issues` row on Home. */
export declare function issuesChannelSummary(issues: readonly Issue[] | undefined, gone: ReadonlySet<number>, space?: number | null): {
    readonly openCount: number;
    readonly needsCount: number;
    readonly preview: string;
};
/** Quick-ask chips shown above the composer inside `# issues`. */
export declare function issueQuickChips(agents: readonly AgentRow[] | undefined): string[];
/** Local duplicate candidate returned by [`findLocalDuplicates`]. */
export interface LocalDuplicateMatch {
    readonly id: number;
    readonly key: string;
    readonly title: string;
    readonly status: Issue["status"];
    readonly threadRoom: number | null;
    readonly scoreBps: number;
}
/** Client-side stem-overlap duplicate finder used as fallback on older servers or offline. */
export declare function findLocalDuplicates(text: string, issues: readonly Issue[] | undefined, space?: number | null): LocalDuplicateMatch[];
