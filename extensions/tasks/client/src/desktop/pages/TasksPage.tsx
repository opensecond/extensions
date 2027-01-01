import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { Issue, TaskStatus, TaskView } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { formatTaskStatusLabel, getTaskStatusTone } from "../../model.js";
import { applyLiveOverlayToIssue, useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, TasksDesktopIcon } from "../icons.js";
import { DesktopBadge, DesktopButton, DesktopEmptyState, DesktopPageHeader, DesktopSegmentedControl } from "../primitives.js";
import {
  DESKTOP_INPUT_STYLE,
  DESKTOP_PAGE_STYLE,
  DESKTOP_SELECT_STYLE,
  TASKS_TOKENS,
  addDaysIso,
  deadlineLabel,
  nextMondayIso,
  todayIsoDay,
  upcomingDayLabel,
} from "../theme.js";

export type TasksOwnerTab = "owner" | "assistant" | "all";
export type TasksLens = "today" | "upcoming" | "anytime" | "done";

export interface TasksPageProps {
  readonly initialViewId?: string;
  readonly initialOwner?: TasksOwnerTab;
  readonly host?: TasksDesktopHostBridge;
  readonly onSelectTask?: (taskId: number) => void;
}

const LENS_VALUES: readonly TasksLens[] = ["today", "upcoming", "anytime", "done"];

function parseLens(id: string | undefined): TasksLens | null {
  if (!id) return null;
  return (LENS_VALUES as readonly string[]).includes(id) ? (id as TasksLens) : null;
}

function isClosed(issue: Pick<Issue, "status" | "section">): boolean {
  return issue.status === "done" || issue.status === "canceled" || issue.section === "done" || issue.section === "archived";
}

function taskDayOf(issue: Pick<Issue, "deadline" | "due" | "decideBy">): string | null {
  return issue.deadline ?? issue.due ?? issue.decideBy ?? null;
}

/**
 * Full Desktop Tasks page: owner/assistant/all tabs, saved views filter bar, search & natural-language
 * query parse, Today/Upcoming/Anytime/Done sections, quick-create, and complete/snooze/delete controls.
 */
