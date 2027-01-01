import { useState, type CSSProperties } from "react";
import type { AgentRow, AnchorThread, ChatMsg, Issue } from "@opensecond/api-types";
import { RADII, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, TasksDesktopIcon, ThreadStatusGlyph } from "../icons.js";
import { TASKS_TOKENS } from "../theme.js";
import { resolveThreadUpdate, type ThreadUpdateAttachment, type ThreadUpdateKind, type ThreadUpdateModel } from "./threadUpdates.js";

export { ThreadStatusGlyph };

interface AnswerState {
  readonly msgId: number;
  readonly optimisticChoice: string | null;
  readonly submitting: string | null;
  readonly sendError: string | null;
}

const ROW_BTN_STYLE: CSSProperties = {
  display: "inline-flex",
  minHeight: 32,
  maxWidth: "100%",
  minWidth: 0,
  alignItems: "center",
  borderRadius: 10,
  border: "none",
  background: "transparent",
  textAlign: "left",
  fontSize: TYPOGRAPHY.body.fontSize,
  lineHeight: "22px",
  color: TASKS_TOKENS.textMuted,
  cursor: "pointer",
  padding: "2px 6px",
};

function isHtmlReportAttachment(item: ThreadUpdateAttachment): boolean {
  if (item.isHtmlReport) return true;
  const cleanUrl = item.url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  const cleanName = item.name.trim().toLowerCase();
  return (
    cleanUrl.endsWith(".html") ||
    cleanUrl.endsWith(".htm") ||
    item.url.startsWith("preview://") ||
    cleanName.endsWith(".html") ||
    cleanName.endsWith(".htm")
  );
}

function dmAgentIdOf(agents: readonly AgentRow[] | undefined, roomId: number | undefined, isDirectDm: boolean): string | null {
  if (!isDirectDm) return null;
  return (agents ?? []).find((a) => (a.dmRoomId ?? a.room) === roomId)?.id ?? (roomId === 1 ? "main" : null);
}

function glyphKindFor(kind: ThreadUpdateKind): "done" | "stuck" | "stopped" | null {
  return kind === "done" || kind === "stuck" || kind === "stopped" ? kind : null;
}

function openUpdateThread(
  model: ThreadUpdateModel,
  roomId: number | undefined,
  openThreadAction: TasksDesktopHostBridge["actions"]["openThread"],
  openRoom: TasksDesktopHostBridge["actions"]["openRoom"],
  onOpenThread?: (thread: AnchorThread) => void,
): void {
  if (model.threadRoomId == null && model.taskId == null) return;
  if (onOpenThread && model.threadRoomId != null) {
    onOpenThread({
      task: model.taskId ?? 0,
      room: model.threadRoomId,
      key: model.taskKey ?? String(model.taskId ?? model.threadRoomId),
      title: model.title,
      status: model.kind,
      replies: 0,
    });
    return;
  }
  if (model.taskId != null && openThreadAction) {
    openThreadAction({ kind: "task", taskId: model.taskId, ...(roomId != null ? { roomId } : {}) });
    return;
  }
  if (model.threadRoomId != null) {
    if (openThreadAction) {
      openThreadAction({ kind: "threadRoom", threadRoomId: model.threadRoomId, hostRoomId: roomId ?? 1 });
    } else {
      openRoom(model.threadRoomId);
    }
  }
}

