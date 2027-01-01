import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopButton, DesktopModal, DesktopSegmentedControl } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_SELECT_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS, todayIsoDay } from "../theme.js";
/** Quick task launcher modal supporting both creating a new task and starting a device run attached to a task. */
export function TaskLauncherModal({ launcher, host: hostProp, onClose, onCreated, onStartedSession }) {
    const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
    const [mode, setMode] = useState(launcher?.mode ?? "create");
    const [title, setTitle] = useState("");
    const [brief, setBrief] = useState("");
    const [owner, setOwner] = useState("owner");
    const [due, setDue] = useState("");
    const [priority, setPriority] = useState("2");
    const [prompt, setPrompt] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (!launcher)
            return;
        setMode(launcher.mode);
        setTitle(launcher.mode === "create" ? (launcher.defaultTitle ?? "") : (launcher.title ?? ""));
        setOwner(launcher.mode === "create" ? (launcher.owner ?? "owner") : "assistant");
        setBrief("");
        setDue("");
        setPriority("2");
        setPrompt("");
        setError(null);
        setSubmitting(false);
    }, [launcher]);
    const handleSubmit = async () => {
        if (!launcher || submitting)
            return;
        const cleanTitle = title.trim();
        if (!cleanTitle && mode === "create") {
            setError("Enter a task title.");
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            if (mode === "run") {
                if (actions.startSession) {
                    const res = await actions.startSession({
                        ...(launcher.mode === "run" && launcher.taskId != null ? { taskId: launcher.taskId } : {}),
                        title: cleanTitle || (launcher.mode === "run" ? launcher.title : undefined),
                        prompt: prompt.trim() || undefined,
                    });
                    if (res.sessionId) {
                        onStartedSession?.(res.sessionId);
                        actions.openThread?.({ kind: "session", sessionId: res.sessionId });
                    }
                    ui.notify({ title: "Started device run", tone: "success" });
                    onClose();
                    return;
                }
                const room = launcher.roomId ?? state.activeRoomId ?? 1;
                if (actions.sendMessage) {
                    await actions.sendMessage(room, `Start a device run for "${cleanTitle || "task"}": ${prompt.trim() || "proceed"}`);
                }
                ui.notify({ title: "Requested device run", tone: "success" });
                onClose();
                return;
            }
            if (isPreview || !api) {
                const nextId = Math.max(900, ...(state.issues ?? []).map((i) => i.id)) + 1;
                const created = {
                    id: nextId,
                    key: `T-${nextId}`,
                    title: cleanTitle,
                    body: brief.trim() || null,
                    owner,
                    status: "todo",
                    section: "not_started",
                    priority: Number.parseInt(priority, 10) || 2,
                    due: due || null,
                    today: due === todayIsoDay(),
                    updated: new Date().toISOString(),
                };
                actions.patchLocalState?.((prev) => ({ issues: [created, ...(prev.issues ?? [])] }));
                ui.notify({ title: `Created "${cleanTitle}"`, tone: "success" });
                onCreated?.(nextId, cleanTitle);
                onClose();
                return;
            }
            if (actions.applySettings) {
                await actions.applySettings({ taskCreate: cleanTitle });
                await actions.refreshState?.();
                ui.notify({ title: `Created "${cleanTitle}"`, tone: "success" });
                onClose();
                return;
            }
            const reply = await api.tasks.create({
                title: cleanTitle,
                ...(brief.trim() ? { body: brief.trim() } : {}),
                ...(due ? { due } : {}),
            });
            await actions.refreshState?.();
            ui.notify({ title: `Created ${reply.key ?? cleanTitle}`, tone: "success" });
            if (reply.id != null)
                onCreated?.(reply.id, cleanTitle);
            onClose();
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not complete request.");
        }
        finally {
            setSubmitting(false);
        }
    };
    return (_jsx(DesktopModal, { open: Boolean(launcher), onClose: () => {
            if (!submitting)
                onClose();
        }, testId: "task-launcher-modal", title: _jsxs("span", { style: { display: "inline-flex", alignItems: "center", gap: 8 }, children: [_jsx(TasksDesktopIcon, { name: mode === "run" ? "terminal" : "plus", size: 16 }), _jsx("span", { children: mode === "run" ? "Run on device" : "New task" })] }), description: mode === "run"
            ? "Start a tracked session on a paired machine attached to this task."
            : "Create a personal task or hand off a tracked task to your teammates.", footer: _jsxs(_Fragment, { children: [_jsx(DesktopButton, { variant: "ghost", disabled: submitting, onClick: onClose, children: "Cancel" }), _jsx(DesktopButton, { variant: "primary", disabled: submitting, testId: "task-launcher-submit", onClick: () => {
                        handleSubmit().catch(() => undefined);
                    }, children: submitting ? "Working…" : mode === "run" ? "Start run" : "Create task" })] }), children: _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: SPACING.md }, children: [_jsx(DesktopSegmentedControl, { ariaLabel: "Launcher mode", value: mode, onChange: setMode, options: [
                        { value: "create", label: "New task" },
                        { value: "run", label: "Run on device" },
                    ] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Title" }), _jsx("input", { type: "text", value: title, onChange: (e) => setTitle(e.target.value), placeholder: mode === "run" ? "Task or run title" : "What needs to get done?", style: DESKTOP_INPUT_STYLE })] }), mode === "create" ? (_jsxs(_Fragment, { children: [_jsxs("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }, children: [_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Owner" }), _jsxs("select", { value: owner, onChange: (e) => setOwner(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "owner", children: "Me" }), _jsx("option", { value: "assistant", children: "Teammates" })] })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Priority" }), _jsxs("select", { value: priority, onChange: (e) => setPriority(e.target.value), style: DESKTOP_SELECT_STYLE, children: [_jsx("option", { value: "1", children: "Urgent" }), _jsx("option", { value: "2", children: "High" }), _jsx("option", { value: "3", children: "Medium" }), _jsx("option", { value: "4", children: "Low" })] })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Due date" }), _jsx("input", { type: "date", value: due, onChange: (e) => setDue(e.target.value), style: DESKTOP_SELECT_STYLE })] })] }), _jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Notes / brief" }), _jsx("textarea", { value: brief, onChange: (e) => setBrief(e.target.value), rows: 3, placeholder: "Context, links, or acceptance criteria\u2026", style: DESKTOP_TEXTAREA_STYLE })] })] })) : (_jsxs("label", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.textMuted }, children: "Run prompt" }), _jsx("textarea", { value: prompt, onChange: (e) => setPrompt(e.target.value), rows: 3, placeholder: "Describe what the device session should build, test, or verify\u2026", style: DESKTOP_TEXTAREA_STYLE })] })), error ? (_jsx("div", { style: {
                        borderRadius: RADII.md,
                        backgroundColor: TASKS_TOKENS.dangerSoft,
                        color: TASKS_TOKENS.dangerText,
                        padding: "8px 12px",
                        fontSize: TYPOGRAPHY.caption.fontSize,
                    }, children: error })) : null] }) }));
}
