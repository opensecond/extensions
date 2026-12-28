import type { FocusSummaryResponse } from "@opensecond/api-types";
import type { ClientLiveEvent } from "@opensecond/client-kernel/host";
import { type FocusBadgeTone, type FocusClientLike, type FocusSummaryStore } from "./primitives.js";
/** Derived badge view model for a task linked to a Focus frontier. */
export interface FocusTaskBadgeModel {
    readonly testId: string;
    readonly tone: FocusBadgeTone;
    readonly label: string;
}
/** Computes the Focus badge tone and label for `taskId`, or `null` when unlinked. */
export declare function deriveFocusTaskBadge(taskId: number | null, summary: FocusSummaryResponse | null): FocusTaskBadgeModel | null;
/** Props for the Desktop `task.badge` Focus pill. */
export interface FocusTaskBadgeProps {
    readonly taskId?: number | null;
    readonly summary?: FocusSummaryResponse | null;
    readonly summaryStore?: FocusSummaryStore;
    readonly client?: FocusClientLike | null;
    readonly events?: readonly ClientLiveEvent[];
}
/** Desktop `task.badge` pill rendering Focus stack status and weighted DAG progress for linked tasks. */
export declare function FocusTaskBadge({ taskId, summary: summaryProp, summaryStore, client, events }: FocusTaskBadgeProps): import("react").JSX.Element | null;
export default FocusTaskBadge;