export function TasksPage({ initialViewId, initialOwner = "owner", host: hostProp, onSelectTask }: TasksPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);
  const today = todayIsoDay();

  const [ownerTab, setOwnerTab] = useState<TasksOwnerTab>(initialOwner);
  const [lens, setLens] = useState<TasksLens>(() => parseLens(initialViewId) ?? "today");
  const [savedViews, setSavedViews] = useState<readonly TaskView[]>(() => state.taskViews ?? []);
  const [activeSavedViewId, setActiveSavedViewId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [parsedHint, setParsedHint] = useState<string | null>(null);
  const [remoteTasks, setRemoteTasks] = useState<readonly Issue[] | null>(null);
  const [overrides, setOverrides] = useState<Record<number, Partial<Issue>>>({});
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<number>>(() => new Set());
  const [localCreated, setLocalCreated] = useState<readonly Issue[]>([]);

  // Quick-add draft state
  const [quickTitle, setQuickTitle] = useState("");
  const [quickDueChoice, setQuickDueChoice] = useState<"today" | "tomorrow" | "next_week" | "none">("today");
  const [quickPriority, setQuickPriority] = useState("2");
  const [creating, setCreating] = useState(false);

  // Save current filter as view
  const [savingView, setSavingView] = useState(false);
  const [newViewName, setNewViewName] = useState("");

  useEffect(() => {
    if (state.taskViews && state.taskViews.length > 0) {
      setSavedViews(state.taskViews);
    }
  }, [state.taskViews]);

  const loadTasks = useCallback(async () => {
    if (isPreview || !api) return;
    try {
      const [openList, viewsList] = await Promise.all([
        api.tasks.list({
          ...(ownerTab !== "all" ? { owner: ownerTab } : {}),
          ...(lens === "done" ? { closed: true } : { status: ["todo", "working", "waiting"] }),
          ...(state.activeSpaceId && state.activeSpaceId > 1 ? { spaceId: state.activeSpaceId } : {}),
          limit: 200,
        }),
        api.tasks.listViews().catch(() => savedViews),
      ]);
      setRemoteTasks(openList);
      setSavedViews(viewsList);
    } catch {
      // Fall back cleanly to host state snapshot.
    }
  }, [api, isPreview, lens, ownerTab, savedViews, state.activeSpaceId]);

  useEffect(() => {
    loadTasks().catch(() => undefined);
  }, [loadTasks]);

  const handleParseQuery = async () => {
    const q = searchQuery.trim();
    if (!q || isPreview || !api) return;
    try {
      const parsed = await api.tasks.parse(q, true);
      const chipLabels = parsed.chips.map((c) => c.label).filter(Boolean);
      setParsedHint(chipLabels.length > 0 ? chipLabels.join(" · ") : `Parsed filter for "${q}"`);
    } catch {
      setParsedHint(null);
    }
  };

  const mergedTasks = useMemo(() => {
    const liveMap = state.taskLiveById ?? {};
    const base = remoteTasks ?? state.issues ?? [];
    const seen = new Set<number>();
    const out: Issue[] = [];

    for (const raw of [...localCreated, ...base, ...(state.issues ?? [])]) {
      if (seen.has(raw.id) || deletedIds.has(raw.id)) continue;
      seen.add(raw.id);
      const withLive = applyLiveOverlayToIssue(raw, liveMap[raw.id]);
      const ov = overrides[raw.id];
      const task = ov ? { ...withLive, ...ov } : withLive;
      if (task.parent) continue;
      if (ownerTab === "owner" && task.owner !== "owner") continue;
      if (ownerTab === "assistant" && task.owner !== "assistant") continue;
      out.push(task);
    }

    const q = searchQuery.trim().toLowerCase();
    const activeView = activeSavedViewId ? savedViews.find((v) => String(v.id) === activeSavedViewId) : null;
    const viewFilter = activeView?.filter;

    return out.filter((task) => {
      if (q) {
        const hay = `${task.key} ${task.title} ${task.body ?? ""} ${task.project ?? ""} ${task.agent ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (viewFilter?.facets && viewFilter.facets.length > 0) {
        for (const facet of viewFilter.facets) {
          if (facet.facet === "status" && facet.values.length > 0 && !facet.values.includes(task.status)) {
            return false;
          }
          if (facet.facet === "project" && facet.values.length > 0 && !facet.values.includes(String(task.pid ?? ""))) {
            return false;
          }
        }
      }
      if (viewFilter?.text?.trim()) {
        const fText = viewFilter.text.trim().toLowerCase();
        const hay = `${task.key} ${task.title} ${task.body ?? ""}`.toLowerCase();
        if (!hay.includes(fText)) return false;
      }
      return true;
    });
  }, [
    activeSavedViewId,
    deletedIds,
    localCreated,
    overrides,
    ownerTab,
    remoteTasks,
    savedViews,
    searchQuery,
    state.issues,
    state.taskLiveById,
  ]);

  const buckets = useMemo(() => {
    const todayList: Issue[] = [];
    const upcomingMap = new Map<string, Issue[]>();
    const anytime: Issue[] = [];
    const done: Issue[] = [];

    for (const task of mergedTasks) {
      if (isClosed(task)) {
        if (task.section !== "archived" && task.status !== "canceled") done.push(task);
        continue;
      }
      const day = taskDayOf(task);
      if (task.today || (day && day <= today)) {
        todayList.push(task);
      } else if (day) {
        const list = upcomingMap.get(day);
        if (list) list.push(task);
        else upcomingMap.set(day, [task]);
      } else {
        anytime.push(task);
      }
    }

    const byPriority = (a: Issue, b: Issue) => (a.priority || 9) - (b.priority || 9) || a.title.localeCompare(b.title);
    todayList.sort((a, b) => (taskDayOf(a) ?? today).localeCompare(taskDayOf(b) ?? today) || byPriority(a, b));
    anytime.sort(byPriority);
    done.sort((a, b) => (b.doneAt ?? b.updated).localeCompare(a.doneAt ?? a.updated));
    const upcoming = [...upcomingMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, items]) => ({ day, items: items.sort(byPriority) }));

    return { today: todayList, upcoming, anytime, done };
  }, [mergedTasks, today]);

  const upcomingCount = useMemo(() => buckets.upcoming.reduce((sum, g) => sum + g.items.length, 0), [buckets.upcoming]);

  const openTask = (task: Issue) => {
    if (onSelectTask) {
      onSelectTask(task.id);
    } else {
      actions.navigate("tasks.detail", { taskId: task.id });
    }
  };

  const handleQuickCreate = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || creating) return;
    setCreating(true);
    const dueDay =
      quickDueChoice === "today"
        ? today
        : quickDueChoice === "tomorrow"
          ? addDaysIso(today, 1)
          : quickDueChoice === "next_week"
            ? nextMondayIso(today)
            : null;
    const targetOwner: "owner" | "assistant" = ownerTab === "assistant" ? "assistant" : "owner";
    const prio = Number.parseInt(quickPriority, 10) || 2;

    try {
      if (isPreview || !api) {
        const nextId = Math.max(900, ...mergedTasks.map((t) => t.id)) + 1;
        const created: Issue = {
          id: nextId,
          key: `T-${nextId}`,
          title,
          owner: targetOwner,
          status: "todo",
          section: "not_started",
          priority: prio,
          due: dueDay,
          today: dueDay === today,
          updated: new Date().toISOString(),
        };
        setLocalCreated((prev) => [created, ...prev]);
        actions.patchLocalState?.((prev) => ({ issues: [created, ...(prev.issues ?? [])] }));
        ui.notify({ title: `Added "${title}"`, tone: "success" });
      } else if (actions.applySettings) {
        await actions.applySettings({ taskCreate: title });
        await actions.refreshState?.();
        await loadTasks();
        ui.notify({ title: `Added "${title}"`, tone: "success" });
      } else {
        await api.tasks.create({ title, ...(dueDay ? { due: dueDay } : {}) });
        await actions.refreshState?.();
        await loadTasks();
        ui.notify({ title: `Added "${title}"`, tone: "success" });
      }
      setQuickTitle("");
    } catch (err) {
      ui.notify({ title: "Could not create task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setCreating(false);
    }
  };

  const toggleComplete = async (task: Issue) => {
    const nextStatus: TaskStatus = isClosed(task) ? "todo" : "done";
    setOverrides((prev) => ({
      ...prev,
      [task.id]: {
        ...prev[task.id],
        status: nextStatus,
        section: nextStatus === "done" ? "done" : "not_started",
        doneAt: nextStatus === "done" ? new Date().toISOString() : null,
      },
    }));

    if (isPreview || !api) {
      ui.notify({ title: nextStatus === "done" ? `Completed "${task.title}"` : `Reopened "${task.title}"`, tone: "success" });
      return;
    }

    try {
      const ref = task.threadRoom != null ? String(task.threadRoom) : `task:${task.id}`;
      await api.tasks.updateThreadWork(ref, { status: nextStatus });
      await actions.refreshState?.();
    } catch (err) {
      ui.notify({ title: "Could not update task", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    }
  };

  const snoozeTask = async (task: Issue, mode: "tomorrow" | "next_week") => {
    const nextDay = mode === "tomorrow" ? addDaysIso(today, 1) : nextMondayIso(today);
    setOverrides((prev) => ({
      ...prev,
      [task.id]: { ...prev[task.id], due: nextDay, today: false },
    }));
    if (!isPreview && api) {
      try {
        const ref = task.threadRoom != null ? String(task.threadRoom) : `task:${task.id}`;
        await api.tasks.updateThreadWork(ref, { deadline: nextDay, today: false });
        await actions.refreshState?.();
      } catch {
        // Optimistic update stays visible.
      }
    }
    ui.notify({ title: `Snoozed to ${deadlineLabel(nextDay, today)}`, tone: "neutral" });
  };

  const deleteTask = async (task: Issue) => {
    const confirmed = await ui.confirm({
      title: `Cancel "${task.title}"?`,
      message: "This moves the task out of your active list.",
      confirmLabel: "Cancel task",
      destructive: true,
    });
    if (!confirmed && !isPreview) return;

    setDeletedIds((prev) => new Set([...prev, task.id]));
    if (!isPreview && api) {
      try {
        const ref = task.threadRoom != null ? String(task.threadRoom) : `task:${task.id}`;
        await api.tasks.updateThreadWork(ref, { status: "canceled" });
        await actions.refreshState?.();
      } catch {
        // Keep dismissed locally.
      }
    }
    ui.notify({ title: `Removed "${task.title}"`, tone: "neutral" });
  };

  const handleCreateSavedView = async () => {
    const name = newViewName.trim();
    if (!name) return;
    const filter = {
      facets: [
        {
          facet: "status",
          values: lens === "done" ? ["done"] : ["todo", "working", "waiting"],
        },
      ],
      ...(searchQuery.trim() ? { text: searchQuery.trim() } : {}),
    };
    if (isPreview || !api) {
      const localView: TaskView = {
        id: `local-${Date.now()}`,
        name,
        filter,
        builtin: false,
        count: 0,
        pinned: false,
        position: savedViews.length,
      };
      setSavedViews((prev) => [...prev, localView]);
      setActiveSavedViewId(String(localView.id));
    } else {
      try {
        const created = await api.tasks.createView({ name, filter });
        setSavedViews((prev) => [...prev, created]);
        setActiveSavedViewId(String(created.id));
      } catch (err) {
        ui.notify({ title: "Could not save view", body: err instanceof Error ? err.message : undefined, tone: "danger" });
      }
    }
    setNewViewName("");
    setSavingView(false);
  };

  const renderTaskRow = (task: Issue) => {
    const closed = isClosed(task);
    const day = taskDayOf(task);
    const overdue = Boolean(day && day < today && !closed);
    const tone = getTaskStatusTone(task.status);

    return (
      <div
        key={task.id}
        data-testid={`task-row-${task.id}`}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 12px",
          borderRadius: RADII.md,
          border: `1px solid ${TASKS_TOKENS.borderLight}`,
          backgroundColor: TASKS_TOKENS.cardBg,
        }}
      >
        <button
          type="button"
          aria-label={closed ? `Reopen ${task.title}` : `Complete ${task.title}`}
          data-testid={`task-toggle-${task.id}`}
          onClick={() => {
            toggleComplete(task).catch(() => undefined);
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 20,
            height: 20,
            borderRadius: RADII.full,
            border: `1.5px solid ${closed ? TASKS_TOKENS.success : TASKS_TOKENS.borderHeavy}`,
            backgroundColor: closed ? TASKS_TOKENS.success : "transparent",
            color: TASKS_TOKENS.bg,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {closed ? <TasksDesktopIcon name="check" size={12} color={TASKS_TOKENS.bg} /> : null}
        </button>

        <button
          type="button"
          data-testid={`task-open-${task.id}`}
          onClick={() => openTask(task)}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            gap: 2,
            minWidth: 0,
            flex: 1,
            border: "none",
            background: "transparent",
            padding: 0,
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
            <span style={{ fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>{task.key}</span>
            <span
              style={{
                fontWeight: 600,
                color: closed ? TASKS_TOKENS.textFaint : TASKS_TOKENS.text,
                textDecoration: closed ? "line-through" : "none",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {task.title}
            </span>
          </div>
          {task.live?.doing || task.project || task.action ? (
            <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
              {[task.project, task.live?.doing ?? task.action].filter(Boolean).join(" · ")}
            </div>
          ) : null}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {day ? (
            <DesktopBadge tone={overdue ? "danger" : day === today ? "warn" : "neutral"}>{deadlineLabel(day, today)}</DesktopBadge>
          ) : null}
          {task.status !== "todo" ? <DesktopBadge tone={tone}>{formatTaskStatusLabel(task.status)}</DesktopBadge> : null}
          {task.agent ? <AvatarBadge name={task.agent} seed={task.assigneeAgentId ?? task.agent} size={22} /> : null}
          {!closed ? (
            <>
              <DesktopButton
                variant="ghost"
                ariaLabel={`Snooze ${task.title} to tomorrow`}
                testId={`task-snooze-${task.id}`}
                onClick={() => {
                  snoozeTask(task, "tomorrow").catch(() => undefined);
                }}
              >
                <TasksDesktopIcon name="clock" size={13} />
              </DesktopButton>
              <DesktopButton
                variant="ghost"
                ariaLabel={`Remove ${task.title}`}
                testId={`task-delete-${task.id}`}
                onClick={() => {
                  deleteTask(task).catch(() => undefined);
                }}
              >
                <TasksDesktopIcon name="trash" size={13} />
              </DesktopButton>
            </>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div data-testid="tasks-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title="Tasks"
        subtitle="Personal tasks, teammate runs, and saved views"
        icon="list-checks"
        left={
          <DesktopSegmentedControl<TasksOwnerTab>
            ariaLabel="Task owner"
            testId="tasks-owner-tabs"
            value={ownerTab}
            onChange={setOwnerTab}
            options={[
              { value: "owner", label: "Mine" },
              { value: "assistant", label: "Teammates" },
              { value: "all", label: "All" },
            ]}
          />
        }
        right={
          <>
            <DesktopButton variant="secondary" icon="columns" onClick={() => actions.navigate("tasks.issues")}>
              Issues board
            </DesktopButton>
            <DesktopButton
              variant="primary"
              icon="plus"
              testId="tasks-launcher-btn"
              onClick={() => actions.openTaskLauncher?.({ mode: "create", owner: ownerTab === "assistant" ? "assistant" : "owner" })}
            >
              New task
            </DesktopButton>
          </>
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 960, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          {/* Lenses + Search + Saved Views */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <DesktopSegmentedControl<TasksLens>
              ariaLabel="Tasks view"
              testId="tasks-lens-tabs"
              value={lens}
              onChange={(next) => {
                setLens(next);
                setActiveSavedViewId(null);
              }}
              options={[
                { value: "today", label: `Today (${buckets.today.length})` },
                { value: "upcoming", label: `Upcoming (${upcomingCount})` },
                { value: "anytime", label: `Anytime (${buckets.anytime.length})` },
                { value: "done", label: `Done (${buckets.done.length})` },
              ]}
            />

            <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 240px", maxWidth: 360 }}>
              <div style={{ position: "relative", flex: 1 }}>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setParsedHint(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleParseQuery().catch(() => undefined);
                    }
                  }}
                  placeholder="Search or filter tasks…"
                  aria-label="Search tasks"
                  data-testid="tasks-search-input"
                  style={DESKTOP_INPUT_STYLE}
                />
              </div>
              {searchQuery.trim() ? (
                <DesktopButton
                  variant="secondary"
                  icon="sparkles"
                  onClick={() => {
                    handleParseQuery().catch(() => undefined);
                  }}
                >
                  Parse
                </DesktopButton>
              ) : null}
            </div>
          </div>

          {parsedHint ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "6px 12px",
                borderRadius: RADII.md,
                backgroundColor: TASKS_TOKENS.infoSoft,
                color: TASKS_TOKENS.info,
                fontSize: TYPOGRAPHY.caption.fontSize,
              }}
            >
              <span>{parsedHint}</span>
              <button
                type="button"
                onClick={() => setParsedHint(null)}
                style={{ border: "none", background: "transparent", color: "inherit", cursor: "pointer" }}
              >
                <TasksDesktopIcon name="x" size={14} />
              </button>
            </div>
          ) : null}

          {/* Saved Views bar */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 600, color: TASKS_TOKENS.textFaint }}>Saved views:</span>
            {savedViews.map((sv) => {
              const idStr = String(sv.id);
              const active = activeSavedViewId === idStr;
              return (
                <DesktopButton
                  key={idStr}
                  variant={active ? "primary" : "secondary"}
                  onClick={() => setActiveSavedViewId(active ? null : idStr)}
                >
                  {sv.name}
                </DesktopButton>
              );
            })}
            {savingView ? (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input
                  type="text"
                  value={newViewName}
                  onChange={(e) => setNewViewName(e.target.value)}
                  placeholder="View name"
                  style={{ ...DESKTOP_INPUT_STYLE, width: 150, height: 28 }}
                />
                <DesktopButton
                  variant="primary"
                  onClick={() => {
                    handleCreateSavedView().catch(() => undefined);
                  }}
                >
                  Save
                </DesktopButton>
                <DesktopButton variant="ghost" onClick={() => setSavingView(false)}>
                  Cancel
                </DesktopButton>
              </div>
            ) : (
              <DesktopButton variant="ghost" icon="plus" onClick={() => setSavingView(true)}>
                Save view
              </DesktopButton>
            )}
          </div>

          {/* Quick-create bar */}
          <form
            onSubmit={(e) => {
              handleQuickCreate(e).catch(() => undefined);
            }}
            data-testid="tasks-quick-add"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
              padding: 10,
              borderRadius: RADII.lg,
              border: `1px solid ${TASKS_TOKENS.border}`,
              backgroundColor: TASKS_TOKENS.surface,
            }}
          >
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Quick add a task… (press Enter)"
              aria-label="New task title"
              data-testid="tasks-quick-add-input"
              style={{ ...DESKTOP_INPUT_STYLE, flex: "1 1 240px", backgroundColor: TASKS_TOKENS.bg }}
            />
            <select
              aria-label="Due preset"
              value={quickDueChoice}
              onChange={(e) => setQuickDueChoice(e.target.value as "today" | "tomorrow" | "next_week" | "none")}
              style={DESKTOP_SELECT_STYLE}
            >
              <option value="today">Today</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="next_week">Next week</option>
              <option value="none">Anytime</option>
            </select>
            <select
              aria-label="Priority"
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value)}
              style={DESKTOP_SELECT_STYLE}
            >
              <option value="1">Urgent</option>
              <option value="2">High</option>
              <option value="3">Medium</option>
              <option value="4">Low</option>
            </select>
            <DesktopButton type="submit" variant="primary" disabled={!quickTitle.trim() || creating} testId="tasks-quick-add-submit">
              {creating ? "Adding…" : "Add"}
            </DesktopButton>
          </form>

          {/* Task Sections */}
          {lens === "today" ? (
            buckets.today.length === 0 ? (
              <DesktopEmptyState
                icon="sun"
                title="A clear day"
                description="Nothing is due today. Add a task above or pull one in from Anytime."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>{buckets.today.map(renderTaskRow)}</div>
            )
          ) : lens === "upcoming" ? (
            buckets.upcoming.length === 0 ? (
              <DesktopEmptyState
                icon="calendar"
                title="Nothing scheduled ahead"
                description="Give a task a future due date and it appears here grouped by day."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: SPACING.md }}>
                {buckets.upcoming.map((group) => (
                  <section key={group.day} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <h2 style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 700, color: TASKS_TOKENS.textMuted }}>
                      {upcomingDayLabel(group.day, today)} · {group.day}
                    </h2>
                    {group.items.map(renderTaskRow)}
                  </section>
                ))}
              </div>
            )
          ) : lens === "anytime" ? (
            buckets.anytime.length === 0 ? (
              <DesktopEmptyState icon="list" title="Backlog is clear" description="Open tasks without a date appear here." />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>{buckets.anytime.map(renderTaskRow)}</div>
            )
          ) : buckets.done.length === 0 ? (
            <DesktopEmptyState icon="check-circle" title="Nothing finished yet" description="Completed tasks appear here." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>{buckets.done.map(renderTaskRow)}</div>
          )}
        </div>
      </div>
    </div>
  );
}
