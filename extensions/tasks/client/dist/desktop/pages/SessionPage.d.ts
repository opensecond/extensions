import { type TasksDesktopHostBridge } from "../host.js";
export interface SessionPageProps {
    readonly sessionId: string;
    readonly host?: TasksDesktopHostBridge;
    readonly onBack?: () => void;
}
/**
 * SessionPage: opens the tracked task a device run belongs to, or offers to attach an untracked
 * session to an existing task or start a new tracked task for it.
 */
export declare function SessionPage({ sessionId, host: hostProp, onBack }: SessionPageProps): import("react").JSX.Element;
