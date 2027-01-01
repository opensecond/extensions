import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { ASSISTANT, OWNER, STEP_STATE, taskKey } from "../../api.js";
import { formatTaskStatusLabel } from "../../model.js";
import { triggerHostHaptic, useTasksMobileHost } from "../host.js";
import { threadRoomOf, threadStateLabel } from "../liveWork/agentWork.js";
import { dayAfter, todayDay } from "./TasksScreen.js";
const PRIORITY_LABELS = {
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
export function TaskDetailScreen({ taskId, threadRoom: initialThreadRoom = null, host: hostOverride }) {
    const host = useTasksMobileHost(hostOverride);
    const { ui, theme, state, api } = host;
    const [page, setPage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [sheet, setSheet] = useState(null);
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
            .catch((err) => {
            if (!controller.signal.aborted) {
                setError(err instanceof Error ? err.message : "Could not load task");
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [api, taskId, refreshTick]);
    const fallbackIssue = state?.issues?.find((i) => i.id === taskId);
    const task = page ?? fallbackIssue;
    const resolvedThreadRoom = initialThreadRoom ?? (task && state ? threadRoomOf(task, state) : (task?.threadRoom ?? null));
    const reload = () => {
        setRefreshTick((t) => t + 1);
        host.refreshState?.().catch(() => undefined);
    };
    const applyWorkPatch = (patch) => {
        if (mutating)
            return;
        setMutating(true);
        setError(null);
        const ref = resolvedThreadRoom ?? `task:${taskId}`;
        api.tasks
            .updateThreadWork(ref, patch)
            .then(() => {
            triggerHostHaptic(host, "select");
            reload();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not update task");
        })
            .finally(() => setMutating(false));
    };
    const sendReply = () => {
        const clean = replyText.trim();
        if (!clean || sending)
            return;
        setSending(true);
        setError(null);
        api.tasks
            .message(taskId, { text: clean }, resolvedThreadRoom)
            .then(() => {
            setReplyText("");
            triggerHostHaptic(host, "success");
            reload();
        })
            .catch((err) => {
            setError(err instanceof Error ? err.message : "Could not send message");
        })
            .finally(() => setSending(false));
    };
    const openThreadChat = () => {
        if (resolvedThreadRoom == null)
            return;
        if (host.onOpenThread) {
            host.onOpenThread(resolvedThreadRoom, { push: true });
            return;
        }
        host.navigation.openRoute("Chat", { room: resolvedThreadRoom });
    };
    if (loading && !task) {
        return (_jsx(ui.Screen, { testID: "mobile-task-detail-loading", children: ui.Loading ? _jsx(ui.Loading, { label: "Loading task\u2026" }) : _jsx(ui.Text, { tone: "secondary", children: "Loading task\u2026" }) }));
    }
    if (!task) {
        return (_jsx(ui.Screen, { testID: "mobile-task-detail-missing", children: ui.ErrorState ? (_jsx(ui.ErrorState, { message: error ?? `Task ${taskKey(taskId)} not found.`, onRetry: reload })) : (_jsx(ui.Text, { tone: "danger", children: error ?? `Task ${taskKey(taskId)} not found.` })) }));
    }
    const planSteps = page?.fullPlan?.steps ?? [];
    const runs = page?.runs ?? [];
    const artifacts = page?.artifacts ?? task.artifacts ?? [];
    const enabledAgents = (state?.agents ?? []).filter((a) => a.enabled);
    const statusActions = [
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
    const priorityActions = [1, 2, 3, 4, 0].map((level) => ({
        label: PRIORITY_LABELS[level] ?? `P${level}`,
        onPress: () => applyWorkPatch({ priority: level }),
    }));
    const dueActions = [
        { label: "Today", icon: "today-outline", onPress: () => applyWorkPatch({ deadline: todayDay() }) },
        { label: "Tomorrow", icon: "sunny-outline", onPress: () => applyWorkPatch({ deadline: dayAfter(1) }) },
        { label: "Next week", icon: "calendar-outline", onPress: () => applyWorkPatch({ deadline: dayAfter(7) }) },
        { label: "Clear due date", icon: "remove-circle-outline", dividerBefore: true, onPress: () => applyWorkPatch({ deadline: null }) },
    ];
    const assigneeActions = [
        { label: "You (personal)", icon: "person-outline", onPress: () => applyWorkPatch({ owner: OWNER }) },
        { label: "Assistant", icon: "sparkles-outline", onPress: () => applyWorkPatch({ owner: ASSISTANT }) },
        ...enabledAgents.map((agent) => ({
            label: agent.name,
            icon: "person-circle-outline",
            onPress: () => applyWorkPatch({ owner: ASSISTANT }),
        })),
    ];
    const stateLabel = threadStateLabel(task);
    return (_jsxs(ui.Screen, { testID: `mobile-task-detail-${task.id}`, scroll: true, refreshing: loading, onRefresh: reload, children: [_jsxs(ui.View, { style: { gap: theme.spacing.md }, children: [_jsxs(ui.View, { style: { gap: theme.spacing.xs }, children: [_jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.StageTag, { word: task.key }), _jsx(ui.Chip, { label: stateLabel, tone: task.status === "done" ? "success" : task.status === "waiting" ? "warn" : "accent" })] }), _jsx(ui.Text, { variant: "title", weight: "700", children: task.title }), task.body?.trim() ? (_jsx(ui.Text, { variant: "body", tone: "secondary", children: task.body.trim() })) : null] }), resolvedThreadRoom != null ? (_jsx(ui.Button, { testID: "task-detail-open-thread", label: "Open thread chat", icon: "chatbubbles-outline", variant: "primary", block: true, onPress: openThreadChat })) : null, _jsxs(ui.Section, { title: "Details", children: [_jsx(ui.ListRow, { testID: "task-detail-status-row", icon: "flag-outline", title: "Status", subtitle: formatTaskStatusLabel(task.status), onPress: () => setSheet("status") }), _jsx(ui.ListRow, { testID: "task-detail-priority-row", icon: "flame-outline", title: "Priority", subtitle: PRIORITY_LABELS[task.priority ?? 0] ?? `P${task.priority}`, onPress: () => setSheet("priority") }), _jsx(ui.ListRow, { testID: "task-detail-due-row", icon: "calendar-outline", title: "Due date", subtitle: task.deadline ?? task.due ?? "None", onPress: () => setSheet("due") }), _jsx(ui.ListRow, { testID: "task-detail-assignee-row", icon: "person-outline", title: "Assignee", subtitle: task.agent ?? (task.owner === OWNER ? "You" : "Assistant"), onPress: () => setSheet("assignee") })] }), planSteps.length > 0 ? (_jsx(ui.Section, { title: "Plan", count: planSteps.length, footer: page?.fullPlan?.summary ? `${page.fullPlan.summary.done} of ${page.fullPlan.summary.total} steps complete` : undefined, children: planSteps.map((step) => {
                            const isDone = step.state === STEP_STATE.done;
                            const isBlocked = step.state === STEP_STATE.blocked;
                            const icon = isDone
                                ? "checkmark-circle"
                                : step.state === STEP_STATE.doing
                                    ? "play-circle-outline"
                                    : isBlocked
                                        ? "alert-circle-outline"
                                        : "ellipse-outline";
                            return (_jsx(ui.ListRow, { testID: `task-detail-plan-step-${step.id}`, icon: icon, title: step.title, subtitle: step.note ?? (isBlocked && step.blockedReason ? step.blockedReason : step.state) }, step.id));
                        }) })) : null, artifacts.length > 0 ? (_jsx(ui.Section, { title: "Artifacts", count: artifacts.length, children: artifacts.map((art, idx) => (_jsx(ui.ListRow, { testID: `task-detail-artifact-${idx}`, icon: art.kind === "link" ? "link-outline" : "reader-outline", title: art.name, subtitle: art.caption ?? art.kind, onPress: () => {
                                if (/^https?:\/\//i.test(art.url)) {
                                    host.hostUi.openExternal(art.url).catch(() => undefined);
                                }
                                else {
                                    host.navigation.openRoute("File", { path: art.url, name: art.name, kind: art.kind });
                                }
                            } }, `${art.url}-${idx}`))) })) : null, runs.length > 0 ? (_jsx(ui.Section, { title: "Runs", count: runs.length, children: runs.slice(0, 8).map((run) => (_jsx(ui.ListRow, { testID: `task-detail-run-${run.id}`, icon: "terminal-outline", title: run.asked?.trim() || `Run #${run.id}`, subtitle: run.answer?.trim() || run.account || (run.ended ? "Finished" : "Running") }, run.id))) })) : null, _jsxs(ui.Card, { style: {
                            gap: theme.spacing.sm,
                            padding: theme.spacing.md,
                            borderRadius: theme.radius.lg,
                            borderWidth: 1,
                            borderColor: theme.colors.borderDefault,
                            backgroundColor: theme.colors.surface,
                        }, children: [_jsx(ui.Text, { variant: "footnote", tone: "secondary", weight: "600", children: "Follow up or steer" }), _jsxs(ui.View, { style: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }, children: [_jsx(ui.TextInput, { testID: "task-detail-reply-input", value: replyText, onChangeText: setReplyText, placeholder: "Write an update or instruction\u2026", placeholderTextColor: theme.colors.textTertiary, returnKeyType: "send", onSubmitEditing: sendReply, style: {
                                            flex: 1,
                                            fontSize: 15,
                                            paddingHorizontal: 12,
                                            paddingVertical: 10,
                                            borderRadius: theme.radius.md,
                                            borderWidth: 1,
                                            borderColor: theme.colors.borderDefault,
                                            backgroundColor: theme.colors.background,
                                            color: theme.colors.text,
                                        } }), _jsx(ui.Button, { testID: "task-detail-reply-send", label: "Send", loading: sending, disabled: sending || replyText.trim() === "", onPress: sendReply })] })] }), error ? (_jsx(ui.Text, { variant: "footnote", tone: "danger", children: error })) : null] }), _jsx(ui.ActionSheet, { visible: sheet === "status", title: "Change status", actions: statusActions, onClose: () => setSheet(null) }), _jsx(ui.ActionSheet, { visible: sheet === "priority", title: "Set priority", actions: priorityActions, onClose: () => setSheet(null) }), _jsx(ui.ActionSheet, { visible: sheet === "due", title: "Set due date", actions: dueActions, onClose: () => setSheet(null) }), _jsx(ui.ActionSheet, { visible: sheet === "assignee", title: "Assign task", actions: assigneeActions, onClose: () => setSheet(null) })] }));
}
export default TaskDetailScreen;
