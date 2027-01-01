import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { AvatarBadge, IssueStatusGlyph, TasksDesktopIcon } from "../icons.js";
import { TASKS_TOKENS } from "../theme.js";
import { RING_STATE_WORDS, nextTeammateNeedingYou, ringArcPaths, } from "./ringsModel.js";
function arcColor(state) {
    switch (state) {
        case "needs":
            return TASKS_TOKENS.ringNeeds;
        case "moving":
            return TASKS_TOKENS.success;
        case "paused":
        case "waiting":
            return TASKS_TOKENS.textFaint;
    }
}
const GROUP_FACE_SLOTS = {
    1: [{ left: 0.1379, top: 0.1379, size: 0.7241 }],
    2: [
        { left: 0.0665, top: 0.2596, size: 0.4981 },
        { left: 0.4354, top: 0.2596, size: 0.4981 },
    ],
    3: [
        { left: 0.2842, top: 0.0761, size: 0.4317 },
        { left: 0.1204, top: 0.4382, size: 0.4317 },
        { left: 0.448, top: 0.4382, size: 0.4317 },
    ],
    4: [
        { left: 0.1625, top: 0.1484, size: 0.3819 },
        { left: 0.4556, top: 0.1484, size: 0.3819 },
        { left: 0.1625, top: 0.4915, size: 0.3819 },
        { left: 0.4556, top: 0.4915, size: 0.3819 },
    ],
};
/** Circular group avatar displaying up to 4 teammate faces inside a segmented issue status ring. */
export function DesktopGroupAvatar({ faces, states = [], size = 44, showRing = true, testId, }) {
    const shown = faces.slice(0, 4);
    const count = shown.length;
    const radius = 27;
    const circumference = 2 * Math.PI * radius;
    const ordered = [...states].slice(0, 12);
    const n = ordered.length;
    const gap = n > 1 ? Math.min(radius * 0.27, (circumference / n) * 0.35) : 0;
    const stageScale = showRing ? 1 : 58 / 46;
    const stageSize = size * stageScale;
    const offset = (size - stageSize) / 2;
    return (_jsxs("span", { "data-testid": testId, "aria-hidden": "true", style: { position: "relative", display: "inline-block", width: size, height: size, flexShrink: 0 }, children: [showRing ? (_jsx("svg", { viewBox: "0 0 58 58", style: {
                    pointerEvents: "none",
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    transform: "rotate(-90deg)",
                    overflow: "visible",
                }, children: n === 0 ? (_jsx("circle", { cx: 29, cy: 29, r: radius, fill: "none", stroke: TASKS_TOKENS.border, strokeWidth: 3 })) : (ordered.map((st, idx) => (_jsx("circle", { cx: 29, cy: 29, r: radius, fill: "none", stroke: arcColor(st), strokeWidth: 3, strokeLinecap: "round", strokeDasharray: n > 1 ? `${circumference / n - gap} ${circumference}` : undefined, strokeDashoffset: n > 1 ? -((idx * circumference) / n + gap / 2) : undefined, opacity: st === "waiting" || st === "paused" ? 0.38 : 1 }, `${st}-${idx}`)))) })) : null, count === 0 ? (_jsx("span", { style: {
                    position: "absolute",
                    inset: 0,
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 600,
                    color: TASKS_TOKENS.textFaint,
                    fontSize: Math.round(stageSize * 0.38),
                }, children: "#" })) : (GROUP_FACE_SLOTS[count].map((slot, idx) => {
                const face = shown[idx];
                if (!face)
                    return null;
                const faceSize = stageSize * slot.size;
                return (_jsx("span", { style: {
                        position: "absolute",
                        left: offset + stageSize * slot.left,
                        top: offset + stageSize * slot.top,
                        width: faceSize,
                        height: faceSize,
                        overflow: "hidden",
                        borderRadius: RADII.full,
                    }, children: _jsx(AvatarBadge, { name: face.name, seed: face.id, size: Math.max(10, Math.round(faceSize)) }) }, face.id));
            }))] }));
}
/** Round teammate avatar wearing their segmented issue status ring. */
export function TeammateFaceRing({ name, agentId, ring, size = "md", interactive = false, expanded = false, onClick, testId, }) {
    const states = (ring?.issues ?? []).map((issue) => issue.state);
    const arcs = ringArcPaths(states);
    const outerSize = size === "sm" ? 38 : 44;
    const tileSize = size === "sm" ? 28 : 34;
    const countsText = ring?.countsText ?? "Nothing open";
    const ariaLabel = `${name}'s issues: ${countsText}`;
    const inner = (_jsxs(_Fragment, { children: [_jsx("svg", { viewBox: "0 0 48 48", "aria-hidden": "true", style: { position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }, children: arcs.length === 0 ? (_jsx("path", { d: "M24 2A22 22 0 1 1 23.99 2", fill: "none", stroke: TASKS_TOKENS.borderLight, strokeWidth: 2.4 })) : (arcs.map((arc, idx) => (_jsx("path", { d: arc.d, fill: "none", stroke: arcColor(arc.state), strokeWidth: 3, strokeLinecap: "round", opacity: arc.state === "waiting" || arc.state === "paused" ? 0.45 : 1 }, `${arc.state}-${idx}`)))) }), _jsx(AvatarBadge, { name: name, seed: agentId ?? name, size: tileSize })] }));
    const boxStyle = {
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: outerSize,
        height: outerSize,
        flexShrink: 0,
        border: "none",
        background: "transparent",
        padding: 0,
    };
    if (!interactive) {
        return (_jsx("span", { "data-testid": testId, style: boxStyle, children: inner }));
    }
    return (_jsx("button", { type: "button", "data-ring-button": "true", "data-testid": testId, "aria-haspopup": "dialog", "aria-expanded": expanded, "aria-label": ariaLabel, title: countsText, onClick: (e) => {
            e.stopPropagation();
            onClick?.();
        }, style: { ...boxStyle, cursor: "pointer" }, children: inner }));
}
/** Interactive issues popover for a teammate avatar decorator. */
export function TeammateIssuesPopover({ agentId, orderedAgentIds = [], rings, visitedIds, host: hostProp, onSelectAgent, onOpenChat, onOpenThread, onClose, }) {
    const { api, ui, actions, isPreview } = useTasksDesktopHost(hostProp);
    const ring = rings.get(agentId) ?? null;
    const [expandedTaskId, setExpandedTaskId] = useState(null);
    const [busyTaskId, setBusyTaskId] = useState(null);
    const [confirmation, setConfirmation] = useState(null);
    const lastAgentRef = useRef(agentId);
    useEffect(() => {
        if (lastAgentRef.current !== agentId) {
            lastAgentRef.current = agentId;
            setExpandedTaskId(null);
            setBusyTaskId(null);
            setConfirmation(null);
        }
    }, [agentId]);
    const issues = useMemo(() => ring?.issues ?? [], [ring?.issues]);
    const remainingIssues = useMemo(() => (confirmation ? issues.filter((i) => i.taskId !== confirmation.taskId) : issues), [confirmation, issues]);
    const effectiveExpandedId = useMemo(() => {
        if (confirmation)
            return null;
        if (expandedTaskId !== null)
            return expandedTaskId;
        const firstNeeds = issues.find((i) => i.state === "needs");
        return (firstNeeds ?? issues[0])?.taskId ?? null;
    }, [confirmation, expandedTaskId, issues]);
    const nextAgentId = useMemo(() => {
        const seen = new Set(visitedIds ?? []);
        seen.add(agentId);
        return nextTeammateNeedingYou(agentId, orderedAgentIds, rings, seen);
    }, [agentId, orderedAgentIds, rings, visitedIds]);
    const nextName = nextAgentId ? (rings.get(nextAgentId)?.name ?? null) : null;
    if (!ring)
        return null;
    const handleAnswer = async (issue, choice) => {
        if (busyTaskId !== null)
            return;
        setBusyTaskId(issue.taskId);
        try {
            if (!isPreview && api) {
                await api.tasks.message(issue.taskId, { text: choice, files: [] }, issue.threadRoom);
                await actions.refreshState?.(issue.chatRoom);
            }
            setConfirmation({ taskId: issue.taskId, text: `Got it — "${choice}".` });
        }
        catch (err) {
            ui.notify({
                title: "Could not save answer",
                body: err instanceof Error ? err.message : "Request failed",
                tone: "danger",
            });
        }
        finally {
            setBusyTaskId(null);
        }
    };
    return (_jsxs("div", { role: "dialog", "aria-label": `${ring.name}'s issues`, "data-testid": "teammate-issues-popover", style: {
            width: 360,
            maxWidth: "calc(100vw - 24px)",
            maxHeight: 460,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            borderRadius: 16,
            border: `1px solid ${TASKS_TOKENS.borderHeavy}`,
            backgroundColor: TASKS_TOKENS.surfacePopover,
            color: TASKS_TOKENS.text,
            boxShadow: TASKS_TOKENS.shadowLg,
        }, children: [_jsxs("div", { style: { display: "flex", alignItems: "center", gap: 12, padding: "12px 14px" }, children: [_jsx(TeammateFaceRing, { name: ring.name, agentId: ring.agentId, ring: ring, size: "sm" }), _jsxs("div", { style: { minWidth: 0, flex: 1 }, children: [_jsx("div", { style: { fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }, children: ring.name }), _jsx("div", { style: { fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: ring.countsText })] }), onClose ? (_jsx("button", { type: "button", "aria-label": "Close", "data-testid": "teammate-issues-close", onClick: onClose, style: {
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 28,
                            height: 28,
                            borderRadius: RADII.sm,
                            border: "none",
                            background: "transparent",
                            color: TASKS_TOKENS.textFaint,
                            cursor: "pointer",
                        }, children: _jsx(TasksDesktopIcon, { name: "x", size: 15 }) })) : null] }), _jsxs("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", borderTop: `1px solid ${TASKS_TOKENS.borderLight}` }, children: [confirmation ? (_jsxs("div", { "data-testid": "teammate-issues-confirmation", style: {
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "14px 16px",
                            fontSize: TYPOGRAPHY.body.fontSize,
                            color: TASKS_TOKENS.successText,
                            backgroundColor: TASKS_TOKENS.successSoft,
                        }, children: [_jsx(TasksDesktopIcon, { name: "check-circle", size: 16, color: TASKS_TOKENS.success }), _jsx("span", { children: confirmation.text })] })) : null, remainingIssues.length === 0 && !confirmation ? (_jsx("p", { style: { margin: 0, padding: "16px", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: "Nothing open right now." })) : (remainingIssues.map((issue, idx) => {
                        const open = !confirmation && effectiveExpandedId === issue.taskId;
                        return (_jsxs("div", { style: { borderTop: idx > 0 || confirmation ? `1px solid ${TASKS_TOKENS.borderLight}` : undefined }, children: [_jsxs("button", { type: "button", "data-testid": `ring-issue-toggle-${issue.taskId}`, "aria-expanded": open, onClick: () => {
                                        if (confirmation) {
                                            setConfirmation(null);
                                            setExpandedTaskId(issue.taskId);
                                            return;
                                        }
                                        setExpandedTaskId(open ? 0 : issue.taskId);
                                    }, style: {
                                        display: "flex",
                                        minHeight: 42,
                                        width: "100%",
                                        alignItems: "center",
                                        gap: 10,
                                        padding: "10px 14px",
                                        border: "none",
                                        background: "transparent",
                                        textAlign: "left",
                                        cursor: "pointer",
                                        color: TASKS_TOKENS.text,
                                        fontSize: TYPOGRAPHY.body.fontSize,
                                    }, children: [_jsx(IssueStatusGlyph, { state: issue.state }), _jsx("span", { style: { minWidth: 0, flex: 1, fontWeight: open ? 600 : 500 }, children: issue.title }), _jsx("span", { style: { flexShrink: 0, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }, children: RING_STATE_WORDS[issue.state] })] }), open ? (_jsxs("div", { style: { padding: "0 14px 12px 40px", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }, children: [issue.body ? _jsx("p", { style: { margin: 0 }, children: issue.body }) : null, issue.state === "needs" && issue.options.length > 0 ? (_jsx("div", { role: "group", "aria-label": "Answer", style: { marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }, children: issue.options.map((opt, optIdx) => {
                                                const primary = opt.recommended || (optIdx === 0 && !issue.options.some((o) => o.recommended));
                                                return (_jsx("button", { type: "button", "data-testid": `ring-issue-opt-${issue.taskId}-${optIdx}`, disabled: busyTaskId !== null, onClick: () => {
                                                        handleAnswer(issue, opt.choiceValue).catch(() => undefined);
                                                    }, style: {
                                                        display: "inline-flex",
                                                        height: 32,
                                                        alignItems: "center",
                                                        borderRadius: RADII.full,
                                                        padding: "0 14px",
                                                        fontSize: TYPOGRAPHY.caption.fontSize,
                                                        fontWeight: 600,
                                                        cursor: busyTaskId !== null ? "not-allowed" : "pointer",
                                                        border: primary ? "1px solid transparent" : `1px solid ${TASKS_TOKENS.border}`,
                                                        backgroundColor: primary ? TASKS_TOKENS.sun : TASKS_TOKENS.cardBg,
                                                        color: primary ? TASKS_TOKENS.sunInk : TASKS_TOKENS.text,
                                                    }, children: opt.label }, opt.choiceValue));
                                            }) })) : null, _jsxs("div", { style: {
                                                marginTop: 8,
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                fontSize: TYPOGRAPHY.micro.fontSize,
                                                color: TASKS_TOKENS.textFaint,
                                            }, children: [_jsx("span", { children: issue.channelName ? `${issue.key} · ${issue.channelName}` : issue.key }), _jsx("button", { type: "button", onClick: () => {
                                                        onClose?.();
                                                        if (onOpenThread) {
                                                            onOpenThread(issue);
                                                        }
                                                        else if (actions.openThread) {
                                                            actions.openThread({ kind: "task", taskId: issue.taskId, roomId: issue.chatRoom });
                                                        }
                                                        else {
                                                            actions.navigate("tasks.detail", { taskId: issue.taskId });
                                                        }
                                                    }, style: {
                                                        border: "none",
                                                        background: "transparent",
                                                        padding: 0,
                                                        fontSize: TYPOGRAPHY.micro.fontSize,
                                                        fontWeight: 600,
                                                        color: TASKS_TOKENS.textMuted,
                                                        cursor: "pointer",
                                                    }, children: "Open issue" })] })] })) : null] }, issue.taskId));
                    }))] }), _jsxs("div", { style: {
                    display: "flex",
                    minHeight: 42,
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
                    padding: "6px 12px",
                }, children: [_jsx("button", { type: "button", "data-testid": "teammate-issues-open-chat", onClick: () => {
                            onClose?.();
                            if (onOpenChat)
                                onOpenChat(ring.room);
                            else
                                actions.openRoom(ring.room);
                        }, style: {
                            border: "none",
                            background: "transparent",
                            fontSize: TYPOGRAPHY.caption.fontSize,
                            fontWeight: 600,
                            color: TASKS_TOKENS.textMuted,
                            cursor: "pointer",
                        }, children: "Open chat" }), nextAgentId && nextName && onSelectAgent ? (_jsxs("button", { type: "button", "data-testid": "teammate-issues-next", onClick: () => onSelectAgent(nextAgentId), style: {
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            border: "none",
                            background: "transparent",
                            fontSize: TYPOGRAPHY.caption.fontSize,
                            fontWeight: 600,
                            color: TASKS_TOKENS.text,
                            cursor: "pointer",
                        }, children: [_jsx("span", { children: `Next: ${nextName}` }), _jsx(TasksDesktopIcon, { name: "arrow-right", size: 13 })] })) : null] })] }));
}
