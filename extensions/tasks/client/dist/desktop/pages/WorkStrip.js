import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from "react";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopButton } from "../primitives.js";
import { TASKS_TOKENS } from "../theme.js";
import { TaskDetailPage } from "./TaskDetailPage.js";
/**
 * Channel working strip above chat: Chat tab, active room task tabs, pinned items,
 * dock-to-split button, and New Tab (+) launcher.
 */
export function WorkStrip({ roomId, activeTabId = "chat", pinnedItems = [], host: hostProp, onSelectChat, onSelectItem, onDockSplit, onCloseItem, onOpenNewTab, }) {
    const { state, actions } = useTasksDesktopHost(hostProp);
    const [dismissedIds, setDismissedIds] = useState(() => new Set());
    const items = useMemo(() => {
        const map = new Map();
        for (const iss of state.issues ?? []) {
            if (iss.status === "done" || iss.status === "canceled")
                continue;
            if (iss.channelId !== roomId && iss.threadRoom !== roomId)
                continue;
            const id = `task-${iss.id}`;
            if (dismissedIds.has(id))
                continue;
            map.set(id, { id, kind: "task", taskId: iss.id, title: iss.title, status: iss.status });
        }
        for (const pin of pinnedItems) {
            if (dismissedIds.has(pin.id))
                continue;
            map.set(pin.id, pin);
        }
        return [...map.values()];
    }, [dismissedIds, pinnedItems, roomId, state.issues]);
    const handleClose = (id) => {
        setDismissedIds((prev) => new Set([...prev, id]));
        onCloseItem?.(id);
    };
    return (_jsxs("div", { "data-testid": "work-strip", role: "tablist", "aria-label": "Room work tabs", style: {
            display: "flex",
            alignItems: "center",
            gap: 4,
            height: 36,
            padding: "0 12px",
            borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
            backgroundColor: TASKS_TOKENS.bgSecondary,
            overflowX: "auto",
            flexShrink: 0,
        }, children: [_jsxs("button", { type: "button", role: "tab", "aria-selected": activeTabId === "chat", "data-testid": "work-strip-tab-chat", onClick: () => (onSelectChat ? onSelectChat() : actions.openRoom(roomId)), style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    height: 26,
                    padding: "0 10px",
                    borderRadius: RADII.sm,
                    border: `1px solid ${activeTabId === "chat" ? TASKS_TOKENS.border : "transparent"}`,
                    backgroundColor: activeTabId === "chat" ? TASKS_TOKENS.bg : "transparent",
                    color: activeTabId === "chat" ? TASKS_TOKENS.text : TASKS_TOKENS.textMuted,
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    fontWeight: activeTabId === "chat" ? 600 : 500,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                }, children: [_jsx(TasksDesktopIcon, { name: "message", size: 13 }), "Chat"] }), items.map((item) => {
                const active = activeTabId === item.id;
                return (_jsxs("div", { "data-testid": `work-strip-tab-${item.id}`, style: {
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        height: 26,
                        padding: "0 6px 0 10px",
                        borderRadius: RADII.sm,
                        border: `1px solid ${active ? TASKS_TOKENS.border : "transparent"}`,
                        backgroundColor: active ? TASKS_TOKENS.bg : "transparent",
                        maxWidth: 200,
                    }, children: [_jsx("button", { type: "button", role: "tab", "aria-selected": active, onClick: () => {
                                if (onSelectItem)
                                    onSelectItem(item);
                                else if (item.taskId != null)
                                    actions.navigate("tasks.detail", { taskId: item.taskId });
                                else if (item.sessionId)
                                    actions.navigate("tasks.session", { sessionId: item.sessionId });
                            }, style: {
                                border: "none",
                                background: "transparent",
                                padding: 0,
                                color: active ? TASKS_TOKENS.text : TASKS_TOKENS.textMuted,
                                fontSize: TYPOGRAPHY.caption.fontSize,
                                fontWeight: active ? 600 : 500,
                                cursor: "pointer",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                            }, children: item.title }), item.taskId != null && onDockSplit ? (_jsx("button", { type: "button", "aria-label": `Dock ${item.title} beside chat`, onClick: () => onDockSplit(item.taskId), style: { border: "none", background: "transparent", color: TASKS_TOKENS.textFaint, cursor: "pointer", padding: 0 }, children: _jsx(TasksDesktopIcon, { name: "columns", size: 12 }) })) : null, _jsx("button", { type: "button", "aria-label": `Close ${item.title}`, onClick: () => handleClose(item.id), style: { border: "none", background: "transparent", color: TASKS_TOKENS.textFaint, cursor: "pointer", padding: 0 }, children: _jsx(TasksDesktopIcon, { name: "x", size: 12 }) })] }, item.id));
            }), _jsx("button", { type: "button", "aria-label": "New work tab", "data-testid": "work-strip-new-tab", onClick: () => (onOpenNewTab ? onOpenNewTab() : actions.navigate("tasks.new-tab", { roomId })), style: {
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 26,
                    height: 26,
                    borderRadius: RADII.sm,
                    border: "none",
                    background: "transparent",
                    color: TASKS_TOKENS.textMuted,
                    cursor: "pointer",
                    flexShrink: 0,
                }, children: _jsx(TasksDesktopIcon, { name: "plus", size: 14 }) })] }));
}
/** Resizable Chat | Task split pane docking a task thread beside a room's chat column. */
export function TaskSplitPane({ roomId, taskId, initialRatio = 0.52, host: hostProp, onClose, onExpand, children }) {
    const { actions, customRenderers } = useTasksDesktopHost(hostProp);
    const [ratio, setRatio] = useState(initialRatio);
    const handleExpand = () => {
        if (onExpand) {
            onExpand();
        }
        else if (actions.openThread) {
            onClose();
            actions.openThread({ kind: "task", taskId, roomId, expanded: true });
        }
        else {
            onClose();
            actions.navigate("tasks.detail", { taskId });
        }
    };
    return (_jsxs("div", { "data-testid": "task-split-pane", style: { display: "flex", flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden" }, children: [_jsx("div", { style: { flex: `0 0 ${Math.round(ratio * 100)}%`, minWidth: 320, display: "flex", minHeight: 0, overflow: "hidden" }, children: children }), _jsx("div", { role: "separator", "aria-orientation": "vertical", "aria-label": "Resize split pane", onDoubleClick: () => setRatio(0.5), style: {
                    width: 4,
                    flexShrink: 0,
                    backgroundColor: TASKS_TOKENS.borderLight,
                    cursor: "col-resize",
                } }), _jsx("div", { style: {
                    flex: 1,
                    minWidth: 320,
                    display: "flex",
                    flexDirection: "column",
                    minHeight: 0,
                    overflow: "hidden",
                    backgroundColor: TASKS_TOKENS.bg,
                }, children: customRenderers?.renderThreadPane ? (customRenderers.renderThreadPane({ roomId, taskId, onClose, onExpand: handleExpand })) : (_jsxs(_Fragment, { children: [_jsxs("div", { style: {
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "flex-end",
                                gap: 6,
                                padding: "6px 12px",
                                borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
                            }, children: [_jsx(DesktopButton, { variant: "ghost", icon: "external-link", onClick: handleExpand, children: "Expand" }), _jsx(DesktopButton, { variant: "ghost", icon: "x", onClick: onClose, children: "Close split" })] }), _jsx("div", { style: { flex: 1, minHeight: 0, overflow: "hidden" }, children: _jsx(TaskDetailPage, { taskId: taskId, host: hostProp, onBack: onClose }) })] })) })] }));
}
