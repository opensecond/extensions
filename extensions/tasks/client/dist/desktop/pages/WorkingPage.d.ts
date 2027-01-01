import { type TasksDesktopHostBridge } from "../host.js";
export type WorkingTab = "running" | "sessions" | "services" | "scheduled";
export interface WorkingPageProps {
    readonly initialTab?: WorkingTab;
    readonly embedded?: boolean;
    readonly host?: TasksDesktopHostBridge;
}
/** Live execution / Working page: active agent work, running tasks with live progress, device sessions, and background jobs. */
export declare function WorkingPage({ initialTab, embedded, host: hostProp }: WorkingPageProps): import("react").JSX.Element;
