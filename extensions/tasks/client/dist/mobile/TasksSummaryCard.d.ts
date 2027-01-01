import type { TasksSummaryView } from "../api.js";
import type { TasksMobileTheme, TasksMobileViewStyle, TasksSummaryCardUiKit } from "./host.js";
export type { TasksMobileTheme, TasksMobileViewStyle };
/** Props for the thin Mobile [`TasksSummaryCard`] adapter. */
export interface TasksSummaryCardProps {
    readonly ui: TasksSummaryCardUiKit;
    readonly summary: TasksSummaryView | null;
    readonly loading?: boolean;
    readonly error?: string | null;
    readonly onRefresh?: () => void;
    readonly onOpenTasks?: () => void;
}
/** Thin, DOM-free Mobile summary card rendered with an injected React Native UI kit. */
export declare function TasksSummaryCard({ ui, summary, loading, error, onRefresh, onOpenTasks }: TasksSummaryCardProps): import("react").JSX.Element;
export default TasksSummaryCard;
