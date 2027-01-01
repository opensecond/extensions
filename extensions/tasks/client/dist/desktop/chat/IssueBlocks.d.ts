import { type ReactNode } from "react";
import type { HowTasksWorkBlock, IssueCardBlock, IssueDuplicateBlock, IssueListBlock } from "@opensecond/api-types";
import { type TasksDesktopHostBridge } from "../host.js";
export interface IssueCardBlockViewProps {
    readonly block: IssueCardBlock;
    readonly roomId: number;
    readonly host?: TasksDesktopHostBridge;
}
/** Inline issue card rendered in `# issues` and source chats, live-hydrated from host state. */
export declare function IssueCardBlockView({ block, roomId, host: hostProp }: IssueCardBlockViewProps): import("react").JSX.Element;
export interface IssueListBlockViewProps {
    readonly block: IssueListBlock;
    readonly roomId: number;
    readonly host?: TasksDesktopHostBridge;
}
/** Inline issue list block rendered inside `# issues`. */
export declare function IssueListBlockView({ block, roomId, host: hostProp }: IssueListBlockViewProps): import("react").JSX.Element;
export interface IssueDuplicateBlockViewProps {
    readonly messageId: number;
    readonly block: IssueDuplicateBlock;
    readonly roomId: number;
    readonly host?: TasksDesktopHostBridge;
}
/** Inline duplicate-check prompt rendered in `# issues`. */
export declare function IssueDuplicateBlockView({ messageId, block, roomId, host: hostProp }: IssueDuplicateBlockViewProps): import("react").JSX.Element;
export interface HowTasksWorkBlockViewProps {
    readonly block: HowTasksWorkBlock;
    readonly roomId: number;
    readonly host?: TasksDesktopHostBridge;
}
/** Inline explainer card for `how_tasks_work` message blocks. */
export declare function HowTasksWorkBlockView({ block, roomId, host: hostProp }: HowTasksWorkBlockViewProps): import("react").JSX.Element;
/** Context passed into Tasks Desktop message block renderers. */
export interface TasksMessageBlockRenderContext {
    readonly roomId?: number;
    readonly messageId?: number;
    readonly index?: number;
}
/** Structural message block renderer function compatible with host `MessageBlockRegistry`. */
export type TasksMessageBlockRendererFn = (block: unknown, context?: TasksMessageBlockRenderContext) => ReactNode;
/** Builds the 4 Tasks message block renderers (`issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`). */
export declare function createTasksMessageBlockRenderers(getHost?: () => TasksDesktopHostBridge): Readonly<Record<"issue_card" | "issue_list" | "issue_duplicate" | "how_tasks_work", TasksMessageBlockRendererFn>>;
