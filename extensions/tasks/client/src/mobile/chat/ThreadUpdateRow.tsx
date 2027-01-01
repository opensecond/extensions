import { useState } from "react";
import type { AgentRow, ChatMsg, DecisionCardBlock, Issue, RoomRow } from "@opensecond/api-types";
import {
  resolveTasksMobileTheme,
  triggerHostHaptic,
  useOptionalTasksMobileHost,
  type TasksMobileHostBridge,
  type TasksMobileUiKit,
} from "../host.js";
import { resolveThreadUpdate, type ThreadUpdateAttachment, type ThreadUpdateKind } from "./threadUpdates.js";

/** Status indicator glyph for finished, stuck, or stopped thread updates. */
export function ThreadStatusGlyph({ ui: uiProp, kind }: { readonly ui?: TasksMobileUiKit; readonly kind: "done" | "stuck" | "stopped" }) {
  const host = useOptionalTasksMobileHost();
  const ui = uiProp ?? host?.ui;
  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);
  const iconName = kind === "done" ? "checkmark-circle" : kind === "stuck" ? "alert-circle" : "remove-circle-outline";
  const color = kind === "done" ? theme.colors.done : kind === "stuck" ? theme.colors.danger : theme.colors.textTertiary;
  return <ui.Icon name={iconName} size={16} color={color} />;
}

function glyphKindFor(kind: ThreadUpdateKind): "done" | "stuck" | "stopped" | null {
  if (kind === "done") return "done";
  if (kind === "stuck") return "stuck";
  if (kind === "stopped") return "stopped";
  return null;
}

/** Props for [`ThreadUpdateRow`]. */
export interface ThreadUpdateRowProps {
  readonly message: ChatMsg;
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly issues?: readonly Issue[];
  readonly agents?: readonly AgentRow[];
  readonly rooms?: readonly RoomRow[];
  readonly isDirectDm?: boolean;
  readonly dmAgentId?: string | null;
  readonly isLatestAskForThread?: boolean;
  readonly onLink?: (url: string) => void;
  readonly onOpenFile?: (attachment: ThreadUpdateAttachment) => void;
  readonly onOpenThread?: (room: number) => void;
  readonly onOpenIssueThread?: (taskId: number, key: string, threadRoom: number | null) => void;
  readonly onPickDecision?: (block: DecisionCardBlock, choice: string) => Promise<void> | void;
}

interface AnswerState {
  readonly msgId: number;
  readonly optimisticChoice: string | null;
  readonly submitting: string | null;
  readonly sendError: string | null;
}

