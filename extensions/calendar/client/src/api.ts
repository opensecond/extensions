import type { CalendarPage, ScheduledPage } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";

/** Canonical server endpoint for calendar pages. */
export const CALENDAR_API_PATH = "/api/calendar";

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
export function formatAddEventPrompt(draft: CalendarEventDraft): string {
  const when = draft.allDay ? " (all day)" : ` from ${draft.start} to ${draft.end}`;
  const where = draft.location ? ` at "${draft.location}"` : "";
  return `Add calendar event "${draft.title}" on ${draft.day}${when} on calendar "${draft.calendar}"${where}.`;
}

/** Formats the natural-language prompt matching Desktop's existing reminder creation flow. */
export function formatAddReminderPrompt(draft: CalendarReminderDraft): string {
  const notes = draft.notes.trim() ? `: ${draft.notes.trim()}` : "";
  return `Schedule a reminder/check-in for "${draft.title}" on ${draft.day} at ${draft.time}${notes}.`;
}

/** Creates a framework-neutral Calendar API client using only calendar-owned routes and injected host callbacks. */
export function createCalendarApiClient(http: HostHttpClient, host?: CalendarHostCallbacks): CalendarApiClient {
  return {
    getCalendar(from, to, signal) {
      return http.get<CalendarPage>(CALENDAR_API_PATH, { query: { from, to }, ...(signal ? { signal } : {}) });
    },
    listScheduled(signal) {
      if (host?.listScheduled) {
        return host.listScheduled(signal);
      }
      return Promise.resolve({ items: [] });
    },
    requestAddEvent(draft, room = 1) {
      if (host?.sendPrompt) {
        return host.sendPrompt(room, formatAddEventPrompt(draft));
      }
      return Promise.reject(new Error("Calendar host prompt capability is not configured"));
    },
    requestAddReminder(draft, room = 1) {
      if (host?.sendPrompt) {
        return host.sendPrompt(room, formatAddReminderPrompt(draft));
      }
      return Promise.reject(new Error("Calendar host prompt capability is not configured"));
    },
  };
}
