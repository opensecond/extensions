import { type TaskLauncherRequest, type TasksDesktopHostBridge } from "../host.js";
export interface TaskLauncherModalProps {
    readonly launcher: TaskLauncherRequest | null;
    readonly host?: TasksDesktopHostBridge;
    readonly onClose: () => void;
    readonly onCreated?: (taskId: number, title: string) => void;
    readonly onStartedSession?: (sessionId: string) => void;
}
/** Quick task launcher modal supporting both creating a new task and starting a device run attached to a task. */
export declare function TaskLauncherModal({ launcher, host: hostProp, onClose, onCreated, onStartedSession }: TaskLauncherModalProps): import("react").JSX.Element;