function AttachmentList({
  messageId,
  items,
  indentLeft,
  onOpenReport,
  onOpenExternal,
  onOpenLink,
  onOpenFile,
}: {
  readonly messageId: number;
  readonly items: readonly ThreadUpdateAttachment[];
  readonly indentLeft?: number;
  readonly onOpenReport?: (title: string, url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
  readonly onOpenLink?: (href: string) => void;
  readonly onOpenFile?: (file: { readonly name: string; readonly url: string; readonly kind?: string }) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6, paddingLeft: indentLeft ?? 0 }}>
      {items.map((item, idx) => (
        <button
          key={`${item.url}-${idx}`}
          type="button"
          data-testid={`thread-update-att-${messageId}-${idx}`}
          disabled={!item.url}
          onClick={() => {
            if (!item.url) return;
            if (isHtmlReportAttachment(item) && onOpenReport) {
              onOpenReport(item.name, item.url);
              return;
            }
            if (/^opensecond:\/\//i.test(item.url)) {
              (onOpenLink ?? onOpenExternal)?.(item.url);
              return;
            }
            if ((item.kind === "file" || item.file != null || item.url.startsWith("/")) && onOpenFile) {
              onOpenFile({ name: item.name, url: item.url, kind: item.fileKind ?? "file" });
              return;
            }
            onOpenExternal?.(item.url);
          }}
          style={{
            display: "inline-flex",
            height: 36,
            maxWidth: "100%",
            alignItems: "center",
            gap: 8,
            borderRadius: 12,
            border: `1px solid ${TASKS_TOKENS.border}`,
            backgroundColor: TASKS_TOKENS.cardBg,
            padding: "0 12px",
            fontSize: TYPOGRAPHY.caption.fontSize,
            fontWeight: 600,
            color: TASKS_TOKENS.text,
            cursor: item.url ? "pointer" : "default",
            opacity: item.url ? 1 : 0.6,
          }}
        >
          <TasksDesktopIcon name={item.kind === "link" ? "link" : "file-text"} size={15} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
        </button>
      ))}
    </div>
  );
}

