import { type TasksMobileHostBridge } from "../host.js";
/** Props for [`TaskDetailScreen`]. */
export interface TaskDetailScreenProps {
    readonly taskId: number;
    readonly threadRoom?: number | null;
    readonly host?: TasksMobileHostBridge;
}
/**
 * Full Mobile Task Detail screen: brief, status / priority / due / assignee action sheets,
 * plan checklist, runs & artifacts, inline reply composer, and "Open thread chat".
 */
export declare function TaskDetailScreen({ taskId, threadRoom: initialThreadRoom, host: hostOverride }: TaskDetailScreenProps): import("react").JSX.Element;
export default TaskDetailScreen;
