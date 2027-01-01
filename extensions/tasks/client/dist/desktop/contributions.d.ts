import type { ReactNode } from "react";
import type { ChatMsg, RoomRow } from "@opensecond/api-types";
import type { ClientRouteDecl } from "@opensecond/client-kernel";
import type { TasksDesktopHostBridge } from "./host.js";
import { type TasksMessageBlockRendererFn } from "./chat/IssueBlocks.js";
/** Canonical route identifiers for all Desktop surfaces owned by the Tasks extension. */
export declare const TASKS_DESKTOP_ROUTE_IDS: {
    readonly tasks: "tasks.list";
    readonly taskDetail: "tasks.detail";
    readonly issues: "tasks.issues";
    readonly issueDetail: "tasks.issue-detail";
    readonly projects: "tasks.projects";
    readonly projectDetail: "tasks.project-detail";
    readonly goals: "tasks.goals";
    readonly goalDetail: "tasks.goal-detail";
    readonly weekly: "tasks.weekly";
    readonly needsYou: "tasks.needs-you";
    readonly working: "tasks.working";
    readonly newTab: "tasks.new-tab";
    readonly session: "tasks.session";
};
export type TasksDesktopRouteId = (typeof TASKS_DESKTOP_ROUTE_IDS)[keyof typeof TASKS_DESKTOP_ROUTE_IDS];
/** Manifest route and deep-link alias declarations for all Tasks Desktop screens. */
export declare const TASKS_DESKTOP_ROUTES: readonly (ClientRouteDecl & {
    readonly aliases: readonly string[];
})[];
/** Room view override context structurally compatible with the Desktop contribution socket. */
export interface TasksRoomViewOverrideContext {
    readonly roomId: number;
    readonly room?: RoomRow;
}
/** Avatar decorator context structurally compatible with the Desktop contribution socket. */
export interface TasksAvatarDecoratorContext {
    readonly roomId: number;
    readonly room: RoomRow;
    readonly agentId?: string;
    readonly label: string;
    readonly surface: "sidebar" | "collapsed_rail";
}
/** Message decorator context structurally compatible with the Desktop contribution socket. */
export interface TasksMessageDecoratorContext {
    readonly message: ChatMsg;
    readonly roomId?: number;
    readonly isPinned: boolean;
    readonly isHighlighted: boolean;
    readonly authorLabel: string;
    readonly isDirectDm: boolean;
}
/** Structural contribution type matching `RoomViewOverrideContribution`. */
export interface TasksRoomViewOverrideContribution {
    readonly id: string;
    readonly defaultMode?: string;
    readonly modes?: readonly {
        readonly id: string;
        readonly label: string;
        readonly icon?: string;
    }[];
    matches(context: TasksRoomViewOverrideContext): boolean;
    renderBody(context: TasksRoomViewOverrideContext, mode: string): ReactNode;
    renderHeaderToggle?(context: TasksRoomViewOverrideContext, mode: string, onChangeMode: (nextMode: string) => void): ReactNode;
}
/** Structural badge shape matching `AvatarDecoratorBadge`. */
export interface TasksAvatarDecoratorBadge {
    readonly count?: number;
    readonly label?: string;
    readonly tone?: "neutral" | "accent" | "success" | "warn" | "danger";
    readonly active?: boolean;
}
/** Structural contribution type matching `AvatarDecoratorContribution`. */
export interface TasksAvatarDecoratorContribution {
    readonly id: string;
    matches(context: TasksAvatarDecoratorContext): boolean;
    getBadge?(context: TasksAvatarDecoratorContext): TasksAvatarDecoratorBadge | null;
    renderRing?(context: TasksAvatarDecoratorContext): ReactNode;
    renderPopover?(context: TasksAvatarDecoratorContext): ReactNode;
}
/** Structural contribution type matching `MessageDecoratorContribution`. */
export interface TasksMessageDecoratorContribution {
    readonly id: string;
    matches(context: TasksMessageDecoratorContext): boolean;
    renderFooter?(context: TasksMessageDecoratorContext): ReactNode;
    renderRow?(context: TasksMessageDecoratorContext): ReactNode;
}
/** Bundle of ready-to-register Tasks Desktop contributions for the host plugin kernel. */
export interface TasksDesktopContributions {
    readonly routeIds: typeof TASKS_DESKTOP_ROUTE_IDS;
    readonly routes: typeof TASKS_DESKTOP_ROUTES;
    readonly roomViewOverrides: readonly TasksRoomViewOverrideContribution[];
    readonly avatarDecorators: readonly TasksAvatarDecoratorContribution[];
    readonly messageDecorators: readonly TasksMessageDecoratorContribution[];
    readonly messageBlockRenderers: Readonly<Record<"issue_card" | "issue_list" | "issue_duplicate" | "how_tasks_work", TasksMessageBlockRendererFn>>;
}
/** Returns `true` when `room` is a Space's `# issues` tracker channel. */
export declare function isIssuesTrackerRoom(room: RoomRow | undefined): boolean;
/**
 * Creates the complete set of Desktop host contributions owned by the Tasks extension:
 * - `roomViewOverrides`: `# issues` channel Board/Chat override
 * - `avatarDecorators`: teammate issue status ring, badge, and interactive issues popover
 * - `messageDecorators`: compact `ThreadUpdateRow` and inline `ProposalCards` footer
 * - `messageBlockRenderers`: `issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`
 */
export declare function createTasksDesktopContributions(hostOrGetter: TasksDesktopHostBridge | (() => TasksDesktopHostBridge)): TasksDesktopContributions;
