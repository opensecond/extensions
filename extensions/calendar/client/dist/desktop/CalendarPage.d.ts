import type { CalendarPage as CalendarPageData, ScheduledItem } from "@opensecond/api-types";
import { type HostHttpClient, type HostUiBridge } from "@opensecond/client-kernel";
/** Props accepted by the colocated desktop [`CalendarPage`] view. */
export interface CalendarPageProps {
    readonly http?: HostHttpClient;
    readonly ui?: HostUiBridge;
    readonly preview?: boolean;
    readonly demo?: boolean;
    readonly previewPage?: CalendarPageData;
    readonly previewScheduled?: readonly ScheduledItem[];
    readonly onOpenTask?: (taskId: number) => void;
    readonly onOpenProject?: (projectId: number) => void;
    readonly onOpenConnections?: () => void;
    readonly listScheduled?: (signal?: AbortSignal) => Promise<{
        items: ScheduledItem[];
    }>;
    readonly sendPrompt?: (room: number, text: string) => Promise<unknown>;
    readonly pollIntervalMs?: number;
}
/**
 * Self-contained colocated desktop Calendar view: accounts sidebar with rules card, natural-language quick add,
 * Day / Week / Month views, overlap indicators, reminders drawer, and event/reminder modals.
 */
export declare function CalendarPage(props: CalendarPageProps): import("react").JSX.Element;