/** Single calm row or amber decision card for a parent-chat thread update on Mobile. */
export function ThreadUpdateRow({
  message,
  host: hostOverride,
  ui: uiProp,
  issues,
  agents,
  rooms,
  isDirectDm = false,
  dmAgentId = null,
  isLatestAskForThread = true,
  onLink,
  onOpenFile,
  onOpenThread,
  onOpenIssueThread,
  onPickDecision,
}: ThreadUpdateRowProps) {
  const host = useOptionalTasksMobileHost(hostOverride);
  const ui = uiProp ?? host?.ui;
  const [answerState, setAnswerState] = useState<AnswerState | null>(null);

  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);
  const resolvedIssues = issues ?? host?.state?.issues;
  const resolvedAgents = agents ?? host?.state?.agents;
  const resolvedRooms = rooms ?? host?.state?.rooms;

  const currentAnswer = answerState?.msgId === message.id ? answerState : null;
  const optimisticChoice = currentAnswer?.optimisticChoice ?? null;
  const submitting = currentAnswer?.submitting ?? null;
  const sendError = currentAnswer?.sendError ?? null;

  const model = resolveThreadUpdate({
    message,
    issues: resolvedIssues,
    agents: resolvedAgents,
    rooms: resolvedRooms,
    isDirectDm,
    dmAgentId,
    isLatestAskForThread,
  });
  const canOpen = model.threadRoomId != null || model.taskId != null;

  const openThread = (): void => {
    if (model.threadRoomId != null) {
      if (onOpenThread) {
        onOpenThread(model.threadRoomId);
        return;
      }
      if (host?.onOpenThread) {
        host.onOpenThread(model.threadRoomId, { push: true });
        return;
      }
    }
    if (model.taskId != null) {
      if (onOpenIssueThread) {
        onOpenIssueThread(model.taskId, model.taskKey ?? String(model.taskId), model.threadRoomId);
        return;
      }
      host?.onOpenTask?.(model.taskId, model.threadRoomId);
    }
  };

  const handleLink = (url: string): void => {
    if (onLink) {
      onLink(url);
      return;
    }
    host?.hostUi.openExternal(url).catch(() => undefined);
  };

  const handleAttachmentPress = (item: ThreadUpdateAttachment): void => {
    if (!item.url) return;
    if (/^(?:https?|opensecond):\/\//i.test(item.url)) {
      handleLink(item.url);
      return;
    }
    if (onOpenFile) {
      onOpenFile(item);
      return;
    }
    host?.navigation.openRoute("File", { path: item.url, name: item.name, kind: item.file?.kind ?? item.fileKind ?? "file" });
  };

  const handleAnswer = (choiceValue: string, displayLabel: string): void => {
    if (submitting !== null) return;
    const targetMsgId = message.id;
    setAnswerState({ msgId: targetMsgId, optimisticChoice: displayLabel, submitting: choiceValue, sendError: null });
    if (host) triggerHostHaptic(host, "impact");

    const block: DecisionCardBlock = {
      question: model.question ?? model.title,
      options: model.options.map((o) => o.choiceValue),
      taskId: model.taskId,
      threadId: model.threadRoomId,
    };

    const pickHandler = onPickDecision ?? host?.onPickDecision;
    const run = async (): Promise<void> => {
      if (pickHandler) {
        await pickHandler(block, choiceValue);
        return;
      }
      if (host && model.taskId != null) {
        await host.api.tasks.message(model.taskId, { text: choiceValue }, model.threadRoomId);
        await host.refreshState?.();
        return;
      }
      throw new Error("Could not send. Try again");
    };

    run()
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

  const effectiveChosen = optimisticChoice ?? model.chosenAnswer;
  const showFace = !model.hideAgent && model.agentRole !== null;
  const indent = showFace ? 30 : 0;

  if (effectiveChosen) {
    return (
      <ui.Pressable
        testID={`thread-update-row-${message.id}`}
        onPress={openThread}
        disabled={!canOpen}
        accessibilityRole="button"
        accessibilityLabel={`You chose ${effectiveChosen}: ${model.title}. Opens the thread`}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
          width: "100%",
          opacity: pressed && canOpen ? 0.55 : 1,
        })}
      >
        {showFace && model.agentRole && ui.TeammateAvatar ? (
          <ui.TeammateAvatar role={model.agentRole} name={model.agentName ?? ""} size={22} />
        ) : null}
        <ui.Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }}
        >
          {"You chose "}
          <ui.Text style={{ fontWeight: "600", color: theme.colors.text }}>{effectiveChosen}</ui.Text>
          {` for ${model.title}`}
        </ui.Text>
      </ui.Pressable>
    );
  }

  if (model.kind === "ask") {
    const hasButtons = model.options.length > 0;
    const questionText = model.question ?? model.title;

    return (
      <ui.View
        testID={`thread-update-card-${message.id}`}
        accessibilityLabel={questionText}
        style={{
          borderWidth: 1,
          borderRadius: theme.radius.lg,
          paddingTop: 4,
          paddingHorizontal: 14,
          paddingBottom: 14,
          backgroundColor: theme.warm.sunFill,
          borderColor: theme.warm.sunLine,
        }}
      >
        <ui.Pressable
          testID={`thread-update-card-header-${message.id}`}
          onPress={openThread}
          disabled={!canOpen}
          accessibilityRole="button"
          accessibilityLabel={
            showFace && model.agentName
              ? `${model.agentName} asks about ${model.title}. Opens the thread`
              : `${model.title}. Opens the thread`
          }
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            minHeight: 44,
            opacity: pressed && canOpen ? 0.55 : 1,
          })}
        >
          {showFace && model.agentRole && ui.TeammateAvatar ? (
            <ui.TeammateAvatar role={model.agentRole} name={model.agentName ?? ""} size={22} />
          ) : null}
          {showFace && model.agentName ? (
            <ui.Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: theme.warm.waitingInk }}>
              {`${model.agentName} asks`}
            </ui.Text>
          ) : null}
          <ui.Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{ flex: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }}
          >
            {model.title}
          </ui.Text>
          <ui.Icon name="chevron-forward" size={15} color={theme.colors.textSecondary} />
        </ui.Pressable>

        <ui.Pressable
          onPress={hasButtons ? undefined : openThread}
          disabled={hasButtons || !canOpen}
          accessibilityRole={hasButtons ? undefined : "button"}
          style={({ pressed }) => (!hasButtons && pressed && canOpen ? { opacity: 0.65 } : undefined)}
        >
          <ui.Text style={{ marginTop: 1, fontSize: 17, lineHeight: 22, fontWeight: "600", color: theme.colors.text }}>
            {questionText}
          </ui.Text>
          {model.why ? (
            <ui.Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }}>{model.why}</ui.Text>
          ) : null}
        </ui.Pressable>

        {hasButtons ? (
          <ui.View style={{ marginTop: 13, gap: 8 }}>
            {model.options.map((opt, idx) => {
              const filled = opt.recommended;
              return (
                <ui.Pressable
                  key={`${opt.choiceValue}-${idx}`}
                  testID={`thread-update-option-${message.id}-${idx}`}
                  disabled={submitting !== null}
                  onPress={() => handleAnswer(opt.choiceValue, opt.label)}
                  accessibilityRole="button"
                  accessibilityLabel={opt.detail ? `${opt.label}, ${opt.detail}` : opt.label}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    borderRadius: 24,
                    borderWidth: 1,
                    paddingHorizontal: 18,
                    paddingVertical: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    backgroundColor: filled ? (pressed ? theme.warm.sunPressed : theme.warm.sun) : "transparent",
                    borderColor: filled ? "transparent" : theme.colors.borderHeavy,
                    opacity: pressed && !filled ? 0.7 : 1,
                  })}
                >
                  <ui.Text
                    style={{
                      flexShrink: 1,
                      fontSize: 15,
                      lineHeight: 19,
                      fontWeight: "600",
                      color: filled ? theme.warm.sunInk : theme.colors.text,
                    }}
                  >
                    {opt.label}
                  </ui.Text>
                  {opt.detail ? (
                    <ui.Text
                      numberOfLines={1}
                      style={{
                        fontSize: 13,
                        lineHeight: 18,
                        fontWeight: "500",
                        textAlign: "right",
                        color: filled ? theme.warm.sunInk : theme.colors.textSecondary,
                      }}
                    >
                      {opt.detail}
                    </ui.Text>
                  ) : null}
                </ui.Pressable>
              );
            })}
          </ui.View>
        ) : null}

        {sendError ? (
          <ui.Text testID={`thread-update-error-${message.id}`} variant="footnote" tone="danger" style={{ marginTop: 8 }}>
            {sendError}
          </ui.Text>
        ) : null}
      </ui.View>
    );
  }

  const glyph = glyphKindFor(model.kind);

  return (
    <ui.View style={{ gap: 4 }}>
      <ui.Pressable
        testID={`thread-update-row-${message.id}`}
        onPress={openThread}
        disabled={!canOpen}
        accessibilityRole="button"
        accessibilityLabel={`${model.lead}: ${model.title}. Opens the thread`}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
          width: "100%",
          opacity: pressed && canOpen ? 0.55 : 1,
        })}
      >
        {showFace && model.agentRole && ui.TeammateAvatar ? (
          <ui.TeammateAvatar role={model.agentRole} name={model.agentName ?? ""} size={22} />
        ) : null}
        <ui.Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }}
        >
          {`${model.lead} `}
          <ui.Text style={{ fontWeight: "600", color: theme.colors.text }}>{model.title}</ui.Text>
        </ui.Text>
        {glyph ? <ThreadStatusGlyph ui={ui} kind={glyph} /> : null}
      </ui.Pressable>

      {model.kind === "stuck" && model.reason ? (
        <ui.Text
          testID={`thread-update-reason-${message.id}`}
          style={{ paddingLeft: indent, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary }}
        >
          {model.reason}
        </ui.Text>
      ) : null}

      {model.realWords ? (
        <ui.View
          testID={`thread-update-result-${message.id}`}
          style={{
            marginTop: 2,
            borderRadius: theme.radius.lg,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surface,
            padding: 12,
            gap: 8,
          }}
        >
          {ui.Markdown ? (
            <ui.Markdown text={model.realWords} onLink={handleLink} />
          ) : (
            <ui.Text style={{ fontSize: 15, lineHeight: 21, color: theme.colors.text }}>{model.realWords}</ui.Text>
          )}
          {model.attachments.length > 0 ? (
            <ui.View style={{ gap: 8 }}>
              {model.attachments.map((att, idx) => (
                <ui.Pressable
                  key={`${att.url}-${idx}`}
                  testID={`thread-update-att-${message.id}-${idx}`}
                  onPress={() => handleAttachmentPress(att)}
                  disabled={!att.url}
                  accessibilityRole={att.kind === "link" ? "link" : "button"}
                  accessibilityLabel={att.name}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    minHeight: 44,
                    borderRadius: theme.radius.md,
                    borderWidth: 1,
                    borderColor: theme.colors.borderHeavy,
                    paddingHorizontal: 13,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <ui.Icon name={att.kind === "link" ? "link-outline" : "reader-outline"} size={17} color={theme.colors.text} />
                  <ui.Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    style={{ flexShrink: 1, fontSize: 13, fontWeight: "600", color: theme.colors.text }}
                  >
                    {att.name}
                  </ui.Text>
                </ui.Pressable>
              ))}
            </ui.View>
          ) : null}
        </ui.View>
      ) : model.attachments.length > 0 ? (
        <ui.View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: indent }}>
          {model.attachments.map((att, idx) => (
            <ui.Pressable
              key={`${att.url}-${idx}`}
              testID={`thread-update-att-${message.id}-${idx}`}
              onPress={() => handleAttachmentPress(att)}
              disabled={!att.url}
              accessibilityRole={att.kind === "link" ? "link" : "button"}
              accessibilityLabel={att.name}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.borderHeavy,
                paddingHorizontal: 13,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <ui.Icon name={att.kind === "link" ? "link-outline" : "reader-outline"} size={17} color={theme.colors.text} />
              <ui.Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{ flexShrink: 1, fontSize: 13, fontWeight: "600", color: theme.colors.text }}
              >
                {att.name}
              </ui.Text>
            </ui.Pressable>
          ))}
        </ui.View>
      ) : null}
    </ui.View>
  );
}

