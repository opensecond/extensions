import { type TasksMobileHostBridge } from "../host.js";
/** Props for [`WeeklyReportScreen`]. */
export interface WeeklyReportScreenProps {
    readonly host?: TasksMobileHostBridge;
    readonly nowMs?: number;
}
/**
 * Mobile Weekly Report screen summarizing the past 7 days:
 * completed tasks/issues, live board stage counts, pending Needs You count, goal momentum,
 * and a one-tap copy-summary action via `HostUiBridge.copyText`.
 */
export declare function WeeklyReportScreen({ host: hostOverride, nowMs }: WeeklyReportScreenProps): import("react").JSX.Element;
export default WeeklyReportScreen;
