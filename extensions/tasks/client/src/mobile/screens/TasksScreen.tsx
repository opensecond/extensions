import { useEffect, useMemo, useState } from "react";
import type { Day, Issue, Project, TaskView } from "@opensecond/api-types";
import { OWNER, taskKey } from "../../api.js";
import { formatTaskStatusLabel } from "../../model.js";
import {
  TASKS_MOBILE_ROUTE_IDS,
  openTasksMobileRoute,
  triggerHostHaptic,
  useTasksMobileHost,
  type TasksMobileHostBridge,
  type TasksMobileSheetAction,
} from "../host.js";
import { parseInstant, threadRoomOf } from "../liveWork/agentWork.js";

/** The four personal task segments on Mobile. */
export type PersonalView = "today" | "upcoming" | "anytime" | "done";

/** Segmented control options for personal task views. */
export const PERSONAL_VIEWS: readonly { readonly value: PersonalView; readonly label: string }[] = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "anytime", label: "Anytime" },
  { value: "done", label: "Done" },
];

/** Quick-add effort sizes for personal tasks. */
export const EFFORTS = ["S", "M", "L"] as const;

/** Union of effort sizes. */
export type Effort = (typeof EFFORTS)[number];

/** Day bucket in the Upcoming segment. */
export interface UpcomingDay {
  readonly day: Day;
  readonly label: string;
  readonly tasks: readonly Issue[];
}

/** Partitioned personal tasks across Today, Upcoming, and Anytime. */
export interface PersonalLists {
  readonly today: readonly Issue[];
  readonly upcoming: readonly UpcomingDay[];
  readonly anytime: readonly Issue[];
}

/** Compact deadline pill metadata for a personal task row. */
export interface DeadlinePill {
  readonly label: string;
  readonly tone: "warm" | "quiet";
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function parseDay(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

function daysFromToday(date: Date, now: Date): number {
  const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((startDate - startNow) / 86_400_000);
}

function formatShortDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ""}`.trim();
}

/** Returns `true` when `task` is owned personally by the human owner. */
export function isPersonalTask(task: Pick<Issue, "owner">): boolean {
  return task.owner === OWNER;
}

/** Resolves the effective calendar day of a personal task (`deadline`, else `due`, else `decideBy`). */
export function dayOfTask(task: Pick<Issue, "deadline" | "due" | "decideBy">): Day | null {
  return task.deadline ?? task.due ?? task.decideBy ?? null;
}

/** Formats a date `days` offset from `now` as `YYYY-MM-DD` in local time. */
export function dayAfter(days: number, now: Date = new Date()): Day {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const mm = String(at.getMonth() + 1).padStart(2, "0");
  const dd = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${mm}-${dd}`;
}

/** Formats today as `YYYY-MM-DD` in local time. */
export function todayDay(now: Date = new Date()): Day {
  return dayAfter(0, now);
}

const isOpenStatus = (task: Issue): boolean => task.status === "todo" || task.status === "working" || task.status === "waiting";
const byPriority = (a: Issue, b: Issue): number => (a.priority || 9) - (b.priority || 9) || a.id - b.id;

/** Filters top-level open personal tasks, excluding optimistically dismissed ids in `gone`. */
export function openPersonalTasks(issues: readonly Issue[] | null | undefined, gone: ReadonlySet<number> = new Set()): Issue[] {
  return (issues ?? []).filter((t) => isPersonalTask(t) && t.parent == null && isOpenStatus(t) && !gone.has(t.id));
}

