/** Canonical server endpoint for calendar pages. */
export const CALENDAR_API_PATH = "/api/calendar";
/** Canonical server endpoint for scheduled reminders and check-ins. */
export const SCHEDULED_API_PATH = "/api/scheduled";
/** Canonical server endpoint used to request natural-language calendar additions. */
export const TALK_API_PATH = "/api/talk";
/** Formats the natural-language talk message matching Desktop's existing calendar event creation flow. */
export function formatAddEventPrompt(draft) {
    const when = draft.allDay ? " (all day)" : ` from ${draft.start} to ${draft.end}`;
    const where = draft.location ? ` at "${draft.location}"` : "";
    return `Add calendar event "${draft.title}" on ${draft.day}${when} on calendar "${draft.calendar}"${where}.`;
}
/** Formats the natural-language talk message matching Desktop's existing reminder creation flow. */
export function formatAddReminderPrompt(draft) {
    const notes = draft.notes.trim() ? `: ${draft.notes.trim()}` : "";
    return `Schedule a reminder/check-in for "${draft.title}" on ${draft.day} at ${draft.time}${notes}.`;
}
/** Creates a framework-neutral Calendar API client over canonical `/api/*` paths. */
export function createCalendarApiClient(http) {
    return {
        getCalendar(from, to, signal) {
            return http.get(CALENDAR_API_PATH, { query: { from, to }, ...(signal ? { signal } : {}) });
        },
        listScheduled(signal) {
            return http.get(SCHEDULED_API_PATH, signal ? { signal } : undefined);
        },
        requestAddEvent(draft, room = 1) {
            return http.post(TALK_API_PATH, { room, text: formatAddEventPrompt(draft), files: [] });
        },
        requestAddReminder(draft, room = 1) {
            return http.post(TALK_API_PATH, { room, text: formatAddReminderPrompt(draft), files: [] });
        },
    };
}
