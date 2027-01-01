import { type TasksDesktopHostBridge } from "../host.js";
export interface GoalDetailPageProps {
    readonly goalId: number;
    readonly host?: TasksDesktopHostBridge;
    readonly onBack?: () => void;
}
/** Goal detail page with momentum ring, 8-week sparkline, drift nudge snooze, goal links editor, and weekly todos. */
export declare function GoalDetailPage({ goalId, host: hostProp, onBack }: GoalDetailPageProps): import("react").JSX.Element;
