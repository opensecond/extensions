import { type TasksDesktopHostBridge } from "../host.js";
export interface TaskDetailPageProps {
    readonly taskId: number;
    readonly host?: TasksDesktopHostBridge;
    readonly onBack?: () => void;
}
/**
 * Full Task Detail page: title/brief editor, status/priority/due/assignee controls, interactive plan steps
 * checklist, runs & artifacts viewer, linked thread chat launcher, and work-item stage/checks/PR/proof panel.
 */
export declare function TaskDetailPage({ taskId, host: hostProp, onBack }: TaskDetailPageProps): import("react").JSX.Element;
