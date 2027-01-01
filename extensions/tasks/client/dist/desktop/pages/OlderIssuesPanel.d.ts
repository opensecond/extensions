import { type TasksDesktopHostBridge } from "../host.js";
export interface OlderIssuesPanelProps {
    readonly spaceId: number | null;
    readonly host?: TasksDesktopHostBridge;
    readonly onSelectThread: (threadId: number) => void;
    readonly onClose: () => void;
}
/**
 * 440px slide-over panel opened by "Find older or cancelled" at the end of Done.
 * Lists older Done (>14d) and cancelled issues, or searches across all issues when typing.
 */
export declare function OlderIssuesPanel({ spaceId, host: hostProp, onSelectThread, onClose }: OlderIssuesPanelProps): import("react").JSX.Element;
