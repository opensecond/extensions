import { useEffect, useState } from "react";
import type { Issue, TaskPage } from "@opensecond/api-types";
import { ASSISTANT, OWNER, STEP_STATE, taskKey } from "../../api.js";
import { formatTaskStatusLabel } from "../../model.js";
import { triggerHostHaptic, useTasksMobileHost, type TasksMobileHostBridge, type TasksMobileSheetAction } from "../host.js";
import { threadRoomOf, threadStateLabel } from "../liveWork/agentWork.js";
import { dayAfter, todayDay } from "./TasksScreen.js";

/** Props for [`TaskDetailScreen`]. */
export interface TaskDetailScreenProps {
  readonly taskId: number;
  readonly threadRoom?: number | null;
  readonly host?: TasksMobileHostBridge;
}

type SheetKind = null | "status" | "priority" | "due" | "assignee";

const PRIORITY_LABELS: Readonly<Record<number, string>> = {
  0: "None",
  1: "Urgent (P1)",
  2: "High (P2)",
  3: "Medium (P3)",
  4: "Low (P4)",
};

/**
 * Full Mobile Task Detail screen: brief, status / priority / due / assignee action sheets,
 * plan checklist, runs & artifacts, inline reply composer, and "Open thread chat".
 */
export function TaskDetailScreen({ taskId, threadRoom: initialThreadRoom = null, host: hostOverride }: TaskDetailScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, api } = host;

  const [page, setPage] = useState<TaskPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api.tasks
      .get(taskId, controller.signal)
      .then((res) => {
        setPage(res);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load task");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, taskId, refreshTick]);

  const fallbackIssue: Issue | undefined = state?.issues?.find((i) => i.id === taskId);
  const task: Issue | TaskPage | undefined = page ?? fallbackIssue;
  const resolvedThreadRoom = initialThreadRoom ?? (task && state ? threadRoomOf(task, state) : (task?.threadRoom ?? null));

  const reload = (): void => {
    setRefreshTick((t) => t + 1);
    host.refreshState?.().catch(() => undefined);
  };

  const applyWorkPatch = (patch: Parameters<typeof api.tasks.updateThreadWork>[1]): void => {
    if (mutating) return;
    setMutating(true);
    setError(null);
    const ref = resolvedThreadRoom ?? `task:${taskId}`;
    api.tasks
      .updateThreadWork(ref, patch)
      .then(() => {
        triggerHostHaptic(host, "select");
        reload();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not update task");
      })
      .finally(() => setMutating(false));
  };

  const sendReply = (): void => {
    const clean = replyText.trim();
    if (!clean || sending) return;
    setSending(true);
    setError(null);
    api.tasks
      .message(taskId, { text: clean }, resolvedThreadRoom)
      .then(() => {
        setReplyText("");
        triggerHostHaptic(host, "success");
        reload();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not send message");
      })
      .finally(() => setSending(false));
  };

  const openThreadChat = (): void => {
    if (resolvedThreadRoom == null) return;
    if (host.onOpenThread) {
      host.onOpenThread(resolvedThreadRoom, { push: true });
      return;
    }
    host.navigation.openRoute("Chat", { room: resolvedThreadRoom });
  };

  if (loading && !task) {
    return (
      <ui.Screen testID="mobile-task-detail-loading">
        {ui.Loading ? <ui.Loading label="Loading task…" /> : <ui.Text tone="secondary">Loading task…</ui.Text>}
      </ui.Screen>
    );
  }

  if (!task) {
    return (
      <ui.Screen testID="mobile-task-detail-missing">
        {ui.ErrorState ? (
          <ui.ErrorState message={error ?? `Task ${taskKey(taskId)} not found.`} onRetry={reload} />
        ) : (
          <ui.Text tone="danger">{error ?? `Task ${taskKey(taskId)} not found.`}</ui.Text>
        )}
      </ui.Screen>
    );
  }

  const planSteps = page?.fullPlan?.steps ?? [];
  const runs = page?.runs ?? [];
  const artifacts = page?.artifacts ?? task.artifacts ?? [];
  const enabledAgents = (state?.agents ?? []).filter((a) => a.enabled);

  const statusActions: readonly TasksMobileSheetAction[] = [
    { label: "To do", icon: "ellipse-outline", onPress: () => applyWorkPatch({ status: "todo" }) },
    { label: "Working", icon: "play-outline", onPress: () => applyWorkPatch({ status: "working" }) },
    { label: "Needs you", icon: "alert-circle-outline", onPress: () => applyWorkPatch({ status: "waiting" }) },
    { label: "Done", icon: "checkmark-circle-outline", onPress: () => applyWorkPatch({ status: "done" }) },
    {
      label: "Canceled",
      icon: "close-circle-outline",
      destructive: true,
      dividerBefore: true,
      onPress: () => applyWorkPatch({ status: "canceled" }),
    },
  ];

  const priorityActions: readonly TasksMobileSheetAction[] = [1, 2, 3, 4, 0].map((level) => ({
    label: PRIORITY_LABELS[level] ?? `P${level}`,
    onPress: () => applyWorkPatch({ priority: level }),
  }));

  const dueActions: readonly TasksMobileSheetAction[] = [
    { label: "Today", icon: "today-outline", onPress: () => applyWorkPatch({ deadline: todayDay() }) },
    { label: "Tomorrow", icon: "sunny-outline", onPress: () => applyWorkPatch({ deadline: dayAfter(1) }) },
    { label: "Next week", icon: "calendar-outline", onPress: () => applyWorkPatch({ deadline: dayAfter(7) }) },
    { label: "Clear due date", icon: "remove-circle-outline", dividerBefore: true, onPress: () => applyWorkPatch({ deadline: null }) },
  ];

  const assigneeActions: readonly TasksMobileSheetAction[] = [
    { label: "You (personal)", icon: "person-outline", onPress: () => applyWorkPatch({ owner: OWNER }) },
    { label: "Assistant", icon: "sparkles-outline", onPress: () => applyWorkPatch({ owner: ASSISTANT }) },
    ...enabledAgents.map((agent) => ({
      label: agent.name,
      icon: "person-circle-outline",
      onPress: () => applyWorkPatch({ owner: ASSISTANT }),
    })),
  ];

  const stateLabel = threadStateLabel(task);

  return (
    <ui.Screen testID={`mobile-task-detail-${task.id}`} scroll refreshing={loading} onRefresh={reload}>
      <ui.View style={{ gap: theme.spacing.md }}>
        {/* Header & title */}
        <ui.View style={{ gap: theme.spacing.xs }}>
          <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <ui.StageTag word={task.key} />
            <ui.Chip label={stateLabel} tone={task.status === "done" ? "success" : task.status === "waiting" ? "warn" : "accent"} />
          </ui.View>
          <ui.Text variant="title" weight="700">
            {task.title}
          </ui.Text>
          {task.body?.trim() ? (
            <ui.Text variant="body" tone="secondary">
              {task.body.trim()}
            </ui.Text>
          ) : null}
        </ui.View>

        {/* Primary thread CTA */}
        {resolvedThreadRoom != null ? (
          <ui.Button
            testID="task-detail-open-thread"
            label="Open thread chat"
            icon="chatbubbles-outline"
            variant="primary"
            block
            onPress={openThreadChat}
          />
        ) : null}

        {/* Metadata rows opening sheets */}
        <ui.Section title="Details">
          <ui.ListRow
            testID="task-detail-status-row"
            icon="flag-outline"
            title="Status"
            subtitle={formatTaskStatusLabel(task.status)}
            onPress={() => setSheet("status")}
          />
          <ui.ListRow
            testID="task-detail-priority-row"
            icon="flame-outline"
            title="Priority"
            subtitle={PRIORITY_LABELS[task.priority ?? 0] ?? `P${task.priority}`}
            onPress={() => setSheet("priority")}
          />
          <ui.ListRow
            testID="task-detail-due-row"
            icon="calendar-outline"
            title="Due date"
            subtitle={task.deadline ?? task.due ?? "None"}
            onPress={() => setSheet("due")}
          />
          <ui.ListRow
            testID="task-detail-assignee-row"
            icon="person-outline"
            title="Assignee"
            subtitle={task.agent ?? (task.owner === OWNER ? "You" : "Assistant")}
            onPress={() => setSheet("assignee")}
          />
        </ui.Section>

        {/* Plan checklist */}
        {planSteps.length > 0 ? (
          <ui.Section
            title="Plan"
            count={planSteps.length}
            footer={page?.fullPlan?.summary ? `${page.fullPlan.summary.done} of ${page.fullPlan.summary.total} steps complete` : undefined}
          >
            {planSteps.map((step) => {
              const isDone = step.state === STEP_STATE.done;
              const isBlocked = step.state === STEP_STATE.blocked;
              const icon = isDone
                ? "checkmark-circle"
                : step.state === STEP_STATE.doing
                  ? "play-circle-outline"
                  : isBlocked
                    ? "alert-circle-outline"
                    : "ellipse-outline";
              return (
                <ui.ListRow
                  key={step.id}
                  testID={`task-detail-plan-step-${step.id}`}
                  icon={icon}
                  title={step.title}
                  subtitle={step.note ?? (isBlocked && step.blockedReason ? step.blockedReason : step.state)}
                />
              );
            })}
          </ui.Section>
        ) : null}

        {/* Artifacts */}
        {artifacts.length > 0 ? (
          <ui.Section title="Artifacts" count={artifacts.length}>
            {artifacts.map((art, idx) => (
              <ui.ListRow
                key={`${art.url}-${idx}`}
                testID={`task-detail-artifact-${idx}`}
                icon={art.kind === "link" ? "link-outline" : "reader-outline"}
                title={art.name}
                subtitle={art.caption ?? art.kind}
                onPress={() => {
                  if (/^https?:\/\//i.test(art.url)) {
                    host.hostUi.openExternal(art.url).catch(() => undefined);
                  } else {
                    host.navigation.openRoute("File", { path: art.url, name: art.name, kind: art.kind });
                  }
                }}
              />
            ))}
          </ui.Section>
        ) : null}

        {/* Runs */}
        {runs.length > 0 ? (
          <ui.Section title="Runs" count={runs.length}>
            {runs.slice(0, 8).map((run) => (
              <ui.ListRow
                key={run.id}
                testID={`task-detail-run-${run.id}`}
                icon="terminal-outline"
                title={run.asked?.trim() || `Run #${run.id}`}
                subtitle={run.answer?.trim() || run.account || (run.ended ? "Finished" : "Running")}
              />
            ))}
          </ui.Section>
        ) : null}

        {/* Inline follow-up composer */}
        <ui.Card
          style={{
            gap: theme.spacing.sm,
            padding: theme.spacing.md,
            borderRadius: theme.radius.lg,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surface,
          }}
        >
          <ui.Text variant="footnote" tone="secondary" weight="600">
            Follow up or steer
          </ui.Text>
          <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <ui.TextInput
              testID="task-detail-reply-input"
              value={replyText}
              onChangeText={setReplyText}
              placeholder="Write an update or instruction…"
              placeholderTextColor={theme.colors.textTertiary}
              returnKeyType="send"
              onSubmitEditing={sendReply}
              style={{
                flex: 1,
                fontSize: 15,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: theme.radius.md,
                borderWidth: 1,
                borderColor: theme.colors.borderDefault,
                backgroundColor: theme.colors.background,
                color: theme.colors.text,
              }}
            />
            <ui.Button
              testID="task-detail-reply-send"
              label="Send"
              loading={sending}
              disabled={sending || replyText.trim() === ""}
              onPress={sendReply}
            />
          </ui.View>
        </ui.Card>

        {error ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}
      </ui.View>

      <ui.ActionSheet visible={sheet === "status"} title="Change status" actions={statusActions} onClose={() => setSheet(null)} />
      <ui.ActionSheet visible={sheet === "priority"} title="Set priority" actions={priorityActions} onClose={() => setSheet(null)} />
      <ui.ActionSheet visible={sheet === "due"} title="Set due date" actions={dueActions} onClose={() => setSheet(null)} />
      <ui.ActionSheet visible={sheet === "assignee"} title="Assign task" actions={assigneeActions} onClose={() => setSheet(null)} />
    </ui.Screen>
  );
}

export default TaskDetailScreen;
