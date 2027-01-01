import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopButton, DesktopModal } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS, deriveBranchTaskTitle } from "../theme.js";
/** Modal dialog branching any room message into a tracked task and anchored thread. */
export function BranchTaskDialog({ message, roomId, host: hostProp, onClose, onBranched }) {
    const { http, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [title, setTitle] = useState("");
    const [brief, setBrief] = useState("");
    const [startImmediately, setStartImmediately] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (!message)
            return;
        setTitle(deriveBranchTaskTitle(message.text));
        setBrief("");
        setStartImmediately(true);
        setSubmitting(false);
        setError(null);
    }, [message]);
    const handleSubmit = async () => {
        if (!message || submitting)
            return;
        const cleanTitle = title.trim();
        if (!cleanTitle) {
            setError("Give the thread a title.");
            return;
        }
        const cleanBrief = brief.trim();
        setSubmitting(true);
        setError(null);
        try {
            const targetRoom = roomId ?? state.activeRoomId ?? 1;
            if (isPreview && !actions.branchMessage) {
                const previewTaskId = Math.max(900, message.id + 100);
                const previewReply = {
                    ok: true,
                    task: previewTaskId,
                    key: `T-${previewTaskId}`,
                    room: targetRoom,
                    parent: targetRoom,
                    anchor: message.id,
                    thread: {
                        room: targetRoom,
                        task: previewTaskId,
                        key: `T-${previewTaskId}`,
                        title: cleanTitle,
                        status: startImmediately ? "working" : "todo",
                        replies: 0,
                    },
                };
                ui.notify({ title: `Branched task: ${cleanTitle}`, tone: "success" });
                onBranched?.(previewReply);
                onClose();
                return;
            }
            const payload = {
                title: cleanTitle,
                ...(cleanBrief ? { brief: cleanBrief } : {}),
                start: startImmediately,
            };
            const reply = actions.branchMessage
                ? await actions.branchMessage(message.id, payload)
                : http
                    ? await http.post(`/api/messages/${encodeURIComponent(String(message.id))}/branch`, payload)
                    : null;
            if (!reply) {
                throw new Error("Branch action is not configured.");
            }
            await actions.refreshState?.(targetRoom);
            actions.openThread?.({ kind: "task", taskId: reply.task, roomId: targetRoom });
            ui.notify({ title: `Branched ${reply.key}: ${cleanTitle}`, tone: "success" });
            onBranched?.(reply);
            onClose();
        }
        catch (err) {
            setError(err instanceof Error ? `Couldn't branch thread: ${err.message}` : "Couldn't branch thread.");
        }
        finally {
            setSubmitting(false);
        }
    };
    return (_jsx(DesktopModal, { open: Boolean(message), onClose: () => {
            if (!submitting)
                onClose();
        }, testId: "branch-task-dialog", title: _jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 8 }, children: [_jsx(TasksDesktopIcon, { name: "git-branch", size: 16 }), _jsx("span", { children: "Branch as thread" })] }), description: "Creates a tracked thread anchored to this message and inherits the channel's model and execution target.", footer: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "ghost", disabled: submitting, onClick: onClose, children: "Cancel" }), _jsx(DesktopButton, { variant: "primary", disabled: submitting, testId: "branch-task-submit", onClick: () => {
                        handleSubmit().catch(() => undefined);
                    }, children: submitting ? "Branching…" : startImmediately ? "Branch & Start" : "Branch Thread" })] }), children: _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Thread title" }), _jsx("input", { type: "text", value: title, onChange: (e) => setTitle(e.target.value), onKeyDown: (e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSubmit().catch(() => undefined);
                                }
                            }, placeholder: "Thread title", style: DESKTOP_INPUT_STYLE })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Extra instructions (optional)" }), _jsx("textarea", { value: brief, onChange: (e) => setBrief(e.target.value), rows: 3, placeholder: "Add context or acceptance criteria\u2026", style: DESKTOP_TEXTAREA_STYLE })] }), _jsxs("label", { style: {
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        cursor: "pointer",
                        fontSize: TYPOGRAPHY.caption.fontSize,
                    }, children: [_jsx("input", { type: "checkbox", checked: startImmediately, onChange: (e) => setStartImmediately(e.target.checked), style: { marginTop: 2 } }), _jsxs("span", { children: [_jsx("b", { style: { display: "block", color: TASKS_TOKENS.text }, children: "Start working right away" }), _jsx("span", { style: { color: TASKS_TOKENS.textMuted }, children: "Launches an immediate run in the branched thread." })] })] }), error ? (_jsx("div", { "data-testid": "branch-task-error", style: {
                        borderRadius: RADII.md,
                        backgroundColor: TASKS_TOKENS.dangerSoft,
                        color: TASKS_TOKENS.dangerText,
                        padding: "8px 12px",
                        fontSize: TYPOGRAPHY.caption.fontSize,
                    }, children: error })) : null] }) }));
}
