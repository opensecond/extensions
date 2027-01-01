import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { AvatarBadge, TasksDesktopIcon, ThreadStatusGlyph } from "../icons.js";
import { TASKS_TOKENS } from "../theme.js";
import { resolveThreadUpdate } from "./threadUpdates.js";
export { ThreadStatusGlyph };
const ROW_BTN_STYLE = {
    display: "inline-flex",
    minHeight: 32,
    maxWidth: "100%",
    minWidth: 0,
    alignItems: "center",
    borderRadius: 10,
    border: "none",
    background: "transparent",
    textAlign: "left",
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: "22px",
    color: TASKS_TOKENS.textMuted,
    cursor: "pointer",
    padding: "2px 6px",
};
function isHtmlReportAttachment(item) {
    if (item.isHtmlReport)
        return true;
    const cleanUrl = item.url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
    const cleanName = item.name.trim().toLowerCase();
    return (cleanUrl.endsWith(".html") ||
        cleanUrl.endsWith(".htm") ||
        item.url.startsWith("preview://") ||
        cleanName.endsWith(".html") ||
        cleanName.endsWith(".htm"));
}
function dmAgentIdOf(agents, roomId, isDirectDm) {
    if (!isDirectDm)
        return null;
    return (agents ?? []).find((a) => (a.dmRoomId ?? a.room) === roomId)?.id ?? (roomId === 1 ? "main" : null);
}
function glyphKindFor(kind) {
    return kind === "done" || kind === "stuck" || kind === "stopped" ? kind : null;
}
function openUpdateThread(model, roomId, openThreadAction, openRoom, onOpenThread) {
    if (model.threadRoomId == null && model.taskId == null)
        return;
    if (onOpenThread && model.threadRoomId != null) {
        onOpenThread({
            task: model.taskId ?? 0,
            room: model.threadRoomId,
            key: model.taskKey ?? String(model.taskId ?? model.threadRoomId),
            title: model.title,
            status: model.kind,
            replies: 0,
        });
        return;
    }
    if (model.taskId != null && openThreadAction) {
        openThreadAction({ kind: "task", taskId: model.taskId, ...(roomId != null ? { roomId } : {}) });
        return;
    }
    if (model.threadRoomId != null) {
        if (openThreadAction) {
            openThreadAction({ kind: "threadRoom", threadRoomId: model.threadRoomId, hostRoomId: roomId ?? 1 });
        }
        else {
            openRoom(model.threadRoomId);
        }
    }
}
function AttachmentList({ messageId, items, indentLeft, onOpenReport, onOpenExternal, onOpenLink, onOpenFile, }) {
    if (items.length === 0)
        return null;
    return (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6, paddingLeft: indentLeft ?? 0 }, children: items.map((item, idx) => (_jsxs("button", { type: "button", "data-testid": `thread-update-att-${messageId}-${idx}`, disabled: !item.url, onClick: () => {
                if (!item.url)
                    return;
                if (isHtmlReportAttachment(item) && onOpenReport) {
                    onOpenReport(item.name, item.url);
                    return;
                }
                if (/^opensecond:\/\//i.test(item.url)) {
                    (onOpenLink ?? onOpenExternal)?.(item.url);
                    return;
                }
                if ((item.kind === "file" || item.file != null || item.url.startsWith("/")) && onOpenFile) {
                    onOpenFile({ name: item.name, url: item.url, kind: item.fileKind ?? "file" });
                    return;
                }
                onOpenExternal?.(item.url);
            }, style: {
                display: "inline-flex",
                height: 36,
                maxWidth: "100%",
                alignItems: "center",
                gap: 8,
                borderRadius: 12,
                border: `1px solid ${TASKS_TOKENS.border}`,
                backgroundColor: TASKS_TOKENS.cardBg,
                padding: "0 12px",
                fontSize: TYPOGRAPHY.caption.fontSize,
                fontWeight: 600,
                color: TASKS_TOKENS.text,
                cursor: item.url ? "pointer" : "default",
                opacity: item.url ? 1 : 0.6,
            }, children: [_jsx(TasksDesktopIcon, { name: item.kind === "link" ? "link" : "file-text", size: 15 }), _jsx("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: item.name })] }, `${item.url}-${idx}`))) }));
}
/** Single calm row or amber question card for a parent-chat thread update. */
export function ThreadUpdateRow({ message, roomId, isDirectDm = false, isHighlighted = false, isLatestAskForThread = true, host: hostProp, onOpenThread, onOpenReport, onOpenExternal, onOpenLink, }) {
    const { api, state, actions, isPreview, customRenderers } = useTasksDesktopHost(hostProp);
    const issues = state.issues;
    const agents = state.agents;
    const rooms = state.rooms;
    const [answerState, setAnswerState] = useState(null);
    const currentAnswer = answerState?.msgId === message.id ? answerState : null;
    const optimisticChoice = currentAnswer?.optimisticChoice ?? null;
    const submitting = currentAnswer?.submitting ?? null;
    const sendError = currentAnswer?.sendError ?? null;
    const dmAgentId = dmAgentIdOf(agents, roomId, isDirectDm);
    const model = resolveThreadUpdate({ message, issues, agents, rooms, isDirectDm, dmAgentId, isLatestAskForThread });
    const canOpen = model.threadRoomId != null || model.taskId != null;
    const openThread = () => openUpdateThread(model, roomId, actions.openThread, actions.openRoom, onOpenThread);
    const showFace = !model.hideAgent && model.agentName !== null;
    const handleOpenExternal = onOpenExternal ?? actions.openExternal;
    const handleOpenReport = onOpenReport ?? actions.openReport;
    const handleAnswer = (choiceValue, displayLabel) => {
        if (submitting !== null)
            return;
        const targetMsgId = message.id;
        setAnswerState({ msgId: targetMsgId, optimisticChoice: displayLabel, submitting: choiceValue, sendError: null });
        const send = async () => {
            if (isPreview)
                return;
            if (!api)
                throw new Error("Offline");
            if (model.taskId != null) {
                await api.tasks.message(model.taskId, { text: choiceValue, files: [] }, model.threadRoomId);
            }
            else if (model.threadRoomId != null) {
                await api.tasks.steerThread(model.threadRoomId, { text: choiceValue, files: [] });
            }
            else {
                throw new Error("Missing thread target");
            }
            await actions.refreshState?.(roomId);
        };
        send()
            .catch(() => {
            setAnswerState((prev) => prev?.msgId === targetMsgId
                ? { msgId: targetMsgId, optimisticChoice: null, submitting: null, sendError: "Could not send. Try again" }
                : prev);
        })
            .finally(() => {
            setAnswerState((prev) => (prev?.msgId === targetMsgId && prev.submitting !== null ? { ...prev, submitting: null } : prev));
        });
    };
    const highlightStyle = isHighlighted
        ? { backgroundColor: TASKS_TOKENS.selected, boxShadow: `0 0 0 2px ${TASKS_TOKENS.text}` }
        : {};
    const effectiveChosen = optimisticChoice ?? model.chosenAnswer;
    if (effectiveChosen) {
        return (_jsxs("button", { type: "button", "data-testid": `thread-update-row-${message.id}`, "data-message-id": message.id, onClick: openThread, disabled: !canOpen, "aria-label": `You chose ${effectiveChosen}: ${model.title}. Opens the thread`, style: {
                ...ROW_BTN_STYLE,
                gap: showFace ? 12 : 8,
                cursor: canOpen ? "pointer" : "default",
                ...highlightStyle,
            }, children: [showFace && model.agentName ? _jsx(AvatarBadge, { name: model.agentName, seed: model.agentId ?? model.agentName, size: 24 }) : null, _jsxs("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: ["You chose ", _jsx("b", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: effectiveChosen }), ` for ${model.title}`] })] }));
    }
    if (model.kind === "ask") {
        const hasButtons = model.options.length > 0;
        const questionText = model.question ?? model.title;
        return (_jsxs("div", { "data-testid": `thread-update-card-${message.id}`, "data-message-id": message.id, role: "group", "aria-label": questionText, style: {
                maxWidth: 560,
                borderRadius: RADII.lg,
                border: `1px solid ${TASKS_TOKENS.warn}`,
                backgroundColor: TASKS_TOKENS.sunSoft,
                padding: "12px 18px 16px",
                marginLeft: showFace ? 36 : 0,
                ...(isHighlighted ? { boxShadow: `0 0 0 2px ${TASKS_TOKENS.text}` } : {}),
            }, children: [_jsxs("button", { type: "button", "data-testid": `thread-update-card-header-${message.id}`, onClick: openThread, disabled: !canOpen, style: {
                        display: "flex",
                        minHeight: 28,
                        width: "100%",
                        alignItems: "center",
                        gap: 8,
                        border: "none",
                        background: "transparent",
                        padding: 0,
                        textAlign: "left",
                        cursor: canOpen ? "pointer" : "default",
                        fontSize: TYPOGRAPHY.caption.fontSize,
                    }, children: [showFace && model.agentName ? (_jsxs(_Fragment, { children: [_jsx(AvatarBadge, { name: model.agentName, seed: model.agentId ?? model.agentName, size: 22 }), _jsx("span", { style: { fontWeight: 600, color: TASKS_TOKENS.sunText, whiteSpace: "nowrap" }, children: `${model.agentName} asks` })] })) : null, _jsx("span", { style: {
                                minWidth: 0,
                                flex: 1,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                color: TASKS_TOKENS.textMuted,
                            }, children: model.title }), _jsx(TasksDesktopIcon, { name: "chevron-right", size: 14, color: TASKS_TOKENS.textMuted })] }), _jsx("h3", { style: { margin: "6px 0 0", fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }, children: questionText }), model.why ? (_jsx("p", { style: { margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: model.why })) : null, hasButtons ? (_jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }, children: model.options.map((opt, idx) => (_jsxs("button", { type: "button", disabled: submitting !== null, "data-testid": `thread-update-option-${message.id}-${idx}`, onClick: () => handleAnswer(opt.choiceValue, opt.label), style: {
                            display: "inline-flex",
                            minHeight: 36,
                            alignItems: "center",
                            gap: 10,
                            borderRadius: RADII.full,
                            padding: "6px 16px",
                            fontSize: TYPOGRAPHY.caption.fontSize,
                            fontWeight: 600,
                            cursor: submitting !== null ? "not-allowed" : "pointer",
                            opacity: submitting !== null ? 0.7 : 1,
                            border: opt.recommended ? "1px solid transparent" : `1px solid ${TASKS_TOKENS.border}`,
                            backgroundColor: opt.recommended ? TASKS_TOKENS.sun : TASKS_TOKENS.cardBg,
                            color: opt.recommended ? TASKS_TOKENS.sunInk : TASKS_TOKENS.text,
                        }, children: [_jsx("span", { children: opt.label }), opt.detail ? (_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 500, opacity: 0.75 }, children: opt.detail })) : null] }, `${opt.choiceValue}-${idx}`))) })) : null, sendError ? (_jsx("p", { "data-testid": `thread-update-error-${message.id}`, style: { margin: "8px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.danger }, children: sendError })) : null] }));
    }
    const glyph = glyphKindFor(model.kind);
    if (model.realWords) {
        return (_jsxs("div", { "data-testid": `thread-update-result-${message.id}`, "data-message-id": message.id, style: {
                display: "flex",
                width: "100%",
                alignItems: "flex-start",
                gap: 12,
                borderRadius: 12,
                padding: isHighlighted ? 6 : 0,
                ...highlightStyle,
            }, children: [showFace && model.agentName ? (_jsx(AvatarBadge, { name: model.agentName, seed: model.agentId ?? model.agentName, size: 32, radius: 10 })) : null, _jsxs("div", { style: { display: "flex", minWidth: 0, flex: 1, flexDirection: "column", alignItems: "flex-start", gap: 4 }, children: [_jsxs("button", { type: "button", "data-testid": `thread-update-row-${message.id}`, onClick: openThread, disabled: !canOpen, style: { ...ROW_BTN_STYLE, minHeight: 24, gap: 8, padding: 0, cursor: canOpen ? "pointer" : "default" }, children: [_jsxs("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: [`${model.lead} `, _jsx("b", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: model.title })] }), glyph ? _jsx(ThreadStatusGlyph, { kind: glyph }) : null] }), _jsx("div", { style: { width: "100%", minWidth: 0, color: TASKS_TOKENS.text, whiteSpace: "pre-wrap" }, children: customRenderers?.renderMarkdown ? customRenderers.renderMarkdown(model.realWords) : model.realWords }), _jsx(AttachmentList, { messageId: message.id, items: model.attachments, onOpenReport: handleOpenReport, onOpenExternal: handleOpenExternal, onOpenLink: onOpenLink, onOpenFile: actions.openFileViewer })] })] }));
    }
    return (_jsxs("div", { style: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }, children: [_jsxs("button", { type: "button", "data-testid": `thread-update-row-${message.id}`, "data-message-id": message.id, onClick: openThread, disabled: !canOpen, "aria-label": `${model.lead}: ${model.title}. Opens the thread`, style: {
                    ...ROW_BTN_STYLE,
                    gap: 10,
                    cursor: canOpen ? "pointer" : "default",
                    ...highlightStyle,
                }, children: [showFace && model.agentName ? _jsx(AvatarBadge, { name: model.agentName, seed: model.agentId ?? model.agentName, size: 24 }) : null, _jsxs("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: [`${model.lead} `, _jsx("b", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: model.title })] }), glyph ? _jsx(ThreadStatusGlyph, { kind: glyph }) : null] }), model.kind === "stuck" && model.reason ? (_jsx("p", { "data-testid": `thread-update-reason-${message.id}`, style: {
                    margin: 0,
                    paddingLeft: showFace ? 38 : 6,
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    color: TASKS_TOKENS.textMuted,
                }, children: model.reason })) : null, _jsx(AttachmentList, { messageId: message.id, items: model.attachments, indentLeft: showFace ? 38 : 6, onOpenReport: handleOpenReport, onOpenExternal: handleOpenExternal, onOpenLink: onOpenLink, onOpenFile: actions.openFileViewer })] }));
}
/** Three or more bare finished thread updates folded into one expandable calm row. */
export function ThreadUpdateFold({ id, msgs, issues, roomId, isDirectDm = false, isHighlighted = false, highlightedMessageId = null, host: hostProp, onOpenThread, }) {
    const { state, actions } = useTasksDesktopHost(hostProp);
    const agents = state.agents;
    const rooms = state.rooms;
    const effectiveIssues = issues ?? state.issues;
    const [openForId, setOpenForId] = useState(null);
    const open = openForId === id || Boolean(isHighlighted);
    const dmAgentId = dmAgentIdOf(agents, roomId, isDirectDm);
    const items = msgs.map((message) => ({
        message,
        model: resolveThreadUpdate({ message, issues: effectiveIssues, agents, rooms, isDirectDm, dmAgentId }),
    }));
    const faces = items.filter((item) => !item.model.hideAgent && item.model.agentName !== null).slice(0, 3);
    return (_jsxs("div", { "data-testid": `thread-update-fold-${id}`, style: {
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            borderRadius: 12,
            padding: isHighlighted ? 6 : 0,
            ...(isHighlighted ? { backgroundColor: TASKS_TOKENS.selected } : {}),
        }, children: [_jsxs("button", { type: "button", "data-testid": `thread-update-fold-toggle-${id}`, onClick: () => setOpenForId((cur) => (cur === id ? null : id)), "aria-expanded": open, "aria-label": `${msgs.length} finished. Shows them`, style: { ...ROW_BTN_STYLE, gap: 10 }, children: [faces.length > 0 ? (_jsx("span", { style: { display: "inline-flex", alignItems: "center" }, children: faces.map((item, idx) => (_jsx("span", { style: { marginLeft: idx > 0 ? -6 : 0 }, children: _jsx(AvatarBadge, { name: item.model.agentName ?? "?", seed: item.model.agentId ?? item.model.agentName ?? "a", size: 22 }) }, item.message.id))) })) : null, _jsx("b", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: `${msgs.length} finished` }), _jsx(ThreadStatusGlyph, { kind: "done" }), _jsx(TasksDesktopIcon, { name: open ? "chevron-down" : "chevron-right", size: 14, color: TASKS_TOKENS.textMuted })] }), open ? (_jsx("div", { "data-testid": `thread-update-fold-list-${id}`, style: { display: "flex", width: "100%", flexDirection: "column", alignItems: "flex-start", paddingTop: 4 }, children: items.map(({ message, model }) => {
                    const showFace = !model.hideAgent && model.agentName !== null;
                    const canOpen = model.threadRoomId != null || model.taskId != null;
                    return (_jsxs("button", { type: "button", "data-testid": `thread-update-fold-item-${message.id}`, onClick: () => openUpdateThread(model, roomId, actions.openThread, actions.openRoom, onOpenThread), disabled: !canOpen, style: {
                            ...ROW_BTN_STYLE,
                            gap: 10,
                            cursor: canOpen ? "pointer" : "default",
                            ...(highlightedMessageId === message.id ? { backgroundColor: TASKS_TOKENS.selected } : {}),
                        }, children: [showFace && model.agentName ? (_jsx(AvatarBadge, { name: model.agentName, seed: model.agentId ?? model.agentName, size: 22 })) : null, _jsxs("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: [showFace && model.agentName ? `${model.agentName} ` : "", _jsx("b", { style: { fontWeight: 600, color: TASKS_TOKENS.text }, children: model.title })] })] }, message.id));
                }) })) : null] }));
}
