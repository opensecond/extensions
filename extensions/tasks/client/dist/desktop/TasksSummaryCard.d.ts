import type { ComponentType, ReactNode } from "react";
import type { TasksSummaryView } from "../api.js";
import { type TaskStatusTone, type TasksMessageBlockKind } from "../model.js";
/** Desktop-visible message block kinds handled by the Tasks extension. */
export declare const TASKS_DESKTOP_BLOCK_KINDS: readonly ["issue_card", "issue_list", "issue_duplicate", "how_tasks_work"];
/** Returns `true` when `kind` is a Desktop message block kind owned by the Tasks extension. */
export declare function isTasksDesktopBlockKind(kind: string): kind is TasksMessageBlockKind;
/** Injected Desktop host UI primitives used by [`TasksSummaryCard`]. */
export interface TasksDesktopUiKit {
    readonly Card: ComponentType<{
        readonly testId?: string;
        readonly children?: ReactNode;
    }>;
    readonly Title: ComponentType<{
        readonly children?: ReactNode;
    }>;
    readonly Row: ComponentType<{
        readonly children?: ReactNode;
    }>;
    readonly Metric: ComponentType<{
        readonly label: string;
        readonly value: string;
        readonly tone?: TaskStatusTone;
    }>;
    readonly Badge: ComponentType<{
        readonly label: string;
        readonly tone?: TaskStatusTone;
    }>;
    readonly Button: ComponentType<{
        readonly label: string;
        readonly disabled?: boolean;
        readonly onPress: () => void;
    }>;
}
/** Props for the thin Desktop [`TasksSummaryCard`] adapter. */
export interface TasksSummaryCardProps {
    readonly ui: TasksDesktopUiKit;
    readonly summary: TasksSummaryView | null;
    readonly loading?: boolean;
    readonly error?: string | null;
    readonly onRefresh?: () => void;
    readonly onOpenTasks?: () => void;
}
/** Thin, CSS-free Desktop summary card rendered with an injected host UI kit. */
export declare function TasksSummaryCard({ ui, summary, loading, error, onRefresh, onOpenTasks }: TasksSummaryCardProps): import("react").JSX.Element;
export default TasksSummaryCard;
