import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isStepDone, previewFocusState, turnOnFocus } from "../model.js";
import { FOCUS_RAIL_OPEN_EVENT, FocusBadge, FocusButton, FocusIcon, FocusIconButton, FocusInput, FocusProgressBar, TOKENS, latestFocusRoomEventKey, markBuiltinAiReveal, resolveFocusClient, } from "./primitives.js";
const RAIL_BASE_STYLE = {
    display: "flex",
    height: "100%",
    minHeight: 0,
    flexShrink: 0,
    flexDirection: "column",
    borderLeft: `1px solid ${TOKENS.border}`,
    backgroundColor: TOKENS.bg,
    boxSizing: "border-box",
};
const CARD_STYLE = {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    borderRadius: TOKENS.radiusLg,
    border: `1px solid ${TOKENS.border}`,
    backgroundColor: TOKENS.cardBg,
    padding: TOKENS.spaceMd,
};
const SECTION_LABEL_STYLE = {
    fontSize: TOKENS.microSize,
    lineHeight: TOKENS.microLine,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: TOKENS.textFaint,
};
const STEP_LOOK = {
    done: ["check-circle", TOKENS.success],
    skipped: ["check-circle", TOKENS.textFaint],
    blocked: ["alert-circle", TOKENS.warn],
    doing: ["clock", TOKENS.text],
};
/** Returns sorted steps belonging to `activeFrameId`. */
export function getActiveFocusSteps(roomState, activeFrameId) {
    if (!roomState || !activeFrameId)
        return [];
    return roomState.steps
        .filter((step) => step.frameId === activeFrameId)
        .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}
