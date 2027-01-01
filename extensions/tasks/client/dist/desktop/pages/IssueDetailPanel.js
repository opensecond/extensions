import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { PR5_BOARD_STAGES, PR5_STAGE_LABELS, buildWorkItemMetaIndex, isWorkItemRefusalError, projectPr5IssueDetail, } from "../../work-items.js";
import { useTasksDesktopHost } from "../host.js";
import { AvatarBadge, TasksDesktopIcon, WorkItemGlyph } from "../icons.js";
import { DesktopBadge, DesktopButton } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS } from "../theme.js";
function errorText(err) {
    if (err instanceof Error && err.message.trim())
        return err.message;
    return "Could not update this issue.";
}
function ProofRows({ rows, targetThreadId, githubCaption, onWaive, }) {
    return (_jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 5 }, children: [rows.map((row) => (_jsxs("div", { style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    color: row.glyph === "bad" ? TASKS_TOKENS.danger : TASKS_TOKENS.textMuted,
                }, children: [_jsx(WorkItemGlyph, { state: row.glyph, size: 14 }), _jsx("span", { style: { flex: 1, minWidth: 0, fontWeight: row.glyph === "bad" ? 600 : 400 }, children: row.label }), row.waivable && row.checkId != null ? (_jsx("button", { type: "button", "data-testid": `issue-waive-check-${targetThreadId}-${row.checkId}`, onClick: () => onWaive(targetThreadId, row.checkId, row.label), style: {
                            border: "none",
                            background: "transparent",
                            fontSize: TYPOGRAPHY.micro.fontSize,
                            color: TASKS_TOKENS.textFaint,
                            cursor: "pointer",
                        }, children: "Skip" })) : null] }, row.id))), githubCaption ? _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }, children: githubCaption }) : null] }));
}
/**
 * Full Issue Detail slide-over / standalone panel powered by `projectPr5IssueDetail` and `createWorkItemsEndpoints`:
 * 4-step stage bar, stage transitions, proof checks, assignments, relations, PR linking, accept/ship/revert.
 */
