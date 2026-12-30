/** Canonical server endpoint for calendar pages. */
export const CALENDAR_API_PATH = "/api/calendar";
/** Formats the natural-language prompt matching Desktop's existing calendar event creation flow. */
export function formatAddEventPrompt(draft) {
    const when = draft.allDay ? " (all day)" : ` from ${draft.start} to ${draft.end}`;
    const where = draft.location ? ` at "${draft.location}"` : "";
    return `Add calendar event "${draft.title}" on ${draft.day}${when} on calendar "${draft.calendar}"${where}.`;
}
/** Formats the natural-language prompt matching Desktop's existing reminder creation flow. */
export function formatAddReminderPrompt(draft) {
    const notes = draft.notes.trim() ? `: ${draft.notes.trim()}` : "";
    return `Schedule a reminder/check-in for "${draft.title}" on ${draft.day} at ${draft.time}${notes}.`;
}
/** Creates a framework-neutral Calendar API client using only calendar-owned routes and injected host callbacks. */
export function createCalendarApiClient(http, host) {
    return {
        getCalendar(from, to, signal) {
            return http.get(CALENDAR_API_PATH, { query: { from, to }, ...(signal ? { signal } : {}) });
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
