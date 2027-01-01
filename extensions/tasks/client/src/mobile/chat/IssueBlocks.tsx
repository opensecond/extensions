import type { ReactNode } from "react";
import type { Decision, TaskStatus } from "@opensecond/api-types";
import { resolveTasksMobileTheme, useOptionalTasksMobileHost, type ResolvedTasksMobileTheme, type TasksMobileUiKit } from "../host.js";

/** Structured payload for the `issue_card` message block kind. */
export interface IssueCardBlockData {
  readonly taskId: number;
  readonly key: string;
  readonly title: string;
  readonly body?: string | null;
  readonly status: TaskStatus;
  readonly assigneeAgentId?: string | null;
  readonly agentName?: string | null;
  readonly threadRoom?: number | null;
  readonly channelId?: number | null;
  readonly isRunning?: boolean | null;
  readonly decision?: Decision | null;
}

/** Single item inside an `issue_list` message block. */
export interface IssueListItemData {
  readonly taskId: number;
  readonly key: string;
  readonly title: string;
  readonly status: TaskStatus;
  readonly assigneeAgentId?: string | null;
  readonly agentName?: string | null;
  readonly threadRoom?: number | null;
  readonly channelId?: number | null;
  readonly isRunning?: boolean | null;
}

/** Structured payload for the `issue_list` message block kind. */
export interface IssueListBlockData {
  readonly title?: string | null;
  readonly items: readonly IssueListItemData[];
}

/** Structured payload for the `issue_duplicate` message block kind. */
export interface IssueDuplicateBlockData {
  readonly candidateText: string;
  readonly existingTaskId: number;
  readonly existingKey: string;
  readonly existingTitle: string;
  readonly existingStatus: TaskStatus;
  readonly existingAssigneeAgentId?: string | null;
  readonly existingAgentName?: string | null;
  readonly existingThreadRoom?: number | null;
  readonly sourceRoomId?: number | null;
  readonly sourceMessageId?: number | null;
  readonly resolvedAction?: string | null;
  readonly createdTaskId?: number | null;
  readonly createdKey?: string | null;
}

/** Structured payload for the `how_tasks_work` onboarding/explainer block kind. */
export interface HowTasksWorkBlockData {
  readonly title?: string | null;
  readonly summary?: string | null;
  readonly steps?: readonly string[] | null;
  readonly ctaLabel?: string | null;
}

function statusMeta(
  status: TaskStatus,
  isRunning: boolean | null | undefined,
  theme: ResolvedTasksMobileTheme,
): { readonly dot: string; readonly label: string; readonly text: string } {
  if (status === "waiting") return { dot: theme.warm.ringNeeds, label: "needs you", text: theme.warm.waitingInk };
  if (status === "working" && isRunning === true) {
    return { dot: theme.warm.ringMoving, label: "working", text: theme.colors.textSecondary };
  }
  if (status === "working") {
    return { dot: theme.warm.ringUpNext, label: "paused", text: theme.colors.textSecondary };
  }
  if (status === "done") return { dot: theme.colors.textTertiary, label: "done", text: theme.colors.textTertiary };
  if (status === "canceled") return { dot: theme.colors.textTertiary, label: "archived", text: theme.colors.textTertiary };
  return { dot: theme.warm.ringUpNext, label: "up next", text: theme.colors.textSecondary };
}

/** Props for [`IssueCardBlockView`]. */
export interface IssueCardBlockViewProps {
  readonly ui?: TasksMobileUiKit;
  readonly block: IssueCardBlockData;
  readonly onOpen?: (taskId: number, key: string, threadRoom: number | null) => void;
  readonly onPickOption?: (taskId: number, threadRoom: number | null, choice: string) => void;
}

