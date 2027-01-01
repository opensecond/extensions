import { type TasksDesktopHostBridge } from "../host.js";
export interface WeeklyTrendChartProps {
    readonly weeks: readonly number[];
    readonly weekStarts?: readonly string[] | null;
    readonly since?: string | null;
}
/** Crisp SVG 8-week throughput visualization using semantic theme tokens. */
export declare function WeeklyTrendChart({ weeks, weekStarts, since }: WeeklyTrendChartProps): import("react").JSX.Element | null;
export interface WeeklyReportPageProps {
    readonly host?: TasksDesktopHostBridge;
}
/** Weekly Report / Review page with 8-week throughput chart, goal rollups, and finished work list. */
export declare function WeeklyReportPage({ host: hostProp }: WeeklyReportPageProps): import("react").JSX.Element;
