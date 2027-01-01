import { type TasksDesktopHostBridge } from "../host.js";
export interface IssuesBoardViewProps {
    readonly roomId?: number;
    readonly spaceId?: number | null;
    readonly showHeader?: boolean;
    readonly mode?: "board" | "chat";
    readonly onChangeMode?: (nextMode: "board" | "chat") => void;
    readonly host?: TasksDesktopHostBridge;
}
/**
 * Full 4-column Issues Kanban Board (`To do`, `Working`, `In review`, `Done`) powered by
 * `projectIssuesBoard`, `projectPr5BoardCard`, `computePr5BoardCounts`, and `PR5_BOARD_STAGES`.
 * Usable both as a standalone route and inside `# issues` via `roomViewOverrides`.
 */
export declare function IssuesBoardView({ roomId, spaceId: spaceIdProp, showHeader, mode, onChangeMode, host: hostProp, }: IssuesBoardViewProps): import("react").JSX.Element;