export interface ThreadUpdateRowProps {
  readonly message: ChatMsg;
  readonly roomId?: number;
  readonly isDirectDm?: boolean;
  readonly isHighlighted?: boolean;
  readonly isLatestAskForThread?: boolean;
  readonly host?: TasksDesktopHostBridge;
  readonly onOpenThread?: (thread: AnchorThread) => void;
  readonly onOpenReport?: (title: string, url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
  readonly onOpenLink?: (href: string) => void;
}

/** Single calm row or amber question card for a parent-chat thread update. */
export function ThreadUpdateRow({
  message,
  roomId,
  isDirectDm = false,
  isHighlighted = false,
  isLatestAskForThread = true,
  host: hostProp,
  onOpenThread,
  onOpenReport,
  onOpenExternal,
  onOpenLink,
}: ThreadUpdateRowProps) {
  const { api, state, actions, isPreview, customRenderers } = useTasksDesktopHost(hostProp);
  const issues = state.issues;
  const agents = state.agents;
  const rooms = state.rooms;
  const [answerState, setAnswerState] = useState<AnswerState | null>(null);
  const currentAnswer = answerState?.msgId === message.id ? answerState : null;
  const optimisticChoice = currentAnswer?.optimisticChoice ?? null;
  const submitting = currentAnswer?.submitting ?? null;
  const sendError = currentAnswer?.sendError ?? null;

  const dmAgentId = dmAgentIdOf(agents, roomId, isDirectDm);
  const model = resolveThreadUpdate({ message, issues, agents, rooms, isDirectDm, dmAgentId, isLatestAskForThread });
  const canOpen = model.threadRoomId != null || model.taskId != null;
  const openThread = () => openUpdateThread(model, roomId, actions.openThread, actions.openRoom, onOpenThread);
  const showFace = !model.hideAgent && model.agentName !== null;

  const handleOpenExternal = onOpenExternal ?? actions.openExternal;
  const handleOpenReport = onOpenReport ?? actions.openReport;

  const handleAnswer = (choiceValue: string, displayLabel: string) => {
    if (submitting !== null) return;
    const targetMsgId = message.id;
    setAnswerState({ msgId: targetMsgId, optimisticChoice: displayLabel, submitting: choiceValue, sendError: null });
    const send = async () => {
      if (isPreview) return;
      if (!api) throw new Error("Offline");
      if (model.taskId != null) {
        await api.tasks.message(model.taskId, { text: choiceValue, files: [] }, model.threadRoomId);
      } else if (model.threadRoomId != null) {
        await api.tasks.steerThread(model.threadRoomId, { text: choiceValue, files: [] });
      } else {
        throw new Error("Missing thread target");
      }
      await actions.refreshState?.(roomId);
    };
    send()
      .catch(() => {
        setAnswerState((prev) =>
          prev?.msgId === targetMsgId
            ? { msgId: targetMsgId, optimisticChoice: null, submitting: null, sendError: "Could not send. Try again" }
            : prev,
        );
      })
      .finally(() => {
        setAnswerState((prev) => (prev?.msgId === targetMsgId && prev.submitting !== null ? { ...prev, submitting: null } : prev));
      });
  };

  const highlightStyle: CSSProperties = isHighlighted
    ? { backgroundColor: TASKS_TOKENS.selected, boxShadow: `0 0 0 2px ${TASKS_TOKENS.text}` }
    : {};

  const effectiveChosen = optimisticChoice ?? model.chosenAnswer;
  if (effectiveChosen) {
    return (
      <button
        type="button"
        data-testid={`thread-update-row-${message.id}`}
        data-message-id={message.id}
        onClick={openThread}
        disabled={!canOpen}
        aria-label={`You chose ${effectiveChosen}: ${model.title}. Opens the thread`}
        style={{
          ...ROW_BTN_STYLE,
          gap: showFace ? 12 : 8,
          cursor: canOpen ? "pointer" : "default",
          ...highlightStyle,
        }}
      >
        {showFace && model.agentName ? <AvatarBadge name={model.agentName} seed={model.agentId ?? model.agentName} size={24} /> : null}
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {"You chose "}
          <b style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{effectiveChosen}</b>
          {` for ${model.title}`}
        </span>
      </button>
    );
  }

  if (model.kind === "ask") {
    const hasButtons = model.options.length > 0;
    const questionText = model.question ?? model.title;
    return (
      <div
        data-testid={`thread-update-card-${message.id}`}
        data-message-id={message.id}
        role="group"
        aria-label={questionText}
        style={{
          maxWidth: 560,
          borderRadius: RADII.lg,
          border: `1px solid ${TASKS_TOKENS.warn}`,
          backgroundColor: TASKS_TOKENS.sunSoft,
          padding: "12px 18px 16px",
          marginLeft: showFace ? 36 : 0,
          ...(isHighlighted ? { boxShadow: `0 0 0 2px ${TASKS_TOKENS.text}` } : {}),
        }}
      >
        <button
          type="button"
          data-testid={`thread-update-card-header-${message.id}`}
          onClick={openThread}
          disabled={!canOpen}
          style={{
            display: "flex",
            minHeight: 28,
            width: "100%",
            alignItems: "center",
            gap: 8,
            border: "none",
            background: "transparent",
            padding: 0,
            textAlign: "left",
            cursor: canOpen ? "pointer" : "default",
            fontSize: TYPOGRAPHY.caption.fontSize,
          }}
        >
          {showFace && model.agentName ? (
            <>
              <AvatarBadge name={model.agentName} seed={model.agentId ?? model.agentName} size={22} />
              <span style={{ fontWeight: 600, color: TASKS_TOKENS.sunText, whiteSpace: "nowrap" }}>{`${model.agentName} asks`}</span>
            </>
          ) : null}
          <span
            style={{
              minWidth: 0,
              flex: 1,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: TASKS_TOKENS.textMuted,
            }}
          >
            {model.title}
          </span>
          <TasksDesktopIcon name="chevron-right" size={14} color={TASKS_TOKENS.textMuted} />
        </button>

        <h3 style={{ margin: "6px 0 0", fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }}>
          {questionText}
        </h3>
        {model.why ? (
          <p style={{ margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{model.why}</p>
        ) : null}

        {hasButtons ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {model.options.map((opt, idx) => (
              <button
                key={`${opt.choiceValue}-${idx}`}
                type="button"
                disabled={submitting !== null}
                data-testid={`thread-update-option-${message.id}-${idx}`}
                onClick={() => handleAnswer(opt.choiceValue, opt.label)}
                style={{
                  display: "inline-flex",
                  minHeight: 36,
                  alignItems: "center",
                  gap: 10,
                  borderRadius: RADII.full,
                  padding: "6px 16px",
                  fontSize: TYPOGRAPHY.caption.fontSize,
                  fontWeight: 600,
                  cursor: submitting !== null ? "not-allowed" : "pointer",
                  opacity: submitting !== null ? 0.7 : 1,
                  border: opt.recommended ? "1px solid transparent" : `1px solid ${TASKS_TOKENS.border}`,
                  backgroundColor: opt.recommended ? TASKS_TOKENS.sun : TASKS_TOKENS.cardBg,
                  color: opt.recommended ? TASKS_TOKENS.sunInk : TASKS_TOKENS.text,
                }}
              >
                <span>{opt.label}</span>
                {opt.detail ? (
                  <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 500, opacity: 0.75 }}>{opt.detail}</span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}

        {sendError ? (
          <p
            data-testid={`thread-update-error-${message.id}`}
            style={{ margin: "8px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 600, color: TASKS_TOKENS.danger }}
          >
            {sendError}
          </p>
        ) : null}
      </div>
    );
  }

  const glyph = glyphKindFor(model.kind);

  if (model.realWords) {
    return (
      <div
        data-testid={`thread-update-result-${message.id}`}
        data-message-id={message.id}
        style={{
          display: "flex",
          width: "100%",
          alignItems: "flex-start",
          gap: 12,
          borderRadius: 12,
          padding: isHighlighted ? 6 : 0,
          ...highlightStyle,
        }}
      >
        {showFace && model.agentName ? (
          <AvatarBadge name={model.agentName} seed={model.agentId ?? model.agentName} size={32} radius={10} />
        ) : null}
        <div style={{ display: "flex", minWidth: 0, flex: 1, flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
          <button
            type="button"
            data-testid={`thread-update-row-${message.id}`}
            onClick={openThread}
            disabled={!canOpen}
            style={{ ...ROW_BTN_STYLE, minHeight: 24, gap: 8, padding: 0, cursor: canOpen ? "pointer" : "default" }}
          >
            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {`${model.lead} `}
              <b style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{model.title}</b>
            </span>
            {glyph ? <ThreadStatusGlyph kind={glyph} /> : null}
          </button>
          <div style={{ width: "100%", minWidth: 0, color: TASKS_TOKENS.text, whiteSpace: "pre-wrap" }}>
            {customRenderers?.renderMarkdown ? customRenderers.renderMarkdown(model.realWords) : model.realWords}
          </div>
          <AttachmentList
            messageId={message.id}
            items={model.attachments}
            onOpenReport={handleOpenReport}
            onOpenExternal={handleOpenExternal}
            onOpenLink={onOpenLink}
            onOpenFile={actions.openFileViewer}
          />
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
      <button
        type="button"
        data-testid={`thread-update-row-${message.id}`}
        data-message-id={message.id}
        onClick={openThread}
        disabled={!canOpen}
        aria-label={`${model.lead}: ${model.title}. Opens the thread`}
        style={{
          ...ROW_BTN_STYLE,
          gap: 10,
          cursor: canOpen ? "pointer" : "default",
          ...highlightStyle,
        }}
      >
        {showFace && model.agentName ? <AvatarBadge name={model.agentName} seed={model.agentId ?? model.agentName} size={24} /> : null}
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {`${model.lead} `}
          <b style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{model.title}</b>
        </span>
        {glyph ? <ThreadStatusGlyph kind={glyph} /> : null}
      </button>

      {model.kind === "stuck" && model.reason ? (
        <p
          data-testid={`thread-update-reason-${message.id}`}
          style={{
            margin: 0,
            paddingLeft: showFace ? 38 : 6,
            fontSize: TYPOGRAPHY.caption.fontSize,
            color: TASKS_TOKENS.textMuted,
          }}
        >
          {model.reason}
        </p>
      ) : null}

      <AttachmentList
        messageId={message.id}
        items={model.attachments}
        indentLeft={showFace ? 38 : 6}
        onOpenReport={handleOpenReport}
        onOpenExternal={handleOpenExternal}
        onOpenLink={onOpenLink}
        onOpenFile={actions.openFileViewer}
      />
    </div>
  );
}

export interface ThreadUpdateFoldProps {
  readonly id: string;
  readonly msgs: readonly ChatMsg[];
  readonly issues?: readonly Issue[];
  readonly roomId?: number;
  readonly isDirectDm?: boolean;
  readonly isHighlighted?: boolean;
  readonly highlightedMessageId?: number | null;
  readonly host?: TasksDesktopHostBridge;
  readonly onOpenThread?: (thread: AnchorThread) => void;
}

/** Three or more bare finished thread updates folded into one expandable calm row. */
export function ThreadUpdateFold({
  id,
  msgs,
  issues,
  roomId,
  isDirectDm = false,
  isHighlighted = false,
  highlightedMessageId = null,
  host: hostProp,
  onOpenThread,
}: ThreadUpdateFoldProps) {
  const { state, actions } = useTasksDesktopHost(hostProp);
  const agents = state.agents;
  const rooms = state.rooms;
  const effectiveIssues = issues ?? state.issues;
  const [openForId, setOpenForId] = useState<string | null>(null);
  const open = openForId === id || Boolean(isHighlighted);

  const dmAgentId = dmAgentIdOf(agents, roomId, isDirectDm);
  const items = msgs.map((message) => ({
    message,
    model: resolveThreadUpdate({ message, issues: effectiveIssues, agents, rooms, isDirectDm, dmAgentId }),
  }));
  const faces = items.filter((item) => !item.model.hideAgent && item.model.agentName !== null).slice(0, 3);

  return (
    <div
      data-testid={`thread-update-fold-${id}`}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        borderRadius: 12,
        padding: isHighlighted ? 6 : 0,
        ...(isHighlighted ? { backgroundColor: TASKS_TOKENS.selected } : {}),
      }}
    >
      <button
        type="button"
        data-testid={`thread-update-fold-toggle-${id}`}
        onClick={() => setOpenForId((cur) => (cur === id ? null : id))}
        aria-expanded={open}
        aria-label={`${msgs.length} finished. Shows them`}
        style={{ ...ROW_BTN_STYLE, gap: 10 }}
      >
        {faces.length > 0 ? (
          <span style={{ display: "inline-flex", alignItems: "center" }}>
            {faces.map((item, idx) => (
              <span key={item.message.id} style={{ marginLeft: idx > 0 ? -6 : 0 }}>
                <AvatarBadge name={item.model.agentName ?? "?"} seed={item.model.agentId ?? item.model.agentName ?? "a"} size={22} />
              </span>
            ))}
          </span>
        ) : null}
        <b style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{`${msgs.length} finished`}</b>
        <ThreadStatusGlyph kind="done" />
        <TasksDesktopIcon name={open ? "chevron-down" : "chevron-right"} size={14} color={TASKS_TOKENS.textMuted} />
      </button>

      {open ? (
        <div
          data-testid={`thread-update-fold-list-${id}`}
          style={{ display: "flex", width: "100%", flexDirection: "column", alignItems: "flex-start", paddingTop: 4 }}
        >
          {items.map(({ message, model }) => {
            const showFace = !model.hideAgent && model.agentName !== null;
            const canOpen = model.threadRoomId != null || model.taskId != null;
            return (
              <button
                key={message.id}
                type="button"
                data-testid={`thread-update-fold-item-${message.id}`}
                onClick={() => openUpdateThread(model, roomId, actions.openThread, actions.openRoom, onOpenThread)}
                disabled={!canOpen}
                style={{
                  ...ROW_BTN_STYLE,
                  gap: 10,
                  cursor: canOpen ? "pointer" : "default",
                  ...(highlightedMessageId === message.id ? { backgroundColor: TASKS_TOKENS.selected } : {}),
                }}
              >
                {showFace && model.agentName ? (
                  <AvatarBadge name={model.agentName} seed={model.agentId ?? model.agentName} size={22} />
                ) : null}
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {showFace && model.agentName ? `${model.agentName} ` : ""}
                  <b style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{model.title}</b>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
