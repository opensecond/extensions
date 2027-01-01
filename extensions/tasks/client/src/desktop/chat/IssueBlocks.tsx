import { useMemo, useState, type ReactNode } from "react";
import type { HowTasksWorkBlock, IssueCardBlock, IssueDuplicateBlock, IssueListBlock, TaskStatus } from "@opensecond/api-types";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, IssueStatusGlyph } from "../icons.js";
import { TASKS_TOKENS } from "../theme.js";
import { RING_STATE_WORDS, ringIssueStateOf, ringLiveContextOf, type RingIssueState } from "./ringsModel.js";

function glyphStateOf(status: TaskStatus, isRunning?: boolean | null): RingIssueState | "done" {
  if (status === "waiting") return "needs";
  if (status === "working") return isRunning === true ? "moving" : "paused";
  if (status === "done" || status === "canceled") return "done";
  return "waiting";
}

function optionsOf(status: TaskStatus, decision: IssueCardBlock["decision"]) {
  if (status !== "waiting") return [];
  if (decision?.choices?.length) {
    return decision.choices.map((c, idx) => ({
      label: c.title?.trim() || c.label,
      choiceValue: c.label,
      recommended: decision.recommend === idx,
    }));
  }
  if (decision?.options?.length) {
    return decision.options.map((opt, idx) => ({
      label: opt,
      choiceValue: opt,
      recommended: decision.recommend === idx || (decision.recommend == null && idx === 0),
    }));
  }
  return [{ label: "Done", choiceValue: "Done", recommended: true }];
}

export interface IssueCardBlockViewProps {
  readonly block: IssueCardBlock;
  readonly roomId: number;
  readonly host?: TasksDesktopHostBridge;
}