/** Returns open paused/background frames ordered by return-stack position first. */
export function getPausedFocusFrames(roomState, activeFrame) {
    if (!roomState)
        return [];
    const order = new Map(roomState.returnStack.map((entry, index) => [entry.frameId, index]));
    return roomState.frames
        .filter((frame) => frame !== activeFrame && frame.status !== "archived" && frame.status !== "completed")
        .sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9));
}
function ReadingNotice({ status, onNavigate, }) {
    const lite = status.configuredMode === "auto_lite";
    const open = () => {
        if (!lite) {
            markBuiltinAiReveal();
        }
        onNavigate?.(lite ? { kind: "settings", pane: "account" } : { kind: "settings", pane: "privacy", reveal: "builtin-ai" });
    };
    return (_jsxs("div", { "data-testid": "focus-reading-notice", role: "note", style: CARD_STYLE, children: [_jsxs("div", { style: { display: "flex", alignItems: "flex-start", gap: TOKENS.spaceSm }, children: [_jsx(FocusIcon, { name: lite ? "user" : "sparkles", size: 14, color: TOKENS.textMuted, style: { marginTop: 2 } }), _jsxs("div", { style: { fontSize: TOKENS.captionSize, lineHeight: 1.35 }, children: [_jsx("p", { style: { margin: 0, fontWeight: 600, color: TOKENS.text }, children: lite ? "Sign in to turn on automatic Focus via Ember Lite" : status.hint }), _jsx("p", { style: { margin: "2px 0 0", color: TOKENS.textMuted }, children: "Until then, Focus follows task plans and anything you pin." })] })] }), _jsx(FocusButton, { size: "sm", variant: "secondary", style: { alignSelf: "flex-start" }, onClick: open, children: lite ? "Sign in" : "Built-in AI settings" })] }));
}
/** Desktop `chat.rightRail` component: the room's active Focus frame with its steps, and paused frames to resume. */
export function FocusRightRail({ roomId = 1, store, client = null, preview = false, forceExpanded = false, initialOpenCreate = false, events, eventsBoundToStore = false, onClose, onNavigate, onOpenThread, ui, }) {
    const subscribe = useCallback((listener) => store.subscribe(listener), [store]);
    const getSnapshot = useCallback(() => store.getRoomState(roomId), [roomId, store]);
    const roomState = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    const [mutating, setMutating] = useState(false);
    const [error, setError] = useState(null);
    const [collapsedOverride, setCollapsedOverride] = useState(null);
    const [showCreateForm, setShowCreateForm] = useState(initialOpenCreate);
    const [newTitle, setNewTitle] = useState("");
    const [newSummary, setNewSummary] = useState("");
    const [newStepTitle, setNewStepTitle] = useState("");
    const resolvedClient = useMemo(() => resolveFocusClient(client), [client]);
    useEffect(() => {
        setCollapsedOverride(null);
        setShowCreateForm(initialOpenCreate);
        setError(null);
    }, [initialOpenCreate, roomId]);
    const loadState = useCallback(async () => {
        if (preview) {
            if (!store.getRoomState(roomId)) {
                store.publishRoomState(roomId, previewFocusState(roomId));
            }
            return;
        }
        if (!resolvedClient) {
            store.publishRoomState(roomId, null);
            return;
        }
        try {
            store.publishRoomState(roomId, await resolvedClient.getState(roomId));
            setError(null);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load Focus state");
        }
    }, [preview, resolvedClient, roomId, store]);
    const eventKey = useMemo(() => latestFocusRoomEventKey(events, roomId), [events, roomId]);
    const lastEventKeyRef = useRef(eventKey);
    useEffect(() => {
        loadState().catch(() => undefined);
    }, [loadState]);
    useEffect(() => {
        if (eventKey === lastEventKeyRef.current)
            return;
        lastEventKeyRef.current = eventKey;
        if (!eventKey || eventsBoundToStore)
            return;
        loadState().catch(() => undefined);
    }, [eventKey, eventsBoundToStore, loadState]);
    useEffect(() => {
        if (typeof window === "undefined")
            return undefined;
        const handler = (evt) => {
            const detail = evt.detail;
            if (!detail?.roomId || detail.roomId === roomId) {
                setCollapsedOverride(false);
                if (detail?.openCreate)
                    setShowCreateForm(true);
            }
        };
        window.addEventListener(FOCUS_RAIL_OPEN_EVENT, handler);
        return () => window.removeEventListener(FOCUS_RAIL_OPEN_EVENT, handler);
    }, [roomId]);
    const act = (run, done) => {
        setMutating(true);
        run()
            .then((next) => {
            if (next)
                store.publishRoomState(roomId, next);
            setError(null);
            done?.();
        })
            .catch((err) => {
            const message = err instanceof Error ? err.message : "Focus action failed";
            setError(message);
            ui?.notify({ title: "Focus action failed", body: message, tone: "danger" });
        })
            .finally(() => setMutating(false));
    };
    const frameAction = (req, done) => {
        if (resolvedClient) {
            act(() => resolvedClient.mutateFrame({ ...req, roomId }), done);
        }
    };
    const handleTurnOn = () => {
        if (preview || !resolvedClient) {
            if (roomState) {
                store.publishRoomState(roomId, { ...roomState, extraction: { ...roomState.extraction, enabled: true } });
            }
            return;
        }
        act(async () => {
            await resolvedClient.setConfig({ enabled: true });
            await loadState();
        });
    };
    const handleCreateFrame = (e) => {
        e.preventDefault();
        const title = newTitle.trim();
        if (!title)
            return;
        frameAction({ action: "create", title, summary: newSummary.trim() || undefined, push: true }, () => {
            setNewTitle("");
            setNewSummary("");
            setShowCreateForm(false);
            setCollapsedOverride(false);
        });
    };
    const activeFrame = roomState?.frames.find((frame) => frame.id === roomState.activeFrameId);
    const activeSteps = getActiveFocusSteps(roomState, activeFrame?.id);
    const handleAddStep = (e) => {
        e.preventDefault();
        const title = newStepTitle.trim();
        if (!title || !activeFrame || !resolvedClient)
            return;
        act(() => resolvedClient.mutateStep({ roomId, action: "add", frameId: activeFrame.id, title }), () => setNewStepTitle(""));
    };
    const hasContent = Boolean(roomState?.frames.length);
    const isExpanded = forceExpanded ? collapsedOverride !== true : collapsedOverride !== null ? !collapsedOverride : hasContent;
    if (!isExpanded) {
        const count = roomState?.frames.filter((frame) => frame.status !== "archived").length ?? 0;
        return (_jsxs("aside", { "data-testid": "focus-right-rail", "data-collapsed": "true", "aria-label": "Focus Stack Rail (Collapsed)", style: { ...RAIL_BASE_STYLE, width: 40, alignItems: "center", gap: TOKENS.spaceSm, padding: "10px 0" }, children: [_jsx(FocusIconButton, { "aria-label": "Expand Focus Stack", tooltip: "Focus Stack & Plan DAG", icon: _jsx(FocusIcon, { name: "layers", size: 16, color: TOKENS.text }), onClick: () => setCollapsedOverride(false) }), count > 0 && (_jsx(FocusBadge, { tone: activeFrame ? "accent" : "neutral", style: { padding: "1px 6px" }, children: count }))] }));
    }
    const reading = roomState?.extraction;
    const focusOff = reading?.enabled === false;
    const stuck = !focusOff && reading?.hint && reading.mode === "manual_and_tasks_only" ? reading : null;
    const taskId = activeFrame?.taskId ?? null;
    const fromTask = taskId !== null;
    const doneSteps = activeSteps.filter(isStepDone).length;
    const stuckSteps = activeSteps.filter((step) => step.status === "blocked").length;
    const paused = getPausedFocusFrames(roomState, activeFrame);
    const plusIcon = _jsx(FocusIcon, { name: "plus", size: 14, color: "currentColor" });
    return (_jsxs("aside", { "data-testid": "focus-right-rail", "data-collapsed": "false", "aria-label": "Focus Stack Rail", style: {
            ...RAIL_BASE_STYLE,
            width: 300,
            gap: TOKENS.spaceMd,
            overflowY: "auto",
            padding: TOKENS.spaceMd,
            color: TOKENS.text,
        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 4 }, children: [_jsx(FocusIcon, { name: "layers", size: 16, color: TOKENS.text }), _jsx("span", { style: { marginLeft: 2, flex: 1, fontSize: TOKENS.listSize, lineHeight: TOKENS.listLine, fontWeight: 600 }, children: "Focus" }), !focusOff && (_jsx(FocusIconButton, { "aria-label": "New focus frame", tooltip: "New focus frame", icon: plusIcon, onClick: () => setShowCreateForm((prev) => !prev) })), _jsx(FocusIconButton, { "aria-label": "Collapse Focus Stack", tooltip: "Collapse Focus rail", icon: _jsx(FocusIcon, { name: "chevron-right", size: 14, color: TOKENS.textMuted }), onClick: () => {
                            if (onClose)
                                onClose();
                            else
                                setCollapsedOverride(true);
                        } })] }), error && (_jsx("p", { role: "alert", style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: TOKENS.captionLine, color: TOKENS.dangerText }, children: error })), focusOff ? (_jsx(FocusButton, { variant: "primary", size: "sm", "data-testid": "focus-turn-on", loading: mutating, onClick: handleTurnOn, children: turnOnFocus })) : (_jsxs(_Fragment, { children: [showCreateForm && (_jsxs("form", { onSubmit: handleCreateFrame, style: CARD_STYLE, children: [_jsx(FocusInput, { placeholder: "Focus title...", "aria-label": "New focus title", value: newTitle, onChange: setNewTitle, disabled: mutating }), _jsx(FocusInput, { placeholder: "Optional summary...", "aria-label": "New focus summary", value: newSummary, onChange: setNewSummary, disabled: mutating }), _jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 6 }, children: [_jsx(FocusButton, { size: "sm", variant: "ghost", onClick: () => setShowCreateForm(false), children: "Cancel" }), _jsx(FocusButton, { size: "sm", variant: "primary", type: "submit", disabled: mutating || !newTitle.trim(), children: "Push Focus" })] })] })), stuck && !activeFrame && _jsx(ReadingNotice, { status: stuck, onNavigate: onNavigate }), !hasContent && !showCreateForm && (_jsxs("p", { "data-testid": "focus-explainer", style: { margin: 0, fontSize: TOKENS.captionSize, lineHeight: 1.5, color: TOKENS.textMuted }, children: ["Focus keeps track of what you're working on in this room.", _jsx("br", {}), "It follows your messages, task plans and anything you pin, so replies stay on track."] })), activeFrame && (_jsxs("section", { style: CARD_STYLE, children: [_jsxs("div", { children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: [_jsx(FocusBadge, { tone: "accent", dot: true, children: "Active" }), activeFrame.pinned && _jsx(FocusBadge, { tone: "neutral", children: "Pinned" }), fromTask && (_jsxs("button", { type: "button", onClick: () => onOpenThread?.({ kind: "task", taskId }), style: {
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: 4,
                                                    padding: "2px 8px",
                                                    borderRadius: TOKENS.radiusPill,
                                                    border: `1px solid ${TOKENS.borderSubtle}`,
                                                    backgroundColor: TOKENS.insetBg,
                                                    color: TOKENS.text,
                                                    fontSize: TOKENS.microSize,
                                                    lineHeight: TOKENS.microLine,
                                                    fontWeight: 500,
                                                    cursor: "pointer",
                                                }, children: [_jsx(FocusIcon, { name: "list-checks", size: 12, color: TOKENS.textMuted }), `T-${taskId}`] }))] }), _jsx("h4", { style: {
                                            margin: "6px 0 0",
                                            fontSize: TOKENS.listSize,
                                            lineHeight: 1.35,
                                            fontWeight: 600,
                                            color: TOKENS.text,
                                        }, children: activeFrame.title }), activeFrame.summary && (_jsx("p", { style: { margin: "2px 0 0", fontSize: TOKENS.captionSize, lineHeight: 1.35, color: TOKENS.textMuted }, children: activeFrame.summary }))] }), activeSteps.length > 0 && (_jsx(FocusProgressBar, { value: activeFrame.progress * 100, label: `${doneSteps}/${activeSteps.length} steps${stuckSteps > 0 ? ` · ${stuckSteps} blocked` : ""}`, tone: stuckSteps > 0 ? "warn" : "accent" })), _jsxs("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: [_jsx(FocusButton, { size: "sm", variant: "secondary", disabled: mutating, iconLeft: _jsx(FocusIcon, { name: "pause", size: 12, color: TOKENS.textMuted }), onClick: () => frameAction({ action: "suspend", frameId: activeFrame.id }), children: "Suspend" }), _jsx(FocusButton, { size: "sm", variant: "subtle", disabled: mutating, iconLeft: _jsx(FocusIcon, { name: "check-circle", size: 12, color: TOKENS.textMuted }), onClick: () => frameAction({ action: "pop", targetStatus: "completed" }), children: "Complete & Pop" })] }), _jsxs("div", { style: {
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 4,
                                    borderTop: `1px solid ${TOKENS.borderSubtle}`,
                                    paddingTop: TOKENS.spaceSm,
                                }, children: [_jsx("span", { style: SECTION_LABEL_STYLE, children: fromTask ? `Steps from T-${taskId} plan` : "Steps" }), activeSteps.length === 0 && _jsx("span", { style: { fontSize: TOKENS.captionSize, color: TOKENS.textFaint }, children: "No steps yet." }), activeSteps.map((step) => {
                                        const [icon, color] = STEP_LOOK[step.status] ?? ["circle", TOKENS.textFaint];
                                        const done = step.status === "done";
                                        return (_jsxs("button", { type: "button", role: "checkbox", "aria-checked": isStepDone(step), "aria-label": step.title, disabled: mutating || fromTask, title: fromTask ? "Ticked from the task's plan" : undefined, onClick: () => {
                                                if (!resolvedClient)
                                                    return;
                                                act(() => resolvedClient.mutateStep({
                                                    roomId,
                                                    action: "update",
                                                    stepId: step.id,
                                                    status: isStepDone(step) ? "todo" : "done",
                                                }));
                                            }, style: {
                                                display: "flex",
                                                alignItems: "flex-start",
                                                gap: TOKENS.spaceSm,
                                                borderRadius: TOKENS.radiusSm,
                                                border: "none",
                                                backgroundColor: "transparent",
                                                padding: "4px 6px",
                                                textAlign: "left",
                                                fontSize: TOKENS.captionSize,
                                                lineHeight: 1.35,
                                                color: TOKENS.text,
                                                cursor: mutating || fromTask ? "default" : "pointer",
                                                textDecoration: done ? "line-through" : "none",
                                                opacity: done ? 0.7 : 1,
                                            }, children: [_jsx(FocusIcon, { name: icon, size: 14, color: color, style: { marginTop: 1 } }), _jsx("span", { children: step.title })] }, step.id));
                                    }), !fromTask && (_jsxs("form", { onSubmit: handleAddStep, style: { display: "flex", alignItems: "center", gap: 6, marginTop: 4 }, children: [_jsx("div", { style: { minWidth: 0, flex: 1 }, children: _jsx(FocusInput, { placeholder: "Add a step...", "aria-label": "New step title", value: newStepTitle, onChange: setNewStepTitle, disabled: mutating }) }), _jsx(FocusIconButton, { "aria-label": "Add step", tooltip: "Add step", type: "submit", variant: "secondary", icon: plusIcon, disabled: mutating || !newStepTitle.trim() })] }))] })] })), paused.length > 0 && (_jsxs("section", { style: { display: "flex", flexDirection: "column", gap: 4 }, children: [_jsx("span", { style: SECTION_LABEL_STYLE, children: "Paused" }), paused.map((frame) => (_jsxs("div", { style: {
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: TOKENS.spaceSm,
                                    padding: "2px 0 2px 4px",
                                }, children: [_jsx("span", { style: {
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                            fontSize: TOKENS.captionSize,
                                            color: TOKENS.text,
                                        }, children: frame.title }), _jsx(FocusIconButton, { "aria-label": `Resume ${frame.title}`, tooltip: "Resume", icon: _jsx(FocusIcon, { name: "play", size: 14, color: TOKENS.textMuted }), disabled: mutating, onClick: () => frameAction({ action: "activate", frameId: frame.id }) })] }, frame.id)))] }))] }))] }));
}
export default FocusRightRail;
