import type { ReactElement } from "react";
import type { ProactiveStatusView, ProactiveTimelineEntry } from "../model.js";
/** Props accepted by the colocated Desktop Proactive overview panel. */
export interface ProactiveDesktopPanelProps {
    readonly status: ProactiveStatusView | null;
    readonly timeline: readonly ProactiveTimelineEntry[];
    readonly onToggleEnabled?: (enabled: boolean) => void;
}
/** Lightweight Desktop React surface for `opensecond-plugin-proactive`. */
export declare function ProactiveDesktopPanel({ status, timeline, onToggleEnabled }: ProactiveDesktopPanelProps): ReactElement;
