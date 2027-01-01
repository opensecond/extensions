import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { TaskPage, TaskStatus, ThreadDetail, WorkItemDetail } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { PR5_BOARD_STAGES, PR5_STAGE_LABELS, buildWorkItemMetaIndex, projectPr5IssueDetail } from "../../work-items.js";
import { formatTaskStatusLabel, getTaskStatusTone } from "../../model.js";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, WorkItemGlyph } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopCard, DesktopEmptyState, DesktopPageHeader, DesktopProgressBar } from "../primitives.js";
import {
  DESKTOP_INPUT_STYLE,
  DESKTOP_PAGE_STYLE,
  DESKTOP_SELECT_STYLE,
  DESKTOP_TEXTAREA_STYLE,
  TASKS_TOKENS,
  formatRelativeTime,
} from "../theme.js";

export interface TaskDetailPageProps {
  readonly taskId: number;
  readonly host?: TasksDesktopHostBridge;
  readonly onBack?: () => void;
}

/**
 * Full Task Detail page: title/brief editor, status/priority/due/assignee controls, interactive plan steps
 * checklist, runs & artifacts viewer, linked thread chat launcher, and work-item stage/checks/PR/proof panel.
 */
export function TaskDetailPage({ taskId, host: hostProp, onBack }: TaskDetailPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const [taskPage, setTaskPage] = useState<TaskPage | null>(null);
  const [threadDetail, setThreadDetail] = useState<ThreadDetail | null>(null);
  const [workDetail, setWorkDetail] = useState<WorkItemDetail | null>(null);
  const [loading, setLoading] = useState(false);

  const storeIssue = useMemo(() => (state.issues ?? []).find((i) => i.id === taskId) ?? null, [state.issues, taskId]);
  const issue = taskPage ?? storeIssue;

  const [titleDraft, setTitleDraft] = useState(issue?.title ?? "");
  const [briefDraft, setBriefDraft] = useState(issue?.body ?? "");
  const [statusDraft, setStatusDraft] = useState<TaskStatus>(issue?.status ?? "todo");
  const [priorityDraft, setPriorityDraft] = useState<string>(String(issue?.priority ?? 2));
  const [dueDraft, setDueDraft] = useState<string>(issue?.due ?? issue?.deadline ?? "");
  const [assigneeDraft, setAssigneeDraft] = useState<string>(issue?.assigneeAgentId ?? "");
  const [saving, setSaving] = useState(false);
  const [localDoneSteps, setLocalDoneSteps] = useState<Record<string, boolean>>({});
  const [prUrlDraft, setPrUrlDraft] = useState("");
  const [replyText, setReplyText] = useState("");

  useEffect(() => {
    if (!issue) return;
    setTitleDraft(issue.title);
    setBriefDraft(issue.body ?? "");
    setStatusDraft(issue.status);
    setPriorityDraft(String(issue.priority ?? 2));
    setDueDraft(issue.due ?? issue.deadline ?? "");
    setAssigneeDraft(issue.assigneeAgentId ?? "");
  }, [issue]);

  const loadDetail = useCallback(async () => {
    if (isPreview || !api) return;
    setLoading(true);
    try {
      const ref = storeIssue?.threadRoom != null ? storeIssue.threadRoom : `task:${taskId}`;
      const [pageRes, threadRes] = await Promise.allSettled([api.tasks.get(taskId), api.workItems.getThread(ref)]);
      if (pageRes.status === "fulfilled") setTaskPage(pageRes.value);
      if (threadRes.status === "fulfilled") {
        setThreadDetail(threadRes.value);
        setWorkDetail(threadRes.value.workItemDetail ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, [api, isPreview, storeIssue?.threadRoom, taskId]);

  useEffect(() => {
    loadDetail().catch(() => undefined);
  }, [loadDetail]);

  const metaIndex = useMemo(
    () =>
      buildWorkItemMetaIndex({
        threads: threadDetail ? [threadDetail] : [],
        issues: state.issues,
        rooms: state.rooms,
      }),
    [state.issues, state.rooms, threadDetail],
  );

  const threadRoomId = issue?.threadRoom ?? threadDetail?.id ?? null;
  const meta =
    (threadRoomId != null ? metaIndex.byThreadId.get(threadRoomId) : undefined) ??
    (workDetail?.key ? metaIndex.byKey.get(workDetail.key.toLowerCase()) : undefined);
  const pr5View = useMemo(
    () => (workDetail ? projectPr5IssueDetail(workDetail, meta, { chiefName: state.emberName ?? undefined }) : null),
    [meta, state.emberName, workDetail],
  );

  if (!issue && !loading) {
    return (
      <div data-testid="task-detail-page" style={DESKTOP_PAGE_STYLE}>
        <DesktopPageHeader
          title={`Task #${taskId}`}
          left={
            <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.list"))}>
              Back
            </DesktopButton>
          }
        />
        <div style={{ padding: SPACING.xl }}>
          <DesktopEmptyState
            icon="list-checks"
            title="Task not found"
            description="This task may have been archived or removed from the workspace."
            action={
              <DesktopButton variant="secondary" onClick={() => (onBack ? onBack() : actions.navigate("tasks.list"))}>
                Back to Tasks
              </DesktopButton>
            }
          />
        </div>
      </div>
    );
  }

  const planSteps = taskPage?.fullPlan?.steps ?? threadDetail?.plan?.steps ?? [];
  const artifacts = issue?.artifacts ?? [];
  const runs = taskPage?.runs ?? [];

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!issue || saving) return;
    const cleanTitle = titleDraft.trim();
    if (!cleanTitle) return;
    setSaving(true);
    try {
      if (!isPreview && api) {
        const ref = threadRoomId != null ? String(threadRoomId) : `task:${issue.id}`;
        await api.tasks.rename(issue.id, cleanTitle, threadRoomId);
        await api.tasks.updateThreadWork(ref, {
          brief: briefDraft.trim() || null,
          status: statusDraft,
          priority: Number.parseInt(priorityDraft, 10) || 2,
          deadline: dueDraft.trim() || null,
        });
        await loadDetail();
        await actions.refreshState?.();
      } else {
        actions.patchLocalState?.((prev) => ({
          issues: (prev.issues ?? []).map((it) =>
            it.id === issue.id
              ? {
                  ...it,
                  title: cleanTitle,
                  body: briefDraft.trim() || null,
                  status: statusDraft,
                  priority: Number.parseInt(priorityDraft, 10) || 2,
                  due: dueDraft.trim() || null,
                  assigneeAgentId: assigneeDraft || null,
                }
              : it,
          ),
        }));
      }
      ui.notify({ title: "Saved task changes", tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not save task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setSaving(false);
    }
  };

  const handleLinkPr = async (e: FormEvent) => {
    e.preventDefault();
    const url = prUrlDraft.trim();
    if (!url || !api || isPreview) return;
    const prMatch = /\/pull\/(\d+)/.exec(url);
    const repoMatch = /github\.com\/([^/]+\/[^/]+)/.exec(url);
    const ref = threadRoomId != null ? threadRoomId : `task:${taskId}`;
    try {
      const res = await api.workItems.linkPr(ref, {
        repo: repoMatch?.[1] ?? "repo",
        number: prMatch?.[1] ? Number.parseInt(prMatch[1], 10) : 1,
        externalUri: url,
      });
      setWorkDetail(res.workItem);
      setPrUrlDraft("");
      ui.notify({ title: "Linked pull request", tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not link PR", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text) return;
    try {
      if (!isPreview && api) {
        await api.tasks.message(taskId, { text, files: [] }, threadRoomId);
        await actions.refreshState?.();
      }
      setReplyText("");
      ui.notify({ title: "Sent message to task thread", tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not send reply", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    }
  };

  return (
    <div data-testid="task-detail-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title={issue ? `${issue.key} · ${issue.title}` : `Task #${taskId}`}
        subtitle={issue ? `${formatTaskStatusLabel(issue.status)}${issue.project ? ` · ${issue.project}` : ""}` : undefined}
        left={
          <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.list"))}>
            Tasks
          </DesktopButton>
        }
        right={
          <>
            {threadRoomId != null ? (
              <DesktopButton
                variant="secondary"
                icon="message"
                testId="task-detail-open-thread"
                onClick={() => {
                  if (actions.openThread) {
                    actions.openThread({ kind: "task", taskId, roomId: threadRoomId });
                  } else {
                    actions.openRoom(threadRoomId);
                  }
                }}
              >
                Open thread chat
              </DesktopButton>
            ) : null}
            <DesktopButton
              variant="secondary"
              icon="terminal"
              onClick={() => actions.openTaskLauncher?.({ mode: "run", taskId, title: issue?.title })}
            >
              Run on device
            </DesktopButton>
          </>
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div
          style={{
            margin: "0 auto",
            maxWidth: 1080,
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.5fr) minmax(300px, 1fr)",
            gap: SPACING.lg,
            alignItems: "start",
          }}
        >
          {/* Left column: Editor, Plan steps, Runs & Artifacts, Quick Reply */}
          <div style={{ display: "flex", flexDirection: "column", gap: SPACING.md }}>
            <DesktopCard testId="task-detail-editor-card">
              <form
                onSubmit={(e) => {
                  handleSave(e).catch(() => undefined);
                }}
                style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 700, color: TASKS_TOKENS.textFaint }}>DETAILS</span>
                  {issue ? <DesktopBadge tone={getTaskStatusTone(issue.status)}>{formatTaskStatusLabel(issue.status)}</DesktopBadge> : null}
                </div>

                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  aria-label="Task title"
                  data-testid="task-detail-title-input"
                  style={{ ...DESKTOP_INPUT_STYLE, fontWeight: 700, fontSize: TYPOGRAPHY.title.fontSize, height: 38 }}
                />

                <textarea
                  value={briefDraft}
                  onChange={(e) => setBriefDraft(e.target.value)}
                  rows={4}
                  placeholder="Add task brief, goals, or acceptance criteria…"
                  aria-label="Task brief"
                  data-testid="task-detail-brief-input"
                  style={DESKTOP_TEXTAREA_STYLE}
                />

                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Status</span>
                    <select value={statusDraft} onChange={(e) => setStatusDraft(e.target.value)} style={DESKTOP_SELECT_STYLE}>
                      <option value="todo">To do</option>
                      <option value="working">Working</option>
                      <option value="waiting">Needs you</option>
                      <option value="done">Done</option>
                      <option value="canceled">Canceled</option>
                    </select>
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Priority</span>
                    <select value={priorityDraft} onChange={(e) => setPriorityDraft(e.target.value)} style={DESKTOP_SELECT_STYLE}>
                      <option value="1">Urgent</option>
                      <option value="2">High</option>
                      <option value="3">Medium</option>
                      <option value="4">Low</option>
                      <option value="0">None</option>
                    </select>
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Due</span>
                    <input type="date" value={dueDraft} onChange={(e) => setDueDraft(e.target.value)} style={DESKTOP_SELECT_STYLE} />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Assignee</span>
                    <select value={assigneeDraft} onChange={(e) => setAssigneeDraft(e.target.value)} style={DESKTOP_SELECT_STYLE}>
                      <option value="">Unassigned</option>
                      {(state.agents ?? []).map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 4 }}>
                  <DesktopButton type="submit" variant="primary" disabled={saving} testId="task-detail-save">
                    {saving ? "Saving…" : "Save changes"}
                  </DesktopButton>
                </div>
              </form>
            </DesktopCard>

            {/* Interactive Plan Steps Checklist */}
            <DesktopCard testId="task-detail-plan-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Plan steps</b>
                <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                  {planSteps.filter((s, idx) => localDoneSteps[`${idx}`] ?? s.state === "done").length}/{planSteps.length} done
                </span>
              </div>
              {planSteps.length === 0 ? (
                <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                  No plan steps recorded yet.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <DesktopProgressBar
                    value={
                      planSteps.length > 0
                        ? (planSteps.filter((s, idx) => localDoneSteps[`${idx}`] ?? s.state === "done").length / planSteps.length) * 100
                        : 0
                    }
                    tone="success"
                  />
                  {planSteps.map((step, idx) => {
                    const key = `${idx}`;
                    const checked = localDoneSteps[key] ?? step.state === "done";
                    return (
                      <label
                        key={key}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "6px 8px",
                          borderRadius: RADII.sm,
                          backgroundColor: TASKS_TOKENS.bgSecondary,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setLocalDoneSteps((prev) => ({ ...prev, [key]: e.target.checked }))}
                        />
                        <span
                          style={{
                            flex: 1,
                            fontSize: TYPOGRAPHY.caption.fontSize,
                            textDecoration: checked ? "line-through" : "none",
                            color: checked ? TASKS_TOKENS.textFaint : TASKS_TOKENS.text,
                          }}
                        >
                          {step.title}
                        </span>
                        <DesktopBadge tone={checked ? "success" : step.state === "doing" ? "info" : "neutral"}>
                          {checked ? "done" : step.state}
                        </DesktopBadge>
                      </label>
                    );
                  })}
                </div>
              )}
            </DesktopCard>

            {/* Runs & Artifacts Viewer */}
            <DesktopCard testId="task-detail-runs-artifacts">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Runs &amp; Artifacts</b>
                <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                  {runs.length} runs · {artifacts.length} artifacts
                </span>
              </div>

              {artifacts.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: runs.length > 0 ? 12 : 0 }}>
                  {artifacts.map((art, idx) => (
                    <DesktopButton
                      key={`${art.url}-${idx}`}
                      variant="secondary"
                      icon={art.kind === "link" ? "external-link" : "file-text"}
                      onClick={() => {
                        if (art.kind === "link") actions.openExternal?.(art.url);
                        else actions.openFileViewer?.({ name: art.name, url: art.url, kind: art.kind });
                      }}
                    >
                      {art.name}
                    </DesktopButton>
                  ))}
                </div>
              ) : null}

              {runs.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {runs.map((run) => (
                    <div
                      key={run.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "8px 10px",
                        borderRadius: RADII.sm,
                        border: `1px solid ${TASKS_TOKENS.borderLight}`,
                        fontSize: TYPOGRAPHY.caption.fontSize,
                      }}
                    >
                      <div>
                        <b style={{ color: TASKS_TOKENS.text }}>{run.title || run.machine || run.kind || "Run"}</b>
                        {run.answer || run.asked ? <div style={{ color: TASKS_TOKENS.textMuted }}>{run.answer ?? run.asked}</div> : null}
                      </div>
                      <span style={{ color: TASKS_TOKENS.textFaint }}>{formatRelativeTime(run.started ?? run.ended)}</span>
                    </div>
                  ))}
                </div>
              ) : artifacts.length === 0 ? (
                <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                  No runs or artifacts attached yet.
                </p>
              ) : null}
            </DesktopCard>

            {/* Quick reply to task thread */}
            <DesktopCard>
              <form
                onSubmit={(e) => {
                  handleSendReply(e).catch(() => undefined);
                }}
                style={{ display: "flex", gap: 8 }}
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Steer or message this task thread…"
                  aria-label="Message task thread"
                  style={{ ...DESKTOP_INPUT_STYLE, flex: 1 }}
                />
                <DesktopButton type="submit" variant="primary" disabled={!replyText.trim()}>
                  Send
                </DesktopButton>
              </form>
            </DesktopCard>
          </div>

          {/* Right column: Work-item finish-line / checks / PR / proof panel */}
          <div style={{ display: "flex", flexDirection: "column", gap: SPACING.md }}>
            <DesktopCard testId="task-detail-work-item-panel">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Finish line &amp; proof</b>
                {pr5View ? (
                  <DesktopBadge tone={pr5View.stageBarTone === "verified_done" ? "success" : "neutral"}>{pr5View.key}</DesktopBadge>
                ) : null}
              </div>

              {pr5View ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", gap: 4 }}>
                    {PR5_BOARD_STAGES.map((st, idx) => {
                      const filled = pr5View.stageIndex >= 0 && idx <= pr5View.stageIndex;
                      const barColor =
                        pr5View.stageBarTone === "verified_done" ? TASKS_TOKENS.success : filled ? TASKS_TOKENS.text : TASKS_TOKENS.border;
                      return (
                        <div key={st} style={{ flex: 1, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                          <span
                            style={{ display: "block", height: 4, borderRadius: RADII.full, backgroundColor: barColor, marginBottom: 4 }}
                          />
                          {PR5_STAGE_LABELS[st]}
                        </div>
                      );
                    })}
                  </div>

                  {pr5View.lead ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: TYPOGRAPHY.caption.fontSize }}>
                      <AvatarBadge name={pr5View.lead.displayName} seed={pr5View.lead.agentId ?? pr5View.lead.displayName} size={24} />
                      <span>
                        Lead: <b>{pr5View.lead.displayName}</b>
                      </span>
                    </div>
                  ) : null}

                  {pr5View.parentProofRows.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {pr5View.parentProofRows.map((row) => (
                        <div key={row.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: TYPOGRAPHY.caption.fontSize }}>
                          <WorkItemGlyph state={row.glyph} size={14} />
                          <span style={{ flex: 1, color: row.glyph === "bad" ? TASKS_TOKENS.danger : TASKS_TOKENS.textMuted }}>
                            {row.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: RADII.md,
                      backgroundColor: TASKS_TOKENS.bgSecondary,
                    }}
                  >
                    <WorkItemGlyph state={pr5View.finishRow.glyph} size={22} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: TYPOGRAPHY.caption.fontSize }}>{pr5View.finishRow.title}</div>
                      <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>{pr5View.finishRow.subtitle}</div>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      handleLinkPr(e).catch(() => undefined);
                    }}
                    style={{ display: "flex", gap: 6 }}
                  >
                    <input
                      type="url"
                      value={prUrlDraft}
                      onChange={(e) => setPrUrlDraft(e.target.value)}
                      placeholder="Link PR URL (https://github.com/…)"
                      aria-label="Pull request URL"
                      style={{ ...DESKTOP_INPUT_STYLE, height: 30, fontSize: TYPOGRAPHY.caption.fontSize }}
                    />
                    <DesktopButton type="submit" variant="secondary" disabled={!prUrlDraft.trim() || isPreview}>
                      Link PR
                    </DesktopButton>
                  </form>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                  {loading ? "Loading work-item proof…" : "No canonical work-item proof details recorded for this task yet."}
                </p>
              )}
            </DesktopCard>
          </div>
        </div>
      </div>
    </div>
  );
}
