import { type TasksMobileHostBridge } from "../host.js";
/** Props for [`ProjectsScreen`]. */
export interface ProjectsScreenProps {
    readonly host?: TasksMobileHostBridge;
}
/** Mobile Projects list screen showing active and paused projects with open task counts and weekly velocity. */
export declare function ProjectsScreen({ host: hostOverride }: ProjectsScreenProps): import("react").JSX.Element;
/** Props for [`ProjectDetailScreen`]. */
export interface ProjectDetailScreenProps {
    readonly projectId: number;
    readonly areaId?: number | null;
    readonly host?: TasksMobileHostBridge;
}
/** Mobile Project Detail screen showing areas, open tasks, findings, and quick task creation into the project. */
export declare function ProjectDetailScreen({ projectId, areaId, host: hostOverride }: ProjectDetailScreenProps): import("react").JSX.Element;
export default ProjectsScreen;
