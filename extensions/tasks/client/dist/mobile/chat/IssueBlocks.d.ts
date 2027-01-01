import type { ReactNode } from "react";
import type { Decision, TaskStatus } from "@opensecond/api-types";
import { type TasksMobileUiKit } from "../host.js";
/** Structured payload for the `issue_card` message block kind. */
export interface IssueCardBlockData {
    readonly taskId: number;
    readonly key: string;
    readonly title: string;
    readonly body?: string | null;
    readonly status: TaskStatus;
    readonly assigneeAgentId?: string | null;
    readonly agentName?: string | null;
    readonly threadRoom?: number | null;
    readonly channelId?: number | null;
    readonly isRunning?: boolean | null;
    readonly decision?: Decision | null;
}
/** Single item inside an `issue_list` message block. */
export interface IssueListItemData {
    readonly taskId: number;
    readonly key: string;
    readonly title: string;
    readonly status: TaskStatus;
    readonly assigneeAgentId?: string | null;
    readonly agentName?: string | null;
    readonly threadRoom?: number | null;
    readonly channelId?: number | null;
    readonly isRunning?: boolean | null;
}
/** Structured payload for the `issue_list` message block kind. */
export interface IssueListBlockData {
    readonly title?: string | null;
    readonly items: readonly IssueListItemData[];
}
/** Structured payload for the `issue_duplicate` message block kind. */
export interface IssueDuplicateBlockData {
    readonly candidateText: string;
    readonly existingTaskId: number;
    readonly existingKey: string;
    readonly existingTitle: string;
    readonly existingStatus: TaskStatus;
    readonly existingAssigneeAgentId?: string | null;
    readonly existingAgentName?: string | null;
    readonly existingThreadRoom?: number | null;
    readonly sourceRoomId?: number | null;
    readonly sourceMessageId?: number | null;
    readonly resolvedAction?: string | null;
    readonly createdTaskId?: number | null;
    readonly createdKey?: string | null;
}
/** Structured payload for the `how_tasks_work` onboarding/explainer block kind. */
export interface HowTasksWorkBlockData {
    readonly title?: string | null;
    readonly summary?: string | null;
    readonly steps?: readonly string[] | null;
    readonly ctaLabel?: string | null;
}
/** Props for [`IssueCardBlockView`]. */
export interface IssueCardBlockViewProps {
    readonly ui?: TasksMobileUiKit;
    readonly block: IssueCardBlockData;
    readonly onOpen?: (taskId: number, key: string, threadRoom: number | null) => void;
    readonly onPickOption?: (taskId: number, threadRoom: number | null, choice: string) => void;
}
/** Inline `issue_card` message block rendered inside `# issues` and source chats. */
export declare function IssueCardBlockView({ ui: uiProp, block, onOpen, onPickOption }: IssueCardBlockViewProps): import("react").JSX.Element | null;
/** Props for [`IssueListBlockView`]. */
export interface IssueListBlockViewProps {
    readonly ui?: TasksMobileUiKit;
    readonly block: IssueListBlockData;
    readonly onOpen?: (taskId: number, key: string, threadRoom: number | null) => void;
}
/** Inline `issue_list` message block rendered in `# issues`. */
export declare function IssueListBlockView({ ui: uiProp, block, onOpen }: IssueListBlockViewProps): import("react").JSX.Element | null;
/** Props for [`IssueDuplicateBlockView`]. */
export interface IssueDuplicateBlockViewProps {
    readonly ui?: TasksMobileUiKit;
    readonly messageId: number;
    readonly block: IssueDuplicateBlockData;
    readonly onResolve?: (messageId: number, action: "merge" | "create_new") => void;
}
/** Inline `issue_duplicate` check prompt rendered in `# issues`. */
export declare function IssueDuplicateBlockView({ ui: uiProp, messageId, block, onResolve }: IssueDuplicateBlockViewProps): import("react").JSX.Element | null;
/** Props for [`HowTasksWorkBlockView`]. */
export interface HowTasksWorkBlockViewProps {
    readonly ui?: TasksMobileUiKit;
    readonly block?: HowTasksWorkBlockData | null;
    readonly onOpenTasks?: () => void;
}
/** Inline `how_tasks_work` guide block rendered in onboarding or help chat turns. */
export declare function HowTasksWorkBlockView({ ui: uiProp, block, onOpenTasks }: HowTasksWorkBlockViewProps): import("react").JSX.Element | null;
/** Context passed into [`renderTasksMobileMessageBlock`]. */
export interface TasksMobileMessageBlockRenderContext {
    readonly ui: TasksMobileUiKit;
    readonly messageId?: number;
    readonly onOpenIssue?: (taskId: number, key: string, threadRoom: number | null) => void;
    readonly onPickIssueOption?: (taskId: number, threadRoom: number | null, choice: string) => void;
    readonly onResolveDuplicate?: (messageId: number, action: "merge" | "create_new") => void;
    readonly onOpenTasks?: () => void;
}
/** Renders any of the 4 Tasks message block kinds (`issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`). */
export declare function renderTasksMobileMessageBlock(kind: string, payload: unknown, context: TasksMobileMessageBlockRenderContext): ReactNode;
