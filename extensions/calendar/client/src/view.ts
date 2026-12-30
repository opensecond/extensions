import type { CalendarEvent, ScheduledItem } from "@opensecond/api-types";
import type { HostHttpClient } from "@opensecond/client-kernel";
import type {
  DeclarativeViewProvider,
  ExtensionViewActionEvent,
  ExtensionViewDocument,
  ExtensionViewNode,
  ExtensionViewTone,
} from "@opensecond/client-kernel/ui";
import type { CalendarHostCallbacks } from "./api.js";
import { addDays, formatIsoDay, liveCalendarAccounts } from "./model.js";
import type { CalendarStore, CalendarStoreState } from "./store.js";

const DEFAULT_RANGE_DAYS = 7;
const MAX_VISIBLE_EVENTS = 12;
const MAX_VISIBLE_REMINDERS = 8;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** Canonical action IDs emitted by Calendar declarative views. */
export const CALENDAR_VIEW_ACTIONS = {
  refresh: "refresh",
} as const;

/** Union of action IDs emitted by Calendar declarative views. */
export type CalendarViewActionId = (typeof CALENDAR_VIEW_ACTIONS)[keyof typeof CALENDAR_VIEW_ACTIONS];

/** Pure snapshot input accepted by [`buildCalendarDeclarativeView`]. */
export interface CalendarViewState extends CalendarStoreState {
  readonly disabled?: boolean;
}

/** Options wiring a [`CalendarStore`] and host callbacks into a [`DeclarativeViewProvider`]. */
export interface CalendarDeclarativeViewOptions {
  readonly store: CalendarStore;
  readonly getHttp?: () => HostHttpClient | undefined;
  readonly now?: () => Date;
  readonly rangeDays?: number;
  readonly host?: CalendarHostCallbacks;
  readonly disabled?: boolean;
  readonly onRefresh?: () => void | Promise<void>;
}

