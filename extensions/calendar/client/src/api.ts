import type { CalendarPage, ScheduledPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/** Canonical server endpoint for calendar pages. */
export const CALENDAR_API_PATH = "/api/calendar";

/** Canonical server endpoint for scheduled reminders and check-ins. */
export const SCHEDULED_API_PATH = "/api/scheduled";

/** Canonical server endpoint used to request natural-language calendar additions. */
export const TALK_API_PATH = "/api/talk";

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
export function formatAddEventPrompt(draft: CalendarEventDraft): string {
  const when = draft.allDay ? " (all day)" : ` from ${draft.start} to ${draft.end}`;
  const where = draft.location ? ` at "${draft.location}"` : "";
  return `Add calendar event "${draft.title}" on ${draft.day}${when} on calendar "${draft.calendar}"${where}.`;
}

/** Formats the natural-language talk message matching Desktop's existing reminder creation flow. */
export function formatAddReminderPrompt(draft: CalendarReminderDraft): string {
  const notes = draft.notes.trim() ? `: ${draft.notes.trim()}` : "";
  return `Schedule a reminder/check-in for "${draft.title}" on ${draft.day} at ${draft.time}${notes}.`;
}

/** Creates a framework-neutral Calendar API client over canonical `/api/*` paths. */
export function createCalendarApiClient(http: HostHttpClient): CalendarApiClient {
  return {
    getCalendar(from, to, signal) {
      return http.get<CalendarPage>(CALENDAR_API_PATH, { query: { from, to }, ...(signal ? { signal } : {}) });
    },
    listScheduled(signal) {
      return http.get<ScheduledPage>(SCHEDULED_API_PATH, signal ? { signal } : undefined);
    },
    requestAddEvent(draft, room = 1) {
      return http.post(TALK_API_PATH, { room, text: formatAddEventPrompt(draft), files: [] });
    },
    requestAddReminder(draft, room = 1) {
      return http.post(TALK_API_PATH, { room, text: formatAddReminderPrompt(draft), files: [] });
    },
  };
}