/** Partitions open personal tasks into Today, Upcoming (grouped by day), and Anytime. */
export function personalLists(open: readonly Issue[], now: Date = new Date()): PersonalLists {
  const today: { task: Issue; days: number }[] = [];
  const later = new Map<Day, Issue[]>();
  const anytime: Issue[] = [];

  for (const task of open) {
    const date = parseDay(dayOfTask(task));
    const days = date ? daysFromToday(date, now) : null;
    if (task.today || (days !== null && days <= 0)) {
      today.push({ task, days: days ?? 0 });
    } else if (days !== null) {
      const day = dayAfter(days, now);
      later.set(day, [...(later.get(day) ?? []), task]);
    } else {
      anytime.push(task);
    }
  }

  return {
    today: today.sort((a, b) => a.days - b.days || byPriority(a.task, b.task)).map((t) => t.task),
    upcoming: [...later.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, tasks]) => {
        const d = parseDay(day);
        const diff = d ? daysFromToday(d, now) : 0;
        const label = !d
          ? day
          : diff === 1
            ? "Tomorrow"
            : diff < 7
              ? `${WEEKDAYS[d.getDay()] ?? ""} · ${formatShortDate(d)}`
              : formatShortDate(d);
        return { day, label, tasks: tasks.sort(byPriority) };
      }),
    anytime: anytime.sort(byPriority),
  };
}

/** Filters finished personal tasks, newest first. */
export function donePersonalTasks(tasks: readonly Issue[] | null | undefined): Issue[] {
  const doneAt = (t: Issue) => parseInstant(t.doneAt ?? t.updated)?.getTime() ?? 0;
  return (tasks ?? []).filter((t) => isPersonalTask(t) && t.status === "done").sort((a, b) => doneAt(b) - doneAt(a));
}

/** Computes a compact deadline badge (`Today`, `2d late`, `Tomorrow`, `Fri`, `12 Jan`), or `null`. */
export function deadlinePill(
  task: Pick<Issue, "status" | "deadline" | "due" | "decideBy" | "today">,
  now: Date = new Date(),
): DeadlinePill | null {
  if (task.status === "done") return null;
  const date = parseDay(dayOfTask(task));
  if (!date) return task.today ? { label: "Today", tone: "warm" } : null;
  const diff = daysFromToday(date, now);
  if (diff < 0) return { label: `${Math.abs(diff)}d late`, tone: "warm" };
  if (diff === 0) return { label: "Today", tone: "warm" };
  if (diff === 1) return { label: "Tomorrow", tone: "quiet" };
  if (diff < 7) return { label: WEEKDAYS[date.getDay()] ?? formatShortDate(date), tone: "quiet" };
  return { label: formatShortDate(date), tone: "quiet" };
}

/** Normalizes a task's effort badge to `S`, `M`, or `L` (`XL` maps to `L`). */
export function effortOf(task: Pick<Issue, "size">): Effort | null {
  const size = task.size?.trim().toUpperCase();
  if (!size) return null;
  if (size === "XL") return "L";
  return (EFFORTS as readonly string[]).includes(size) ? (size as Effort) : null;
}

/** Props for [`TasksScreen`]. */
export interface TasksScreenProps {
  readonly host?: TasksMobileHostBridge;
  readonly initialView?: PersonalView;
}

/**
 * Full Mobile Tasks list screen: Quick Add bar, Saved Views chips, Today / Upcoming / Anytime / Done segments,
 * search, tap-to-detail navigation, and complete / snooze / reschedule / archive actions.
 */
