import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createNoopHostUi } from "@opensecond/client-kernel";
import { LIGHT_COLORS, MOTION_DURATION_MS, MOTION_EASING, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { createCalendarApiClient } from "../api.js";
import { DEFAULT_CALENDAR_RULES, DEMO_CALENDAR_ACCOUNTS, DEMO_CALENDAR_ANCHOR, DEMO_CALENDAR_PAGE, DEMO_QUICK_ADD, DEMO_RULES, HOUR_HEIGHT_PX, WEEKDAYS_MON_START, addDays, addMonthsClamped, buildCalendarRange, calendarColor, eventHue, formatIsoDay, layoutDayEvents, liveCalendarAccounts, parseIsoDay, parseQuickAdd, quickAddWhen, } from "../model.js";
const C = {
    bg: `var(--eh-bg, ${LIGHT_COLORS.bgPrimary})`,
    bgSecondary: `var(--eh-bg-secondary, ${LIGHT_COLORS.bgSecondary})`,
    surface: `var(--eh-surface, ${LIGHT_COLORS.surfaceL1})`,
    cardBg: `var(--eh-card-bg, ${LIGHT_COLORS.surfaceL2})`,
    selected: `var(--eh-selected-bg, ${LIGHT_COLORS.selectedBg})`,
    borderLight: `var(--eh-border-subtle, ${LIGHT_COLORS.borderLight})`,
    border: `var(--eh-border, ${LIGHT_COLORS.borderDefault})`,
    borderHeavy: `var(--eh-border-heavy, ${LIGHT_COLORS.borderHeavy})`,
    text: `var(--eh-text, ${LIGHT_COLORS.textPrimary})`,
    textMuted: `var(--eh-text-muted, ${LIGHT_COLORS.textSecondary})`,
    textFaint: `var(--eh-text-faint, ${LIGHT_COLORS.textTertiary})`,
    cta: `var(--eh-cta, ${LIGHT_COLORS.cta})`,
    ctaFg: `var(--eh-cta-fg, ${LIGHT_COLORS.ctaFg})`,
    sun: `var(--eh-sun, ${LIGHT_COLORS.sun})`,
    warn: `var(--eh-warn, ${LIGHT_COLORS.statusWarning})`,
    warnSoft: `var(--eh-warn-soft, ${LIGHT_COLORS.statusWarningBg})`,
    warnText: `var(--eh-warn-text, ${LIGHT_COLORS.statusWarningText})`,
    danger: `var(--eh-danger, ${LIGHT_COLORS.statusError})`,
    dangerSoft: `var(--eh-danger-soft, ${LIGHT_COLORS.statusErrorBg})`,
    hover: `var(--eh-hover, ${LIGHT_COLORS.surfaceL3})`,
    scrim: `var(--eh-scrim, ${LIGHT_COLORS.bgScrim})`,
};
const TRANSITION = `${MOTION_DURATION_MS.fast}ms ${MOTION_EASING.standard}`;
const S = {
    page: {
        display: "flex",
        flexDirection: "column",
        flex: "1 1 0%",
        minHeight: 0,
        width: "100%",
        height: "100%",
        backgroundColor: C.bg,
        color: C.text,
        fontSize: TYPOGRAPHY.body.fontSize,
        lineHeight: `${TYPOGRAPHY.body.lineHeight}px`,
    },
    header: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACING.md,
        padding: `${SPACING.sm}px ${SPACING.lg}px`,
        borderBottom: `1px solid ${C.borderLight}`,
        backgroundColor: C.bg,
        flexShrink: 0,
        flexWrap: "wrap",
    },
    body: {
        position: "relative",
        display: "flex",
        flex: "1 1 0%",
        minHeight: 0,
        overflow: "hidden",
    },
    col: {
        width: 248,
        flexShrink: 0,
        borderRight: `1px solid ${C.borderLight}`,
        backgroundColor: C.bgSecondary,
        padding: `4px 10px 12px`,
        overflowY: "auto",
    },
    btn: (active = false, primary = false) => ({
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        height: 30,
        padding: "0 11px",
        borderRadius: RADII.md,
        border: `1px solid ${primary ? C.cta : active ? C.borderHeavy : C.border}`,
        backgroundColor: primary ? C.cta : active ? C.surface : "transparent",
        color: primary ? C.ctaFg : C.text,
        fontSize: TYPOGRAPHY.caption.fontSize,
        fontWeight: 500,
        cursor: "pointer",
        transition: `background-color ${TRANSITION}`,
    }),
    iconBtn: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 28,
        height: 28,
        borderRadius: RADII.sm,
        border: "none",
        backgroundColor: "transparent",
        color: C.textMuted,
        cursor: "pointer",
    },
    tag: {
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "2px 8px",
        borderRadius: RADII.full,
        backgroundColor: C.surface,
        border: `1px solid ${C.borderLight}`,
        fontSize: TYPOGRAPHY.micro.fontSize,
        color: C.textMuted,
        whiteSpace: "nowrap",
    },
    input: {
        width: "100%",
        padding: "7px 10px",
        borderRadius: RADII.sm,
        border: `1px solid ${C.border}`,
        backgroundColor: C.bg,
        color: C.text,
        fontSize: TYPOGRAPHY.caption.fontSize,
        boxSizing: "border-box",
    },
    modalBackdrop: {
        position: "fixed",
        inset: 0,
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: C.scrim,
        padding: SPACING.lg,
    },
    modalCard: {
        width: "100%",
        maxWidth: 440,
        maxHeight: "90vh",
        overflowY: "auto",
        borderRadius: RADII.lg,
        border: `1px solid ${C.border}`,
        backgroundColor: C.cardBg,
        boxShadow: "0 24px 60px -18px rgba(0, 0, 0, 0.35)",
        padding: SPACING.lg,
        display: "flex",
        flexDirection: "column",
        gap: SPACING.md,
    },
};
function SvgIcon({ size = 14, children }) {
    return (_jsx("svg", { "aria-hidden": "true", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", style: { flexShrink: 0 }, children: children }));
}
function CalendarIcon({ size = 14 }) {
    return (_jsxs(SvgIcon, { size: size, children: [_jsx("rect", { x: "3", y: "4", width: "18", height: "18", rx: "2" }), _jsx("line", { x1: "16", y1: "2", x2: "16", y2: "6" }), _jsx("line", { x1: "8", y1: "2", x2: "8", y2: "6" }), _jsx("line", { x1: "3", y1: "10", x2: "21", y2: "10" })] }));
}
function AccountIcon({ icon }) {
    if (icon === "globe") {
        return (_jsxs(SvgIcon, { children: [_jsx("circle", { cx: "12", cy: "12", r: "10" }), _jsx("line", { x1: "2", y1: "12", x2: "22", y2: "12" }), _jsx("path", { d: "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" })] }));
    }
    if (icon === "message") {
        return (_jsx(SvgIcon, { children: _jsx("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }) }));
    }
    return _jsx(CalendarIcon, {});
}
function AlertIcon() {
    return (_jsxs(SvgIcon, { size: 12, children: [_jsx("path", { d: "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" }), _jsx("line", { x1: "12", y1: "9", x2: "12", y2: "13" }), _jsx("line", { x1: "12", y1: "17", x2: "12.01", y2: "17" })] }));
}
function ToggleSwitch({ checked, label, testId, onChange, }) {
    return (_jsx("button", { type: "button", role: "switch", "aria-checked": checked, "aria-label": label, "data-testid": testId, onClick: () => onChange(!checked), style: {
            width: 34,
            height: 20,
            borderRadius: RADII.full,
            border: "none",
            padding: 2,
            backgroundColor: checked ? C.cta : C.borderHeavy,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: checked ? "flex-end" : "flex-start",
            cursor: "pointer",
            flexShrink: 0,
        }, children: _jsx("span", { style: { width: 16, height: 16, borderRadius: RADII.full, backgroundColor: checked ? C.ctaFg : C.bg } }) }));
}
function rangeLabel(days, mode, anchor) {
    if (mode === "month")
        return anchor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const first = days[0];
    const last = days[days.length - 1];
    if (!first || !last)
        return "";
    if (mode === "day") {
        return first.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    }
    const left = first.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const right = first.getMonth() === last.getMonth() ? String(last.getDate()) : last.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${left} – ${right}, ${last.getFullYear()}`;
}
const hourLabel = (hour) => new Date(2026, 0, 1, hour).toLocaleTimeString("en-US", { hour: "numeric" });
function itemBadgeColors(item) {
    if (item.kind === "deadline" && item.hard)
        return { bg: C.dangerSoft, fg: C.danger };
    if (item.kind === "deadline")
        return { bg: C.warnSoft, fg: C.warnText };
    return { bg: C.selected, fg: C.text };
}
/**
 * Self-contained colocated desktop Calendar view: accounts sidebar with rules card, natural-language quick add,
 * Day / Week / Month views, overlap indicators, reminders drawer, and event/reminder modals.
 */
export function CalendarPage(props) {
    const { http, ui = createNoopHostUi(), preview = false, demo = false, previewPage, previewScheduled = [], onOpenTask, onOpenProject, onOpenConnections, listScheduled, sendPrompt, pollIntervalMs = 60_000, } = props;
    const [mode, setMode] = useState("week");
    const [anchor, setAnchor] = useState(() => (demo ? DEMO_CALENDAR_ANCHOR : new Date()));
    const [page, setPage] = useState(() => (demo ? DEMO_CALENDAR_PAGE : preview ? (previewPage ?? null) : null));
    const [reminders, setReminders] = useState(() => (preview ? previewScheduled : []));
    const [selectedEvent, setSelectedEvent] = useState(null);
    const [hidden, setHidden] = useState(() => new Set(demo ? DEMO_CALENDAR_ACCOUNTS.flatMap((a) => a.calendars.filter((c) => c.hiddenByDefault).map((c) => c.name)) : []));
    const [rules, setRules] = useState(() => {
        const initial = {};
        if (demo)
            initial.Northstar = DEMO_RULES;
        return initial;
    });
    const [rulesFor, setRulesFor] = useState(() => (demo ? { name: "Northstar", top: 118 } : null));
    const [quickText, setQuickText] = useState(() => (demo ? DEMO_QUICK_ADD : ""));
    const [remindersOpen, setRemindersOpen] = useState(false);
    const [legendOpen, setLegendOpen] = useState(false);
    const [addOpen, setAddOpen] = useState(false);
    const [addTab, setAddTab] = useState("event");
    const [newTitle, setNewTitle] = useState("");
    const [newDay, setNewDay] = useState(() => formatIsoDay(new Date()));
    const [newStartTime, setNewStartTime] = useState("11:00");
    const [newEndTime, setNewEndTime] = useState("12:00");
    const [newAllDay, setNewAllDay] = useState(false);
    const [newCalendar, setNewCalendar] = useState("Work");
    const [newLocation, setNewLocation] = useState("");
    const [newNotes, setNewNotes] = useState("");
    const scrollRef = useRef(null);
    const bodyRef = useRef(null);
    const rulesRef = useRef(null);
    const api = useMemo(() => http
        ? createCalendarApiClient(http, {
            ...(listScheduled ? { listScheduled } : {}),
            ...(sendPrompt ? { sendPrompt } : {}),
        })
        : null, [http, listScheduled, sendPrompt]);
    const range = useMemo(() => buildCalendarRange(mode, anchor), [mode, anchor]);
    const todayIso = formatIsoDay(demo ? DEMO_CALENDAR_ANCHOR : new Date());
    const showsToday = useMemo(() => {
        if (mode === "month") {
            const now = new Date();
            return anchor.getFullYear() === now.getFullYear() && anchor.getMonth() === now.getMonth();
        }
        return range.days.some((d) => formatIsoDay(d) === todayIso);
    }, [mode, anchor, range.days, todayIso]);
    const loadCalendar = useCallback(async () => {
        if (demo)
            return;
        if (!api || preview) {
            if (preview) {
                if (previewPage)
                    setPage((prev) => prev ?? previewPage);
                if (previewScheduled.length > 0)
                    setReminders((prev) => (prev.length > 0 ? prev : previewScheduled));
            }
            return;
        }
        try {
            const [cal, sched] = await Promise.all([api.getCalendar(range.from, range.to), api.listScheduled()]);
            setPage(cal);
            setReminders(sched.items);
        }
        catch {
            // Keep last cached page when the server is unreachable.
        }
    }, [api, demo, preview, previewPage, previewScheduled, range.from, range.to]);
    useEffect(() => {
        loadCalendar().catch(() => undefined);
        if (preview || demo || pollIntervalMs <= 0)
            return undefined;
        const id = setInterval(() => {
            loadCalendar().catch(() => undefined);
        }, pollIntervalMs);
        return () => clearInterval(id);
    }, [loadCalendar, preview, demo, pollIntervalMs]);
    useEffect(() => {
        if (mode === "month" || !scrollRef.current)
            return;
        const targetHour = showsToday && !demo ? Math.min(16, Math.max(7, new Date().getHours() - 2)) : 8;
        scrollRef.current.scrollTop = Math.max(0, targetHour * HOUR_HEIGHT_PX - (demo ? 10 : 14));
    }, [mode, showsToday, demo]);
    const stepRange = useCallback((dir) => {
        setAnchor((prev) => {
            if (mode === "day")
                return addDays(prev, dir);
            if (mode === "week")
                return addDays(prev, dir * 7);
            return addMonthsClamped(prev, dir);
        });
    }, [mode]);
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === "Escape") {
                setRulesFor(null);
                setLegendOpen(false);
                return;
            }
            if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey)
                return;
            if (e.key.toLowerCase() === "t") {
                e.preventDefault();
                setAnchor(new Date());
            }
            else if (e.key === "ArrowLeft") {
                e.preventDefault();
                stepRange(-1);
            }
            else if (e.key === "ArrowRight") {
                e.preventDefault();
                stepRange(1);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [stepRange]);
    useEffect(() => {
        if (!rulesFor)
            return undefined;
        const onDown = (e) => {
            const target = e.target;
            if (target && rulesRef.current?.contains(target))
                return;
            if (target instanceof Element && target.closest("[data-cal-row]"))
                return;
            setRulesFor(null);
        };
        window.addEventListener("pointerdown", onDown);
        return () => window.removeEventListener("pointerdown", onDown);
    }, [rulesFor]);
    const accounts = useMemo(() => (demo ? DEMO_CALENDAR_ACCOUNTS : liveCalendarAccounts(page?.events ?? [])), [demo, page?.events]);
    const calendarCount = accounts.reduce((sum, a) => sum + a.calendars.length, 0);
    const visibleEvents = useMemo(() => (page?.events ?? []).filter((e) => !hidden.has(e.calendar)), [page?.events, hidden]);
    const visibleItems = useMemo(() => page?.items ?? [], [page?.items]);
    const shownDays = useMemo(() => {
        if (mode !== "week")
            return range.days;
        return range.days.filter((d) => {
            const wd = d.getDay();
            if (wd !== 0 && wd !== 6)
                return true;
            const iso = formatIsoDay(d);
            return visibleEvents.some((e) => e.day === iso) || visibleItems.some((it) => it.day === iso);
        });
    }, [mode, range.days, visibleEvents, visibleItems]);
    const toggleShown = (name) => {
        setHidden((prev) => {
            const next = new Set(prev);
            if (next.has(name))
                next.delete(name);
            else
                next.add(name);
            return next;
        });
    };
    const rulesOf = (name) => ({ ...(rules[name] ?? DEFAULT_CALENDAR_RULES), show: !hidden.has(name) });
    const setRule = (name, key, value) => {
        if (key === "show") {
            toggleShown(name);
            return;
        }
        setRules((prev) => ({ ...prev, [name]: { ...(prev[name] ?? DEFAULT_CALENDAR_RULES), [key]: value } }));
    };
    const defaultCalendar = accounts.flatMap((a) => a.calendars).find((c) => c.meta === "default")?.name ?? accounts[0]?.calendars[0]?.name;
    const quick = useMemo(() => parseQuickAdd(quickText, range.days[0] ?? new Date()), [quickText, range.days]);
    const quickWhen = quickAddWhen(quick);
    const quickCalendar = demo ? "Personal" : (defaultCalendar ?? "Personal");
    const quickPlace = demo && quick.place ? "Seattle" : quick.place;
    const createEvent = async (draft) => {
        const startIso = draft.allDay ? `${draft.day}T00:00:00` : `${draft.day}T${draft.start}:00`;
        const endIso = draft.allDay ? `${formatIsoDay(addDays(parseIsoDay(draft.day), 1))}T00:00:00` : `${draft.day}T${draft.end}:00`;
        if (!api || preview) {
            const created = {
                id: `evt-${Date.now()}`,
                title: draft.title,
                start: new Date(startIso).toISOString(),
                end: new Date(endIso).toISOString(),
                allDay: draft.allDay,
                calendar: draft.calendar,
                location: draft.location || null,
                notes: draft.notes || null,
                people: 1,
                day: draft.day,
                kind: "event",
            };
            setPage((prev) => (prev ? { ...prev, events: [...prev.events, created] } : prev));
            ui.notify({ title: `Added event "${draft.title}"`, tone: "success" });
            return;
        }
        if (!sendPrompt) {
            ui.notify({ title: "Assistant prompt action is not configured", tone: "danger" });
            return;
        }
        await api.requestAddEvent(draft);
        ui.notify({ title: "Asked OpenSecond to add the event", tone: "success" });
    };
    const handleAddSubmit = async () => {
        const title = newTitle.trim();
        if (!title)
            return;
        if (addTab === "event") {
            await createEvent({
                title,
                day: newDay,
                start: newStartTime,
                end: newEndTime,
                allDay: newAllDay,
                calendar: newCalendar,
                location: newLocation.trim(),
                notes: newNotes.trim(),
            });
        }
        else if (!api || preview) {
            const atIso = new Date(`${newDay}T${newStartTime}:00`).toISOString();
            const createdItem = {
                id: `rem-${Date.now()}`,
                kind: "checkin",
                title,
                nextAt: atIso,
                repeat: "once",
                room: 1,
                note: newNotes.trim() || null,
                tasks: [],
                checkin: atIso,
            };
            setReminders((prev) => [createdItem, ...prev]);
            ui.notify({ title: `Added reminder "${title}"`, tone: "success" });
        }
        else if (!sendPrompt) {
            ui.notify({ title: "Assistant prompt action is not configured", tone: "danger" });
        }
        else {
            await api.requestAddReminder({ title, day: newDay, time: newStartTime, notes: newNotes });
            ui.notify({ title: "Asked OpenSecond to set the reminder", tone: "success" });
        }
        setAddOpen(false);
        setNewTitle("");
        setNewLocation("");
        setNewNotes("");
    };
    const openAddDialog = (tab, title = "") => {
        setAddTab(tab);
        setNewTitle(title);
        setNewDay(formatIsoDay(anchor));
        setAddOpen(true);
    };
    const submitQuickAdd = () => {
        const text = quickText.trim();
        if (!text) {
            openAddDialog("event");
            return;
        }
        if (quick.title && quick.day && quick.start && quick.end) {
            createEvent({
                title: quick.title,
                day: quick.day,
                start: quick.start,
                end: quick.end,
                allDay: false,
                calendar: quickCalendar,
                location: quick.place ?? "",
                notes: "",
            })
                .then(() => setQuickText(""))
                .catch(() => undefined);
            return;
        }
        openAddDialog("event", quick.title || text);
    };
    const openItemTarget = (item) => {
        if (item.task !== null && item.task !== undefined)
            onOpenTask?.(item.task);
        else if (item.project !== null && item.project !== undefined)
            onOpenProject?.(item.project);
    };
    const openRules = (name, row) => {
        if (rulesFor?.name === name) {
            setRulesFor(null);
            return;
        }
        const body = bodyRef.current?.getBoundingClientRect();
        const box = row.getBoundingClientRect();
        setRulesFor({ name, top: Math.max(8, box.top - (body?.top ?? 0) - 30) });
    };
    const sourceByName = (name) => accounts.flatMap((a) => a.calendars).find((c) => c.name === name);
    const accountOf = (name) => accounts.find((a) => a.calendars.some((c) => c.name === name));
    const eventBg = (calendar, kind) => {
        const color = calendarColor(eventHue(accounts, calendar));
        if (kind === "suggested")
            return `color-mix(in srgb, ${color} 10%, ${C.bg})`;
        if (kind === "new")
            return C.bg;
        return `color-mix(in srgb, ${color} 22%, ${C.bg})`;
    };
    const ruleSource = rulesFor ? sourceByName(rulesFor.name) : undefined;
    const ruleAccount = rulesFor ? accountOf(rulesFor.name) : undefined;
    const ruleValues = rulesFor ? rulesOf(rulesFor.name) : null;
    const ruleRows = rulesFor
        ? [
            { key: "show", label: "Show in the calendar", demoOnly: false },
            { key: "busy", label: "Counts as busy for other calendars", demoOnly: true },
            { key: "defaultTarget", label: `New ${rulesFor.name} events go here`, demoOnly: true },
        ]
        : [];
    const helpRows = [
        { key: "suggest", label: "Everyday may suggest times" },
        { key: "workingHours", label: "Nothing before 9 AM or after 6 PM" },
        { key: "fridayFree", label: "Keep Friday afternoons free" },
    ];
    return (_jsxs("div", { "data-testid": "calendar-page", style: S.page, children: [_jsxs("header", { style: S.header, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: SPACING.md }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: TYPOGRAPHY.title.fontSize }, children: [_jsx(CalendarIcon, { size: 16 }), _jsx("span", { children: "Calendar" })] }), _jsx("div", { role: "tablist", "aria-label": "Calendar view mode", "data-testid": "calendar-mode", style: {
                                    display: "inline-flex",
                                    padding: 2,
                                    borderRadius: RADII.md,
                                    backgroundColor: C.surface,
                                    border: `1px solid ${C.borderLight}`,
                                    gap: 2,
                                }, children: ["day", "week", "month"].map((m) => (_jsx("button", { type: "button", role: "tab", "aria-selected": mode === m, onClick: () => setMode(m), style: {
                                        height: 26,
                                        padding: "0 10px",
                                        borderRadius: RADII.sm,
                                        border: "none",
                                        backgroundColor: mode === m ? C.bg : "transparent",
                                        color: mode === m ? C.text : C.textMuted,
                                        fontSize: TYPOGRAPHY.caption.fontSize,
                                        fontWeight: mode === m ? 600 : 500,
                                        cursor: "pointer",
                                        textTransform: "capitalize",
                                    }, children: m }, m))) })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 4 }, children: [_jsx("button", { type: "button", "data-testid": "calendar-today", "aria-pressed": showsToday, onClick: () => setAnchor(new Date()), style: S.btn(showsToday), children: "Today" }), _jsx("button", { type: "button", "aria-label": "Previous range", onClick: () => stepRange(-1), style: S.iconBtn, children: _jsx(SvgIcon, { size: 16, children: _jsx("polyline", { points: "15 18 9 12 15 6" }) }) }), _jsx("button", { type: "button", "aria-label": "Next range", onClick: () => stepRange(1), style: S.iconBtn, children: _jsx(SvgIcon, { size: 16, children: _jsx("polyline", { points: "9 18 15 12 9 6" }) }) }), _jsx("h1", { "data-testid": "calendar-range", style: { margin: "0 8px", fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, fontVariantNumeric: "tabular-nums" }, children: rangeLabel(shownDays, mode, anchor) })] })] }), page?.note && (_jsx("div", { style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    borderBottom: `1px solid ${C.borderLight}`,
                    backgroundColor: C.warnSoft,
                    color: C.warnText,
                    padding: "6px 20px",
                    fontSize: TYPOGRAPHY.caption.fontSize,
                }, children: _jsx("span", { children: page.note }) })), _jsxs("section", { ref: bodyRef, style: S.body, children: [_jsxs("nav", { "aria-label": "Calendars", "data-testid": "calendar-sources", style: S.col, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 10px 2px" }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.body.fontSize }, children: "Calendars" }), _jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: C.textFaint }, children: accounts.length > 1 ? `${accounts.length} accounts · ${calendarCount}` : `${calendarCount}` })] }), accounts.map((account) => (_jsxs("div", { role: "group", "aria-label": account.label, children: [_jsxs("div", { style: {
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 8,
                                            padding: "14px 10px 6px",
                                            color: C.textFaint,
                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                        }, children: [_jsx(AccountIcon, { icon: account.icon }), _jsx("b", { style: { flex: "1 1 0%", minWidth: 0, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }, children: account.label }), account.provider && _jsx("span", { children: account.provider })] }), account.calendars.map((c) => {
                                        const shown = !hidden.has(c.name);
                                        const isSelected = rulesFor?.name === c.name;
                                        return (_jsxs("div", { "data-cal-row": true, "data-testid": `calendar-source-${c.name}`, style: {
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 10,
                                                height: 36,
                                                padding: "0 10px",
                                                borderRadius: RADII.md,
                                                backgroundColor: isSelected ? C.cardBg : "transparent",
                                                boxShadow: isSelected ? `0 0 0 1px ${C.borderLight}` : "none",
                                            }, children: [_jsx("button", { type: "button", role: "checkbox", "aria-checked": shown, "aria-label": `Show ${c.name}`, onClick: () => toggleShown(c.name), style: {
                                                        width: 16,
                                                        height: 16,
                                                        borderRadius: 5,
                                                        flexShrink: 0,
                                                        padding: 0,
                                                        border: shown ? "1.5px solid transparent" : `1.5px solid ${C.borderHeavy}`,
                                                        backgroundColor: shown ? calendarColor(c.hue) : "transparent",
                                                        cursor: "pointer",
                                                    } }), _jsx("button", { type: "button", "aria-expanded": isSelected, "aria-label": `${c.name} rules`, onClick: (e) => openRules(c.name, e.currentTarget.parentElement ?? e.currentTarget), style: {
                                                        flex: "1 1 0%",
                                                        minWidth: 0,
                                                        textAlign: "left",
                                                        border: "none",
                                                        background: "transparent",
                                                        padding: 0,
                                                        fontSize: TYPOGRAPHY.body.fontSize,
                                                        color: shown ? C.text : C.textFaint,
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                        whiteSpace: "nowrap",
                                                        cursor: "pointer",
                                                    }, children: c.name }), _jsx("small", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint }, children: shown ? (c.meta ?? "") : "hidden" })] }, c.name));
                                    })] }, account.id))), _jsx("button", { type: "button", "data-testid": "calendar-add-account", onClick: () => onOpenConnections?.(), style: {
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 8,
                                    width: "100%",
                                    padding: "16px 10px 6px",
                                    border: "none",
                                    background: "transparent",
                                    color: C.textMuted,
                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                    textAlign: "left",
                                    cursor: "pointer",
                                }, children: _jsx("span", { children: "+ Add an account in Connections" }) }), _jsx("button", { type: "button", "aria-pressed": remindersOpen, onClick: () => setRemindersOpen((v) => !v), style: {
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 8,
                                    width: "100%",
                                    padding: "6px 10px",
                                    border: "none",
                                    background: "transparent",
                                    color: remindersOpen ? C.text : C.textMuted,
                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                    textAlign: "left",
                                    cursor: "pointer",
                                }, children: _jsxs("span", { children: ["Reminders & check-ins (", reminders.length, ")"] }) }), _jsxs("div", { style: { position: "relative" }, children: [_jsx("button", { type: "button", "aria-expanded": legendOpen, onClick: () => setLegendOpen((v) => !v), style: {
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 8,
                                            width: "100%",
                                            padding: "6px 10px",
                                            border: "none",
                                            background: "transparent",
                                            color: C.textMuted,
                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                            textAlign: "left",
                                            cursor: "pointer",
                                        }, children: _jsx("span", { children: "Legend" }) }), legendOpen && (_jsxs("div", { style: {
                                            marginTop: 4,
                                            marginLeft: 8,
                                            width: 210,
                                            padding: 12,
                                            borderRadius: RADII.md,
                                            border: `1px solid ${C.border}`,
                                            backgroundColor: C.cardBg,
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: 8,
                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                            color: C.textMuted,
                                        }, children: [_jsx("div", { style: { fontWeight: 600, color: C.text }, children: "On the calendar" }), _jsx("div", { children: "Each calendar keeps its colour from this column." }), _jsx("div", { children: "Dashed: new, or suggested by a teammate and waiting for your yes." }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx("span", { style: { width: 10, height: 10, borderRadius: RADII.full, backgroundColor: C.warn } }), _jsx("span", { children: "Soft deadline" })] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx("span", { style: { width: 10, height: 10, borderRadius: RADII.full, backgroundColor: C.danger } }), _jsx("span", { children: "Hard deadline" })] })] }))] })] }), rulesFor && ruleValues && (_jsxs("div", { ref: rulesRef, role: "dialog", "aria-label": `${rulesFor.name} rules`, "data-testid": "calendar-rules", style: {
                            position: "absolute",
                            zIndex: 30,
                            left: 262,
                            top: rulesFor.top,
                            width: 330,
                            borderRadius: RADII.xl,
                            backgroundColor: C.cardBg,
                            border: `1px solid ${C.border}`,
                            boxShadow: "0 24px 60px -18px rgba(0, 0, 0, 0.35)",
                            padding: "16px 18px",
                        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [_jsx("span", { "aria-hidden": "true", style: { width: 14, height: 14, borderRadius: 4, backgroundColor: calendarColor(ruleSource?.hue ?? "coder") } }), _jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: rulesFor.name }), ruleAccount?.provider && demo && (_jsx("span", { style: { marginLeft: "auto", fontSize: TYPOGRAPHY.micro.fontSize, color: C.textFaint }, children: ruleAccount.provider === "Personal" ? "iCloud" : ruleAccount.provider }))] }), demo && ruleAccount && (_jsxs("div", { style: { marginTop: 2, marginLeft: 24, fontSize: TYPOGRAPHY.micro.fontSize, color: C.textFaint }, children: [ruleAccount.label, " \u00B7 ", rulesFor.name, " space"] })), _jsx("h4", { style: {
                                    margin: "14px 0 4px",
                                    fontSize: TYPOGRAPHY.micro.fontSize,
                                    fontWeight: 600,
                                    textTransform: "uppercase",
                                    letterSpacing: 0.4,
                                    color: C.textFaint,
                                }, children: "In this view" }), ruleRows
                                .filter((r) => demo || !r.demoOnly)
                                .map((r) => (_jsxs("div", { style: {
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 12,
                                    height: 36,
                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                }, children: [_jsx("span", { children: r.label }), _jsx(ToggleSwitch, { checked: ruleValues[r.key], label: r.label, testId: `calendar-rule-${r.key}`, onChange: (v) => setRule(rulesFor.name, r.key, v) })] }, r.key))), demo && (_jsxs(_Fragment, { children: [_jsx("h4", { style: {
                                            margin: "14px 0 4px",
                                            fontSize: TYPOGRAPHY.micro.fontSize,
                                            fontWeight: 600,
                                            textTransform: "uppercase",
                                            letterSpacing: 0.4,
                                            color: C.textFaint,
                                        }, children: "How your teammates help" }), helpRows.map((r) => (_jsxs("div", { style: {
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            gap: 12,
                                            height: 36,
                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                        }, children: [_jsx("span", { children: r.label }), _jsx(ToggleSwitch, { checked: ruleValues[r.key], label: r.label, onChange: (v) => setRule(rulesFor.name, r.key, v) })] }, r.key)))] }))] })), _jsxs("div", { style: { display: "flex", flex: "1 1 0%", minWidth: 0, flexDirection: "column", overflow: "hidden" }, children: [_jsxs("form", { onSubmit: (e) => {
                                    e.preventDefault();
                                    submitQuickAdd();
                                }, style: {
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 10,
                                    padding: "12px 20px",
                                    borderBottom: `1px solid ${C.borderLight}`,
                                    flexShrink: 0,
                                }, children: [_jsxs("label", { style: {
                                            display: "flex",
                                            flex: "1 1 0%",
                                            minWidth: 0,
                                            alignItems: "center",
                                            gap: 8,
                                            height: 40,
                                            padding: "0 14px",
                                            borderRadius: RADII.full,
                                            border: `1px solid ${C.border}`,
                                            backgroundColor: C.surface,
                                        }, children: [_jsx("input", { "data-testid": "calendar-quick-add", "aria-label": "Quick add", placeholder: "Add anything: \u201CLunch with Sam Thursday 12:30\u201D", value: quickText, onChange: (e) => setQuickText(e.target.value), style: {
                                                    flex: "1 1 0%",
                                                    minWidth: 0,
                                                    border: "none",
                                                    outline: "none",
                                                    background: "transparent",
                                                    color: C.text,
                                                    fontSize: TYPOGRAPHY.body.fontSize,
                                                } }), quickText.trim() && quickWhen && _jsx("span", { style: S.tag, children: quickWhen }), quickText.trim() && quickWhen && (_jsxs("span", { style: S.tag, children: [_jsx("i", { "aria-hidden": "true", style: { width: 8, height: 8, borderRadius: 3, backgroundColor: calendarColor(eventHue(accounts, quickCalendar)) } }), quickCalendar] })), quickText.trim() && quickPlace && _jsx("span", { style: S.tag, children: quickPlace })] }), _jsxs("button", { type: "submit", style: S.btn(false, false), children: [_jsxs(SvgIcon, { size: 13, children: [_jsx("line", { x1: "12", y1: "5", x2: "12", y2: "19" }), _jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" })] }), "Add"] })] }), _jsxs("div", { style: { display: "flex", flex: "1 1 0%", minHeight: 0, overflow: "hidden" }, children: [_jsx("div", { style: { display: "flex", flex: "1 1 0%", minWidth: 0, flexDirection: "column", overflow: "hidden" }, children: mode === "month" ? (_jsxs("div", { style: {
                                                display: "grid",
                                                flex: "1 1 0%",
                                                gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                                                overflowY: "auto",
                                                borderLeft: `1px solid ${C.borderLight}`,
                                            }, children: [WEEKDAYS_MON_START.map((wd) => (_jsx("div", { style: {
                                                        borderRight: `1px solid ${C.borderLight}`,
                                                        borderBottom: `1px solid ${C.borderLight}`,
                                                        padding: "6px 10px",
                                                        fontSize: TYPOGRAPHY.caption.fontSize,
                                                        color: C.textMuted,
                                                    }, children: wd }, wd))), range.days.map((day) => {
                                                    const iso = formatIsoDay(day);
                                                    const inMonth = day.getMonth() === anchor.getMonth();
                                                    const isToday = iso === todayIso;
                                                    const dayEvents = visibleEvents.filter((e) => e.day === iso);
                                                    const dayItems = visibleItems.filter((it) => it.day === iso);
                                                    const placed = layoutDayEvents(dayEvents, day);
                                                    const dayHasConflict = placed.some((p) => p.hasConflict);
                                                    return (_jsxs("div", { onClick: () => {
                                                            setAnchor(day);
                                                            setMode("day");
                                                        }, style: {
                                                            display: "flex",
                                                            flexDirection: "column",
                                                            gap: 4,
                                                            minHeight: 96,
                                                            padding: 6,
                                                            borderRight: `1px solid ${C.borderLight}`,
                                                            borderBottom: `1px solid ${C.borderLight}`,
                                                            cursor: "pointer",
                                                            opacity: inMonth ? 1 : 0.5,
                                                        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between" }, children: [_jsx("span", { style: {
                                                                            display: "inline-flex",
                                                                            alignItems: "center",
                                                                            justifyContent: "center",
                                                                            width: 24,
                                                                            height: 24,
                                                                            borderRadius: RADII.full,
                                                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                                                            fontWeight: 600,
                                                                            backgroundColor: isToday ? C.text : "transparent",
                                                                            color: isToday ? C.bg : C.text,
                                                                        }, children: day.getDate() }), dayHasConflict && (_jsx("span", { style: {
                                                                            padding: "1px 6px",
                                                                            borderRadius: RADII.full,
                                                                            backgroundColor: C.warnSoft,
                                                                            color: C.warnText,
                                                                            fontSize: 10,
                                                                            fontWeight: 600,
                                                                        }, children: "Conflict" }))] }), dayItems.slice(0, 2).map((it, idx) => (_jsx("button", { type: "button", onClick: (e) => {
                                                                    e.stopPropagation();
                                                                    openItemTarget(it);
                                                                }, style: {
                                                                    border: "none",
                                                                    borderRadius: RADII.sm,
                                                                    backgroundColor: C.selected,
                                                                    padding: "2px 6px",
                                                                    textAlign: "left",
                                                                    fontSize: TYPOGRAPHY.micro.fontSize,
                                                                    color: C.text,
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                    whiteSpace: "nowrap",
                                                                    cursor: "pointer",
                                                                }, children: it.title }, `mi-${idx}`))), dayEvents.slice(0, 3).map((ev) => (_jsx("button", { type: "button", onClick: (e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedEvent(ev);
                                                                }, style: {
                                                                    width: "100%",
                                                                    border: "none",
                                                                    borderLeft: `3px solid ${calendarColor(eventHue(accounts, ev.calendar))}`,
                                                                    borderRadius: RADII.sm,
                                                                    backgroundColor: eventBg(ev.calendar, ev.kind),
                                                                    padding: "2px 6px",
                                                                    textAlign: "left",
                                                                    fontSize: TYPOGRAPHY.micro.fontSize,
                                                                    color: C.text,
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                    whiteSpace: "nowrap",
                                                                    cursor: "pointer",
                                                                }, children: ev.title }, ev.id)))] }, iso));
                                                })] })) : (_jsxs("div", { style: { display: "flex", flex: "1 1 0%", minHeight: 0, flexDirection: "column", paddingRight: 16 }, children: [_jsxs("div", { style: { display: "flex", flexShrink: 0 }, children: [_jsx("div", { style: { width: 58, flexShrink: 0 } }), shownDays.map((day) => {
                                                            const iso = formatIsoDay(day);
                                                            const isToday = iso === todayIso;
                                                            const dayAllDay = visibleEvents.filter((e) => e.allDay && e.day === iso);
                                                            const dayItems = visibleItems.filter((it) => it.day === iso);
                                                            const conflicts = layoutDayEvents(visibleEvents, day).filter((p) => p.hasConflict).length;
                                                            return (_jsxs("div", { style: { flex: "1 1 0%", minWidth: 0, borderLeft: `1px solid ${C.borderLight}` }, children: [_jsxs("div", { style: {
                                                                            height: 48,
                                                                            padding: "6px 10px",
                                                                            display: "flex",
                                                                            alignItems: "flex-start",
                                                                            justifyContent: "space-between",
                                                                            gap: 4,
                                                                        }, children: [_jsxs("div", { "aria-current": isToday ? "date" : undefined, children: [_jsxs("span", { style: { display: "block", fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted }, children: [day.toLocaleDateString("en-US", { weekday: "short" }), isToday && " (today)"] }), _jsx("b", { style: { display: "block", fontSize: 18, lineHeight: "24px" }, children: isToday ? (_jsx("span", { style: {
                                                                                                display: "inline-grid",
                                                                                                placeItems: "center",
                                                                                                width: 26,
                                                                                                height: 26,
                                                                                                borderRadius: RADII.full,
                                                                                                backgroundColor: C.text,
                                                                                                color: C.bg,
                                                                                                fontSize: 14,
                                                                                            }, children: day.getDate() })) : (day.getDate()) })] }), conflicts > 0 && (_jsxs("span", { "data-testid": `conflict-badge-${iso}`, style: {
                                                                                    display: "inline-flex",
                                                                                    alignItems: "center",
                                                                                    gap: 4,
                                                                                    padding: "2px 6px",
                                                                                    borderRadius: RADII.full,
                                                                                    backgroundColor: C.warnSoft,
                                                                                    color: C.warnText,
                                                                                    fontSize: 10,
                                                                                    fontWeight: 600,
                                                                                }, children: [_jsx(AlertIcon, {}), _jsx("span", { children: "Overlap" })] }))] }), _jsxs("div", { style: { minHeight: 20, padding: "0 6px 4px", display: "flex", flexDirection: "column", gap: 3 }, children: [dayItems.slice(0, mode === "day" ? 6 : 3).map((it, idx) => {
                                                                                const badge = itemBadgeColors(it);
                                                                                return (_jsxs("button", { type: "button", onClick: () => openItemTarget(it), style: {
                                                                                        height: 26,
                                                                                        borderRadius: 7,
                                                                                        border: `1px solid ${C.borderLight}`,
                                                                                        backgroundColor: C.bg,
                                                                                        color: C.text,
                                                                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                                                                        fontWeight: 600,
                                                                                        padding: "0 8px",
                                                                                        display: "flex",
                                                                                        alignItems: "center",
                                                                                        gap: 6,
                                                                                        overflow: "hidden",
                                                                                        cursor: "pointer",
                                                                                    }, children: [_jsx("span", { style: { width: 8, height: 8, borderRadius: RADII.full, backgroundColor: badge.fg, flexShrink: 0 } }), _jsx("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: it.title })] }, `ci-${idx}`));
                                                                            }), dayAllDay.map((ev) => (_jsx("button", { type: "button", onClick: () => setSelectedEvent(ev), style: {
                                                                                    height: 26,
                                                                                    borderRadius: 7,
                                                                                    border: "none",
                                                                                    backgroundColor: `color-mix(in srgb, ${calendarColor(eventHue(accounts, ev.calendar))} 26%, ${C.bg})`,
                                                                                    color: C.text,
                                                                                    fontSize: TYPOGRAPHY.micro.fontSize,
                                                                                    fontWeight: 600,
                                                                                    padding: "0 8px",
                                                                                    textAlign: "left",
                                                                                    overflow: "hidden",
                                                                                    textOverflow: "ellipsis",
                                                                                    whiteSpace: "nowrap",
                                                                                    cursor: "pointer",
                                                                                }, children: ev.title }, ev.id)))] })] }, iso));
                                                        })] }), _jsx("div", { ref: scrollRef, style: { flex: "1 1 0%", minHeight: 0, overflowY: "auto", display: "flex" }, children: _jsxs("div", { style: { position: "relative", display: "flex", width: "100%", height: 24 * HOUR_HEIGHT_PX }, children: [_jsx("div", { style: { width: 58, flexShrink: 0, position: "relative" }, children: Array.from({ length: 23 }, (_, i) => i + 1).map((hour) => (_jsx("span", { style: {
                                                                        position: "absolute",
                                                                        right: 10,
                                                                        top: hour * HOUR_HEIGHT_PX,
                                                                        transform: "translateY(-8px)",
                                                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                                                        color: C.textFaint,
                                                                        whiteSpace: "nowrap",
                                                                    }, children: hourLabel(hour) }, hour))) }), shownDays.map((day) => {
                                                                const iso = formatIsoDay(day);
                                                                const placed = layoutDayEvents(visibleEvents, day);
                                                                const now = new Date();
                                                                const showNowLine = iso === todayIso && !demo;
                                                                const nowTopPx = (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT_PX;
                                                                return (_jsxs("div", { style: { position: "relative", flex: "1 1 0%", minWidth: 0, borderLeft: `1px solid ${C.borderLight}` }, children: [Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (_jsx("div", { style: {
                                                                                position: "absolute",
                                                                                left: 0,
                                                                                right: 0,
                                                                                top: h * HOUR_HEIGHT_PX,
                                                                                height: 1,
                                                                                backgroundColor: C.borderLight,
                                                                            } }, h))), showNowLine && (_jsx("div", { "aria-hidden": "true", style: {
                                                                                position: "absolute",
                                                                                left: 0,
                                                                                right: 0,
                                                                                top: nowTopPx,
                                                                                zIndex: 12,
                                                                                borderTop: `2px solid ${C.sun}`,
                                                                                pointerEvents: "none",
                                                                            } })), placed.map((p) => {
                                                                            const startTime = new Date(p.event.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
                                                                            const suggested = p.event.kind === "suggested";
                                                                            const fresh = p.event.kind === "new";
                                                                            const color = calendarColor(eventHue(accounts, p.event.calendar));
                                                                            return (_jsxs("button", { type: "button", "data-testid": `cal-event-${p.event.id}`, onClick: () => setSelectedEvent(p.event), style: {
                                                                                    position: "absolute",
                                                                                    zIndex: 10,
                                                                                    top: p.topPx + 1,
                                                                                    height: p.heightPx - 4,
                                                                                    left: `calc(${p.leftPct}% + 6px)`,
                                                                                    width: `calc(${p.widthPct}% - 12px)`,
                                                                                    borderRadius: RADII.md,
                                                                                    borderTop: suggested ? `1.5px dashed ${color}` : fresh ? `1.5px dashed ${C.borderHeavy}` : "none",
                                                                                    borderRight: suggested ? `1.5px dashed ${color}` : fresh ? `1.5px dashed ${C.borderHeavy}` : "none",
                                                                                    borderBottom: suggested ? `1.5px dashed ${color}` : fresh ? `1.5px dashed ${C.borderHeavy}` : "none",
                                                                                    borderLeft: suggested
                                                                                        ? `1.5px dashed ${color}`
                                                                                        : fresh
                                                                                            ? `1.5px dashed ${C.borderHeavy}`
                                                                                            : `3px solid ${color}`,
                                                                                    padding: "6px 9px",
                                                                                    backgroundColor: eventBg(p.event.calendar, p.event.kind),
                                                                                    color: C.text,
                                                                                    textAlign: "left",
                                                                                    overflow: "hidden",
                                                                                    cursor: "pointer",
                                                                                }, children: [_jsxs("b", { style: {
                                                                                            display: "flex",
                                                                                            alignItems: "center",
                                                                                            gap: 6,
                                                                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                                                                            fontWeight: 600,
                                                                                            lineHeight: 1.3,
                                                                                        }, children: [suggested && (_jsx("span", { "aria-hidden": "true", style: { width: 6, height: 6, borderRadius: RADII.full, backgroundColor: C.sun, flexShrink: 0 } })), _jsx("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: p.event.title }), p.hasConflict && _jsx(AlertIcon, {})] }), p.heightPx >= 34 && (_jsx("span", { style: {
                                                                                            display: "block",
                                                                                            fontSize: TYPOGRAPHY.caption.fontSize,
                                                                                            lineHeight: 1.3,
                                                                                            color: C.textFaint,
                                                                                        }, children: suggested || fresh ? (p.event.notes ?? startTime) : p.event.calendar }))] }, `${p.event.id}-${iso}`));
                                                                        })] }, iso));
                                                            })] }) })] })) }), remindersOpen && (_jsxs("div", { "data-testid": "calendar-reminders", style: {
                                            display: "flex",
                                            width: 270,
                                            flexShrink: 0,
                                            flexDirection: "column",
                                            gap: 12,
                                            overflowY: "auto",
                                            borderLeft: `1px solid ${C.borderLight}`,
                                            padding: 14,
                                        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between" }, children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600 }, children: "Reminders & check-ins" }), _jsxs("button", { type: "button", onClick: () => openAddDialog("reminder"), style: S.btn(false, false), children: [_jsxs(SvgIcon, { size: 13, children: [_jsx("line", { x1: "12", y1: "5", x2: "12", y2: "19" }), _jsx("line", { x1: "5", y1: "12", x2: "19", y2: "12" })] }), "Reminder"] })] }), reminders.length === 0 ? (_jsx("p", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted, margin: 0 }, children: "No reminders scheduled." })) : (reminders.map((rem) => (_jsxs("div", { style: {
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: 4,
                                                    padding: "10px 12px",
                                                    borderRadius: RADII.md,
                                                    border: `1px solid ${C.borderLight}`,
                                                    backgroundColor: C.cardBg,
                                                }, children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600 }, children: rem.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: C.textMuted }, children: rem.nextAt
                                                            ? new Date(rem.nextAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })
                                                            : (rem.repeat ?? "Scheduled") }), rem.note && _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: C.textFaint }, children: rem.note })] }, rem.id))))] }))] })] })] }), selectedEvent && (_jsx("div", { style: S.modalBackdrop, onClick: () => setSelectedEvent(null), children: _jsxs("div", { role: "dialog", "aria-modal": "true", "aria-label": "Event", style: S.modalCard, onClick: (e) => e.stopPropagation(), children: [_jsx("h2", { style: { margin: 0, fontSize: TYPOGRAPHY.title.fontSize }, children: "Event" }), _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 10, fontSize: TYPOGRAPHY.body.fontSize }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontWeight: 600 }, children: selectedEvent.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted }, children: selectedEvent.allDay
                                                ? "All day"
                                                : `${new Date(selectedEvent.start).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} – ${new Date(selectedEvent.end).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` })] }), _jsxs("div", { style: { display: "flex", justifyContent: "space-between", borderTop: `1px solid ${C.borderLight}`, paddingTop: 8 }, children: [_jsx("span", { style: { color: C.textMuted }, children: "Calendar" }), _jsx("span", { style: { fontWeight: 500 }, children: selectedEvent.calendar })] }), _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: C.textMuted }, children: "Kind" }), _jsx("span", { style: { fontWeight: 500, textTransform: "capitalize" }, children: selectedEvent.kind })] }), selectedEvent.people > 0 && (_jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: C.textMuted }, children: "People" }), _jsx("span", { style: { fontVariantNumeric: "tabular-nums" }, children: selectedEvent.people })] })), selectedEvent.location && (_jsxs("div", { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted }, children: "Where" }), _jsx("div", { children: selectedEvent.location })] })), selectedEvent.notes && (_jsxs("div", { children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: C.textMuted }, children: "Notes" }), _jsx("p", { style: { margin: 0, whiteSpace: "pre-wrap" }, children: selectedEvent.notes })] }))] }), _jsx("div", { style: { display: "flex", justifyContent: "flex-end" }, children: _jsx("button", { type: "button", style: S.btn(false, true), onClick: () => setSelectedEvent(null), children: "Done" }) })] }) })), addOpen && (_jsx("div", { style: S.modalBackdrop, onClick: () => setAddOpen(false), children: _jsxs("div", { role: "dialog", "aria-modal": "true", "aria-label": addTab === "event" ? "Add Calendar Event" : "Add Reminder", style: S.modalCard, onClick: (e) => e.stopPropagation(), children: [_jsx("h2", { style: { margin: 0, fontSize: TYPOGRAPHY.title.fontSize }, children: addTab === "event" ? "Add Calendar Event" : "Add Reminder" }), _jsx("div", { style: {
                                display: "inline-flex",
                                gap: 4,
                                padding: 2,
                                borderRadius: RADII.md,
                                backgroundColor: C.surface,
                                alignSelf: "flex-start",
                            }, children: ["event", "reminder"].map((tab) => (_jsx("button", { type: "button", onClick: () => setAddTab(tab), style: S.btn(addTab === tab, false), children: tab === "event" ? "Event" : "Reminder" }, tab))) }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "Title" }), _jsx("input", { value: newTitle, onChange: (e) => setNewTitle(e.target.value), placeholder: addTab === "event" ? "e.g. Design Review" : "e.g. Follow up on PR 4", style: S.input })] }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }, children: [_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "Date" }), _jsx("input", { type: "date", value: newDay, onChange: (e) => setNewDay(e.target.value), style: S.input })] }), addTab === "event" && (_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "Account / Calendar" }), _jsx("input", { value: newCalendar, onChange: (e) => setNewCalendar(e.target.value), style: S.input })] }))] }), addTab === "event" && (_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "All-day event" }), _jsx(ToggleSwitch, { checked: newAllDay, label: "All-day event", onChange: setNewAllDay })] })), (!newAllDay || addTab === "reminder") && (_jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }, children: [_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: addTab === "event" ? "Starts" : "Remind at" }), _jsx("input", { type: "time", value: newStartTime, onChange: (e) => setNewStartTime(e.target.value), style: S.input })] }), addTab === "event" && (_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "Ends" }), _jsx("input", { type: "time", value: newEndTime, onChange: (e) => setNewEndTime(e.target.value), style: S.input })] }))] })), addTab === "event" && (_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "Location (optional)" }), _jsx("input", { value: newLocation, onChange: (e) => setNewLocation(e.target.value), placeholder: "Room or meeting URL", style: S.input })] })), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx("span", { children: "Notes (optional)" }), _jsx("textarea", { rows: 2, value: newNotes, onChange: (e) => setNewNotes(e.target.value), style: S.input })] }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8 }, children: [_jsx("button", { type: "button", style: S.btn(false, false), onClick: () => setAddOpen(false), children: "Cancel" }), _jsx("button", { type: "button", disabled: !newTitle.trim(), style: { ...S.btn(false, true), opacity: newTitle.trim() ? 1 : 0.5 }, onClick: () => {
                                        handleAddSubmit().catch(() => undefined);
                                    }, children: addTab === "event" ? "Add Event" : "Add Reminder" })] })] }) }))] }));
}
