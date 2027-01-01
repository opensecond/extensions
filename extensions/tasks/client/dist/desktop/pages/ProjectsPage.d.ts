import { type TasksDesktopHostBridge } from "../host.js";
export interface ProjectsPageProps {
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectProject?: (projectId: number) => void;
}
/** Projects directory with Active/Paused/Archived filters, health, deadlines, areas preview, and pause/resume/archive controls. */
export declare function ProjectsPage({ host: hostProp, onSelectProject }: ProjectsPageProps): import("react").JSX.Element;