export function TasksScreen({ host: hostOverride, initialView = "today" }: TasksScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, gone, api } = host;

  const [view, setView] = useState<PersonalView>(initialView);
  const [selectedProject, setSelectedProject] = useState<number | null | "all">("all");
  const [savedViews, setSavedViews] = useState<readonly TaskView[]>([]);
  const [activeSavedView, setActiveSavedView] = useState<TaskView | null>(null);
  const [savedViewTasks, setSavedViewTasks] = useState<readonly Issue[] | null>(null);
  const [savedViewLoading, setSavedViewLoading] = useState(false);

  const [query, setQuery] = useState("");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickToday, setQuickToday] = useState(false);
  const [quickEffort, setQuickEffort] = useState<Effort | null>(null);
  const [quickProject, setQuickProject] = useState<number | null>(null);
  const [pickingProject, setPickingProject] = useState(false);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<Issue | null>(null);

  const [doneRemote, setDoneRemote] = useState<readonly Issue[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.tasks
      .listViews(controller.signal)
      .then((views) => {
        setSavedViews(views.filter((v) => v.pinned || v.builtin).slice(0, 6));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [api]);

  useEffect(() => {
    if (view !== "done") return undefined;
    const controller = new AbortController();
    api.tasks
      .list({ closed: true, owner: OWNER, limit: 100 }, controller.signal)
      .then((tasks) => setDoneRemote(tasks))
      .catch(() => undefined);
    return () => controller.abort();
  }, [api, view]);

  useEffect(() => {
    if (!activeSavedView) {
      setSavedViewTasks(null);
      return undefined;
    }
    const controller = new AbortController();
    setSavedViewLoading(true);
    api.tasks
      .query({ filter: activeSavedView.filter, limit: 80 }, controller.signal)
      .then((answer) => {
        setSavedViewTasks(answer.tasks);
      })
      .catch(() => {
        setSavedViewTasks([]);
      })
      .finally(() => {
        setSavedViewLoading(false);
      });
    return () => controller.abort();
  }, [api, activeSavedView]);

  const open = useMemo(() => openPersonalTasks(state?.issues, gone), [state?.issues, gone]);
  const lists = useMemo(() => personalLists(open), [open]);
  const doneList = useMemo(() => {
    const combined = [...doneRemote, ...(state?.issues ?? [])];
    const seen = new Set<number>();
    const deduped: Issue[] = [];
    for (const item of combined) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      deduped.push(item);
    }
    return donePersonalTasks(deduped);
  }, [doneRemote, state?.issues]);

  const activeProjects = useMemo(() => (state?.projects ?? []).filter((p): p is Project => p.status === "active"), [state?.projects]);
  const projectNameById = useMemo(() => new Map((state?.projects ?? []).map((p) => [p.id, p.name])), [state?.projects]);

  const anytimeProjects = useMemo(() => {
    const used = new Set(lists.anytime.flatMap((t) => (t.pid != null ? [t.pid] : [])));
    return (state?.projects ?? []).filter((p) => used.has(p.id));
  }, [lists.anytime, state?.projects]);

  const filteredSearch = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    return [...open, ...doneList].filter(
      (t) => t.title.toLowerCase().includes(needle) || t.key.toLowerCase().includes(needle) || taskKey(t.id).toLowerCase().includes(needle),
    );
  }, [query, open, doneList]);

  const handleRefresh = (): void => {
    if (!host.refreshState) return;
    setRefreshing(true);
    host
      .refreshState()
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };

  const openDetail = (task: Issue): void => {
    const threadRoom = state ? threadRoomOf(task, state) : (task.threadRoom ?? null);
    if (host.onOpenTask) {
      host.onOpenTask(task.id, threadRoom);
      return;
    }
    openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: task.id, threadRoom });
  };

  const toggleDone = (task: Issue): void => {
    triggerHostHaptic(host, "select");
    const nextDone = task.status !== "done";
    const run = async (): Promise<void> => {
      if (host.onMarkTaskDone) {
        await host.onMarkTaskDone(task.id, nextDone);
      } else {
        const threadRef = task.threadRoom ?? `task:${task.id}`;
        await api.tasks.updateThreadWork(threadRef, { status: nextDone ? "done" : "todo" });
        await host.refreshState?.();
      }
    };
    run().catch((err: unknown) => {
      setActionError(err instanceof Error ? err.message : "Could not update task");
    });
  };

  const rescheduleTask = (task: Issue, deadline: string | null): void => {
    const threadRef = task.threadRoom ?? `task:${task.id}`;
    api.tasks
      .updateThreadWork(threadRef, { deadline })
      .then(() => host.refreshState?.())
      .catch((err: unknown) => setActionError(err instanceof Error ? err.message : "Could not reschedule task"));
  };

  const snoozeTask = (task: Issue): void => {
    const until = dayAfter(7);
    const run = async (): Promise<void> => {
      if (host.onSnoozeTask) {
        await host.onSnoozeTask(task.id, until);
      } else {
        const threadRef = task.threadRoom ?? `task:${task.id}`;
        await api.tasks.updateThreadWork(threadRef, { deadline: until });
        await host.refreshState?.();
      }
    };
    run().catch((err: unknown) => setActionError(err instanceof Error ? err.message : "Could not snooze task"));
  };

  const archiveTask = (task: Issue): void => {
    const run = async (): Promise<void> => {
      if (host.onArchiveTask) {
        await host.onArchiveTask(task.id);
      } else {
        const threadRef = task.threadRoom ?? `task:${task.id}`;
        await api.tasks.updateThreadWork(threadRef, { status: "canceled" });
        await host.refreshState?.();
      }
    };
    run().catch((err: unknown) => setActionError(err instanceof Error ? err.message : "Could not archive task"));
  };

  const handleQuickAdd = (): void => {
    const clean = quickTitle.trim();
    if (!clean || creating) return;
    setActionError(null);
    if (host.queueMode && host.enqueueMutation) {
      Promise.resolve(
        host.enqueueMutation({
          kind: "task_create",
          text: clean,
          payload: {
            ...(quickProject != null ? { project: quickProject } : {}),
            ...(quickEffort ? { size: quickEffort } : {}),
            ...(quickToday ? { deadline: todayDay() } : {}),
          },
        }),
      )
        .then(() => {
          setQuickTitle("");
          setQuickToday(false);
          setQuickEffort(null);
          host.hostUi.notify({ title: "Task queued", body: `Will sync to ${host.homeName ?? "Home"}`, tone: "neutral" });
        })
        .catch(() => undefined);
      return;
    }

    setCreating(true);
    const runCreate = async (): Promise<void> => {
      if (host.onCreatePersonalTask) {
        await host.onCreatePersonalTask({
          title: clean,
          projectId: quickProject,
          size: quickEffort,
          deadline: quickToday ? todayDay() : null,
        });
      } else {
        const created = await api.tasks.create({ title: clean });
        if (quickToday || quickEffort) {
          await api.tasks.updateThreadWork(`task:${created.id}`, {
            owner: OWNER,
            ...(quickEffort ? { size: quickEffort } : {}),
            ...(quickToday ? { deadline: todayDay() } : {}),
          });
        }
      }
      await host.refreshState?.();
    };
    runCreate()
      .then(() => {
        setQuickTitle("");
        setQuickToday(false);
        setQuickEffort(null);
      })
      .catch((err: unknown) => {
        setActionError(err instanceof Error ? err.message : "Could not add task");
      })
      .finally(() => setCreating(false));
  };

  const renderTaskRow = (task: Issue) => {
    const pill = deadlinePill(task);
    const effort = effortOf(task);
    const proj = task.pid != null ? (projectNameById.get(task.pid) ?? task.project ?? null) : null;
    const subParts: string[] = [task.key];
    if (proj) subParts.push(proj);
    if (pill) subParts.push(pill.label);
    if (effort) subParts.push(effort);
    if (task.status !== "todo" && task.status !== "done") subParts.push(formatTaskStatusLabel(task.status));

    return (
      <ui.ListRow
        key={task.id}
        testID={`mobile-task-row-${task.id}`}
        icon={task.status === "done" ? "checkmark-circle" : "ellipse-outline"}
        title={task.title}
        subtitle={subParts.join(" · ")}
        onPress={() => openDetail(task)}
        onLongPress={() => setMenuFor(task)}
        trailing={
          <ui.View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ui.Pressable
              testID={`mobile-task-toggle-${task.id}`}
              onPress={() => toggleDone(task)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={task.status === "done" ? `Reopen ${task.title}` : `Complete ${task.title}`}
              style={({ pressed }) => ({ padding: 4, opacity: pressed ? 0.6 : 1 })}
            >
              <ui.Icon
                name={task.status === "done" ? "checkmark-circle" : "checkmark-circle-outline"}
                size={20}
                color={task.status === "done" ? theme.colors.done : theme.colors.textSecondary}
              />
            </ui.Pressable>
            <ui.Pressable
              testID={`mobile-task-menu-${task.id}`}
              onPress={() => setMenuFor(task)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`More actions for ${task.title}`}
              style={({ pressed }) => ({ padding: 4, opacity: pressed ? 0.6 : 1 })}
            >
              <ui.Icon name="ellipsis-horizontal" size={18} color={theme.colors.textTertiary} />
            </ui.Pressable>
          </ui.View>
        }
      />
    );
  };

  const menuActions: readonly TasksMobileSheetAction[] = menuFor
    ? [
        {
          label: menuFor.status === "done" ? "Mark open" : "Mark done",
          icon: "checkmark-circle-outline",
          onPress: () => toggleDone(menuFor),
        },
        { label: "Do today", icon: "today-outline", onPress: () => rescheduleTask(menuFor, todayDay()) },
        { label: "Tomorrow", icon: "sunny-outline", onPress: () => rescheduleTask(menuFor, dayAfter(1)) },
        { label: "Snooze to next week", icon: "moon-outline", onPress: () => snoozeTask(menuFor) },
        ...(menuFor.deadline ? [{ label: "Clear date", icon: "remove-circle-outline", onPress: () => rescheduleTask(menuFor, null) }] : []),
        { label: "Archive", icon: "archive-outline", destructive: true, dividerBefore: true, onPress: () => archiveTask(menuFor) },
      ]
    : [];

  const projectPickerActions: readonly TasksMobileSheetAction[] = [
    { label: "No project", icon: "remove-circle-outline", onPress: () => setQuickProject(null) },
    ...activeProjects.map((p) => ({ label: p.name, icon: "folder-outline", onPress: () => setQuickProject(p.id) })),
  ];

  const anytimeFiltered = selectedProject === "all" ? lists.anytime : lists.anytime.filter((t) => (t.pid ?? null) === selectedProject);

  return (
    <ui.Screen testID="mobile-tasks-screen" scroll refreshing={refreshing} onRefresh={handleRefresh}>
      <ui.View style={{ gap: theme.spacing.md }}>
        {/* Quick Add */}
        <ui.Card
          testID="tasks-quick-add"
          style={{
            gap: theme.spacing.sm,
            padding: theme.spacing.md,
            borderRadius: theme.radius.lg,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surface,
          }}
        >
          <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <ui.TextInput
              testID="tasks-quick-add-input"
              value={quickTitle}
              onChangeText={setQuickTitle}
              placeholder="Add a personal task…"
              placeholderTextColor={theme.colors.textTertiary}
              accessibilityLabel="Add a personal task"
              returnKeyType="done"
              onSubmitEditing={handleQuickAdd}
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
              testID="tasks-quick-add-submit"
              label="Add"
              loading={creating}
              disabled={creating || quickTitle.trim() === ""}
              onPress={handleQuickAdd}
            />
          </ui.View>

          <ui.View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: theme.spacing.xs }}>
            {activeProjects.length > 0 ? (
              <ui.Chip
                label={quickProject != null ? (projectNameById.get(quickProject) ?? "Project") : "Project"}
                icon="folder-outline"
                selected={quickProject != null}
                onPress={() => setPickingProject(true)}
              />
            ) : null}
            <ui.Chip label="Today" icon="today-outline" selected={quickToday} onPress={() => setQuickToday((v) => !v)} />
            {EFFORTS.map((e) => (
              <ui.Chip key={e} label={e} selected={quickEffort === e} onPress={() => setQuickEffort((cur) => (cur === e ? null : e))} />
            ))}
          </ui.View>
        </ui.Card>

        {/* Search box */}
        <ui.TextInput
          testID="tasks-search-input"
          value={query}
          onChangeText={setQuery}
          placeholder={`Search tasks (${taskKey(12)} or title)`}
          placeholderTextColor={theme.colors.textTertiary}
          accessibilityLabel="Search tasks"
          returnKeyType="search"
          autoCorrect={false}
          style={{
            fontSize: 15,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: theme.radius.pill,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surfaceL2,
            color: theme.colors.text,
          }}
        />

        {/* Saved Views chips */}
        {savedViews.length > 0 ? (
          <ui.ScrollView
            horizontal
            testID="tasks-saved-views"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ flexDirection: "row", gap: theme.spacing.xs }}
          >
            <ui.Chip label="Personal" selected={activeSavedView === null} onPress={() => setActiveSavedView(null)} />
            {savedViews.map((sv) => (
              <ui.Chip
                key={sv.id}
                label={`${sv.name} (${sv.count})`}
                selected={activeSavedView?.id === sv.id}
                onPress={() => setActiveSavedView((cur) => (cur?.id === sv.id ? null : sv))}
              />
            ))}
          </ui.ScrollView>
        ) : null}

        {actionError ? (
          <ui.Text variant="footnote" tone="danger">
            {actionError}
          </ui.Text>
        ) : null}

        {/* Search results / Saved View / Personal Segmented Views */}
        {filteredSearch !== null ? (
          filteredSearch.length > 0 ? (
            <ui.Section title="Search results" count={filteredSearch.length}>
              {filteredSearch.map(renderTaskRow)}
            </ui.Section>
          ) : (
            <ui.Text tone="secondary">{`No task matches "${query.trim()}".`}</ui.Text>
          )
        ) : activeSavedView !== null ? (
          savedViewLoading ? (
            <ui.Text tone="secondary">Loading saved view…</ui.Text>
          ) : (savedViewTasks ?? []).length > 0 ? (
            <ui.Section title={activeSavedView.name} count={savedViewTasks?.length ?? 0}>
              {(savedViewTasks ?? []).map(renderTaskRow)}
            </ui.Section>
          ) : (
            <ui.Text tone="secondary">{`No tasks in ${activeSavedView.name}.`}</ui.Text>
          )
        ) : (
          <>
            <ui.Segmented
              options={PERSONAL_VIEWS}
              value={view}
              onChange={(next) => setView(next as PersonalView)}
              accessibilityLabel="Tasks view"
            />

            {view === "today" ? (
              lists.today.length > 0 ? (
                <ui.Section title="Today" count={lists.today.length}>
                  {lists.today.map(renderTaskRow)}
                </ui.Section>
              ) : (
                <ui.Text tone="secondary">Nothing for today. Pull something in from Anytime when ready.</ui.Text>
              )
            ) : null}

            {view === "upcoming" ? (
              lists.upcoming.length > 0 ? (
                lists.upcoming.map((bucket) => (
                  <ui.Section key={bucket.day} title={bucket.label} count={bucket.tasks.length}>
                    {bucket.tasks.map(renderTaskRow)}
                  </ui.Section>
                ))
              ) : (
                <ui.Text tone="secondary">Nothing scheduled yet. Tasks with future dates gather here.</ui.Text>
              )
            ) : null}

            {view === "anytime" ? (
              <>
                {anytimeProjects.length > 0 ? (
                  <ui.ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ flexDirection: "row", gap: theme.spacing.xs }}
                  >
                    <ui.Chip label="All" selected={selectedProject === "all"} onPress={() => setSelectedProject("all")} />
                    {anytimeProjects.map((p) => (
                      <ui.Chip
                        key={p.id}
                        label={p.name}
                        selected={selectedProject === p.id}
                        onPress={() => setSelectedProject((cur) => (cur === p.id ? "all" : p.id))}
                      />
                    ))}
                    <ui.Chip
                      label="No project"
                      selected={selectedProject === null}
                      onPress={() => setSelectedProject((cur) => (cur === null ? "all" : null))}
                    />
                  </ui.ScrollView>
                ) : null}
                {anytimeFiltered.length > 0 ? (
                  <ui.Section title="Anytime" count={anytimeFiltered.length}>
                    {anytimeFiltered.map(renderTaskRow)}
                  </ui.Section>
                ) : (
                  <ui.Text tone="secondary">Your list is clear. Add something above whenever it comes to mind.</ui.Text>
                )}
              </>
            ) : null}

            {view === "done" ? (
              doneList.length > 0 ? (
                <ui.Section title="Done" count={doneList.length}>
                  {doneList.map(renderTaskRow)}
                </ui.Section>
              ) : (
                <ui.Text tone="secondary">Nothing finished yet.</ui.Text>
              )
            ) : null}
          </>
        )}
      </ui.View>

      <ui.ActionSheet visible={menuFor !== null} title={menuFor?.title} actions={menuActions} onClose={() => setMenuFor(null)} />
      <ui.ActionSheet
        visible={pickingProject}
        title="Pick a project"
        actions={projectPickerActions}
        onClose={() => setPickingProject(false)}
      />
    </ui.Screen>
  );
}

export default TasksScreen;
