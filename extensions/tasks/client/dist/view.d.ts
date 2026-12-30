import type { HostHttpClient } from "@opensecond/client-kernel";
import type { DeclarativeViewProvider, ExtensionViewDocument } from "@opensecond/client-kernel/ui";
import type { TasksSummarySnapshot, TasksSummaryStore } from "./store.js";
/** Canonical action IDs emitted by Tasks declarative views. */
export declare const TASKS_VIEW_ACTIONS: {
    readonly refresh: "refresh";
    readonly openTasks: "open_tasks";
    readonly openGoals: "open_goals";
    readonly openIssues: "open_issues";
    readonly openProposals: "open_proposals";
};
/** Union of action IDs emitted by Tasks declarative views. */
export type TasksViewActionId = (typeof TASKS_VIEW_ACTIONS)[keyof typeof TASKS_VIEW_ACTIONS];
/** Pure snapshot input accepted by Tasks declarative view builders. */
export interface TasksViewState extends TasksSummarySnapshot {
    readonly disabled?: boolean;
}
/** Options wiring a [`TasksSummaryStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface TasksDeclarativeViewProviderOptions {
    readonly store: TasksSummaryStore;
    readonly disabled?: boolean;
    readonly getHttp?: () => HostHttpClient | undefined;
    readonly onRefresh?: () => void | Promise<void>;
    readonly onOpenTasks?: () => void | Promise<void>;
    readonly onOpenGoals?: () => void | Promise<void>;
    readonly onOpenIssues?: () => void | Promise<void>;
    readonly onOpenProposals?: () => void | Promise<void>;
}
/** Builds a pure JSON-serializable declarative overview document for the Tasks extension. */
export declare function buildTasksOverviewView(state: TasksViewState): ExtensionViewDocument;
/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`TasksSummaryStore`]. */
export declare function createTasksDeclarativeViewProvider(options: TasksDeclarativeViewProviderOptions): DeclarativeViewProvider;
