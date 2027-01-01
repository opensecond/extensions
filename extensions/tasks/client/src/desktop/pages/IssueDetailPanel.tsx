import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { AssignmentRole, CheckKind, ThreadDetail, WorkItemDetail, WorkStatus } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import {
  PR5_BOARD_STAGES,
  PR5_STAGE_LABELS,
  buildWorkItemMetaIndex,
  isWorkItemRefusalError,
  projectPr5IssueDetail,
  type Pr5AmberBoxButton,
  type Pr5ProofRowView,
} from "../../work-items.js";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, TasksDesktopIcon, WorkItemGlyph } from "../icons.js";
import { DesktopBadge, DesktopButton } from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS } from "../theme.js";

export interface IssueDetailPanelProps {
  readonly threadId: number;
  readonly hostRoomId: number;
  readonly standalone?: boolean;
  readonly host?: TasksDesktopHostBridge;
  readonly onSelectThread?: (threadId: number) => void;
  readonly onClose?: () => void;
  readonly onMutated?: () => void;
}

type InlineEditor =
  | null
  | { readonly kind: "ask_changes" }
  | { readonly kind: "add_work" }
  | { readonly kind: "assign" }
  | { readonly kind: "add_check" }
  | { readonly kind: "waive_check"; readonly targetThreadId: number; readonly checkId: number; readonly label: string }
  | { readonly kind: "add_relation" }
  | { readonly kind: "link_pr" };

function errorText(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return "Could not update this issue.";
}

function ProofRows({
  rows,
  targetThreadId,
  githubCaption,
  onWaive,
}: {
  readonly rows: readonly Pr5ProofRowView[];
  readonly targetThreadId: number;
  readonly githubCaption: string | null;
  readonly onWaive: (targetThreadId: number, checkId: number, label: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      {rows.map((row) => (
        <div
          key={row.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: TYPOGRAPHY.caption.fontSize,
            color: row.glyph === "bad" ? TASKS_TOKENS.danger : TASKS_TOKENS.textMuted,
          }}
        >
          <WorkItemGlyph state={row.glyph} size={14} />
          <span style={{ flex: 1, minWidth: 0, fontWeight: row.glyph === "bad" ? 600 : 400 }}>{row.label}</span>
          {row.waivable && row.checkId != null ? (
            <button
              type="button"
              data-testid={`issue-waive-check-${targetThreadId}-${row.checkId}`}
              onClick={() => onWaive(targetThreadId, row.checkId!, row.label)}
              style={{
                border: "none",
                background: "transparent",
                fontSize: TYPOGRAPHY.micro.fontSize,
                color: TASKS_TOKENS.textFaint,
                cursor: "pointer",
              }}
            >
              Skip
            </button>
          ) : null}
        </div>
      ))}
      {githubCaption ? <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>{githubCaption}</div> : null}
    </div>
  );
}

/**
 * Full Issue Detail slide-over / standalone panel powered by `projectPr5IssueDetail` and `createWorkItemsEndpoints`:
 * 4-step stage bar, stage transitions, proof checks, assignments, relations, PR linking, accept/ship/revert.
 */