/** Props for [`ThreadUpdateFold`]. */
export interface ThreadUpdateFoldProps {
  readonly id: string;
  readonly msgs: readonly ChatMsg[];
  readonly host?: TasksMobileHostBridge;
  readonly ui?: TasksMobileUiKit;
  readonly issues?: readonly Issue[];
  readonly agents?: readonly AgentRow[];
  readonly rooms?: readonly RoomRow[];
  readonly isDirectDm?: boolean;
  readonly dmAgentId?: string | null;
  readonly onOpenThread?: (room: number) => void;
  readonly onOpenIssueThread?: (taskId: number, key: string, threadRoom: number | null) => void;
}

/** Three or more bare finished thread updates folded into one expandable calm row. */
export function ThreadUpdateFold({
  id,
  msgs,
  host: hostOverride,
  ui: uiProp,
  issues,
  agents,
  rooms,
  isDirectDm = false,
  dmAgentId = null,
  onOpenThread,
  onOpenIssueThread,
}: ThreadUpdateFoldProps) {
  const host = useOptionalTasksMobileHost(hostOverride);
  const ui = uiProp ?? host?.ui;
  const [openForId, setOpenForId] = useState<string | null>(null);

  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);
  const open = openForId === id;
  const resolvedIssues = issues ?? host?.state?.issues;
  const resolvedAgents = agents ?? host?.state?.agents;
  const resolvedRooms = rooms ?? host?.state?.rooms;

  const items = msgs.map((message) => ({
    message,
    model: resolveThreadUpdate({
      message,
      issues: resolvedIssues,
      agents: resolvedAgents,
      rooms: resolvedRooms,
      isDirectDm,
      dmAgentId,
    }),
  }));

  return (
    <ui.View testID={`thread-update-fold-${id}`}>
      <ui.Pressable
        testID={`thread-update-fold-toggle-${id}`}
        onPress={() => setOpenForId((cur) => (cur === id ? null : id))}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${msgs.length} finished. Shows them`}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
          width: "100%",
          opacity: pressed ? 0.55 : 1,
        })}
      >
        <ui.Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: "600", color: theme.colors.text }}>
          {`${msgs.length} finished`}
        </ui.Text>
        <ThreadStatusGlyph ui={ui} kind="done" />
        <ui.Icon name={open ? "chevron-up" : "chevron-down"} size={16} color={theme.colors.textSecondary} />
      </ui.Pressable>

      {open ? (
        <ui.View testID={`thread-update-fold-list-${id}`}>
          {items.map(({ message, model }) => {
            const showFace = !model.hideAgent && model.agentRole !== null;
            const canOpen = model.threadRoomId != null || model.taskId != null;
            const label =
              showFace && model.agentName ? `${model.agentName}: ${model.title}. Opens the thread` : `${model.title}. Opens the thread`;
            return (
              <ui.Pressable
                key={message.id}
                testID={`thread-update-fold-item-${message.id}`}
                onPress={() => {
                  if (model.threadRoomId != null) {
                    if (onOpenThread) {
                      onOpenThread(model.threadRoomId);
                      return;
                    }
                    if (host?.onOpenThread) {
                      host.onOpenThread(model.threadRoomId, { push: true });
                      return;
                    }
                  }
                  if (model.taskId != null) {
                    if (onOpenIssueThread) {
                      onOpenIssueThread(model.taskId, model.taskKey ?? String(model.taskId), model.threadRoomId);
                      return;
                    }
                    host?.onOpenTask?.(model.taskId, model.threadRoomId);
                  }
                }}
                disabled={!canOpen}
                accessibilityRole="button"
                accessibilityLabel={label}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  minHeight: 40,
                  width: "100%",
                  opacity: pressed && canOpen ? 0.55 : 1,
                })}
              >
                {showFace && model.agentRole && ui.TeammateAvatar ? (
                  <ui.TeammateAvatar role={model.agentRole} name={model.agentName ?? ""} size={22} />
                ) : null}
                <ui.Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={{ flexShrink: 1, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary }}
                >
                  {showFace && model.agentName ? `${model.agentName} ` : ""}
                  <ui.Text style={{ fontWeight: "600", color: theme.colors.text }}>{model.title}</ui.Text>
                </ui.Text>
              </ui.Pressable>
            );
          })}
        </ui.View>
      ) : null}
    </ui.View>
  );
}

export default ThreadUpdateRow;
