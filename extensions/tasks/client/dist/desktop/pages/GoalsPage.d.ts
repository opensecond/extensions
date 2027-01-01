import { type TasksDesktopHostBridge } from "../host.js";
export interface GoalsPageProps {
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectGoal?: (goalId: number) => void;
}
/**
 * Goals Compass: ultimate concern, ranked goals, 8-week momentum rings & sparklines,
 * drift nudges with inline 1-week snooze, and goal creation/editing.
 */
export declare function GoalsPage({ host: hostProp, onSelectGoal }: GoalsPageProps): import("react").JSX.Element;