export function IssueDetailPanel({ threadId, hostRoomId, standalone = false, host: hostProp, onSelectThread, onClose, onMutated, }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [thread, setThread] = useState(null);
    const [detail, setDetail] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [editor, setEditor] = useState(null);
    const [textInput, setTextInput] = useState("");
    const [messageText, setMessageText] = useState("");
    const [assignAgentId, setAssignAgentId] = useState("");
    const [assignRole, setAssignRole] = useState("contributor");
    const [checkKind, setCheckKind] = useState("artifact_attached");
    const [checkLabel, setCheckLabel] = useState("");
    const [relationTarget, setRelationTarget] = useState("");
    const [relationKind, setRelationKind] = useState("depends_on");
    const [prUrl, setPrUrl] = useState("");
    const loadSeqRef = useRef(0);
    const loadDetail = useCallback(async () => {
        const reqSeq = ++loadSeqRef.current;
        if (isPreview || !api) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setLoadError(null);
        try {
            const res = await api.workItems.getThread(threadId);
            if (loadSeqRef.current !== reqSeq)
                return;
            setThread(res);
            setDetail(res.workItemDetail ?? null);
        }
        catch (err) {
            if (loadSeqRef.current !== reqSeq)
                return;
            setLoadError(errorText(err));
        }
        finally {
            if (loadSeqRef.current === reqSeq)
                setLoading(false);
        }
    }, [api, isPreview, threadId]);
    useEffect(() => {
        setThread(null);
        setDetail(null);
        setLoadError(null);
        setEditor(null);
        setTextInput("");
        setMessageText("");
        loadDetail().catch(() => undefined);
        return () => {
            loadSeqRef.current += 1;
        };
    }, [loadDetail]);
    const metaIndex = useMemo(() => buildWorkItemMetaIndex({ threads: thread ? [thread] : [], issues: state.issues, rooms: state.rooms }), [state.issues, state.rooms, thread]);
    const meta = metaIndex.byThreadId.get(threadId) ?? (detail?.key ? metaIndex.byKey.get(detail.key.toLowerCase()) : undefined);
    const view = useMemo(() => (detail ? projectPr5IssueDetail(detail, meta, { chiefName: state.emberName ?? undefined }) : null), [detail, meta, state.emberName]);
    const enabledAgents = useMemo(() => (state.agents ?? []).filter((a) => a.enabled), [state.agents]);
    const runMutation = async (fn, successMsg) => {
        if (!api || busy)
            return;
        setBusy(true);
        try {
            const updated = await fn();
            if (updated)
                setDetail(updated);
            else
                await loadDetail();
            setEditor(null);
            setTextInput("");
            if (successMsg)
                ui.notify({ title: successMsg, tone: "success" });
            onMutated?.();
        }
        catch (err) {
            ui.notify({
                title: isWorkItemRefusalError(err) ? "Blocked by proof rules" : "Action failed",
                body: errorText(err),
                tone: "danger",
            });
        }
        finally {
            setBusy(false);
        }
    };
    const handleAmberButton = (btn) => {
        if (!api || !detail)
            return;
        if (btn.action === "accept") {
            runMutation(async () => (await api.workItems.accept(threadId, {})).workItem, "Accepted").catch(() => undefined);
            return;
        }
        if (btn.action === "ask_changes") {
            setTextInput("");
            setEditor({ kind: "ask_changes" });
            return;
        }
        if (btn.action === "cancel_issue") {
            runMutation(async () => (await api.workItems.transitionStage(threadId, { stage: "canceled", reason: "Canceled by owner" })).workItem, "Issue cancelled").catch(() => undefined);
            return;
        }
        if (btn.action === "add_work") {
            setTextInput("");
            setEditor({ kind: "add_work" });
            return;
        }
        if (btn.action === "pick_choice" && btn.choice) {
            const choice = btn.choice;
            runMutation(async () => {
                const taskId = meta?.taskId ?? thread?.work?.taskId;
                if (taskId != null) {
                    await api.tasks.message(taskId, { text: choice, files: [] }, threadId);
                }
                else if (actions.sendThreadMessage) {
                    await actions.sendThreadMessage(threadId, { text: choice });
                }
                const hasPendingOwnerCheck = detail.proofChecks.some((chk) => chk.kind === "owner_accepted" && chk.status === "pending");
                if (hasPendingOwnerCheck) {
                    return (await api.workItems.accept(threadId, { note: choice })).workItem;
                }
                return (await api.workItems.getThread(threadId)).workItemDetail ?? undefined;
            }, `Picked ${choice}`).catch(() => undefined);
        }
    };
    const handleStageChange = (stage) => {
        if (!api)
            return;
        runMutation(async () => (await api.workItems.transitionStage(threadId, { stage })).workItem, `Moved to ${stage.replace("_", " ")}`).catch(() => undefined);
    };
    const handleSubmitMessage = (e) => {
        e.preventDefault();
        const text = messageText.trim();
        if (!text || !api)
            return;
        runMutation(async () => {
            if (actions.sendThreadMessage) {
                await actions.sendThreadMessage(threadId, { text });
            }
            else {
                await api.tasks.steerThread(threadId, { text, files: [] });
            }
            setMessageText("");
        }, "Sent").catch(() => undefined);
    };
    return (_jsxs("aside", { "data-testid": "issue-detail-panel", "aria-label": view ? `${view.key} details` : "Issue details", style: {
            width: standalone ? "100%" : 440,
            maxWidth: standalone ? 760 : "100%",
            margin: standalone ? "0 auto" : undefined,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            borderLeft: standalone ? undefined : `1px solid ${TASKS_TOKENS.border}`,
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
                }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [_jsx("span", { style: { fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }, children: view?.key ?? `Thread ${threadId}` }), detail ? _jsx(DesktopBadge, { tone: detail.stage === "done" ? "success" : "neutral", children: detail.stage }) : null] }), _jsxs("div", { style: { display: "flex", alignItems: "center", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", icon: "message", onClick: () => actions.openRoom(threadId), children: "Chat" }), onClose ? (_jsx(DesktopButton, { variant: "ghost", icon: "x", testId: "issue-detail-close", ariaLabel: "Close issue panel", onClick: onClose, children: "Close" })) : null] })] }), _jsx("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: "18px 20px", display: "flex", flexDirection: "column", gap: 16 }, children: loading ? (_jsx("p", { style: { margin: 0, color: TASKS_TOKENS.textMuted }, children: "Loading issue\u2026" })) : loadError || !view ? (_jsx("p", { style: { margin: 0, color: TASKS_TOKENS.textMuted }, children: loadError ?? "No finish-line details are saved for this issue yet." })) : (_jsxs(_Fragment, { children: [_jsx("div", { "data-testid": "issue-stage-bar", "data-tone": view.stageBarTone, style: { display: "flex", gap: 6 }, children: PR5_BOARD_STAGES.map((st, idx) => {
                                const isCurrent = idx === view.stageIndex;
                                const filled = view.stageIndex >= 0 && idx <= view.stageIndex;
                                const barColor = view.stageBarTone === "verified_done" ? TASKS_TOKENS.success : filled ? TASKS_TOKENS.text : TASKS_TOKENS.border;
                                return (_jsxs("button", { type: "button", disabled: busy, onClick: () => handleStageChange(st), style: {
                                        flex: 1,
                                        border: "none",
                                        background: "transparent",
                                        padding: 0,
                                        textAlign: "left",
                                        cursor: busy ? "not-allowed" : "pointer",
                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                        fontWeight: isCurrent ? 700 : 500,
                                        color: isCurrent ? TASKS_TOKENS.text : TASKS_TOKENS.textFaint,
                                    }, children: [_jsx("span", { style: { display: "block", height: 4, borderRadius: RADII.full, backgroundColor: barColor, marginBottom: 5 } }), PR5_STAGE_LABELS[st]] }, st));
                            }) }), _jsx("h2", { style: { margin: 0, fontSize: 20, lineHeight: "26px", fontWeight: 700, color: TASKS_TOKENS.text }, children: view.title }), _jsxs("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: [_jsx(DesktopButton, { variant: "secondary", icon: "users", onClick: () => {
                                        setAssignAgentId(enabledAgents[0]?.id ?? "");
                                        setEditor({ kind: "assign" });
                                    }, children: "Assign" }), _jsx(DesktopButton, { variant: "secondary", icon: "check", onClick: () => {
                                        setCheckLabel("");
                                        setEditor({ kind: "add_check" });
                                    }, children: "Add check" }), _jsx(DesktopButton, { variant: "secondary", icon: "git-branch", onClick: () => {
                                        setRelationTarget("");
                                        setEditor({ kind: "add_relation" });
                                    }, children: "Relation" }), _jsx(DesktopButton, { variant: "secondary", icon: "link", onClick: () => {
                                        setPrUrl("");
                                        setEditor({ kind: "link_pr" });
                                    }, children: "Link PR" }), detail?.stage === "done" ? (_jsx(DesktopButton, { variant: "secondary", icon: "undo", testId: "issue-revert-before-ship-btn", disabled: busy, onClick: () => {
                                        runMutation(async () => (await api.workItems.revertBeforeShip(threadId, {})).workItem, "Reverted to In review").catch(() => undefined);
                                    }, children: "Revert before ship" })) : null] }), view.amberBox ? (_jsxs("div", { "data-testid": "issue-amber-box", "data-kind": view.amberBox.kind, style: {
                                borderRadius: RADII.lg,
                                border: `1px solid ${TASKS_TOKENS.warn}`,
                                backgroundColor: TASKS_TOKENS.sunSoft,
                                padding: 14,
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                            }, children: [_jsx("b", { style: { color: TASKS_TOKENS.sunText }, children: view.amberBox.title }), view.amberBox.body ? _jsx("p", { style: { margin: 0, color: TASKS_TOKENS.text }, children: view.amberBox.body }) : null, _jsx("div", { style: { display: "flex", gap: 8 }, children: view.amberBox.buttons.map((btn) => (_jsx(DesktopButton, { variant: !view.amberBox.equalWeight && btn.kind === "primary" ? "sun" : "secondary", size: "md", disabled: busy, testId: `issue-amber-btn-${btn.id}`, style: { flex: 1 }, onClick: () => handleAmberButton(btn), children: btn.label }, btn.id))) })] })) : view.sentence ? (_jsxs("p", { style: { margin: 0, color: TASKS_TOKENS.textMuted }, children: [_jsx("b", { style: { color: TASKS_TOKENS.text }, children: view.sentence.bold }), " ", view.sentence.rest] })) : null, editor?.kind === "ask_changes" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                const reason = textInput.trim();
                                if (!reason || !api)
                                    return;
                                runMutation(async () => (await api.workItems.transitionStage(threadId, { stage: "working", reason })).workItem, "Sent back to Working").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: "What should change?" }), _jsx("input", { value: textInput, onChange: (e) => setTextInput(e.target.value), placeholder: "Describe requested changes", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !textInput.trim() || busy, children: "Send back" })] })] })) : null, editor?.kind === "add_work" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                const title = textInput.trim();
                                if (!title || !api)
                                    return;
                                runMutation(async () => {
                                    await actions.createThread?.({ channelId: hostRoomId, parentThreadId: threadId, title });
                                    if (detail?.stage !== "working") {
                                        return (await api.workItems.transitionStage(threadId, { stage: "working", reason: `Added work: ${title}` })).workItem;
                                    }
                                    return (await api.workItems.getThread(threadId)).workItemDetail ?? undefined;
                                }, "Work added").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: "Add child work item" }), _jsx("input", { value: textInput, onChange: (e) => setTextInput(e.target.value), placeholder: "New part title", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !textInput.trim() || busy, children: "Add part" })] })] })) : null, editor?.kind === "assign" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                if (!assignAgentId || !api)
                                    return;
                                runMutation(async () => (await api.workItems.upsertAssignment(threadId, {
                                    principalKind: "agent",
                                    agentId: assignAgentId,
                                    role: assignRole,
                                })).workItem, "Assignee updated").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: "Assign lead or helper" }), _jsxs("div", { style: { display: "flex", gap: 6 }, children: [_jsx("select", { value: assignAgentId, onChange: (e) => setAssignAgentId(e.target.value), style: { ...DESKTOP_SELECT_STYLE, flex: 1 }, children: enabledAgents.map((a) => (_jsx("option", { value: a.id, children: a.name }, a.id))) }), _jsxs("select", { value: assignRole, onChange: (e) => setAssignRole(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "lead", children: "Lead" }), _jsx("option", { value: "contributor", children: "Contributor" }), _jsx("option", { value: "reviewer", children: "Reviewer" }), _jsx("option", { value: "approver", children: "Approver" })] })] }), view.helpers.length > 0 ? (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: view.helpers.map((h) => (_jsxs(DesktopButton, { variant: "ghost", onClick: () => {
                                            runMutation(() => api.workItems.removeAssignment(threadId, h.id), `Removed ${h.displayName}`).catch(() => undefined);
                                        }, children: [h.displayName, " (", h.role, ") \u00D7"] }, h.id))) })) : null, _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !assignAgentId || busy, children: "Save" })] })] })) : null, editor?.kind === "add_check" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                const label = checkLabel.trim();
                                if (!label || !api)
                                    return;
                                runMutation(async () => (await api.workItems.addCheck(threadId, { kind: checkKind, label, required: true })).workItem, "Check added").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: "Add proof check" }), _jsxs("select", { value: checkKind, onChange: (e) => setCheckKind(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "artifact_attached", children: "Attached report or file" }), _jsx("option", { value: "owner_accepted", children: "Your acceptance" }), _jsx("option", { value: "custom", children: "Custom check" })] }), _jsx("input", { value: checkLabel, onChange: (e) => setCheckLabel(e.target.value), placeholder: "e.g. Test report", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !checkLabel.trim() || busy, children: "Add" })] })] })) : null, editor?.kind === "waive_check" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                const waiveReason = textInput.trim();
                                if (!waiveReason || !api)
                                    return;
                                runMutation(async () => {
                                    const res = await api.workItems.updateCheck(editor.targetThreadId, editor.checkId, { status: "waived", waiveReason });
                                    return editor.targetThreadId === threadId ? res.workItem : undefined;
                                }, "Check skipped").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsxs("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: ["Skip \u201C", editor.label, "\u201D \u2014 reason required"] }), _jsx("input", { value: textInput, onChange: (e) => setTextInput(e.target.value), placeholder: "Why skip this check?", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !textInput.trim() || busy, children: "Skip check" })] })] })) : null, editor?.kind === "add_relation" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                const targetNum = Number(relationTarget.replace(/\D/g, ""));
                                if (!Number.isSafeInteger(targetNum) || targetNum <= 0 || !api)
                                    return;
                                runMutation(async () => (await api.workItems.addRelation(threadId, { toThreadId: targetNum, kind: relationKind })).workItem, "Link saved").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: "Link dependency or regression" }), _jsxs("select", { value: relationKind, onChange: (e) => setRelationKind(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "depends_on", children: "Starts after" }), _jsx("option", { value: "regression_of", children: "Regression of" })] }), _jsx("input", { value: relationTarget, onChange: (e) => setRelationTarget(e.target.value), placeholder: "Target thread ID", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !relationTarget.trim() || busy, children: "Save link" })] })] })) : null, editor?.kind === "link_pr" ? (_jsxs("form", { onSubmit: (e) => {
                                e.preventDefault();
                                const clean = prUrl.trim();
                                if (!clean || !api)
                                    return;
                                const prMatch = /\/pull\/(\d+)/.exec(clean);
                                const repoMatch = /github\.com\/([^/]+\/[^/]+)/.exec(clean);
                                runMutation(async () => (await api.workItems.linkPr(threadId, {
                                    repo: repoMatch?.[1] ?? "repo",
                                    number: prMatch?.[1] ? Number.parseInt(prMatch[1], 10) : 1,
                                    externalUri: clean,
                                })).workItem, "Pull request linked").catch(() => undefined);
                            }, style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                padding: 12,
                                borderRadius: RADII.md,
                                border: `1px solid ${TASKS_TOKENS.border}`,
                            }, children: [_jsx("b", { style: { fontSize: TYPOGRAPHY.caption.fontSize }, children: "Link pull request" }), _jsx("input", { type: "url", value: prUrl, onChange: (e) => setPrUrl(e.target.value), placeholder: "https://github.com/org/repo/pull/123", style: DESKTOP_INPUT_STYLE }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(DesktopButton, { variant: "ghost", onClick: () => setEditor(null), children: "Cancel" }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !prUrl.trim() || busy, children: "Link PR" })] })] })) : null, _jsxs("div", { "data-testid": "issue-finish-line", style: { display: "flex", flexDirection: "column", gap: 14 }, children: [view.parts.map((part) => (_jsxs("div", { "data-testid": `issue-part-${part.threadId}`, style: { display: "flex", gap: 12 }, children: [_jsxs("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", width: 32, flexShrink: 0 }, children: [part.lead ? (_jsx(AvatarBadge, { name: part.lead.displayName, seed: part.lead.agentId ?? part.lead.displayName, size: 28 })) : (_jsx(WorkItemGlyph, { state: "q", size: 20 })), part.connectsToNext ? (_jsx("span", { "aria-hidden": "true", style: {
                                                        width: 2,
                                                        flex: 1,
                                                        minHeight: 16,
                                                        marginTop: 4,
                                                        backgroundColor: part.connectsToNext === "solid_ok" ? TASKS_TOKENS.success : TASKS_TOKENS.border,
                                                    } })) : null] }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("button", { type: "button", onClick: () => onSelectThread?.(part.threadId), style: {
                                                        border: "none",
                                                        background: "transparent",
                                                        padding: 0,
                                                        textAlign: "left",
                                                        cursor: onSelectThread ? "pointer" : "default",
                                                        fontWeight: 600,
                                                        color: part.isCanceled || part.isMuted ? TASKS_TOKENS.textMuted : TASKS_TOKENS.text,
                                                        textDecoration: part.isCanceled ? "line-through" : "none",
                                                    }, children: part.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted, marginBottom: 4 }, children: part.subtitle }), _jsx(ProofRows, { rows: part.proofRows, targetThreadId: part.threadId, githubCaption: part.githubCaption, onWaive: (tId, cId, lbl) => {
                                                        setTextInput("");
                                                        setEditor({ kind: "waive_check", targetThreadId: tId, checkId: cId, label: lbl });
                                                    } })] })] }, part.threadId))), view.parentProofRows.length > 0 ? (_jsx("div", { "data-testid": "issue-parent-proof-rows", children: _jsx(ProofRows, { rows: view.parentProofRows, targetThreadId: threadId, githubCaption: view.parentGithubCaption, onWaive: (tId, cId, lbl) => {
                                            setTextInput("");
                                            setEditor({ kind: "waive_check", targetThreadId: tId, checkId: cId, label: lbl });
                                        } }) })) : null, view.ownerAcceptedRow ? (_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [_jsx(WorkItemGlyph, { state: view.ownerAcceptedRow.glyph, size: 20 }), _jsxs("div", { children: [_jsx("div", { style: { fontWeight: 600, fontSize: TYPOGRAPHY.caption.fontSize }, children: view.ownerAcceptedRow.label }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: view.ownerAcceptedRow.subtitle })] })] })) : null, _jsxs("div", { "data-testid": "issue-finish-row", style: {
                                        display: "flex",
                                        alignItems: "flex-start",
                                        gap: 10,
                                        padding: 12,
                                        borderRadius: RADII.md,
                                        backgroundColor: TASKS_TOKENS.bgSecondary,
                                    }, children: [_jsx(WorkItemGlyph, { state: view.finishRow.glyph, size: 24 }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { style: { fontWeight: 600 }, children: view.finishRow.title }), _jsx("div", { style: { fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: view.finishRow.subtitle }), view.finishRow.showCloseByHand ? (_jsx("div", { style: { marginTop: 8 }, children: _jsx(DesktopButton, { variant: "secondary", disabled: busy, testId: "issue-close-by-hand-btn", onClick: () => {
                                                            runMutation(async () => (await api.workItems.transitionStage(threadId, {
                                                                stage: "done",
                                                                manualClose: true,
                                                                reason: "Closed by hand",
                                                            })).workItem, "Closed by hand").catch(() => undefined);
                                                        }, children: "Close by hand" }) })) : null] })] })] })] })) }), _jsxs("form", { onSubmit: handleSubmitMessage, style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
                    padding: `${SPACING.sm}px 20px`,
                }, children: [_jsx("input", { type: "text", value: messageText, onChange: (e) => setMessageText(e.target.value), placeholder: "Message this issue\u2026", "aria-label": "Message this issue", style: { ...DESKTOP_INPUT_STYLE, flex: 1 } }), _jsx(DesktopButton, { type: "submit", variant: "primary", disabled: !messageText.trim() || busy, children: _jsx(TasksDesktopIcon, { name: "arrow-right", size: 14 }) })] })] }));
}
