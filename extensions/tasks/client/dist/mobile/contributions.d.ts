import type { ReactNode } from "react";
import type { ChatMsg, MessageBlock, RoomRow } from "@opensecond/api-types";
import { type TasksMessageBlockKind } from "../model.js";
import { type TasksMobileHostBridge, type TasksMobileUiKit } from "./host.js";
/** Domain-neutral mode selector item for a room view override (Chat vs Board). */
export interface TasksMobileRoomViewModeOption {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
}
/** Context supplied by Mobile `ChatScreen` to a `roomViewOverrides` contribution. */
export interface TasksMobileRoomViewOverrideContext {
    readonly roomId: number;
    readonly room: RoomRow | undefined;
    readonly spaceId: number | null;
    readonly topInset?: number;
    readonly bottomInset?: number;
    readonly isThread?: boolean;
    readonly isNewThread?: boolean;
}
/** Structural contract matching Mobile `RoomViewOverrideContribution`. */
export interface TasksMobileRoomViewOverrideContribution {
    readonly id: string;
    readonly defaultMode?: string;
    readonly modes?: readonly TasksMobileRoomViewModeOption[];
    matches(context: TasksMobileRoomViewOverrideContext): boolean;
    renderBody(context: TasksMobileRoomViewOverrideContext, mode: string): ReactNode;
    renderHeaderToggle?(context: TasksMobileRoomViewOverrideContext, mode: string, onChangeMode: (nextMode: string) => void): ReactNode;
}
/** Semantic tone for an avatar decorator status badge. */
export type TasksMobileAvatarDecoratorTone = "neutral" | "accent" | "success" | "warn" | "danger";
/** Lightweight status badge emitted by an `avatarDecorators` contribution. */
export interface TasksMobileAvatarDecoratorBadge {
    readonly count?: number;
    readonly label?: string;
    readonly tone?: TasksMobileAvatarDecoratorTone;
    readonly active?: boolean;
}
/** Context supplied by Mobile `HomeScreen` / `HomeRowView` to an `avatarDecorators` contribution. */
export interface TasksMobileAvatarDecoratorContext {
    readonly roomId: number;
    readonly agentId?: string | null;
    readonly kind?: string;
    readonly isOpen?: boolean;
    readonly onClose?: () => void;
    readonly onPress?: () => void;
}
/** Structural contract matching Mobile `AvatarDecoratorContribution`. */
export interface TasksMobileAvatarDecoratorContribution {
    readonly id: string;
    matches(context: TasksMobileAvatarDecoratorContext): boolean;
    getBadge?(context: TasksMobileAvatarDecoratorContext): TasksMobileAvatarDecoratorBadge | null;
    renderRing?(context: TasksMobileAvatarDecoratorContext): ReactNode;
    renderPopover?(context: TasksMobileAvatarDecoratorContext): ReactNode;
}
/** Context supplied by Mobile `MessageList` / `Bubbles` to a `messageDecorators` contribution. */
export interface TasksMobileMessageDecoratorContext {
    readonly roomId?: number;
    readonly messageId?: number;
    readonly message?: ChatMsg;
    readonly text: string;
    readonly mine: boolean;
    readonly event?: boolean;
    readonly at?: string | null;
    readonly blocks?: readonly MessageBlock[] | null;
    readonly onLink?: (url: string) => void;
    readonly onOpenThread?: (room: number) => void;
}
/** Structural contract matching Mobile `MessageDecoratorContribution`. */
export interface TasksMobileMessageDecoratorContribution {
    readonly id: string;
    matches(context: TasksMobileMessageDecoratorContext): boolean;
    renderFooter?(context: TasksMobileMessageDecoratorContext): ReactNode;
    renderRow?(context: TasksMobileMessageDecoratorContext): ReactNode;
}
/** Context supplied by Mobile message block renderer registry to Tasks block renderers. */
export interface TasksMobileBlockRegistryContext {
    readonly ui?: TasksMobileUiKit;
    readonly messageId?: number;
    readonly onOpenIssue?: (taskId: number, key: string, threadRoom: number | null) => void;
    readonly onPickIssueOption?: (taskId: number, threadRoom: number | null, choice: string) => void;
    readonly onResolveDuplicate?: (messageId: number, action: "merge" | "create_new") => void;
    readonly onOpenTasks?: () => void;
}
/** Renderer callback signature matching `@opensecond/client-kernel` `MessageBlockRenderer`. */
export type TasksMobileMessageBlockRenderer = (block: unknown, context: TasksMobileBlockRegistryContext) => ReactNode;
/** Options passed to [`createTasksMobileContributions`]. */
export interface CreateTasksMobileContributionsOptions {
    readonly getHost: () => TasksMobileHostBridge;
}
/** Ready-to-register Mobile contribution bundle exported by [`createTasksMobileContributions`]. */
export interface TasksMobileContributions {
    readonly roomViewOverrides: readonly TasksMobileRoomViewOverrideContribution[];
    readonly avatarDecorators: readonly TasksMobileAvatarDecoratorContribution[];
    readonly messageDecorators: readonly TasksMobileMessageDecoratorContribution[];
    readonly messageBlockRenderers: Readonly<Record<TasksMessageBlockKind, TasksMobileMessageBlockRenderer>>;
}
/**
 * Builds the complete set of Mobile extension contributions for the Tasks extension:
 * - `roomViewOverrides`: `# issues` channel Chat / Board toggle and finish-line board body
 * - `avatarDecorators`: live-work status badge, ring indicator, and active-work popover sheet on Home rows
 * - `messageDecorators`: parent-chat `ThreadUpdateRow` and `ProposalCards` footers
 * - `messageBlockRenderers`: `issue_card`, `issue_list`, `issue_duplicate`, and `how_tasks_work`
 */
export declare function createTasksMobileContributions(options: CreateTasksMobileContributionsOptions): TasksMobileContributions;