/** Inline `issue_card` message block rendered inside `# issues` and source chats. */
export function IssueCardBlockView({ ui: uiProp, block, onOpen, onPickOption }: IssueCardBlockViewProps) {
  const host = useOptionalTasksMobileHost();
  const ui = uiProp ?? host?.ui;
  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);
  const meta = statusMeta(block.status, block.isRunning, theme);
  const options =
    block.status === "waiting" && block.decision?.options?.length ? block.decision.options : block.status === "waiting" ? ["Done"] : [];
  const recommended = block.decision?.recommend ?? 0;

  return (
    <ui.View
      testID={`issue-card-${block.taskId}`}
      style={{
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 4,
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.borderDefault,
      }}
    >
      <ui.Pressable
        onPress={onOpen ? () => onOpen(block.taskId, block.key, block.threadRoom ?? null) : undefined}
        accessibilityRole={onOpen ? "button" : undefined}
        accessibilityLabel={`${block.key}, ${meta.label}, ${block.title}`}
        style={({ pressed }) => (pressed && onOpen ? { opacity: 0.72 } : undefined)}
      >
        <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <ui.View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: meta.dot }} />
          <ui.Text numberOfLines={1} style={{ flex: 1, fontSize: 13, lineHeight: 17, fontWeight: "600", color: meta.text }}>
            {`${block.key}, ${meta.label}`}
          </ui.Text>
          {ui.TeammateAvatar ? (
            <ui.TeammateAvatar name={block.agentName ?? "Main"} role={block.assigneeAgentId ?? "lead"} size={28} />
          ) : block.agentName ? (
            <ui.StageTag word={block.agentName} />
          ) : null}
        </ui.View>
        <ui.Text style={{ fontSize: 17, lineHeight: 22, fontWeight: "600", marginTop: 2, color: theme.colors.text }}>{block.title}</ui.Text>
        {block.decision?.question?.trim() || block.body?.trim() ? (
          <ui.Text style={{ fontSize: 15, lineHeight: 21, marginTop: 2, color: theme.colors.textSecondary }}>
            {block.status === "waiting" && block.decision?.question?.trim() ? block.decision.question.trim() : block.body?.trim()}
          </ui.Text>
        ) : null}
      </ui.Pressable>

      {options.length > 0 && onPickOption ? (
        <ui.View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          {options.map((opt, idx) => {
            const primary = idx === recommended;
            return (
              <ui.Pressable
                key={opt}
                testID={`issue-card-opt-${block.taskId}-${idx}`}
                onPress={() => onPickOption(block.taskId, block.threadRoom ?? null, opt)}
                accessibilityRole="button"
                accessibilityLabel={opt}
                style={({ pressed }) => ({
                  flex: 1,
                  height: 44,
                  borderRadius: theme.radius.pill,
                  borderWidth: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  backgroundColor: primary ? (pressed ? theme.warm.sunPressed : theme.warm.sun) : theme.colors.surfaceL2,
                  borderColor: primary ? "transparent" : theme.colors.borderDefault,
                })}
              >
                <ui.Text
                  numberOfLines={1}
                  style={{ fontSize: 15, lineHeight: 19, fontWeight: "600", color: primary ? theme.warm.sunInk : theme.colors.text }}
                >
                  {opt}
                </ui.Text>
              </ui.Pressable>
            );
          })}
        </ui.View>
      ) : null}
    </ui.View>
  );
}

/** Props for [`IssueListBlockView`]. */
export interface IssueListBlockViewProps {
  readonly ui?: TasksMobileUiKit;
  readonly block: IssueListBlockData;
  readonly onOpen?: (taskId: number, key: string, threadRoom: number | null) => void;
}

