import type { CalendarPage, ScheduledPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Canonical server endpoint for calendar pages. */
export declare const CALENDAR_API_PATH = "/api/calendar";
/** Canonical server endpoint for scheduled reminders and check-ins. */
export declare const SCHEDULED_API_PATH = "/api/scheduled";
/** Canonical server endpoint used to request natural-language calendar additions. */
export declare const TALK_API_PATH = "/api/talk";
/** Draft payload for asking the assistant to add a calendar event. */
export interface CalendarEventDraft {
    readonly title: string;
    readonly day: string;
    readonly start: string;
    readonly end: string;
    readonly allDay: boolean;
    readonly calendar: string;
    readonly location: string;
    readonly notes: string;
}
/** Draft payload for asking the assistant to schedule a reminder or check-in. */
export interface CalendarReminderDraft {
    readonly title: string;
    readonly day: string;
    readonly time: string;
    readonly notes: string;
}
/** Typed Calendar API client bound to a host-supplied [`HostHttpClient`]. */
export interface CalendarApiClient {
    getCalendar(from: string, to: string, signal?: AbortSignal): Promise<CalendarPage>;
    listScheduled(signal?: AbortSignal): Promise<ScheduledPage>;
    requestAddEvent(draft: CalendarEventDraft, room?: number): Promise<unknown>;
    requestAddReminder(draft: CalendarReminderDraft, room?: number): Promise<unknown>;
}
/** Formats the natural-language talk message matching Desktop's existing calendar event creation flow. */
export declare function formatAddEventPrompt(draft: CalendarEventDraft): string;
/** Formats the natural-language talk message matching Desktop's existing reminder creation flow. */
export declare function formatAddReminderPrompt(draft: CalendarReminderDraft): string;
/** Creates a framework-neutral Calendar API client over canonical `/api/*` paths. */
export declare function createCalendarApiClient(http: HostHttpClient): CalendarApiClient;