function formatClockTime(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatEventTimeRange(event: CalendarEvent): string {
  if (event.allDay) {
    return `${event.day} · All day`;
  }
  const start = formatClockTime(event.start);
  const end = formatClockTime(event.end);
  if (start && end) {
    return `${event.day} · ${start}–${end}`;
  }
  return event.day;
}

function formatEventSubtitle(event: CalendarEvent): string {
  const parts: string[] = [formatEventTimeRange(event)];
  if (event.calendar) parts.push(event.calendar);
  if (event.location) parts.push(event.location);
  return parts.join(" · ");
}

function formatReminderSubtitle(item: ScheduledItem): string {
  const parts: string[] = [item.kind];
  if (item.repeat) {
    parts.push(item.repeat);
  } else if (item.nextAt) {
    const nextDate = new Date(item.nextAt);
    if (!Number.isNaN(nextDate.getTime())) {
      parts.push(`${formatIsoDay(nextDate)} ${pad2(nextDate.getHours())}:${pad2(nextDate.getMinutes())}`);
    }
  }
  if (item.note) parts.push(item.note);
  return parts.join(" · ");
}

function formatRangeSubtitle(state: CalendarStoreState): string {
  if (!state.page) {
    return "Upcoming events, calendar sources, and scheduled reminders.";
  }
  return state.page.from === state.page.to ? state.page.from : `${state.page.from} to ${state.page.to}`;
}

function toneForEvent(event: CalendarEvent): ExtensionViewTone {
  switch (event.kind) {
    case "suggested":
      return "warn";
    case "new":
      return "success";
    case "cancelled":
    case "declined":
      return "danger";
    default:
      return "neutral";
  }
}

/** Builds a pure JSON-serializable declarative overview document for the Calendar extension. */
export function buildCalendarDeclarativeView(state: CalendarViewState): ExtensionViewDocument {
  const { page, reminders, loading, error } = state;
  const events = page?.events ?? [];
  const items = page?.items ?? [];
  const calendarCount = page ? (liveCalendarAccounts(events)[0]?.calendars.length ?? 0) : null;
  const hasHardDeadline = items.some((item) => item.hard);
  const actionsDisabled = Boolean(state.disabled);
  const nodes: ExtensionViewNode[] = [];

  if (error) {
    nodes.push({
      kind: "notice",
      id: "calendar-error",
      tone: "danger",
      title: "Could not load Calendar",
      body: error,
      action: { id: CALENDAR_VIEW_ACTIONS.refresh, label: "Retry", variant: "secondary", loading },
    });
  } else if (!page && loading) {
    nodes.push({
      kind: "notice",
      id: "calendar-loading",
      tone: "neutral",
      title: "Loading Calendar…",
    });
  }

  if (page?.note) {
    nodes.push({
      kind: "notice",
      id: "calendar-source-note",
      tone: "warn",
      title: "Showing cached calendar data",
      body: page.note,
    });
  }

  nodes.push({
    kind: "section",
    id: "calendar-overview",
    title: "Calendar",
    subtitle: formatRangeSubtitle(state),
    ...(page ? { badge: `${events.length} event${events.length === 1 ? "" : "s"}` } : {}),
    action: { id: CALENDAR_VIEW_ACTIONS.refresh, label: "Refresh", variant: "secondary", loading },
    children: [
      {
        kind: "kpi_grid",
        id: "calendar-kpis",
        items: [
          {
            id: "calendar-events",
            label: "Events",
            value: page ? String(events.length) : "—",
            tone: "neutral",
          },
          {
            id: "calendar-reminders-count",
            label: "Reminders",
            value: page || reminders.length > 0 ? String(reminders.length) : "—",
            tone: "neutral",
          },
          {
            id: "calendar-sources",
            label: "Calendars",
            value: calendarCount !== null ? String(calendarCount) : "—",
            tone: "neutral",
          },
          {
            id: "calendar-deadlines",
            label: "Deadlines",
            value: page ? String(items.length) : "—",
            tone: hasHardDeadline ? "warn" : "neutral",
          },
        ],
      },
      {
        kind: "action_row",
        id: "calendar-actions",
        actions: [
          {
            id: CALENDAR_VIEW_ACTIONS.refresh,
            label: loading ? "Refreshing…" : "Refresh calendar",
            variant: "secondary",
            disabled: actionsDisabled,
            loading,
          },
        ],
      },
    ],
  });

  const eventChildren: ExtensionViewNode[] = [];
  if (events.length > 0) {
    for (const event of events.slice(0, MAX_VISIBLE_EVENTS)) {
      const badge = event.allDay ? "All day" : event.kind && event.kind !== "event" ? event.kind : undefined;
      eventChildren.push({
        kind: "list_row",
        id: `event-${event.id}`,
        title: event.title,
        subtitle: formatEventSubtitle(event),
        ...(badge ? { badge } : {}),
        icon: "calendar",
        tone: toneForEvent(event),
      });
    }
    if (events.length > MAX_VISIBLE_EVENTS) {
      eventChildren.push({
        kind: "notice",
        id: "calendar-events-overflow",
        tone: "neutral",
        title: `Showing ${MAX_VISIBLE_EVENTS} of ${events.length} events`,
      });
    }
  } else if (page) {
    eventChildren.push({
      kind: "notice",
      id: "calendar-events-empty",
      tone: "neutral",
      title: "No upcoming events",
      body: "Your calendar is clear for this range.",
    });
  } else if (!loading && !error) {
    eventChildren.push({
      kind: "notice",
      id: "calendar-events-idle",
      tone: "neutral",
      title: "No calendar data loaded yet",
      body: "Refresh to load upcoming events and reminders.",
    });
  }

  nodes.push({
    kind: "section",
    id: "calendar-upcoming-events",
    title: "Upcoming Events",
    ...(events.length > 0 ? { badge: String(events.length) } : {}),
    children: eventChildren,
  });

  if (reminders.length > 0) {
    const reminderChildren: ExtensionViewNode[] = [];
    for (const item of reminders.slice(0, MAX_VISIBLE_REMINDERS)) {
      reminderChildren.push({
        kind: "list_row",
        id: `reminder-${item.id}`,
        title: item.title,
        subtitle: formatReminderSubtitle(item),
        icon: "clock",
        tone: "neutral",
      });
    }
    nodes.push({
      kind: "section",
      id: "calendar-reminders",
      title: "Reminders",
      badge: String(reminders.length),
      children: reminderChildren,
    });
  }

  return {
    id: "calendar.overview",
    title: "Calendar",
    nodes,
  };
}

/** Creates a framework-neutral [`DeclarativeViewProvider`] backed by a [`CalendarStore`]. */
export function createCalendarDeclarativeViewProvider(options: CalendarDeclarativeViewOptions): DeclarativeViewProvider {
  const { store, getHttp, now = () => new Date(), rangeDays = DEFAULT_RANGE_DAYS, host, disabled = false, onRefresh } = options;
  let cachedState: CalendarStoreState | null = null;
  let cachedViewDoc: ExtensionViewDocument | null = null;

  const getDocument = (): ExtensionViewDocument => {
    const state = store.getState();
    if (cachedState === state && cachedViewDoc !== null) {
      return cachedViewDoc;
    }
    const nextDoc = buildCalendarDeclarativeView({
      ...state,
      ...(disabled ? { disabled: true } : {}),
    });
    cachedState = state;
    cachedViewDoc = nextDoc;
    return nextDoc;
  };

  const onAction = (event: ExtensionViewActionEvent): void | Promise<void> => {
    if (event.actionId !== CALENDAR_VIEW_ACTIONS.refresh) {
      return;
    }
    if (onRefresh) {
      return onRefresh();
    }
    const http = getHttp?.();
    if (!http) {
      return;
    }
    const anchor = now();
    const from = formatIsoDay(anchor);
    const to = formatIsoDay(addDays(anchor, Math.max(1, rangeDays) - 1));
    return store.refresh(http, from, to, undefined, host);
  };

  return {
    subscribe(listener) {
      return store.subscribe(listener);
    },
    getDocument,
    onAction,
  };
}