/** Inline `issue_list` message block rendered in `# issues`. */
export function IssueListBlockView({ ui: uiProp, block, onOpen }: IssueListBlockViewProps) {
  const host = useOptionalTasksMobileHost();
  const ui = uiProp ?? host?.ui;
  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);

  return (
    <ui.View
      testID="issue-list-block"
      style={{
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 4,
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.borderDefault,
      }}
    >
      {block.title?.trim() ? (
        <ui.Text variant="footnote" tone="secondary" style={{ fontWeight: "600", marginBottom: 4 }}>
          {block.title.trim()}
        </ui.Text>
      ) : null}
      {block.items.map((item, idx) => {
        const meta = statusMeta(item.status, item.isRunning, theme);
        return (
          <ui.Pressable
            key={`${item.taskId}-${idx}`}
            testID={`issue-list-item-${item.taskId}`}
            onPress={onOpen ? () => onOpen(item.taskId, item.key, item.threadRoom ?? null) : undefined}
            accessibilityRole={onOpen ? "button" : undefined}
            accessibilityLabel={`${item.title}, ${item.key}, ${meta.label}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 11,
              minHeight: 50,
              paddingVertical: 8,
              borderTopWidth: idx > 0 ? 1 : 0,
              borderTopColor: theme.colors.borderDefault,
              opacity: pressed && onOpen ? 0.72 : 1,
            })}
          >
            <ui.View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: meta.dot }} />
            <ui.View style={{ flex: 1, minWidth: 0 }}>
              <ui.Text numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: theme.colors.text }}>
                {item.title}
              </ui.Text>
              <ui.Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 17, marginTop: 1, color: theme.colors.textSecondary }}>
                {`${item.key}, ${meta.label}`}
              </ui.Text>
            </ui.View>
            {ui.TeammateAvatar ? (
              <ui.TeammateAvatar name={item.agentName ?? "Main"} role={item.assigneeAgentId ?? "lead"} size={30} />
            ) : item.agentName ? (
              <ui.StageTag word={item.agentName} />
            ) : null}
          </ui.Pressable>
        );
      })}
    </ui.View>
  );
}

/** Props for [`IssueDuplicateBlockView`]. */
export interface IssueDuplicateBlockViewProps {
  readonly ui?: TasksMobileUiKit;
  readonly messageId: number;
  readonly block: IssueDuplicateBlockData;
  readonly onResolve?: (messageId: number, action: "merge" | "create_new") => void;
}

/** Inline `issue_duplicate` check prompt rendered in `# issues`. */
export function IssueDuplicateBlockView({ ui: uiProp, messageId, block, onResolve }: IssueDuplicateBlockViewProps) {
  const host = useOptionalTasksMobileHost();
  const ui = uiProp ?? host?.ui;
  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);
  const settled = Boolean(block.resolvedAction);

  return (
    <ui.View
      testID={`issue-duplicate-${messageId}`}
      style={{
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 4,
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.borderDefault,
      }}
    >
      <ui.Text style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: theme.warm.waitingInk }}>
        {`Matches ${block.existingKey}`}
      </ui.Text>
      <ui.Text style={{ fontSize: 17, lineHeight: 22, fontWeight: "600", marginTop: 2, color: theme.colors.text }}>
        {block.existingTitle}
      </ui.Text>
      {settled ? (
        <ui.Text style={{ fontSize: 15, lineHeight: 21, marginTop: 2, color: theme.colors.textSecondary }}>
          {block.resolvedAction === "merged"
            ? `Added to ${block.existingKey}.`
            : block.createdKey
              ? `Created ${block.createdKey}.`
              : "Created a new issue."}
        </ui.Text>
      ) : onResolve ? (
        <ui.View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          <ui.Pressable
            testID={`issue-dup-same-${messageId}`}
            onPress={() => onResolve(messageId, "merge")}
            accessibilityRole="button"
            accessibilityLabel="Same thing"
            style={({ pressed }) => ({
              flex: 1,
              height: 44,
              borderRadius: theme.radius.pill,
              borderWidth: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 14,
              backgroundColor: pressed ? theme.warm.sunPressed : theme.warm.sun,
              borderColor: "transparent",
            })}
          >
            <ui.Text style={{ fontSize: 15, lineHeight: 19, fontWeight: "600", color: theme.warm.sunInk }}>Same thing</ui.Text>
          </ui.Pressable>
          <ui.Pressable
            testID={`issue-dup-new-${messageId}`}
            onPress={() => onResolve(messageId, "create_new")}
            accessibilityRole="button"
            accessibilityLabel="It is new"
            style={({ pressed }) => ({
              flex: 1,
              height: 44,
              borderRadius: theme.radius.pill,
              borderWidth: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 14,
              backgroundColor: pressed ? theme.colors.surfaceL3 : theme.colors.surfaceL2,
              borderColor: theme.colors.borderDefault,
            })}
          >
            <ui.Text style={{ fontSize: 15, lineHeight: 19, fontWeight: "600", color: theme.colors.text }}>It is new</ui.Text>
          </ui.Pressable>
        </ui.View>
      ) : null}
    </ui.View>
  );
}

/** Props for [`HowTasksWorkBlockView`]. */
export interface HowTasksWorkBlockViewProps {
  readonly ui?: TasksMobileUiKit;
  readonly block?: HowTasksWorkBlockData | null;
  readonly onOpenTasks?: () => void;
}

const DEFAULT_HOW_TASKS_STEPS = [
  "Capture personal tasks in Tasks or track team bugs in # issues.",
  "Every tracked issue gets a finish-line board card and its own thread.",
  "Questions and high-stakes approvals gather in Needs you so nothing slips.",
] as const;

/** Inline `how_tasks_work` guide block rendered in onboarding or help chat turns. */
export function HowTasksWorkBlockView({ ui: uiProp, block, onOpenTasks }: HowTasksWorkBlockViewProps) {
  const host = useOptionalTasksMobileHost();
  const ui = uiProp ?? host?.ui;
  if (!ui) return null;
  const theme = resolveTasksMobileTheme(ui.theme);
  const title = block?.title?.trim() || "How tasks & issues work";
  const summary = block?.summary?.trim() || "Keep personal follow-ups and agent-driven threads organized in one workspace.";
  const steps = block?.steps && block.steps.length > 0 ? block.steps : DEFAULT_HOW_TASKS_STEPS;

  return (
    <ui.Card
      testID="how-tasks-work-block"
      style={{
        borderWidth: 1,
        borderRadius: theme.radius.lg,
        padding: theme.spacing.md,
        gap: theme.spacing.sm,
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.borderDefault,
      }}
    >
      <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
        <ui.Icon name="checkbox-outline" size={18} color={theme.colors.accent} />
        <ui.Text variant="headline">{title}</ui.Text>
      </ui.View>
      <ui.Text variant="footnote" tone="secondary">
        {summary}
      </ui.Text>
      <ui.View style={{ gap: theme.spacing.xs }}>
        {steps.map((step, idx) => (
          <ui.View key={`${idx}-${step}`} style={{ flexDirection: "row", alignItems: "flex-start", gap: theme.spacing.sm }}>
            <ui.Text variant="footnote" weight="600" style={{ color: theme.colors.accent }}>
              {`${idx + 1}.`}
            </ui.Text>
            <ui.Text variant="footnote" style={{ flex: 1, color: theme.colors.text }}>
              {step}
            </ui.Text>
          </ui.View>
        ))}
      </ui.View>
      {onOpenTasks ? (
        <ui.View style={{ alignSelf: "flex-start", marginTop: theme.spacing.xs }}>
          <ui.Button label={block?.ctaLabel?.trim() || "Open Tasks"} variant="secondary" onPress={onOpenTasks} />
        </ui.View>
      ) : null}
    </ui.Card>
  );
}

/** Context passed into [`renderTasksMobileMessageBlock`]. */
export interface TasksMobileMessageBlockRenderContext {
  readonly ui: TasksMobileUiKit;
  readonly messageId?: number;
  readonly onOpenIssue?: (taskId: number, key: string, threadRoom: number | null) => void;
  readonly onPickIssueOption?: (taskId: number, threadRoom: number | null, choice: string) => void;
  readonly onResolveDuplicate?: (messageId: number, action: "merge" | "create_new") => void;
  readonly onOpenTasks?: () => void;
}

/** Renders any of the 4 Tasks message block kinds (`issue_card`, `issue_list`, `issue_duplicate`, `how_tasks_work`). */
export function renderTasksMobileMessageBlock(kind: string, payload: unknown, context: TasksMobileMessageBlockRenderContext): ReactNode {
  if (kind === "issue_card" && payload && typeof payload === "object") {
    return (
      <IssueCardBlockView
        ui={context.ui}
        block={payload as IssueCardBlockData}
        onOpen={context.onOpenIssue}
        onPickOption={context.onPickIssueOption}
      />
    );
  }
  if (kind === "issue_list" && payload && typeof payload === "object") {
    return <IssueListBlockView ui={context.ui} block={payload as IssueListBlockData} onOpen={context.onOpenIssue} />;
  }
  if (kind === "issue_duplicate" && payload && typeof payload === "object") {
    return (
      <IssueDuplicateBlockView
        ui={context.ui}
        messageId={context.messageId ?? 0}
        block={payload as IssueDuplicateBlockData}
        onResolve={context.onResolveDuplicate}
      />
    );
  }
  if (kind === "how_tasks_work") {
    return (
      <HowTasksWorkBlockView
        ui={context.ui}
        block={payload && typeof payload === "object" ? payload : null}
        onOpenTasks={context.onOpenTasks}
      />
    );
  }
  return null;
}
