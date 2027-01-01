import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DESKTOP_PAGE_STYLE, TASKS_TOKENS } from "../theme.js";
export const NEW_TAB_CLEAN_SCORE = 40;
export const NEW_TAB_GROUP_LIMIT = 4;
export const NEW_TAB_RESULT_LIMIT = 8;
const isArchived = (i) => i.section === "archived";
const isFinished = (i) => i.status === "done" || i.status === "canceled";
const isNeedsYou = (i) => !isFinished(i) && (i.status === "waiting" || i.section === "needs_you");
const isWorking = (i) => !isFinished(i) && (i.status === "working" || i.section === "running");
const foldText = (text) => text.toLowerCase().normalize("NFKD");
/** Scores how well one task matches a NewTab search query by key, title, or project. */
export function matchNewTabScore(issue, query) {
    const q = foldText(query.trim());
    if (!q)
        return 0;
    const key = foldText(issue.key);
    const bareKey = key.replace(/[^a-z0-9]/g, "");
    const bareQ = q.replace(/[^a-z0-9]/g, "");
    const digits = key.replace(/\D/g, "");
    if (key === q || (bareQ && bareKey === bareQ) || (/^\d+$/.test(q) && (digits === q || String(issue.id) === q)))
        return 100;
    const keyPrefix = bareKey.startsWith(bareQ) || (/^\d+$/.test(bareQ) && digits.startsWith(bareQ));
    if (bareQ.length >= 2 && /\d/.test(bareQ) && keyPrefix)
        return 80;
    const title = foldText(issue.title);
    if (title.startsWith(q))
        return 70;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${escaped}`).test(title))
        return 60;
    if (title.includes(q))
        return 45;
    const project = foldText(issue.project ?? "");
    if (project && project.startsWith(q))
        return 30;
    const words = q.split(/\s+/).filter(Boolean);
    const hay = `${key} ${title} ${project}`;
    if (words.length > 1 && words.every((w) => hay.includes(w)))
        return 35;
    if (project.includes(q))
        return 20;
    return 0;
}
const compareNewer = (a, b) => (b.updated ?? "").localeCompare(a.updated ?? "");
/** Searches workspace tasks by key, title, or project for the channel strip New Tab. */
export function searchNewTabTasks(tasks, query, limit = NEW_TAB_RESULT_LIMIT) {
    if (!query.trim())
        return [];
    const scored = [];
    for (const { issue, here } of tasks) {
        if (isArchived(issue))
            continue;
        const score = matchNewTabScore(issue, query);
        if (!score)
            continue;
        scored.push({ issue, score, rank: score + (isFinished(issue) ? -12 : 0) + (here ? 4 : 0) });
    }
    scored.sort((a, b) => b.rank - a.rank || compareNewer(a.issue, b.issue));
    return scored.slice(0, limit).map(({ issue, score }) => ({ issue, score }));
}
/** Builds Needs you / Working / Recent shortcut groups for an empty New Tab query. */
export function buildNewTabShortcutGroups(tasks, recentIds, limit = NEW_TAB_GROUP_LIMIT) {
    const open = tasks.filter((t) => !isArchived(t.issue));
    const byHere = (a, b) => Number(b.here) - Number(a.here) || compareNewer(a.issue, b.issue);
    const taken = new Set();
    const pick = (list) => {
        const out = [];
        for (const t of list) {
            if (out.length >= limit)
                break;
            if (taken.has(t.issue.id))
                continue;
            taken.add(t.issue.id);
            out.push(t.issue);
        }
        return out;
    };
    const needs = pick(open.filter((t) => isNeedsYou(t.issue)).sort(byHere));
    const work = pick(open.filter((t) => isWorking(t.issue)).sort(byHere));
    const byId = new Map(open.map((t) => [t.issue.id, t]));
    const visited = recentIds.map((id) => byId.get(id)).filter((t) => Boolean(t && !isFinished(t.issue)));
    const touched = open.filter((t) => !isFinished(t.issue)).sort((a, b) => compareNewer(a.issue, b.issue));
    const recent = pick([...visited, ...touched]);
    return [
        { id: "needs", label: "Needs you", tasks: needs },
        { id: "working", label: "Working", tasks: work },
        { id: "recent", label: "Recent", tasks: recent },
    ].filter((g) => g.tasks.length > 0);
}
/** Mood indicator for a New Tab task row. */
export function newTabTaskMood(issue) {
    if (isNeedsYou(issue))
        return "needs";
    if (isWorking(issue))
        return "working";
    return isFinished(issue) ? "done" : "idle";
}
/**
 * Channel strip New Tab page: search tasks by key/title/project, jump to Needs you / Working / Recent
 * shortcuts, open a task in a tab or docked split pane, or start a new task right from the search box.
 */
export function NewTabPage({ roomId, isMac, host: hostProp, onOpenTask }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const inputRef = useRef(null);
    const listId = useId();
    const [query, setQuery] = useState("");
    const [picked, setPicked] = useState(null);
    const [creating, setCreating] = useState(false);
    const macFlag = isMac ?? state.isMac ?? true;
    useEffect(() => {
        inputRef.current?.focus();
    }, []);
    const issues = useMemo(() => state.issues ?? [], [state.issues]);
    const tasks = useMemo(() => issues.map((issue) => ({ issue, here: issue.channelId === roomId || issue.threadRoom === roomId })), [issues, roomId]);
    const recentIds = useMemo(() => (state.history ?? [])
        .map((r) => (r.kind === "task" ? r.taskId : null))
        .filter((id) => id != null)
        .reverse(), [state.history]);
    const trimmed = query.trim();
    const results = useMemo(() => searchNewTabTasks(tasks, trimmed), [tasks, trimmed]);
    const groups = useMemo(() => (trimmed ? [] : buildNewTabShortcutGroups(tasks, recentIds)), [recentIds, tasks, trimmed]);
    const rows = trimmed
        ? [...results.map((r) => ({ kind: "task", issue: r.issue, group: null })), { kind: "create", title: trimmed }]
        : groups.flatMap((g) => g.tasks.map((issue) => ({ kind: "task", issue, group: g.id })));
    const fallback = trimmed ? ((results[0]?.score ?? 0) >= NEW_TAB_CLEAN_SCORE ? 0 : rows.length - 1) : 0;
    const selected = rows.length === 0 ? -1 : Math.min(picked ?? fallback, rows.length - 1);
    const openTask = (issue, beside = false) => {
        if (onOpenTask) {
            onOpenTask(issue, beside);
            return;
        }
        if (actions.openThread) {
            actions.openThread({ kind: "task", taskId: issue.id, roomId });
        }
        else {
            actions.navigate("tasks.detail", { taskId: issue.id });
        }
    };
    const createTask = async (title, beside = false) => {
        if (!title || creating)
            return;
        setCreating(true);
        try {
            if (isPreview || !api) {
                const nextId = Math.max(900, ...issues.map((i) => i.id)) + 1;
                const local = {
                    id: nextId,
                    key: `T-${nextId}`,
                    title,
                    owner: "owner",
                    status: "todo",
                    section: "not_started",
                    priority: 2,
                    today: false,
                    updated: new Date().toISOString(),
                };
                actions.patchLocalState?.((prev) => ({ issues: [local, ...(prev.issues ?? [])] }));
                openTask(local, beside);
                return;
            }
            if (actions.applySettings) {
                await actions.applySettings({ taskCreate: title });
                await actions.refreshState?.(roomId);
            }
            else {
                const created = await api.tasks.create({ title });
                await actions.refreshState?.(roomId);
                if (created.id != null) {
                    actions.navigate("tasks.detail", { taskId: created.id });
                    return;
                }
            }
            ui.notify({ title: `Created "${title}"`, tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not create task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setCreating(false);
        }
    };
    const runRow = (row, beside = false) => {
        if (!row)
            return;
        if (row.kind === "task")
            openTask(row.issue, beside);
        else
            createTask(row.title, beside).catch(() => undefined);
    };
    const onKeyDown = (e) => {
        if (e.nativeEvent.isComposing)
            return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (rows.length === 0)
                return;
            const step = e.key === "ArrowDown" ? 1 : -1;
            setPicked((Math.max(0, selected) + step + rows.length) % rows.length);
        }
        else if (e.key === "Enter") {
            e.preventDefault();
            runRow(rows[selected], e.altKey);
        }
        else if (e.key === "Escape" && query) {
            e.preventDefault();
            setQuery("");
            setPicked(null);
        }
    };
    const alt = macFlag ? "⌥" : "Alt";
    return (_jsx("div", { "data-testid": "new-tab-page", style: {
            ...DESKTOP_PAGE_STYLE,
            alignItems: "center",
            justifyContent: "flex-start",
            padding: "56px 24px 32px",
            overflowY: "auto",
        }, children: _jsxs("div", { style: { width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs("div", { style: { textAlign: "center", marginBottom: 4 }, children: [_jsx("h1", { style: { margin: 0, fontSize: 22, fontWeight: 700, color: TASKS_TOKENS.text }, children: "Open or start a task" }), _jsxs("p", { style: { margin: "6px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: ["Search by key, title, or project. Enter opens in a tab; ", alt, "+Enter docks beside chat."] })] }), _jsxs("div", { style: {
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        height: 44,
                        padding: "0 14px",
                        borderRadius: RADII.lg,
                        border: `1px solid ${TASKS_TOKENS.borderHeavy}`,
                        backgroundColor: TASKS_TOKENS.cardBg,
                        boxShadow: TASKS_TOKENS.shadowMd,
                    }, children: [_jsx(TasksDesktopIcon, { name: "search", size: 16, color: TASKS_TOKENS.textMuted }), _jsx("input", { ref: inputRef, type: "text", role: "combobox", "aria-expanded": rows.length > 0, "aria-controls": listId, "aria-label": "Find or create a task", "data-testid": "new-tab-search-input", value: query, onChange: (e) => {
                                setQuery(e.target.value);
                                setPicked(null);
                            }, onKeyDown: onKeyDown, placeholder: "Find a task by key or title, or type a new task\u2026", style: {
                                flex: 1,
                                minWidth: 0,
                                border: "none",
                                background: "transparent",
                                color: TASKS_TOKENS.text,
                                fontSize: TYPOGRAPHY.body.fontSize,
                                outline: "none",
                            } }), query ? (_jsx("button", { type: "button", "aria-label": "Clear search", onClick: () => {
                                setQuery("");
                                setPicked(null);
                            }, style: { border: "none", background: "transparent", color: TASKS_TOKENS.textFaint, cursor: "pointer" }, children: _jsx(TasksDesktopIcon, { name: "x", size: 15 }) })) : null] }), _jsx("ul", { id: listId, role: "listbox", "data-testid": "new-tab-results", style: {
                        listStyle: "none",
                        margin: 0,
                        padding: 0,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                    }, children: rows.map((row, idx) => {
                        const isSel = idx === selected;
                        if (row.kind === "create") {
                            return (_jsxs("li", { role: "option", "aria-selected": isSel, "data-testid": "new-tab-create-row", onMouseMove: () => idx !== selected && setPicked(idx), onClick: (e) => runRow(row, e.altKey), style: {
                                    display: "flex",
                                    height: 38,
                                    alignItems: "center",
                                    gap: 10,
                                    padding: "0 12px",
                                    borderRadius: RADII.md,
                                    backgroundColor: isSel ? TASKS_TOKENS.selected : "transparent",
                                    cursor: "pointer",
                                    fontSize: TYPOGRAPHY.body.fontSize,
                                    fontWeight: 600,
                                    color: TASKS_TOKENS.text,
                                }, children: [_jsx(TasksDesktopIcon, { name: "plus", size: 15 }), _jsxs("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: ["Create task \u201C", row.title, "\u201D"] }), _jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Enter" })] }, "create-new"));
                        }
                        const mood = newTabTaskMood(row.issue);
                        return (_jsxs("li", { role: "option", "aria-selected": isSel, "data-testid": `new-tab-row-${row.issue.id}`, onMouseMove: () => idx !== selected && setPicked(idx), onClick: (e) => runRow(row, e.altKey), style: {
                                display: "flex",
                                height: 38,
                                alignItems: "center",
                                gap: 10,
                                padding: "0 12px",
                                borderRadius: RADII.md,
                                backgroundColor: isSel ? TASKS_TOKENS.selected : "transparent",
                                cursor: "pointer",
                                fontSize: TYPOGRAPHY.body.fontSize,
                            }, children: [_jsx("span", { "aria-hidden": "true", style: {
                                        width: 8,
                                        height: 8,
                                        borderRadius: RADII.full,
                                        backgroundColor: mood === "needs"
                                            ? TASKS_TOKENS.ringNeeds
                                            : mood === "working"
                                                ? TASKS_TOKENS.success
                                                : mood === "done"
                                                    ? TASKS_TOKENS.textFaint
                                                    : TASKS_TOKENS.borderHeavy,
                                        flexShrink: 0,
                                    } }), _jsx("span", { style: { width: 58, fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: row.issue.key }), _jsx("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: TASKS_TOKENS.text }, children: row.issue.title }), row.issue.project ? (_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: row.issue.project })) : null] }, row.issue.id));
                    }) })] }) }));
}
