import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { resolveTasksMobileTheme, triggerHostHaptic, useOptionalTasksMobileHost, } from "../host.js";
import { resolveThreadUpdate } from "./threadUpdates.js";
/** Status indicator glyph for finished, stuck, or stopped thread updates. */
export function ThreadStatusGlyph({ ui: uiProp, kind }) {
    const host = useOptionalTasksMobileHost();
    const ui = uiProp ?? host?.ui;
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const iconName = kind === "done" ? "checkmark-circle" : kind === "stuck" ? "alert-circle" : "remove-circle-outline";
    const color = kind === "done" ? theme.colors.done : kind === "stuck" ? theme.colors.danger : theme.colors.textTertiary;
    return _jsx(ui.Icon, { name: iconName, size: 16, color: color });
}
function glyphKindFor(kind) {
    if (kind === "done")
        return "done";
    if (kind === "stuck")
        return "stuck";
    if (kind === "stopped")
        return "stopped";
    return null;
}
/** Single calm row or amber decision card for a parent-chat thread update on Mobile. */
export function ThreadUpdateRow({ message, host: hostOverride, ui: uiProp, issues, agents, rooms, isDirectDm = false, dmAgentId = null, isLatestAskForThread = true, onLink, onOpenFile, onOpenThread, onOpenIssueThread, onPickDecision, }) {
    const host = useOptionalTasksMobileHost(hostOverride);
    const ui = uiProp ?? host?.ui;
    const [answerState, setAnswerState] = useState(null);
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const resolvedIssues = issues ?? host?.state?.issues;
    const resolvedAgents = agents ?? host?.state?.agents;
    const resolvedRooms = rooms ?? host?.state?.rooms;
    const currentAnswer = answerState?.msgId === message.id ? answerState : null;
    const optimisticChoice = currentAnswer?.optimisticChoice ?? null;
    const submitting = currentAnswer?.submitting ?? null;
    const sendError = currentAnswer?.sendError ?? null;
    const model = resolveThreadUpdate({
        message,
        issues: resolvedIssues,
        agents: resolvedAgents,
        rooms: resolvedRooms,
        isDirectDm,
        dmAgentId,
        isLatestAskForThread,
    });
    const canOpen = model.threadRoomId != null || model.taskId != null;
    const openThread = () => {
        if (model.threadRoomId != null) {
            if (onOpenThread) {
                onOpenThread(model.threadRoomId);
                return;
            }
            if (host?.onOpenThread) {
                host.onOpenThread(model.threadRoomId, { push: true });
                return;
            }
        }
        if (model.taskId != null) {
            if (onOpenIssueThread) {
                onOpenIssueThread(model.taskId, model.taskKey ?? String(model.taskId), model.threadRoomId);
                return;
            }
            host?.onOpenTask?.(model.taskId, model.threadRoomId);
        }
    };
    const handleLink = (url) => {
        if (onLink) {
            onLink(url);
            return;
        }
        host?.hostUi.openExternal(url).catch(() => undefined);
    };
    const handleAttachmentPress = (item) => {
        if (!item.url)
            return;
        if (/^(?:https?|opensecond):\/\//i.test(item.url)) {
            handleLink(item.url);
            return;
        }
        if (onOpenFile) {
            onOpenFile(item);
            return;
        }
        host?.navigation.openRoute("File", { path: item.url, name: item.name, kind: item.file?.kind ?? item.fileKind ?? "file" });
    };
    const handleAnswer = (choiceValue, displayLabel) => {
        if (submitting !== null)
            return;
        const targetMsgId = message.id;
        setAnswerState({ msgId: targetMsgId, optimisticChoice: displayLabel, submitting: choiceValue, sendError: null });
        if (host)
            triggerHostHaptic(host, "impact");
        const block = {
            question: model.question ?? model.title,
            options: model.options.map((o) => o.choiceValue),
            taskId: model.taskId,
            threadId: model.threadRoomId,
        };
        const pickHandler = onPickDecision ?? host?.onPickDecision;
        const run = async () => {
            if (pickHandler) {
                await pickHandler(block, choiceValue);
                return;
            }
            if (host && model.taskId != null) {
                await host.api.tasks.message(model.taskId, { text: choiceValue }, model.threadRoomId);
                await host.refreshState?.();
                return;
            }
            throw new Error("Could not send. Try again");
        };
        run()
            .catch(() => {
            setAnswerState((prev) => prev?.msgId === targetMsgId
                ? { msgId: targetMsgId, optimisticChoice: null, submitting: null, sendError: "Could not send. Try again" }
                : prev);
        })
            .finally(() => {
            setAnswerState((prev) => (prev?.msgId === targetMsgId && prev.submitting !== null ? { ...prev, submitting: null } : prev));
        });
    };
    const effectiveChosen = optimisticChoice ?? model.chosenAnswer;
    const showFace = !model.hideAgent && model.agentRole !== null;
    const indent = showFace ? 30 : 0;
    if (effectiveChosen) {
        return (_jsxs(ui.Pressable, { testID: `thread-update-row-${message.id}`, onPress: openThread, disabled: !canOpen, accessibilityRole: "button", accessibilityLabel: `You chose ${effectiveChosen}: ${model.title}. Opens the thread`, style: ({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
                width: "100%",
                opacity: pressed && canOpen ? 0.55 : 1,
            }), children: [showFace && model.agentRole && ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { role: model.agentRole, name: model.agentName ?? "", size: 22 })) : null, _jsxs(ui.Text, { numberOfLines: 1, ellipsizeMode: "tail", style: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }, children: ["You chose ", _jsx(ui.Text, { style: { fontWeight: "600", color: theme.colors.text }, children: effectiveChosen }), ` for ${model.title}`] })] }));
    }
    if (model.kind === "ask") {
        const hasButtons = model.options.length > 0;
        const questionText = model.question ?? model.title;
        return (_jsxs(ui.View, { testID: `thread-update-card-${message.id}`, accessibilityLabel: questionText, style: {
                borderWidth: 1,
                borderRadius: theme.radius.lg,
                paddingTop: 4,
                paddingHorizontal: 14,
                paddingBottom: 14,
                backgroundColor: theme.warm.sunFill,
                borderColor: theme.warm.sunLine,
            }, children: [_jsxs(ui.Pressable, { testID: `thread-update-card-header-${message.id}`, onPress: openThread, disabled: !canOpen, accessibilityRole: "button", accessibilityLabel: showFace && model.agentName
                        ? `${model.agentName} asks about ${model.title}. Opens the thread`
                        : `${model.title}. Opens the thread`, style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        minHeight: 44,
                        opacity: pressed && canOpen ? 0.55 : 1,
                    }), children: [showFace && model.agentRole && ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { role: model.agentRole, name: model.agentName ?? "", size: 22 })) : null, showFace && model.agentName ? (_jsx(ui.Text, { style: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: theme.warm.waitingInk }, children: `${model.agentName} asks` })) : null, _jsx(ui.Text, { numberOfLines: 1, ellipsizeMode: "tail", style: { flex: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }, children: model.title }), _jsx(ui.Icon, { name: "chevron-forward", size: 15, color: theme.colors.textSecondary })] }), _jsxs(ui.Pressable, { onPress: hasButtons ? undefined : openThread, disabled: hasButtons || !canOpen, accessibilityRole: hasButtons ? undefined : "button", style: ({ pressed }) => (!hasButtons && pressed && canOpen ? { opacity: 0.65 } : undefined), children: [_jsx(ui.Text, { style: { marginTop: 1, fontSize: 17, lineHeight: 22, fontWeight: "600", color: theme.colors.text }, children: questionText }), model.why ? (_jsx(ui.Text, { style: { marginTop: 4, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }, children: model.why })) : null] }), hasButtons ? (_jsx(ui.View, { style: { marginTop: 13, gap: 8 }, children: model.options.map((opt, idx) => {
                        const filled = opt.recommended;
                        return (_jsxs(ui.Pressable, { testID: `thread-update-option-${message.id}-${idx}`, disabled: submitting !== null, onPress: () => handleAnswer(opt.choiceValue, opt.label), accessibilityRole: "button", accessibilityLabel: opt.detail ? `${opt.label}, ${opt.detail}` : opt.label, style: ({ pressed }) => ({
                                minHeight: 48,
                                borderRadius: 24,
                                borderWidth: 1,
                                paddingHorizontal: 18,
                                paddingVertical: 8,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                backgroundColor: filled ? (pressed ? theme.warm.sunPressed : theme.warm.sun) : "transparent",
                                borderColor: filled ? "transparent" : theme.colors.borderHeavy,
                                opacity: pressed && !filled ? 0.7 : 1,
                            }), children: [_jsx(ui.Text, { style: {
                                        flexShrink: 1,
                                        fontSize: 15,
                                        lineHeight: 19,
                                        fontWeight: "600",
                                        color: filled ? theme.warm.sunInk : theme.colors.text,
                                    }, children: opt.label }), opt.detail ? (_jsx(ui.Text, { numberOfLines: 1, style: {
                                        fontSize: 13,
                                        lineHeight: 18,
                                        fontWeight: "500",
                                        textAlign: "right",
                                        color: filled ? theme.warm.sunInk : theme.colors.textSecondary,
                                    }, children: opt.detail })) : null] }, `${opt.choiceValue}-${idx}`));
                    }) })) : null, sendError ? (_jsx(ui.Text, { testID: `thread-update-error-${message.id}`, variant: "footnote", tone: "danger", style: { marginTop: 8 }, children: sendError })) : null] }));
    }
    const glyph = glyphKindFor(model.kind);
    return (_jsxs(ui.View, { style: { gap: 4 }, children: [_jsxs(ui.Pressable, { testID: `thread-update-row-${message.id}`, onPress: openThread, disabled: !canOpen, accessibilityRole: "button", accessibilityLabel: `${model.lead}: ${model.title}. Opens the thread`, style: ({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    minHeight: 44,
                    width: "100%",
                    opacity: pressed && canOpen ? 0.55 : 1,
                }), children: [showFace && model.agentRole && ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { role: model.agentRole, name: model.agentName ?? "", size: 22 })) : null, _jsxs(ui.Text, { numberOfLines: 1, ellipsizeMode: "tail", style: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }, children: [`${model.lead} `, _jsx(ui.Text, { style: { fontWeight: "600", color: theme.colors.text }, children: model.title })] }), glyph ? _jsx(ThreadStatusGlyph, { ui: ui, kind: glyph }) : null] }), model.kind === "stuck" && model.reason ? (_jsx(ui.Text, { testID: `thread-update-reason-${message.id}`, style: { paddingLeft: indent, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary }, children: model.reason })) : null, model.realWords ? (_jsxs(ui.View, { testID: `thread-update-result-${message.id}`, style: {
                    marginTop: 2,
                    borderRadius: theme.radius.lg,
                    borderWidth: 1,
                    borderColor: theme.colors.borderDefault,
                    backgroundColor: theme.colors.surface,
                    padding: 12,
                    gap: 8,
                }, children: [ui.Markdown ? (_jsx(ui.Markdown, { text: model.realWords, onLink: handleLink })) : (_jsx(ui.Text, { style: { fontSize: 15, lineHeight: 21, color: theme.colors.text }, children: model.realWords })), model.attachments.length > 0 ? (_jsx(ui.View, { style: { gap: 8 }, children: model.attachments.map((att, idx) => (_jsxs(ui.Pressable, { testID: `thread-update-att-${message.id}-${idx}`, onPress: () => handleAttachmentPress(att), disabled: !att.url, accessibilityRole: att.kind === "link" ? "link" : "button", accessibilityLabel: att.name, style: ({ pressed }) => ({
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 8,
                                minHeight: 44,
                                borderRadius: theme.radius.md,
                                borderWidth: 1,
                                borderColor: theme.colors.borderHeavy,
                                paddingHorizontal: 13,
                                opacity: pressed ? 0.6 : 1,
                            }), children: [_jsx(ui.Icon, { name: att.kind === "link" ? "link-outline" : "reader-outline", size: 17, color: theme.colors.text }), _jsx(ui.Text, { numberOfLines: 1, ellipsizeMode: "tail", style: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: theme.colors.text }, children: att.name })] }, `${att.url}-${idx}`))) })) : null] })) : model.attachments.length > 0 ? (_jsx(ui.View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: indent }, children: model.attachments.map((att, idx) => (_jsxs(ui.Pressable, { testID: `thread-update-att-${message.id}-${idx}`, onPress: () => handleAttachmentPress(att), disabled: !att.url, accessibilityRole: att.kind === "link" ? "link" : "button", accessibilityLabel: att.name, style: ({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        minHeight: 44,
                        borderRadius: theme.radius.md,
                        borderWidth: 1,
                        borderColor: theme.colors.borderHeavy,
                        paddingHorizontal: 13,
                        opacity: pressed ? 0.6 : 1,
                    }), children: [_jsx(ui.Icon, { name: att.kind === "link" ? "link-outline" : "reader-outline", size: 17, color: theme.colors.text }), _jsx(ui.Text, { numberOfLines: 1, ellipsizeMode: "tail", style: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: theme.colors.text }, children: att.name })] }, `${att.url}-${idx}`))) })) : null] }));
}
/** Three or more bare finished thread updates folded into one expandable calm row. */
export function ThreadUpdateFold({ id, msgs, host: hostOverride, ui: uiProp, issues, agents, rooms, isDirectDm = false, dmAgentId = null, onOpenThread, onOpenIssueThread, }) {
    const host = useOptionalTasksMobileHost(hostOverride);
    const ui = uiProp ?? host?.ui;
    const [openForId, setOpenForId] = useState(null);
    if (!ui)
        return null;
    const theme = resolveTasksMobileTheme(ui.theme);
    const open = openForId === id;
    const resolvedIssues = issues ?? host?.state?.issues;
    const resolvedAgents = agents ?? host?.state?.agents;
    const resolvedRooms = rooms ?? host?.state?.rooms;
    const items = msgs.map((message) => ({
        message,
        model: resolveThreadUpdate({
            message,
            issues: resolvedIssues,
            agents: resolvedAgents,
            rooms: resolvedRooms,
            isDirectDm,
            dmAgentId,
        }),
    }));
    return (_jsxs(ui.View, { testID: `thread-update-fold-${id}`, children: [_jsxs(ui.Pressable, { testID: `thread-update-fold-toggle-${id}`, onPress: () => setOpenForId((cur) => (cur === id ? null : id)), accessibilityRole: "button", accessibilityState: { expanded: open }, accessibilityLabel: `${msgs.length} finished. Shows them`, style: ({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    minHeight: 44,
                    width: "100%",
                    opacity: pressed ? 0.55 : 1,
                }), children: [_jsx(ui.Text, { numberOfLines: 1, style: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: theme.colors.text }, children: `${msgs.length} finished` }), _jsx(ThreadStatusGlyph, { ui: ui, kind: "done" }), _jsx(ui.Icon, { name: open ? "chevron-up" : "chevron-down", size: 16, color: theme.colors.textSecondary })] }), open ? (_jsx(ui.View, { testID: `thread-update-fold-list-${id}`, children: items.map(({ message, model }) => {
                    const showFace = !model.hideAgent && model.agentRole !== null;
                    const canOpen = model.threadRoomId != null || model.taskId != null;
                    const label = showFace && model.agentName ? `${model.agentName}: ${model.title}. Opens the thread` : `${model.title}. Opens the thread`;
                    return (_jsxs(ui.Pressable, { testID: `thread-update-fold-item-${message.id}`, onPress: () => {
                            if (model.threadRoomId != null) {
                                if (onOpenThread) {
                                    onOpenThread(model.threadRoomId);
                                    return;
                                }
                                if (host?.onOpenThread) {
                                    host.onOpenThread(model.threadRoomId, { push: true });
                                    return;
                                }
                            }
                            if (model.taskId != null) {
                                if (onOpenIssueThread) {
                                    onOpenIssueThread(model.taskId, model.taskKey ?? String(model.taskId), model.threadRoomId);
                                    return;
                                }
                                host?.onOpenTask?.(model.taskId, model.threadRoomId);
                            }
                        }, disabled: !canOpen, accessibilityRole: "button", accessibilityLabel: label, style: ({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                            minHeight: 40,
                            width: "100%",
                            opacity: pressed && canOpen ? 0.55 : 1,
                        }), children: [showFace && model.agentRole && ui.TeammateAvatar ? (_jsx(ui.TeammateAvatar, { role: model.agentRole, name: model.agentName ?? "", size: 22 })) : null, _jsxs(ui.Text, { numberOfLines: 1, ellipsizeMode: "tail", style: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }, children: [showFace && model.agentName ? `${model.agentName} ` : "", _jsx(ui.Text, { style: { fontWeight: "600", color: theme.colors.text }, children: model.title })] })] }, message.id));
                }) })) : null] }));
}
export default ThreadUpdateRow;
