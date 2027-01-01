import type { LivePlanItem } from "@opensecond/api-types";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "../host.js";
/** Summarized progress metrics for the bottom-docked live plan card. */
export interface PlanDockSummary {
    readonly done: number;
    readonly total: number;
    readonly activeLabel: string;
    readonly allDone: boolean;
}
/** Summarizes `LivePlanItem[]` into counts and the active item title for [`LivePlanDock`]. */
export declare function summarizePlanDock(items: readonly LivePlanItem[] | undefined): PlanDockSummary | null;
/** Formats the plan dock header line (`Plan · 4 of 5 steps` or `Plan · all 5 steps done`). */
export declare function planHeading(summary: Pick<PlanDockSummary, "done" | "total" | "allDone">): string;
/** Formats the trailing status word for a failed or skipped step. */
export declare function planRowMeta(item: Pick<LivePlanItem, "status">): string | null;
/** Props for [`LivePlanDock`]. */
export interface LivePlanDockProps {
    readonly items: readonly LivePlanItem[];
    readonly host?: TasksMobileHostBridge;
    readonly ui?: TasksMobileUiKit;
    readonly onStop?: () => void;
}
/**
 * Live turn plan docked above the composer when a turn emits structured steps:
 * expandable chevron header, Stop button while running, progress bar, and ticked/active/pending rows.
 */
export declare function LivePlanDock({ items, host: hostOverride, ui: uiProp, onStop }: LivePlanDockProps): import("react").JSX.Element | null;
export default LivePlanDock;