export function IssueDetailPanel({
  threadId,
  hostRoomId,
  standalone = false,
  host: hostProp,
  onSelectThread,
  onClose,
  onMutated,
}: IssueDetailPanelProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [detail, setDetail] = useState<WorkItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<InlineEditor>(null);
  const [textInput, setTextInput] = useState("");
  const [messageText, setMessageText] = useState("");
  const [assignAgentId, setAssignAgentId] = useState("");
  const [assignRole, setAssignRole] = useState<AssignmentRole>("contributor");
  const [checkKind, setCheckKind] = useState<CheckKind>("artifact_attached");
  const [checkLabel, setCheckLabel] = useState("");
  const [relationTarget, setRelationTarget] = useState("");
  const [relationKind, setRelationKind] = useState<"depends_on" | "regression_of">("depends_on");
  const [prUrl, setPrUrl] = useState("");

  const loadSeqRef = useRef(0);

  const loadDetail = useCallback(async () => {
    const reqSeq = ++loadSeqRef.current;
    if (isPreview || !api) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.workItems.getThread(threadId);
      if (loadSeqRef.current !== reqSeq) return;
      setThread(res);
      setDetail(res.workItemDetail ?? null);
    } catch (err) {
      if (loadSeqRef.current !== reqSeq) return;
      setLoadError(errorText(err));
    } finally {
      if (loadSeqRef.current === reqSeq) setLoading(false);
    }
  }, [api, isPreview, threadId]);

  useEffect(() => {
    setThread(null);
    setDetail(null);
    setLoadError(null);
    setEditor(null);
    setTextInput("");
    setMessageText("");
    loadDetail().catch(() => undefined);
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadDetail]);

  const metaIndex = useMemo(
    () => buildWorkItemMetaIndex({ threads: thread ? [thread] : [], issues: state.issues, rooms: state.rooms }),
    [state.issues, state.rooms, thread],
  );
  const meta = metaIndex.byThreadId.get(threadId) ?? (detail?.key ? metaIndex.byKey.get(detail.key.toLowerCase()) : undefined);
  const view = useMemo(
    () => (detail ? projectPr5IssueDetail(detail, meta, { chiefName: state.emberName ?? undefined }) : null),
    [detail, meta, state.emberName],
  );

  const enabledAgents = useMemo(() => (state.agents ?? []).filter((a) => a.enabled), [state.agents]);

  const runMutation = async (fn: () => Promise<WorkItemDetail | void>, successMsg?: string) => {
    if (!api || busy) return;
    setBusy(true);
    try {
      const updated = await fn();
      if (updated) setDetail(updated);
      else await loadDetail();
      setEditor(null);
      setTextInput("");
      if (successMsg) ui.notify({ title: successMsg, tone: "success" });
      onMutated?.();
    } catch (err) {
      ui.notify({
        title: isWorkItemRefusalError(err) ? "Blocked by proof rules" : "Action failed",
        body: errorText(err),
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAmberButton = (btn: Pr5AmberBoxButton) => {
    if (!api || !detail) return;
    if (btn.action === "accept") {
      runMutation(async () => (await api.workItems.accept(threadId, {})).workItem, "Accepted").catch(() => undefined);
      return;
    }
    if (btn.action === "ask_changes") {
      setTextInput("");
      setEditor({ kind: "ask_changes" });
      return;
    }
    if (btn.action === "cancel_issue") {
      runMutation(
        async () => (await api.workItems.transitionStage(threadId, { stage: "canceled", reason: "Canceled by owner" })).workItem,
        "Issue cancelled",
      ).catch(() => undefined);
      return;
    }
    if (btn.action === "add_work") {
      setTextInput("");
      setEditor({ kind: "add_work" });
      return;
    }
    if (btn.action === "pick_choice" && btn.choice) {
      const choice = btn.choice;
      runMutation(async () => {
        const taskId = meta?.taskId ?? thread?.work?.taskId;
        if (taskId != null) {
          await api.tasks.message(taskId, { text: choice, files: [] }, threadId);
        } else if (actions.sendThreadMessage) {
          await actions.sendThreadMessage(threadId, { text: choice });
        }
        const hasPendingOwnerCheck = detail.proofChecks.some((chk) => chk.kind === "owner_accepted" && chk.status === "pending");
        if (hasPendingOwnerCheck) {
          return (await api.workItems.accept(threadId, { note: choice })).workItem;
        }
        return (await api.workItems.getThread(threadId)).workItemDetail ?? undefined;
      }, `Picked ${choice}`).catch(() => undefined);
    }
  };

  const handleStageChange = (stage: WorkStatus) => {
    if (!api) return;
    runMutation(
      async () => (await api.workItems.transitionStage(threadId, { stage })).workItem,
      `Moved to ${stage.replace("_", " ")}`,
    ).catch(() => undefined);
  };

  const handleSubmitMessage = (e: FormEvent) => {
    e.preventDefault();
    const text = messageText.trim();
    if (!text || !api) return;
    runMutation(async () => {
      if (actions.sendThreadMessage) {
        await actions.sendThreadMessage(threadId, { text });
      } else {
        await api.tasks.steerThread(threadId, { text, files: [] });
      }
      setMessageText("");
    }, "Sent").catch(() => undefined);
  };

  return (
    <aside
      data-testid="issue-detail-panel"
      aria-label={view ? `${view.key} details` : "Issue details"}
      style={{
        width: standalone ? "100%" : 440,
        maxWidth: standalone ? 760 : "100%",
        margin: standalone ? "0 auto" : undefined,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        borderLeft: standalone ? undefined : `1px solid ${TASKS_TOKENS.border}`,
        backgroundColor: TASKS_TOKENS.bg,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          height: 56,
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
          padding: "0 20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }}>
            {view?.key ?? `Thread ${threadId}`}
          </span>
          {detail ? <DesktopBadge tone={detail.stage === "done" ? "success" : "neutral"}>{detail.stage}</DesktopBadge> : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <DesktopButton variant="ghost" icon="message" onClick={() => actions.openRoom(threadId)}>
            Chat
          </DesktopButton>
          {onClose ? (
            <DesktopButton variant="ghost" icon="x" testId="issue-detail-close" ariaLabel="Close issue panel" onClick={onClose}>
              Close
            </DesktopButton>
          ) : null}
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "18px 20px", display: "flex", flexDirection: "column", gap: 16 }}>
        {loading ? (
          <p style={{ margin: 0, color: TASKS_TOKENS.textMuted }}>Loading issue…</p>
        ) : loadError || !view ? (
          <p style={{ margin: 0, color: TASKS_TOKENS.textMuted }}>{loadError ?? "No finish-line details are saved for this issue yet."}</p>
        ) : (
          <>
            {/* 4-step stage bar */}
            <div data-testid="issue-stage-bar" data-tone={view.stageBarTone} style={{ display: "flex", gap: 6 }}>
              {PR5_BOARD_STAGES.map((st, idx) => {
                const isCurrent = idx === view.stageIndex;
                const filled = view.stageIndex >= 0 && idx <= view.stageIndex;
                const barColor =
                  view.stageBarTone === "verified_done" ? TASKS_TOKENS.success : filled ? TASKS_TOKENS.text : TASKS_TOKENS.border;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={busy}
                    onClick={() => handleStageChange(st)}
                    style={{
                      flex: 1,
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      textAlign: "left",
                      cursor: busy ? "not-allowed" : "pointer",
                      fontSize: TYPOGRAPHY.micro.fontSize,
                      fontWeight: isCurrent ? 700 : 500,
                      color: isCurrent ? TASKS_TOKENS.text : TASKS_TOKENS.textFaint,
                    }}
                  >
                    <span style={{ display: "block", height: 4, borderRadius: RADII.full, backgroundColor: barColor, marginBottom: 5 }} />
                    {PR5_STAGE_LABELS[st]}
                  </button>
                );
              })}
            </div>

            <h2 style={{ margin: 0, fontSize: 20, lineHeight: "26px", fontWeight: 700, color: TASKS_TOKENS.text }}>{view.title}</h2>

            {/* Action toolbar */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <DesktopButton
                variant="secondary"
                icon="users"
                onClick={() => {
                  setAssignAgentId(enabledAgents[0]?.id ?? "");
                  setEditor({ kind: "assign" });
                }}
              >
                Assign
              </DesktopButton>
              <DesktopButton
                variant="secondary"
                icon="check"
                onClick={() => {
                  setCheckLabel("");
                  setEditor({ kind: "add_check" });
                }}
              >
                Add check
              </DesktopButton>
              <DesktopButton
                variant="secondary"
                icon="git-branch"
                onClick={() => {
                  setRelationTarget("");
                  setEditor({ kind: "add_relation" });
                }}
              >
                Relation
              </DesktopButton>
              <DesktopButton
                variant="secondary"
                icon="link"
                onClick={() => {
                  setPrUrl("");
                  setEditor({ kind: "link_pr" });
                }}
              >
                Link PR
              </DesktopButton>
              {detail?.stage === "done" ? (
                <DesktopButton
                  variant="secondary"
                  icon="undo"
                  testId="issue-revert-before-ship-btn"
                  disabled={busy}
                  onClick={() => {
                    runMutation(async () => (await api!.workItems.revertBeforeShip(threadId, {})).workItem, "Reverted to In review").catch(
                      () => undefined,
                    );
                  }}
                >
                  Revert before ship
                </DesktopButton>
              ) : null}
            </div>

            {/* Amber decision / acceptance box */}
            {view.amberBox ? (
              <div
                data-testid="issue-amber-box"
                data-kind={view.amberBox.kind}
                style={{
                  borderRadius: RADII.lg,
                  border: `1px solid ${TASKS_TOKENS.warn}`,
                  backgroundColor: TASKS_TOKENS.sunSoft,
                  padding: 14,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <b style={{ color: TASKS_TOKENS.sunText }}>{view.amberBox.title}</b>
                {view.amberBox.body ? <p style={{ margin: 0, color: TASKS_TOKENS.text }}>{view.amberBox.body}</p> : null}
                <div style={{ display: "flex", gap: 8 }}>
                  {view.amberBox.buttons.map((btn) => (
                    <DesktopButton
                      key={btn.id}
                      variant={!view.amberBox!.equalWeight && btn.kind === "primary" ? "sun" : "secondary"}
                      size="md"
                      disabled={busy}
                      testId={`issue-amber-btn-${btn.id}`}
                      style={{ flex: 1 }}
                      onClick={() => handleAmberButton(btn)}
                    >
                      {btn.label}
                    </DesktopButton>
                  ))}
                </div>
              </div>
            ) : view.sentence ? (
              <p style={{ margin: 0, color: TASKS_TOKENS.textMuted }}>
                <b style={{ color: TASKS_TOKENS.text }}>{view.sentence.bold}</b> {view.sentence.rest}
              </p>
            ) : null}

            {/* Inline editors */}
            {editor?.kind === "ask_changes" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = textInput.trim();
                  if (!reason || !api) return;
                  runMutation(
                    async () => (await api.workItems.transitionStage(threadId, { stage: "working", reason })).workItem,
                    "Sent back to Working",
                  ).catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>What should change?</b>
                <input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Describe requested changes"
                  style={DESKTOP_INPUT_STYLE}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!textInput.trim() || busy}>
                    Send back
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {editor?.kind === "add_work" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = textInput.trim();
                  if (!title || !api) return;
                  runMutation(async () => {
                    await actions.createThread?.({ channelId: hostRoomId, parentThreadId: threadId, title });
                    if (detail?.stage !== "working") {
                      return (await api.workItems.transitionStage(threadId, { stage: "working", reason: `Added work: ${title}` })).workItem;
                    }
                    return (await api.workItems.getThread(threadId)).workItemDetail ?? undefined;
                  }, "Work added").catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>Add child work item</b>
                <input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="New part title"
                  style={DESKTOP_INPUT_STYLE}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!textInput.trim() || busy}>
                    Add part
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {editor?.kind === "assign" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!assignAgentId || !api) return;
                  runMutation(
                    async () =>
                      (
                        await api.workItems.upsertAssignment(threadId, {
                          principalKind: "agent",
                          agentId: assignAgentId,
                          role: assignRole,
                        })
                      ).workItem,
                    "Assignee updated",
                  ).catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>Assign lead or helper</b>
                <div style={{ display: "flex", gap: 6 }}>
                  <select
                    value={assignAgentId}
                    onChange={(e) => setAssignAgentId(e.target.value)}
                    style={{ ...DESKTOP_SELECT_STYLE, flex: 1 }}
                  >
                    {enabledAgents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <select value={assignRole} onChange={(e) => setAssignRole(e.target.value as AssignmentRole)} style={DESKTOP_SELECT_STYLE}>
                    <option value="lead">Lead</option>
                    <option value="contributor">Contributor</option>
                    <option value="reviewer">Reviewer</option>
                    <option value="approver">Approver</option>
                  </select>
                </div>
                {view.helpers.length > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {view.helpers.map((h) => (
                      <DesktopButton
                        key={h.id}
                        variant="ghost"
                        onClick={() => {
                          runMutation(() => api!.workItems.removeAssignment(threadId, h.id), `Removed ${h.displayName}`).catch(
                            () => undefined,
                          );
                        }}
                      >
                        {h.displayName} ({h.role}) ×
                      </DesktopButton>
                    ))}
                  </div>
                ) : null}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!assignAgentId || busy}>
                    Save
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {editor?.kind === "add_check" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const label = checkLabel.trim();
                  if (!label || !api) return;
                  runMutation(
                    async () => (await api.workItems.addCheck(threadId, { kind: checkKind, label, required: true })).workItem,
                    "Check added",
                  ).catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>Add proof check</b>
                <select value={checkKind} onChange={(e) => setCheckKind(e.target.value as CheckKind)} style={DESKTOP_SELECT_STYLE}>
                  <option value="artifact_attached">Attached report or file</option>
                  <option value="owner_accepted">Your acceptance</option>
                  <option value="custom">Custom check</option>
                </select>
                <input
                  value={checkLabel}
                  onChange={(e) => setCheckLabel(e.target.value)}
                  placeholder="e.g. Test report"
                  style={DESKTOP_INPUT_STYLE}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!checkLabel.trim() || busy}>
                    Add
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {editor?.kind === "waive_check" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const waiveReason = textInput.trim();
                  if (!waiveReason || !api) return;
                  runMutation(async () => {
                    const res = await api.workItems.updateCheck(editor.targetThreadId, editor.checkId, { status: "waived", waiveReason });
                    return editor.targetThreadId === threadId ? res.workItem : undefined;
                  }, "Check skipped").catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>Skip “{editor.label}” — reason required</b>
                <input
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Why skip this check?"
                  style={DESKTOP_INPUT_STYLE}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!textInput.trim() || busy}>
                    Skip check
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {editor?.kind === "add_relation" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const targetNum = Number(relationTarget.replace(/\D/g, ""));
                  if (!Number.isSafeInteger(targetNum) || targetNum <= 0 || !api) return;
                  runMutation(
                    async () => (await api.workItems.addRelation(threadId, { toThreadId: targetNum, kind: relationKind })).workItem,
                    "Link saved",
                  ).catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>Link dependency or regression</b>
                <select
                  value={relationKind}
                  onChange={(e) => setRelationKind(e.target.value as "depends_on" | "regression_of")}
                  style={DESKTOP_SELECT_STYLE}
                >
                  <option value="depends_on">Starts after</option>
                  <option value="regression_of">Regression of</option>
                </select>
                <input
                  value={relationTarget}
                  onChange={(e) => setRelationTarget(e.target.value)}
                  placeholder="Target thread ID"
                  style={DESKTOP_INPUT_STYLE}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!relationTarget.trim() || busy}>
                    Save link
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {editor?.kind === "link_pr" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = prUrl.trim();
                  if (!clean || !api) return;
                  const prMatch = /\/pull\/(\d+)/.exec(clean);
                  const repoMatch = /github\.com\/([^/]+\/[^/]+)/.exec(clean);
                  runMutation(
                    async () =>
                      (
                        await api.workItems.linkPr(threadId, {
                          repo: repoMatch?.[1] ?? "repo",
                          number: prMatch?.[1] ? Number.parseInt(prMatch[1], 10) : 1,
                          externalUri: clean,
                        })
                      ).workItem,
                    "Pull request linked",
                  ).catch(() => undefined);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  padding: 12,
                  borderRadius: RADII.md,
                  border: `1px solid ${TASKS_TOKENS.border}`,
                }}
              >
                <b style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>Link pull request</b>
                <input
                  type="url"
                  value={prUrl}
                  onChange={(e) => setPrUrl(e.target.value)}
                  placeholder="https://github.com/org/repo/pull/123"
                  style={DESKTOP_INPUT_STYLE}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <DesktopButton variant="ghost" onClick={() => setEditor(null)}>
                    Cancel
                  </DesktopButton>
                  <DesktopButton type="submit" variant="primary" disabled={!prUrl.trim() || busy}>
                    Link PR
                  </DesktopButton>
                </div>
              </form>
            ) : null}

            {/* Finish-line parts & checks */}
            <div data-testid="issue-finish-line" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {view.parts.map((part) => (
                <div key={part.threadId} data-testid={`issue-part-${part.threadId}`} style={{ display: "flex", gap: 12 }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 32, flexShrink: 0 }}>
                    {part.lead ? (
                      <AvatarBadge name={part.lead.displayName} seed={part.lead.agentId ?? part.lead.displayName} size={28} />
                    ) : (
                      <WorkItemGlyph state="q" size={20} />
                    )}
                    {part.connectsToNext ? (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 2,
                          flex: 1,
                          minHeight: 16,
                          marginTop: 4,
                          backgroundColor: part.connectsToNext === "solid_ok" ? TASKS_TOKENS.success : TASKS_TOKENS.border,
                        }}
                      />
                    ) : null}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <button
                      type="button"
                      onClick={() => onSelectThread?.(part.threadId)}
                      style={{
                        border: "none",
                        background: "transparent",
                        padding: 0,
                        textAlign: "left",
                        cursor: onSelectThread ? "pointer" : "default",
                        fontWeight: 600,
                        color: part.isCanceled || part.isMuted ? TASKS_TOKENS.textMuted : TASKS_TOKENS.text,
                        textDecoration: part.isCanceled ? "line-through" : "none",
                      }}
                    >
                      {part.title}
                    </button>
                    <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted, marginBottom: 4 }}>
                      {part.subtitle}
                    </div>
                    <ProofRows
                      rows={part.proofRows}
                      targetThreadId={part.threadId}
                      githubCaption={part.githubCaption}
                      onWaive={(tId, cId, lbl) => {
                        setTextInput("");
                        setEditor({ kind: "waive_check", targetThreadId: tId, checkId: cId, label: lbl });
                      }}
                    />
                  </div>
                </div>
              ))}

              {view.parentProofRows.length > 0 ? (
                <div data-testid="issue-parent-proof-rows">
                  <ProofRows
                    rows={view.parentProofRows}
                    targetThreadId={threadId}
                    githubCaption={view.parentGithubCaption}
                    onWaive={(tId, cId, lbl) => {
                      setTextInput("");
                      setEditor({ kind: "waive_check", targetThreadId: tId, checkId: cId, label: lbl });
                    }}
                  />
                </div>
              ) : null}

              {view.ownerAcceptedRow ? (
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <WorkItemGlyph state={view.ownerAcceptedRow.glyph} size={20} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: TYPOGRAPHY.caption.fontSize }}>{view.ownerAcceptedRow.label}</div>
                    <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                      {view.ownerAcceptedRow.subtitle}
                    </div>
                  </div>
                </div>
              ) : null}

              <div
                data-testid="issue-finish-row"
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: 12,
                  borderRadius: RADII.md,
                  backgroundColor: TASKS_TOKENS.bgSecondary,
                }}
              >
                <WorkItemGlyph state={view.finishRow.glyph} size={24} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{view.finishRow.title}</div>
                  <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{view.finishRow.subtitle}</div>
                  {view.finishRow.showCloseByHand ? (
                    <div style={{ marginTop: 8 }}>
                      <DesktopButton
                        variant="secondary"
                        disabled={busy}
                        testId="issue-close-by-hand-btn"
                        onClick={() => {
                          runMutation(
                            async () =>
                              (
                                await api!.workItems.transitionStage(threadId, {
                                  stage: "done",
                                  manualClose: true,
                                  reason: "Closed by hand",
                                })
                              ).workItem,
                            "Closed by hand",
                          ).catch(() => undefined);
                        }}
                      >
                        Close by hand
                      </DesktopButton>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom thread composer */}
      <form
        onSubmit={handleSubmitMessage}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
          padding: `${SPACING.sm}px 20px`,
        }}
      >
        <input
          type="text"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder="Message this issue…"
          aria-label="Message this issue"
          style={{ ...DESKTOP_INPUT_STYLE, flex: 1 }}
        />
        <DesktopButton type="submit" variant="primary" disabled={!messageText.trim() || busy}>
          <TasksDesktopIcon name="arrow-right" size={14} />
        </DesktopButton>
      </form>
    </aside>
  );
}
