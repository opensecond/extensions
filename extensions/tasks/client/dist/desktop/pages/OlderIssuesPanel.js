import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { DEFAULT_DONE_WINDOW_DAYS, findWorkItems, projectLegacyOlderIssuesFallback, projectPr5OlderIssues, } from "../../work-items.js";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon, WorkItemGlyph } from "../icons.js";
import { DesktopButton } from "../primitives.js";
import { TASKS_TOKENS } from "../theme.js";
/**
 * 440px slide-over panel opened by "Find older or cancelled" at the end of Done.
 * Lists older Done (>14d) and cancelled issues, or searches across all issues when typing.
 */
export function OlderIssuesPanel({ spaceId, host: hostProp, onSelectThread, onClose }) {
    const { api, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [query, setQuery] = useState("");
    const [debouncedQuery, setDebouncedQuery] = useState("");
    const [threads, setThreads] = useState([]);
    const [fallbackTasks, setFallbackTasks] = useState([]);
    const [loading, setLoading] = useState(!isPreview);
    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed === debouncedQuery)
            return undefined;
        const timer = setTimeout(() => setDebouncedQuery(trimmed), 220);
        return () => clearTimeout(timer);
    }, [debouncedQuery, query]);
    useEffect(() => {
        let active = true;
        const load = async () => {
            if (isPreview || !api) {
                if (active)
                    setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const [threadRes, taskRes] = await Promise.all([
                    actions.listThreads
                        ? actions.listThreads({ spaceId: spaceId ?? undefined, includeArchived: true, limit: 200 }).catch(() => ({ threads: [] }))
                        : Promise.resolve({ threads: [] }),
                    api.tasks
                        .list({
                        spaceId: spaceId ?? undefined,
                        closed: true,
                        archived: true,
                        q: debouncedQuery || undefined,
                        limit: 100,
                    })
                        .catch(() => []),
                ]);
                if (!active)
                    return;
                setThreads(threadRes.threads ?? []);
                setFallbackTasks(taskRes);
            }
            finally {
                if (active)
                    setLoading(false);
            }
        };
        load().catch(() => undefined);
        return () => {
            active = false;
        };
    }, [actions, api, debouncedQuery, isPreview, spaceId]);
    const rows = useMemo(() => {
        const hits = findWorkItems(threads, {
            spaceId: spaceId ?? undefined,
            query: query.trim() || undefined,
            doneWindowDays: DEFAULT_DONE_WINDOW_DAYS,
            includeCanceled: true,
            includeOlderDone: true,
        });
        const projected = projectPr5OlderIssues(hits, { query, doneWindowDays: DEFAULT_DONE_WINDOW_DAYS });
        if (projected.length > 0)
            return projected;
        return projectLegacyOlderIssuesFallback([...fallbackTasks, ...(state.issues ?? [])], {
            spaceId,
            query,
            doneWindowDays: DEFAULT_DONE_WINDOW_DAYS,
            excludeThreadIds: new Set(projected.map((r) => r.threadId)),
        });
    }, [fallbackTasks, query, spaceId, state.issues, threads]);
    return (_jsxs("aside", { "data-testid": "older-issues-panel", "aria-label": "Older issues", style: {
            width: 440,
            maxWidth: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            borderLeft: `1px solid ${TASKS_TOKENS.border}`,
            backgroundColor: TASKS_TOKENS.bg,
            flexShrink: 0,
        }, children: [_jsxs("div", { style: {
                    display: "flex",
                    height: 56,
                    flexShrink: 0,
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
                    padding: "0 20px",
                }, children: [_jsx("span", { style: { fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }, children: "Older issues" }), _jsx(DesktopButton, { variant: "ghost", icon: "x", testId: "older-issues-close", ariaLabel: "Close older issues", onClick: onClose, children: "Close" })] }), _jsxs("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: "18px 20px" }, children: [_jsxs("div", { style: {
                            marginBottom: 12,
                            display: "flex",
                            height: 40,
                            alignItems: "center",
                            gap: 8,
                            borderRadius: RADII.full,
                            backgroundColor: TASKS_TOKENS.surfaceRaised,
                            padding: "0 14px",
                            color: TASKS_TOKENS.textFaint,
                        }, children: [_jsx(TasksDesktopIcon, { name: "search", size: 16 }), _jsx("input", { type: "search", value: query, onChange: (e) => setQuery(e.target.value), placeholder: "Search issues", "aria-label": "Search issues", "data-testid": "older-issues-search", style: {
                                    flex: 1,
                                    minWidth: 0,
                                    border: "none",
                                    background: "transparent",
                                    color: TASKS_TOKENS.text,
                                    fontSize: TYPOGRAPHY.body.fontSize,
                                    outline: "none",
                                } })] }), loading && rows.length === 0 ? (_jsx("p", { style: { margin: "16px 0", color: TASKS_TOKENS.textFaint }, children: "Searching\u2026" })) : rows.length === 0 ? (_jsx("p", { style: { margin: "16px 0", color: TASKS_TOKENS.textFaint }, children: query.trim() ? "No matching issues" : "No older or cancelled issues" })) : (_jsx("div", { "data-testid": "older-issues-results", children: rows.map((row, idx) => (_jsxs("button", { type: "button", "data-testid": `older-issue-row-${row.threadId}`, onClick: () => onSelectThread(row.threadId), style: {
                                display: "flex",
                                width: "100%",
                                alignItems: "flex-start",
                                gap: 10,
                                padding: "12px 0",
                                border: "none",
                                borderTop: idx > 0 ? `1px solid ${TASKS_TOKENS.borderLight}` : "none",
                                background: "transparent",
                                textAlign: "left",
                                cursor: "pointer",
                            }, children: [_jsx(WorkItemGlyph, { state: row.glyph, size: 16, style: { marginTop: 2 } }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: row.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted, marginTop: 2 }, children: row.subtitle })] }), _jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 600, color: TASKS_TOKENS.textFaint }, children: row.key })] }, row.threadId))) }))] })] }));
}
