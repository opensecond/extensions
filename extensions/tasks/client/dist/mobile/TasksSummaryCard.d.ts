import type { ComponentType, ReactNode } from "react";
import type { TasksSummaryView } from "../api.js";
/** Theme subset injected by a React Native host into Tasks Mobile views. */
export interface TasksMobileTheme {
    readonly spacing: {
        readonly xs: number;
        readonly sm: number;
        readonly md: number;
    };
}
/** Narrow React-Native-compatible view style subset used by Tasks Mobile views. */
export interface TasksMobileViewStyle {
    readonly gap?: number;
    readonly padding?: number;
}
/** Host-provided native primitives and theme required by Tasks Mobile views. */
export interface TasksMobileUiKit {
    readonly theme: TasksMobileTheme;
    readonly View: ComponentType<{
        readonly testID?: string;
        readonly style?: TasksMobileViewStyle;
        readonly children?: ReactNode;
    }>;
    readonly Text: ComponentType<{
        readonly variant?: "headline" | "footnote";
        readonly tone?: "secondary" | "warning" | "danger";
        readonly children?: ReactNode;
    }>;
    readonly Section: ComponentType<{
        readonly title?: string;
        readonly footer?: string;
        readonly children?: ReactNode;
    }>;
    readonly ListRow: ComponentType<{
        readonly title: string;
        readonly subtitle?: string;
        readonly onPress?: () => void;
    }>;
    readonly Button: ComponentType<{
        readonly label: string;
        readonly loading?: boolean;
        readonly disabled?: boolean;
        readonly onPress: () => void;
    }>;
}
/** Props for the thin Mobile [`TasksSummaryCard`] adapter. */
export interface TasksSummaryCardProps {
    readonly ui: TasksMobileUiKit;
    readonly summary: TasksSummaryView | null;
    readonly loading?: boolean;
    readonly error?: string | null;
    readonly onRefresh?: () => void;
    readonly onOpenTasks?: () => void;
}
/** Thin, DOM-free Mobile summary card rendered with an injected React Native UI kit. */
export declare function TasksSummaryCard({ ui, summary, loading, error, onRefresh, onOpenTasks }: TasksSummaryCardProps): import("react").JSX.Element;
export default TasksSummaryCard;
