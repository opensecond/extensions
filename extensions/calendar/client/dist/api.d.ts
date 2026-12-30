import type { CalendarPage, ScheduledPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
/** Canonical server endpoint for calendar pages. */
export declare const CALENDAR_API_PATH = "/api/calendar";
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
/** Host-injected callbacks for Core endpoints outside the Calendar extension boundary. */
export interface CalendarHostCallbacks {
    /** Fetches scheduled reminders and check-ins from the host shell. */
    readonly listScheduled?: (signal?: AbortSignal) => Promise<ScheduledPage>;
    /** Dispatches a natural-language prompt through the host shell's chat endpoint. */
    readonly sendPrompt?: (room: number, text: string) => Promise<unknown>;
}
/** Typed Calendar API client bound to a host-supplied [`HostHttpClient`] and optional host callbacks. */
export interface CalendarApiClient {
    getCalendar(from: string, to: string, signal?: AbortSignal): Promise<CalendarPage>;
    listScheduled(signal?: AbortSignal): Promise<ScheduledPage>;
    requestAddEvent(draft: CalendarEventDraft, room?: number): Promise<unknown>;
    requestAddReminder(draft: CalendarReminderDraft, room?: number): Promise<unknown>;
}
/** Formats the natural-language prompt matching Desktop's existing calendar event creation flow. */
export declare function formatAddEventPrompt(draft: CalendarEventDraft): string;
/** Formats the natural-language prompt matching Desktop's existing reminder creation flow. */
export declare function formatAddReminderPrompt(draft: CalendarReminderDraft): string;
/** Creates a framework-neutral Calendar API client using only calendar-owned routes and injected host callbacks. */
export declare function createCalendarApiClient(http: HostHttpClient, host?: CalendarHostCallbacks): CalendarApiClient;
