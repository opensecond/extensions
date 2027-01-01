import { useMemo, useState, type ReactNode } from "react";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopButton } from "../primitives.js";
import { TASKS_TOKENS } from "../theme.js";
import { TaskDetailPage } from "./TaskDetailPage.js";

/** A pinned or active work tab shown in the channel strip above chat. */
export interface WorkStripItem {
  readonly id: string;
  readonly kind: "task" | "session";
  readonly taskId?: number;
  readonly sessionId?: string;
  readonly title: string;
  readonly status?: string;
}

export interface WorkStripProps {
  readonly roomId: number;
  readonly activeTabId?: string;
  readonly pinnedItems?: readonly WorkStripItem[];
  readonly host?: TasksDesktopHostBridge;
  readonly onSelectChat?: () => void;
  readonly onSelectItem?: (item: WorkStripItem) => void;
  readonly onDockSplit?: (taskId: number) => void;
  readonly onCloseItem?: (id: string) => void;
  readonly onOpenNewTab?: () => void;
}

/**
 * Channel working strip above chat: Chat tab, active room task tabs, pinned items,
 * dock-to-split button, and New Tab (+) launcher.
 */
export function WorkStrip({
  roomId,
  activeTabId = "chat",
  pinnedItems = [],
  host: hostProp,
  onSelectChat,
  onSelectItem,
  onDockSplit,
  onCloseItem,
  onOpenNewTab,
}: WorkStripProps) {
  const { state, actions } = useTasksDesktopHost(hostProp);
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(() => new Set());

  const items = useMemo<WorkStripItem[]>(() => {
    const map = new Map<string, WorkStripItem>();
    for (const iss of state.issues ?? []) {
      if (iss.status === "done" || iss.status === "canceled") continue;
      if (iss.channelId !== roomId && iss.threadRoom !== roomId) continue;
      const id = `task-${iss.id}`;
      if (dismissedIds.has(id)) continue;
      map.set(id, { id, kind: "task", taskId: iss.id, title: iss.title, status: iss.status });
    }
    for (const pin of pinnedItems) {
      if (dismissedIds.has(pin.id)) continue;
      map.set(pin.id, pin);
    }
    return [...map.values()];
  }, [dismissedIds, pinnedItems, roomId, state.issues]);

  const handleClose = (id: string) => {
    setDismissedIds((prev) => new Set([...prev, id]));
    onCloseItem?.(id);
  };

  return (
    <div
      data-testid="work-strip"
      role="tablist"
      aria-label="Room work tabs"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        height: 36,
        padding: "0 12px",
        borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
        backgroundColor: TASKS_TOKENS.bgSecondary,
        overflowX: "auto",
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTabId === "chat"}
        data-testid="work-strip-tab-chat"
        onClick={() => (onSelectChat ? onSelectChat() : actions.openRoom(roomId))}
        style={{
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
        }}
      >
        <TasksDesktopIcon name="message" size={13} />
        Chat
      </button>

      {items.map((item) => {
        const active = activeTabId === item.id;
        return (
          <div
            key={item.id}
            data-testid={`work-strip-tab-${item.id}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              height: 26,
              padding: "0 6px 0 10px",
              borderRadius: RADII.sm,
              border: `1px solid ${active ? TASKS_TOKENS.border : "transparent"}`,
              backgroundColor: active ? TASKS_TOKENS.bg : "transparent",
              maxWidth: 200,
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (onSelectItem) onSelectItem(item);
                else if (item.taskId != null) actions.navigate("tasks.detail", { taskId: item.taskId });
                else if (item.sessionId) actions.navigate("tasks.session", { sessionId: item.sessionId });
              }}
              style={{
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
              }}
            >
              {item.title}
            </button>
            {item.taskId != null && onDockSplit ? (
              <button
                type="button"
                aria-label={`Dock ${item.title} beside chat`}
                onClick={() => onDockSplit(item.taskId!)}
                style={{ border: "none", background: "transparent", color: TASKS_TOKENS.textFaint, cursor: "pointer", padding: 0 }}
              >
                <TasksDesktopIcon name="columns" size={12} />
              </button>
            ) : null}
            <button
              type="button"
              aria-label={`Close ${item.title}`}
              onClick={() => handleClose(item.id)}
              style={{ border: "none", background: "transparent", color: TASKS_TOKENS.textFaint, cursor: "pointer", padding: 0 }}
            >
              <TasksDesktopIcon name="x" size={12} />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        aria-label="New work tab"
        data-testid="work-strip-new-tab"
        onClick={() => (onOpenNewTab ? onOpenNewTab() : actions.navigate("tasks.new-tab", { roomId }))}
        style={{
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
        }}
      >
        <TasksDesktopIcon name="plus" size={14} />
      </button>
    </div>
  );
}

export interface TaskSplitPaneProps {
  readonly roomId: number;
  readonly taskId: number;
  readonly initialRatio?: number;
  readonly host?: TasksDesktopHostBridge;
  readonly onClose: () => void;
  readonly onExpand?: () => void;
  readonly children: ReactNode;
}

/** Resizable Chat | Task split pane docking a task thread beside a room's chat column. */
export function TaskSplitPane({ roomId, taskId, initialRatio = 0.52, host: hostProp, onClose, onExpand, children }: TaskSplitPaneProps) {
  const { actions, customRenderers } = useTasksDesktopHost(hostProp);
  const [ratio, setRatio] = useState(initialRatio);

  const handleExpand = () => {
    if (onExpand) {
      onExpand();
    } else if (actions.openThread) {
      onClose();
      actions.openThread({ kind: "task", taskId, roomId, expanded: true });
    } else {
      onClose();
      actions.navigate("tasks.detail", { taskId });
    }
  };

  return (
    <div data-testid="task-split-pane" style={{ display: "flex", flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden" }}>
      <div style={{ flex: `0 0 ${Math.round(ratio * 100)}%`, minWidth: 320, display: "flex", minHeight: 0, overflow: "hidden" }}>
        {children}
      </div>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize split pane"
        onDoubleClick={() => setRatio(0.5)}
        style={{
          width: 4,
          flexShrink: 0,
          backgroundColor: TASKS_TOKENS.borderLight,
          cursor: "col-resize",
        }}
      />

      <div
        style={{
          flex: 1,
          minWidth: 320,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          overflow: "hidden",
          backgroundColor: TASKS_TOKENS.bg,
        }}
      >
        {customRenderers?.renderThreadPane ? (
          customRenderers.renderThreadPane({ roomId, taskId, onClose, onExpand: handleExpand })
        ) : (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 6,
                padding: "6px 12px",
                borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
              }}
            >
              <DesktopButton variant="ghost" icon="external-link" onClick={handleExpand}>
                Expand
              </DesktopButton>
              <DesktopButton variant="ghost" icon="x" onClick={onClose}>
                Close split
              </DesktopButton>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
              <TaskDetailPage taskId={taskId} host={hostProp} onBack={onClose} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
