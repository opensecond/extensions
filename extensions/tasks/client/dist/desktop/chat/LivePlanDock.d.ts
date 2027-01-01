import type { LivePlanItem } from "@opensecond/api-types";
export interface LivePlanDockProps {
    readonly items: readonly LivePlanItem[];
}
/** Collapsible bottom-docked live checklist rendered above the chat composer while a turn reports plan steps. */
export declare function LivePlanDock({ items }: LivePlanDockProps): import("react").JSX.Element | null;
