import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { PR5_BOARD_STAGES, PR5_STAGE_LABELS, buildWorkItemMetaIndex, projectPr5IssueDetail } from "../../work-items.js";
import { formatTaskStatusLabel, getTaskStatusTone } from "../../model.js";
import { useTasksDesktopHost } from "../host.js";
import { AvatarBadge, WorkItemGlyph } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader, DesktopProgressBar } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS, formatRelativeTime, } from "../theme.js";
/**
 * Full Task Detail page: title/brief editor, status/priority/due/assignee controls, interactive plan steps
 * checklist, runs & artifacts viewer, linked thread chat launcher, and work-item stage/checks/PR/proof panel.
 */
export function TaskDetailPage({ taskId, host: hostProp, onBack }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [taskPage, setTaskPage] = useState(null);
    const [threadDetail, setThreadDetail] = useState(null);
    const [workDetail, setWorkDetail] = useState(null);
    const [loading, setLoading] = useState(false);
    const storeIssue = useMemo(() => (state.issues ?? []).find((i) => i.id === taskId) ?? null, [state.issues, taskId]);
    const issue = taskPage ?? storeIssue;
    const [titleDraft, setTitleDraft] = useState(issue?.title ?? "");
    const [briefDraft, setBriefDraft] = useState(issue?.body ?? "");
    const [statusDraft, setStatusDraft] = useState(issue?.status ?? "todo");
    const [priorityDraft, setPriorityDraft] = useState(String(issue?.priority ?? 2));
    const [dueDraft, setDueDraft] = useState(issue?.due ?? issue?.deadline ?? "");
    const [assigneeDraft, setAssigneeDraft] = useState(issue?.assigneeAgentId ?? "");
    const [saving, setSaving] = useState(false);
    const [localDoneSteps, setLocalDoneSteps] = useState({});
    const [prUrlDraft, setPrUrlDraft] = useState("");
    const [replyText, setReplyText] = useState("");
    useEffect(() => {
        if (!issue)
            return;
        setTitleDraft(issue.title);
        setBriefDraft(issue.body ?? "");
        setStatusDraft(issue.status);
        setPriorityDraft(String(issue.priority ?? 2));
        setDueDraft(issue.due ?? issue.deadline ?? "");
        setAssigneeDraft(issue.assigneeAgentId ?? "");
    }, [issue]);
    const loadDetail = useCallback(async () => {
        if (isPreview || !api)
            return;
        setLoading(true);
        try {
            const ref = storeIssue?.threadRoom != null ? storeIssue.threadRoom : `task:${taskId}`;
            const [pageRes, threadRes] = await Promise.allSettled([api.tasks.get(taskId), api.workItems.getThread(ref)]);
            if (pageRes.status === "fulfilled")
                setTaskPage(pageRes.value);
            if (threadRes.status === "fulfilled") {
                setThreadDetail(threadRes.value);
                setWorkDetail(threadRes.value.workItemDetail ?? null);
            }
        }
        finally {
            setLoading(false);
        }
    }, [api, isPreview, storeIssue?.threadRoom, taskId]);
    useEffect(() => {
        loadDetail().catch(() => undefined);
    }, [loadDetail]);
    const metaIndex = useMemo(() => buildWorkItemMetaIndex({
        threads: threadDetail ? [threadDetail] : [],
        issues: state.issues,
        rooms: state.rooms,
    }), [state.issues, state.rooms, threadDetail]);
    const threadRoomId = issue?.threadRoom ?? threadDetail?.id ?? null;
    const meta = (threadRoomId != null ? metaIndex.byThreadId.get(threadRoomId) : undefined) ??
        (workDetail?.key ? metaIndex.byKey.get(workDetail.key.toLowerCase()) : undefined);
    const pr5View = useMemo(() => (workDetail ? projectPr5IssueDetail(workDetail, meta, { chiefName: state.emberName ?? undefined }) : null), [meta, state.emberName, workDetail]);
    if (!issue && !loading) {
        return (_jsxs("div", { "data-testid": "task-detail-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: `Task #${taskId}`, left: _jsx(DesktopButton, { variant: "ghost", icon: "arrow-left", onClick: () => (onBack ? onBack() : actions.navigate("tasks.list")), children: "Back" }) }), _jsx("div", { style: { padding: SPACING.xl }, children: _jsx(DesktopEmptyState, { icon: "list-checks", title: "Task not found", description: "This task may have been archived or removed from the workspace.", action: _jsx(DesktopButton, { variant: "secondary", onClick: () => (onBack ? onBack() : actions.navigate("tasks.list")), children: "Back to Tasks" }) }) })] }));
    }
    const planSteps = taskPage?.fullPlan?.steps ?? threadDetail?.plan?.steps ?? [];
    const artifacts = issue?.artifacts ?? [];
    const runs = taskPage?.runs ?? [];
    const handleSave = async (e) => {
        e.preventDefault();
        if (!issue || saving)
            return;
        const cleanTitle = titleDraft.trim();
        if (!cleanTitle)
            return;
        setSaving(true);
        try {
            if (!isPreview && api) {
                const ref = threadRoomId != null ? String(threadRoomId) : `task:${issue.id}`;
                await api.tasks.rename(issue.id, cleanTitle, threadRoomId);
                await api.tasks.updateThreadWork(ref, {
                    brief: briefDraft.trim() || null,
                    status: statusDraft,
                    priority: Number.parseInt(priorityDraft, 10) || 2,
                    deadline: dueDraft.trim() || null,
                });
                await loadDetail();
                await actions.refreshState?.();
            }
            else {
                actions.patchLocalState?.((prev) => ({
                    issues: (prev.issues ?? []).map((it) => it.id === issue.id
                        ? {
                            ...it,
                            title: cleanTitle,
                            body: briefDraft.trim() || null,
                            status: statusDraft,
                            priority: Number.parseInt(priorityDraft, 10) || 2,
                            due: dueDraft.trim() || null,
                            assigneeAgentId: assigneeDraft || null,
                        }
                        : it),
                }));
            }
            ui.notify({ title: "Saved task changes", tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not save task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
        finally {
            setSaving(false);
        }
    };
    const handleLinkPr = async (e) => {
        e.preventDefault();
        const url = prUrlDraft.trim();
        if (!url || !api || isPreview)
            return;
        const prMatch = /\/pull\/(\d+)/.exec(url);
        const repoMatch = /github\.com\/([^/]+\/[^/]+)/.exec(url);
        const ref = threadRoomId != null ? threadRoomId : `task:${taskId}`;
        try {
            const res = await api.workItems.linkPr(ref, {
                repo: repoMatch?.[1] ?? "repo",
                number: prMatch?.[1] ? Number.parseInt(prMatch[1], 10) : 1,
                externalUri: url,
            });
            setWorkDetail(res.workItem);
            setPrUrlDraft("");
            ui.notify({ title: "Linked pull request", tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not link PR", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
    };
    const handleSendReply = async (e) => {
        e.preventDefault();
        const text = replyText.trim();
        if (!text)
            return;
        try {
            if (!isPreview && api) {
                await api.tasks.message(taskId, { text, files: [] }, threadRoomId);
                await actions.refreshState?.();
            }
            setReplyText("");
            ui.notify({ title: "Sent message to task thread", tone: "success" });
        }
        catch (err) {
            ui.notify({ title: "Could not send reply", body: err instanceof Error ? err.message : undefined, tone: "danger" });
        }
    };
    return (_jsxs("div", { "data-testid": "task-detail-page", style: DESKTOP_PAGE_STYLE, children: [_jsx(DesktopPageHeader, { title: issue ? `${issue.key} · ${issue.title}` : `Task #${taskId}`, subtitle: issue ? `${formatTaskStatusLabel(issue.status)}${issue.project ? ` · ${issue.project}` : ""}` : undefined, left: _jsx(DesktopButton, { variant: "ghost", icon: "arrow-left", onClick: () => (onBack ? onBack() : actions.navigate("tasks.list")), children: "Tasks" }), right: _jsxs(_Fragment, { children: [threadRoomId != null ? (_jsx(DesktopButton, { variant: "secondary", icon: "message", testId: "task-detail-open-thread", onClick: () => {
                                if (actions.openThread) {
                                    actions.openThread({ kind: "task", taskId, roomId: threadRoomId });
                                }
                                else {
                                    actions.openRoom(threadRoomId);
                                }
                            }, children: "Open thread chat" })) : null, _jsx(DesktopButton, { variant: "secondary", icon: "terminal", onClick: () => actions.openTaskLauncher?.({ mode: "run", taskId, title: issue?.title }), children: "Run on device" })] }) }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }, children: _jsxs("div", { style: {
                        margin: "0 auto",
                        maxWidth: 1080,
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1.5fr) minmax(300px, 1fr)",
                        gap: SPACING.lg,
                        alignItems: "start",
                    }, children: [_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsx(DesktopCard, { testId: "task-detail-editor-card", children: _jsxs("form", { onSubmit: (e) => {
                                            handleSave(e).catch(() => undefined);
                                        }, style: { display: "flex", flexDirection: "column", gap: SPACING.sm }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 700, color: TASKS_TOKENS.textFaint }, children: "DETAILS" }), issue ? _jsx(DesktopBadge, { tone: getTaskStatusTone(issue.status), children: formatTaskStatusLabel(issue.status) }) : null] }), _jsx("input", { type: "text", value: titleDraft, onChange: (e) => setTitleDraft(e.target.value), "aria-label": "Task title", "data-testid": "task-detail-title-input", style: { ...DESKTOP_INPUT_STYLE, fontWeight: 700, fontSize: TYPOGRAPHY.title.fontSize, height: 38 } }), _jsx("textarea", { value: briefDraft, onChange: (e) => setBriefDraft(e.target.value), rows: 4, placeholder: "Add task brief, goals, or acceptance criteria\u2026", "aria-label": "Task brief", "data-testid": "task-detail-brief-input", style: DESKTOP_TEXTAREA_STYLE }), _jsxs("div", { style: { display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }, children: [_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Status" }), _jsxs("select", { value: statusDraft, onChange: (e) => setStatusDraft(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "todo", children: "To do" }), _jsx("option", { value: "working", children: "Working" }), _jsx("option", { value: "waiting", children: "Needs you" }), _jsx("option", { value: "done", children: "Done" }), _jsx("option", { value: "canceled", children: "Canceled" })] })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Priority" }), _jsxs("select", { value: priorityDraft, onChange: (e) => setPriorityDraft(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "1", children: "Urgent" }), _jsx("option", { value: "2", children: "High" }), _jsx("option", { value: "3", children: "Medium" }), _jsx("option", { value: "4", children: "Low" }), _jsx("option", { value: "0", children: "None" })] })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Due" }), _jsx("input", { type: "date", value: dueDraft, onChange: (e) => setDueDraft(e.target.value), style: DESKTOP_SELECT_STYLE })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: "Assignee" }), _jsxs("select", { value: assigneeDraft, onChange: (e) => setAssigneeDraft(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "", children: "Unassigned" }), (state.agents ?? []).map((a) => (_jsx("option", { value: a.id, children: a.name }, a.id)))] })] })] }), _jsx("div", { style: { display: "flex", justifyContent: "flex-end", paddingTop: 4 }, children: _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: saving, testId: "task-detail-save", children: saving ? "Saving…" : "Save changes" }) })] }) }), _jsxs(DesktopCard, { testId: "task-detail-plan-card", children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: "Plan steps" }), _jsxs("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: [planSteps.filter((s, idx) => localDoneSteps[`${idx}`] ?? s.state === "done").length, "/", planSteps.length, " done"] })] }), planSteps.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "No plan steps recorded yet." })) : (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [_jsx(DesktopProgressBar, { value: planSteps.length > 0
                                                        ? (planSteps.filter((s, idx) => localDoneSteps[`${idx}`] ?? s.state === "done").length / planSteps.length) * 100
                                                        : 0, tone: "success" }), planSteps.map((step, idx) => {
                                                    const key = `${idx}`;
                                                    const checked = localDoneSteps[key] ?? step.state === "done";
                                                    return (_jsxs("label", { style: {
                                                            display: "flex",
                                                            alignItems: "center",
                                                            gap: 8,
                                                            padding: "6px 8px",
                                                            borderRadius: RADII.sm,
                                                            backgroundColor: TASKS_TOKENS.bgSecondary,
                                                            cursor: "pointer",
                                                        }, children: [_jsx("input", { type: "checkbox", checked: checked, onChange: (e) => setLocalDoneSteps((prev) => ({ ...prev, [key]: e.target.checked })) }), _jsx("span", { style: {
                                                                    flex: 1,
                                                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                                                    textDecoration: checked ? "line-through" : "none",
                                                                    color: checked ? TASKS_TOKENS.textFaint : TASKS_TOKENS.text,
                                                                }, children: step.title }), _jsx(DesktopBadge, { tone: checked ? "success" : step.state === "doing" ? "info" : "neutral", children: checked ? "done" : step.state })] }, key));
                                                })] }))] }), _jsxs(DesktopCard, { testId: "task-detail-runs-artifacts", children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: "Runs & Artifacts" }), _jsxs("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: [runs.length, " runs \u00B7 ", artifacts.length, " artifacts"] })] }), artifacts.length > 0 ? (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: runs.length > 0 ? 12 : 0 }, children: artifacts.map((art, idx) => (_jsx(DesktopButton, { variant: "secondary", icon: art.kind === "link" ? "external-link" : "file-text", onClick: () => {
                                                    if (art.kind === "link")
                                                        actions.openExternal?.(art.url);
                                                    else
                                                        actions.openFileViewer?.({ name: art.name, url: art.url, kind: art.kind });
                                                }, children: art.name }, `${art.url}-${idx}`))) })) : null, runs.length > 0 ? (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: runs.map((run) => (_jsxs("div", { style: {
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "space-between",
                                                    padding: "8px 10px",
                                                    borderRadius: RADII.sm,
                                                    border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                                    fontSize: TYPOGRAPHY.caption.fontSize,
                                                }, children: [_jsxs("div", { children: [_jsx("b", { style: { color: TASKS_TOKENS.text }, children: run.title || run.machine || run.kind || "Run" }), run.answer || run.asked ? _jsx("div", { style: { color: TASKS_TOKENS.textMuted }, children: run.answer ?? run.asked }) : null] }), _jsx("span", { style: { color: TASKS_TOKENS.textFaint }, children: formatRelativeTime(run.started ?? run.ended) })] }, run.id))) })) : artifacts.length === 0 ? (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "No runs or artifacts attached yet." })) : null] }), _jsx(DesktopCard, { children: _jsxs("form", { onSubmit: (e) => {
                                            handleSendReply(e).catch(() => undefined);
                                        }, style: { display: "flex", gap: 8 }, children: [_jsx("input", { type: "text", value: replyText, onChange: (e) => setReplyText(e.target.value), placeholder: "Steer or message this task thread\u2026", "aria-label": "Message task thread", style: { ...DESKTOP_INPUT_STYLE, flex: 1 } }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !replyText.trim(), children: "Send" })] }) })] }), _jsx("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.md }, children: _jsxs(DesktopCard, { testId: "task-detail-work-item-panel", children: [_jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize }, children: "Finish line & proof" }), pr5View ? (_jsx(DesktopBadge, { tone: pr5View.stageBarTone === "verified_done" ? "success" : "neutral", children: pr5View.key })) : null] }), pr5View ? (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: [_jsx("div", { style: { display: "flex", gap: 4 }, children: PR5_BOARD_STAGES.map((st, idx) => {
                                                    const filled = pr5View.stageIndex >= 0 && idx <= pr5View.stageIndex;
                                                    const barColor = pr5View.stageBarTone === "verified_done" ? TASKS_TOKENS.success : filled ? TASKS_TOKENS.text : TASKS_TOKENS.border;
                                                    return (_jsxs("div", { style: { flex: 1, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: [_jsx("span", { style: { display: "block", height: 4, borderRadius: RADII.full, backgroundColor: barColor, marginBottom: 4 } }), PR5_STAGE_LABELS[st]] }, st));
                                                }) }), pr5View.lead ? (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx(AvatarBadge, { name: pr5View.lead.displayName, seed: pr5View.lead.agentId ?? pr5View.lead.displayName, size: 24 }), _jsxs("span", { children: ["Lead: ", _jsx("b", { children: pr5View.lead.displayName })] })] })) : null, pr5View.parentProofRows.length > 0 ? (_jsx("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: pr5View.parentProofRows.map((row) => (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: TYPOGRAPHY.caption.fontSize }, children: [_jsx(WorkItemGlyph, { state: row.glyph, size: 14 }), _jsx("span", { style: { flex: 1, color: row.glyph === "bad" ? TASKS_TOKENS.danger : TASKS_TOKENS.textMuted }, children: row.label })] }, row.id))) })) : null, _jsxs("div", { style: {
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: 10,
                                                    padding: "10px 12px",
                                                    borderRadius: RADII.md,
                                                    backgroundColor: TASKS_TOKENS.bgSecondary,
                                                }, children: [_jsx(WorkItemGlyph, { state: pr5View.finishRow.glyph, size: 22 }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { style: { fontWeight: 600, fontSize: TYPOGRAPHY.caption.fontSize }, children: pr5View.finishRow.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: pr5View.finishRow.subtitle })] })] }), _jsxs("form", { onSubmit: (e) => {
                                                    handleLinkPr(e).catch(() => undefined);
                                                }, style: { display: "flex", gap: 6 }, children: [_jsx("input", { type: "url", value: prUrlDraft, onChange: (e) => setPrUrlDraft(e.target.value), placeholder: "Link PR URL (https://github.com/\u2026)", "aria-label": "Pull request URL", style: { ...DESKTOP_INPUT_STYLE, height: 30, fontSize: TYPOGRAPHY.caption.fontSize } }), _jsx(DesktopButton, { type: "submit", variant: "secondary", disabled: !prUrlDraft.trim() || isPreview, children: "Link PR" })] })] })) : (_jsx("p", { style: { margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: loading ? "Loading work-item proof…" : "No canonical work-item proof details recorded for this task yet." }))] }) })] }) })] }));
}
