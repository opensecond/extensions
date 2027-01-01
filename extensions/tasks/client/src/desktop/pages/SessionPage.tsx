import { useMemo, useState } from "react";
import type { Issue } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, formatRelativeTime } from "../theme.js";

export interface SessionPageProps {
  readonly sessionId: string;
  readonly host?: TasksDesktopHostBridge;
  readonly onBack?: () => void;
}

/**
 * SessionPage: opens the tracked task a device run belongs to, or offers to attach an untracked
 * session to an existing task or start a new tracked task for it.
 */
export function SessionPage({ sessionId, host: hostProp, onBack }: SessionPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const session = useMemo(() => (state.sessions ?? []).find((s) => s.id === sessionId) ?? null, [sessionId, state.sessions]);
  const openTasks = useMemo(() => (state.issues ?? []).filter((i) => i.status !== "done" && i.status !== "canceled"), [state.issues]);
  const linkedTask = useMemo(() => {
    if (!session) return null;
    return (state.issues ?? []).find((i) => i.live?.run?.session === session.id) ?? null;
  }, [session, state.issues]);

  const [selectedTaskId, setSelectedTaskId] = useState<string>(() => (openTasks[0] ? String(openTasks[0].id) : ""));
  const [newTaskTitle, setNewTaskTitle] = useState<string>(() => session?.title || `Track session ${sessionId}`);
  const [attachedTaskId, setAttachedTaskId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const effectiveTask = linkedTask ?? (attachedTaskId != null ? ((state.issues ?? []).find((i) => i.id === attachedTaskId) ?? null) : null);

  const handleAttachExisting = async () => {
    const idNum = Number.parseInt(selectedTaskId, 10);
    if (!Number.isFinite(idNum) || busy) return;
    setBusy(true);
    try {
      if (!isPreview && api) {
        await api.tasks.message(idNum, { text: `Attached device session ${sessionId}`, files: [] });
        await actions.refreshState?.();
      }
      setAttachedTaskId(idNum);
      ui.notify({ title: `Attached session to task #${idNum}`, tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not attach session", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTrackedTask = async () => {
    const clean = newTaskTitle.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      if (isPreview || !api) {
        const nextId = Math.max(900, ...(state.issues ?? []).map((i) => i.id)) + 1;
        const created: Issue = {
          id: nextId,
          key: `T-${nextId}`,
          title: clean,
          owner: "assistant",
          status: "working",
          section: "running",
          priority: 2,
          today: false,
          updated: new Date().toISOString(),
        };
        actions.patchLocalState?.((prev) => ({ issues: [created, ...(prev.issues ?? [])] }));
        setAttachedTaskId(nextId);
        ui.notify({ title: `Tracking session as ${created.key}`, tone: "success" });
      } else {
        const res = await api.tasks.create({ title: clean, body: `Device session: ${sessionId}` });
        await actions.refreshState?.();
        if (res.id != null) setAttachedTaskId(res.id);
        ui.notify({ title: `Created tracked task "${clean}"`, tone: "success" });
      }
    } catch (err) {
      ui.notify({ title: "Could not create task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="session-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title={session?.title || `Session ${sessionId}`}
        subtitle={session ? `${session.machine} · ${session.place}` : "Device run session"}
        icon="terminal"
        left={
          <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.working"))}>
            Working
          </DesktopButton>
        }
        right={
          effectiveTask ? (
            <DesktopButton
              variant="primary"
              icon="arrow-right"
              testId="session-open-task-btn"
              onClick={() => {
                if (actions.openThread) {
                  actions.openThread({ kind: "task", taskId: effectiveTask.id });
                } else {
                  actions.navigate("tasks.detail", { taskId: effectiveTask.id });
                }
              }}
            >
              Open {effectiveTask.key}
            </DesktopButton>
          ) : null
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 820, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          {session ? (
            <DesktopCard testId="session-summary-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <TasksDesktopIcon name="terminal" size={16} color={TASKS_TOKENS.textMuted} />
                  <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>{session.title || session.id}</b>
                  <DesktopBadge tone={session.status === "running" ? "info" : session.status === "failed" ? "danger" : "neutral"}>
                    {session.status}
                  </DesktopBadge>
                </div>
                <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                  Updated {formatRelativeTime(session.updatedAt)}
                </span>
              </div>
              <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                {[session.machine, session.place, session.project].filter(Boolean).join(" · ")}
              </div>
              {session.doing || session.statusLine ? (
                <div
                  style={{
                    padding: "8px 10px",
                    borderRadius: RADII.sm,
                    backgroundColor: TASKS_TOKENS.bgSecondary,
                    fontFamily: "monospace",
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    color: TASKS_TOKENS.text,
                  }}
                >
                  {session.doing ?? session.statusLine}
                </div>
              ) : null}
            </DesktopCard>
          ) : (
            <DesktopEmptyState
              icon="terminal"
              title={`Session ${sessionId}`}
              description="Live metadata for this session is not in the current snapshot, or it has finished."
            />
          )}

          {effectiveTask ? (
            <DesktopCard
              testId="session-linked-task"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
            >
              <div>
                <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 700, color: TASKS_TOKENS.textFaint }}>LINKED TASK</div>
                <div style={{ fontWeight: 700, marginTop: 2 }}>
                  {effectiveTask.key} · {effectiveTask.title}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <DesktopButton variant="primary" onClick={() => actions.navigate("tasks.detail", { taskId: effectiveTask.id })}>
                  Open task detail
                </DesktopButton>
                {actions.openThread ? (
                  <DesktopButton variant="secondary" onClick={() => actions.openThread?.({ kind: "session", sessionId })}>
                    Open live pane
                  </DesktopButton>
                ) : null}
              </div>
            </DesktopCard>
          ) : (
            <DesktopCard testId="session-track-card" style={{ display: "flex", flexDirection: "column", gap: SPACING.md }}>
              <div>
                <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Attach this session to a task</b>
                <p style={{ margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                  Device runs work best when linked to a tracked task so progress, artifacts, and reviews stay in one place.
                </p>
              </div>

              {openTasks.length > 0 ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select
                    aria-label="Choose existing task"
                    value={selectedTaskId}
                    onChange={(e) => setSelectedTaskId(e.target.value)}
                    style={{ ...DESKTOP_SELECT_STYLE, flex: "1 1 240px" }}
                  >
                    {openTasks.map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        {t.key} · {t.title}
                      </option>
                    ))}
                  </select>
                  <DesktopButton
                    variant="secondary"
                    disabled={busy || !selectedTaskId}
                    testId="session-attach-existing-btn"
                    onClick={() => {
                      handleAttachExisting().catch(() => undefined);
                    }}
                  >
                    Attach to task
                  </DesktopButton>
                </div>
              ) : null}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="New task title…"
                  aria-label="New task title for session"
                  style={{ ...DESKTOP_INPUT_STYLE, flex: "1 1 240px" }}
                />
                <DesktopButton
                  variant="primary"
                  disabled={busy || !newTaskTitle.trim()}
                  testId="session-create-task-btn"
                  onClick={() => {
                    handleCreateTrackedTask().catch(() => undefined);
                  }}
                >
                  Track as new task
                </DesktopButton>
              </div>
            </DesktopCard>
          )}
        </div>
      </div>
    </div>
  );
}
