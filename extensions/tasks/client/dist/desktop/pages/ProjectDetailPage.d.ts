import { type TasksDesktopHostBridge } from "../host.js";
export interface ProjectDetailPageProps {
    readonly projectId: number;
    readonly host?: TasksDesktopHostBridge;
    readonly onBack?: () => void;
}
/** Project detail page with areas tree, linked rooms, milestones, active tasks, and pause/resume/archive controls. */
export declare function ProjectDetailPage({ projectId, host: hostProp, onBack }: ProjectDetailPageProps): import("react").JSX.Element;