/** Inline issue card rendered in `# issues` and source chats, live-hydrated from host state. */
export function IssueCardBlockView({ block, roomId, host: hostProp }: IssueCardBlockViewProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
  const liveIssue = state.issues?.find((i) => i.id === block.taskId);
  const rooms = state.rooms;
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [answered, setAnswered] = useState<string | null>(null);

  const liveCtx = useMemo(
    () => ringLiveContextOf({ rooms: state.rooms, executions: state.executions, approvals: state.approvals }),
    [state.approvals, state.executions, state.rooms],
  );

  const status: TaskStatus = liveIssue?.status ?? block.status;
  const gState = liveIssue
    ? (ringIssueStateOf(
        liveIssue,
        liveCtx.pendingApprovalTaskIds,
        liveCtx.liveRunningTaskIds,
        liveCtx.busyRooms,
        liveIssue.threadRoom ?? block.threadRoom ?? null,
      ) ?? "done")
    : glyphStateOf(status, block.isRunning);
  const title = liveIssue?.title ?? block.title;
  const decision = liveIssue?.decision ?? block.decision ?? null;
  const body =
    status === "waiting"
      ? decision?.question?.trim() || liveIssue?.action?.trim() || block.body?.trim() || ""
      : liveIssue?.live?.doing?.trim() || liveIssue?.body?.trim() || block.body?.trim() || "";
  const channelId = liveIssue?.channelId ?? block.channelId ?? null;
  const channelName = channelId != null ? rooms?.find((r) => r.id === channelId)?.name : null;
  const threadRoom = liveIssue?.threadRoom ?? block.threadRoom ?? null;
  const opts = optionsOf(status, decision);

  const handlePick = async (choice: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!isPreview && api) {
        await api.tasks.message(block.taskId, { text: choice, files: [] }, threadRoom);
        await actions.refreshState?.(roomId);
      }
      setAnswered(choice);
      ui.notify({ title: `Sent "${choice}"`, tone: "success" });
    } catch (err) {
      ui.notify({
        title: "Could not save answer",
        body: err instanceof Error ? err.message : "Request failed",
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  };

  const openInThreads = () => {
    if (actions.openThread) {
      actions.openThread({ kind: "task", taskId: block.taskId, roomId });
    } else {
      actions.navigate("tasks.detail", { taskId: block.taskId });
    }
  };

  return (
    <div
      data-testid={`issue-card-${block.taskId}`}
      style={{
        marginTop: 8,
        maxWidth: 480,
        overflow: "hidden",
        borderRadius: 14,
        border: `1px solid ${TASKS_TOKENS.border}`,
        backgroundColor: TASKS_TOKENS.surfacePopover,
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          minHeight: 44,
          width: "100%",
          alignItems: "center",
          gap: 10,
          padding: "10px 16px",
          border: "none",
          background: "transparent",
          textAlign: "left",
          cursor: "pointer",
          color: TASKS_TOKENS.text,
          fontSize: TYPOGRAPHY.body.fontSize,
        }}
      >
        <IssueStatusGlyph state={gState} />
        <span
          style={{
            minWidth: 0,
            flex: 1,
            fontWeight: open ? 600 : 500,
            overflow: open ? undefined : "hidden",
            textOverflow: open ? undefined : "ellipsis",
            whiteSpace: open ? undefined : "nowrap",
          }}
        >
          {title}
        </span>
        <span style={{ flexShrink: 0, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted, whiteSpace: "nowrap" }}>
          {RING_STATE_WORDS[gState]}
        </span>
      </button>

      {open ? (
        <div style={{ padding: "0 16px 14px 42px", fontSize: TYPOGRAPHY.body.fontSize, color: TASKS_TOKENS.textMuted }}>
          {body ? <p style={{ margin: 0 }}>{body}</p> : null}
          {answered ? (
            <p style={{ margin: "8px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.successText }}>
              Answered: {answered}
            </p>
          ) : gState === "needs" && opts.length > 0 ? (
            <div role="group" aria-label="Answer" style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
              {opts.map((opt, idx) => (
                <button
                  key={opt.choiceValue}
                  type="button"
                  data-testid={`issue-card-opt-${block.taskId}-${idx}`}
                  disabled={busy}
                  onClick={() => {
                    handlePick(opt.choiceValue).catch(() => undefined);
                  }}
                  style={{
                    display: "inline-flex",
                    height: 34,
                    alignItems: "center",
                    borderRadius: RADII.full,
                    padding: "0 16px",
                    fontSize: TYPOGRAPHY.caption.fontSize,
                    fontWeight: 600,
                    cursor: busy ? "not-allowed" : "pointer",
                    border: opt.recommended ? "1px solid transparent" : `1px solid ${TASKS_TOKENS.border}`,
                    backgroundColor: opt.recommended ? TASKS_TOKENS.sun : TASKS_TOKENS.cardBg,
                    color: opt.recommended ? TASKS_TOKENS.sunInk : TASKS_TOKENS.text,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}
          <div
            style={{
              marginTop: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              fontSize: TYPOGRAPHY.micro.fontSize,
              color: TASKS_TOKENS.textFaint,
            }}
          >
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {[block.key, block.agentName, channelName].filter(Boolean).join(" · ")}
            </span>
            <button
              type="button"
              onClick={openInThreads}
              style={{
                flexShrink: 0,
                border: "none",
                background: "transparent",
                padding: 0,
                fontSize: TYPOGRAPHY.micro.fontSize,
                fontWeight: 600,
                color: TASKS_TOKENS.textMuted,
                cursor: "pointer",
              }}
            >
              Open
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface IssueListBlockViewProps {
  readonly block: IssueListBlock;
  readonly roomId: number;
  readonly host?: TasksDesktopHostBridge;
}

/** Inline issue list block rendered inside `# issues`. */
export function IssueListBlockView({ block, roomId, host: hostProp }: IssueListBlockViewProps) {
  const { state, actions } = useTasksDesktopHost(hostProp);
  const issues = state.issues;
  const liveCtx = useMemo(
    () => ringLiveContextOf({ rooms: state.rooms, executions: state.executions, approvals: state.approvals }),
    [state.approvals, state.executions, state.rooms],
  );
  const items = block.items ?? [];
  const [expandedId, setExpandedId] = useState<number | null>(() => {
    const firstNeeds = items.find((i) => i.status === "waiting");
    return (firstNeeds ?? (items.length === 1 ? items[0] : undefined))?.taskId ?? null;
  });

  return (
    <div
      data-testid="issue-list-block"
      style={{
        marginTop: 8,
        maxWidth: 480,
        overflow: "hidden",
        borderRadius: 14,
        border: `1px solid ${TASKS_TOKENS.border}`,
        backgroundColor: TASKS_TOKENS.surfacePopover,
      }}
    >
      {items.map((item, idx) => {
        const live = issues?.find((i) => i.id === item.taskId);
        const status: TaskStatus = live?.status ?? item.status;
        const gState = live
          ? (ringIssueStateOf(
              live,
              liveCtx.pendingApprovalTaskIds,
              liveCtx.liveRunningTaskIds,
              liveCtx.busyRooms,
              live.threadRoom ?? item.threadRoom ?? null,
            ) ?? "done")
          : glyphStateOf(status, item.isRunning);
        const title = live?.title ?? item.title;
        const open = expandedId === item.taskId;
        return (
          <div key={`${item.taskId}-${idx}`} style={{ borderTop: idx > 0 ? `1px solid ${TASKS_TOKENS.borderLight}` : undefined }}>
            <button
              type="button"
              data-testid={`issue-list-item-${item.taskId}`}
              aria-expanded={open}
              onClick={() => setExpandedId(open ? null : item.taskId)}
              style={{
                display: "flex",
                minHeight: 44,
                width: "100%",
                alignItems: "center",
                gap: 10,
                padding: "10px 16px",
                border: "none",
                background: "transparent",
                textAlign: "left",
                cursor: "pointer",
                color: TASKS_TOKENS.text,
                fontSize: TYPOGRAPHY.body.fontSize,
              }}
            >
              <IssueStatusGlyph state={gState} />
              <span
                style={{
                  minWidth: 0,
                  flex: 1,
                  fontWeight: open ? 600 : 500,
                  overflow: open ? undefined : "hidden",
                  textOverflow: open ? undefined : "ellipsis",
                  whiteSpace: open ? undefined : "nowrap",
                }}
              >
                {title}
              </span>
              <span style={{ flexShrink: 0, fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted, whiteSpace: "nowrap" }}>
                {RING_STATE_WORDS[gState]}
              </span>
              <AvatarBadge name={item.agentName ?? "Main"} seed={item.assigneeAgentId ?? item.agentName ?? "main"} size={22} />
            </button>
            {open ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "0 16px 12px 42px",
                  fontSize: TYPOGRAPHY.micro.fontSize,
                  color: TASKS_TOKENS.textFaint,
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {[item.key, item.agentName].filter(Boolean).join(" · ")}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (actions.openThread) {
                      actions.openThread({ kind: "task", taskId: item.taskId, roomId });
                    } else {
                      actions.navigate("tasks.detail", { taskId: item.taskId });
                    }
                  }}
                  style={{
                    flexShrink: 0,
                    border: "none",
                    background: "transparent",
                    padding: 0,
                    fontSize: TYPOGRAPHY.micro.fontSize,
                    fontWeight: 600,
                    color: TASKS_TOKENS.textMuted,
                    cursor: "pointer",
                  }}
                >
                  Open issue
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export interface IssueDuplicateBlockViewProps {
  readonly messageId: number;
  readonly block: IssueDuplicateBlock;
  readonly roomId: number;
  readonly host?: TasksDesktopHostBridge;
}

/** Inline duplicate-check prompt rendered in `# issues`. */
export function IssueDuplicateBlockView({ messageId, block, roomId, host: hostProp }: IssueDuplicateBlockViewProps) {
  const { api, ui, actions, isPreview } = useTasksDesktopHost(hostProp);
  const [busy, setBusy] = useState(false);
  const [localResolved, setLocalResolved] = useState<{ action: string; key?: string | null } | null>(null);

  const resolvedAction = localResolved?.action ?? block.resolvedAction ?? null;
  const createdKey = localResolved?.key ?? block.createdKey ?? null;

  const resolve = async (action: "merge" | "create_new") => {
    if (busy || resolvedAction) return;
    setBusy(true);
    try {
      if (isPreview || !api) {
        setLocalResolved({ action: action === "merge" ? "merged" : "created_new" });
        return;
      }
      const res = await api.issues.resolveDuplicate({ messageId, action });
      setLocalResolved({
        action: action === "merge" ? "merged" : "created_new",
        key: res.key ?? null,
      });
      await actions.refreshState?.(roomId);
    } catch (err) {
      ui.notify({
        title: "Could not update issue",
        body: err instanceof Error ? err.message : "Request failed",
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid={`issue-duplicate-${messageId}`}
      style={{
        marginTop: 8,
        maxWidth: 480,
        borderRadius: 14,
        border: `1px solid ${TASKS_TOKENS.border}`,
        backgroundColor: TASKS_TOKENS.surfacePopover,
        padding: 14,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderRadius: 10,
          backgroundColor: TASKS_TOKENS.pressed,
          padding: "10px 12px",
          fontSize: TYPOGRAPHY.micro.fontSize,
          color: TASKS_TOKENS.textMuted,
        }}
      >
        <IssueStatusGlyph state={glyphStateOf(block.existingStatus)} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: TYPOGRAPHY.caption.fontSize,
              fontWeight: 600,
              color: TASKS_TOKENS.text,
            }}
          >
            {block.existingTitle}
          </div>
          <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {[block.existingKey, block.existingAgentName, RING_STATE_WORDS[glyphStateOf(block.existingStatus)]].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>

      {resolvedAction ? (
        <p style={{ margin: "10px 0 0", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
          {resolvedAction === "merged"
            ? `Added to ${block.existingKey}.`
            : createdKey
              ? `Logged as ${createdKey}.`
              : "Created as a new issue."}
        </p>
      ) : (
        <div role="group" aria-label="Duplicate choice" style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            data-testid={`issue-dup-same-${messageId}`}
            disabled={busy}
            onClick={() => {
              resolve("merge").catch(() => undefined);
            }}
            style={{
              display: "inline-flex",
              height: 34,
              alignItems: "center",
              borderRadius: RADII.full,
              border: "none",
              backgroundColor: TASKS_TOKENS.sun,
              color: TASKS_TOKENS.sunInk,
              padding: "0 16px",
              fontSize: TYPOGRAPHY.caption.fontSize,
              fontWeight: 600,
              cursor: busy ? "not-allowed" : "pointer",
            }}
          >
            Same thing
          </button>
          <button
            type="button"
            data-testid={`issue-dup-new-${messageId}`}
            disabled={busy}
            onClick={() => {
              resolve("create_new").catch(() => undefined);
            }}
            style={{
              display: "inline-flex",
              height: 34,
              alignItems: "center",
              borderRadius: RADII.full,
              border: `1px solid ${TASKS_TOKENS.border}`,
              backgroundColor: TASKS_TOKENS.cardBg,
              color: TASKS_TOKENS.text,
              padding: "0 16px",
              fontSize: TYPOGRAPHY.caption.fontSize,
              fontWeight: 600,
              cursor: busy ? "not-allowed" : "pointer",
            }}
          >
            It is new
          </button>
        </div>
      )}
    </div>
  );
}

export interface HowTasksWorkBlockViewProps {
  readonly block: HowTasksWorkBlock;
  readonly roomId: number;
  readonly host?: TasksDesktopHostBridge;
}

/** Inline explainer card for `how_tasks_work` message blocks. */
export function HowTasksWorkBlockView({ block, roomId, host: hostProp }: HowTasksWorkBlockViewProps) {
  const { actions } = useTasksDesktopHost(hostProp);
  return (
    <div
      data-testid="message-block-how-tasks-work"
      style={{
        overflow: "hidden",
        borderRadius: RADII.lg,
        border: `1px solid ${TASKS_TOKENS.border}`,
        backgroundColor: TASKS_TOKENS.cardBg,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          borderBottom: `1px solid ${TASKS_TOKENS.borderLight}`,
          padding: "10px 16px",
        }}
      >
        <b style={{ fontSize: TYPOGRAPHY.body.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }}>How threads work</b>
        {typeof block.taskId === "number" ? (
          <button
            type="button"
            onClick={() => {
              if (actions.openThread) {
                actions.openThread({ kind: "task", taskId: block.taskId!, roomId });
              } else {
                actions.navigate("tasks.detail", { taskId: block.taskId });
              }
            }}
            style={{
              border: "none",
              background: "transparent",
              padding: 0,
              fontSize: TYPOGRAPHY.caption.fontSize,
              color: TASKS_TOKENS.textMuted,
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            {block.taskTitle || `Thread #${block.taskId}`}
          </button>
        ) : null}
      </div>
      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: "12px 16px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          fontSize: TYPOGRAPHY.caption.fontSize,
          lineHeight: "20px",
          color: TASKS_TOKENS.textMuted,
        }}
      >
        {block.pillars.map((p) => (
          <li key={p.title}>
            <b style={{ color: TASKS_TOKENS.text }}>{p.title}:</b> {p.summary}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Context passed into Tasks Desktop message block renderers. */
export interface TasksMessageBlockRenderContext {
  readonly roomId?: number;
  readonly messageId?: number;
  readonly index?: number;
}

/** Structural message block renderer function compatible with host `MessageBlockRegistry`. */
export type TasksMessageBlockRendererFn = (block: unknown, context?: TasksMessageBlockRenderContext) => ReactNode;

/** Builds the 4 Tasks message block renderers (`issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`). */
export function createTasksMessageBlockRenderers(
  getHost?: () => TasksDesktopHostBridge,
): Readonly<Record<"issue_card" | "issue_list" | "issue_duplicate" | "how_tasks_work", TasksMessageBlockRendererFn>> {
  const unwrap = (raw: unknown): unknown => {
    if (raw && typeof raw === "object" && "payload" in raw) {
      return raw.payload;
    }
    return raw;
  };
  return {
    issue_card: (raw, ctx) => {
      const payload = unwrap(raw) as IssueCardBlock;
      return <IssueCardBlockView block={payload} roomId={ctx?.roomId ?? 1} host={getHost?.()} />;
    },
    issue_list: (raw, ctx) => {
      const payload = unwrap(raw) as IssueListBlock;
      return <IssueListBlockView block={payload} roomId={ctx?.roomId ?? 1} host={getHost?.()} />;
    },
    issue_duplicate: (raw, ctx) => {
      const payload = unwrap(raw) as IssueDuplicateBlock;
      return <IssueDuplicateBlockView messageId={ctx?.messageId ?? 0} block={payload} roomId={ctx?.roomId ?? 1} host={getHost?.()} />;
    },
    how_tasks_work: (raw, ctx) => {
      const payload = unwrap(raw) as HowTasksWorkBlock;
      return <HowTasksWorkBlockView block={payload} roomId={ctx?.roomId ?? 1} host={getHost?.()} />;
    },
  };
}
