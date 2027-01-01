import { useMemo, useState } from "react";
import type { Issue, Project } from "@opensecond/api-types";
import { formatTaskStatusLabel } from "../../model.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, useTasksMobileHost, type TasksMobileHostBridge } from "../host.js";
import { threadRoomOf } from "../liveWork/agentWork.js";

/** Props for [`ProjectsScreen`]. */
export interface ProjectsScreenProps {
  readonly host?: TasksMobileHostBridge;
}

/** Mobile Projects list screen showing active and paused projects with open task counts and weekly velocity. */
export function ProjectsScreen({ host: hostOverride }: ProjectsScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, gone } = host;
  const [filter, setFilter] = useState<"active" | "all">("active");

  const projects = useMemo(() => {
    const list = state?.projects ?? [];
    return filter === "active" ? list.filter((p) => p.status === "active") : [...list];
  }, [state?.projects, filter]);

  const openCountByProject = useMemo(() => {
    const map = new Map<number, number>();
    for (const issue of state?.issues ?? []) {
      if (issue.pid == null || issue.kind === "finding" || gone.has(issue.id)) continue;
      if (issue.status === "done" || issue.status === "canceled") continue;
      map.set(issue.pid, (map.get(issue.pid) ?? 0) + 1);
    }
    return map;
  }, [state?.issues, gone]);

  const goalTitleById = useMemo(() => new Map((state?.goals ?? []).map((g) => [g.id, g.title])), [state?.goals]);

  const openProject = (project: Project): void => {
    openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.projectDetail, { id: project.id, name: project.name });
  };

  return (
    <ui.Screen testID="mobile-projects-screen" scroll>
      <ui.View style={{ gap: theme.spacing.md }}>
        <ui.Segmented
          options={[
            { value: "active", label: "Active" },
            { value: "all", label: "All projects" },
          ]}
          value={filter}
          onChange={(next) => setFilter(next as "active" | "all")}
          accessibilityLabel="Project filter"
        />

        {projects.length === 0 ? (
          <ui.Text tone="secondary">No projects found.</ui.Text>
        ) : (
          <ui.Section title="Projects" count={projects.length}>
            {projects.map((project) => {
              const openCount = openCountByProject.get(project.id) ?? 0;
              const goalTitle = project.goal != null ? goalTitleById.get(project.goal) : null;
              const subtitleParts: string[] = [`${openCount} open`, `${project.doneWeek} done this week`];
              if (goalTitle) subtitleParts.push(goalTitle);
              return (
                <ui.ListRow
                  key={project.id}
                  testID={`mobile-project-row-${project.id}`}
                  icon="folder-outline"
                  title={project.name}
                  subtitle={subtitleParts.join(" · ")}
                  trailing={project.deadline ? <ui.StageTag word={project.deadline} /> : undefined}
                  onPress={() => openProject(project)}
                />
              );
            })}
          </ui.Section>
        )}
      </ui.View>
    </ui.Screen>
  );
}

/** Props for [`ProjectDetailScreen`]. */
export interface ProjectDetailScreenProps {
  readonly projectId: number;
  readonly areaId?: number | null;
  readonly host?: TasksMobileHostBridge;
}

/** Mobile Project Detail screen showing areas, open tasks, findings, and quick task creation into the project. */
export function ProjectDetailScreen({ projectId, areaId = null, host: hostOverride }: ProjectDetailScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, gone, api } = host;

  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(areaId);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const project = useMemo(() => (state?.projects ?? []).find((p) => p.id === projectId), [state?.projects, projectId]);
  const areas = useMemo(() => (state?.areas ?? []).filter((a) => a.pid === projectId), [state?.areas, projectId]);

  const tasks = useMemo<Issue[]>(() => {
    return (state?.issues ?? []).filter((issue) => {
      if (issue.pid !== projectId || gone.has(issue.id)) return false;
      if (selectedAreaId != null && issue.area !== selectedAreaId) return false;
      return issue.status !== "canceled";
    });
  }, [state?.issues, projectId, selectedAreaId, gone]);

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== "done"), [tasks]);
  const doneTasks = useMemo(() => tasks.filter((t) => t.status === "done"), [tasks]);

  const addTask = (): void => {
    const clean = newTaskTitle.trim();
    if (!clean || creating) return;
    setCreating(true);
    setError(null);
    const runCreate = async (): Promise<void> => {
      if (host.onCreatePersonalTask) {
        await host.onCreatePersonalTask({ title: clean, projectId });
      } else {
        await api.tasks.create({ title: clean });
      }
      await host.refreshState?.();
    };
    runCreate()
      .then(() => {
        setNewTaskTitle("");
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not add task");
      })
      .finally(() => setCreating(false));
  };

  const openTask = (task: Issue): void => {
    const threadRoom = state ? threadRoomOf(task, state) : (task.threadRoom ?? null);
    if (host.onOpenTask) {
      host.onOpenTask(task.id, threadRoom);
      return;
    }
    openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: task.id, threadRoom });
  };

  return (
    <ui.Screen testID={`mobile-project-detail-${projectId}`} scroll>
      <ui.View style={{ gap: theme.spacing.md }}>
        <ui.View style={{ gap: theme.spacing.xs }}>
          <ui.Text variant="title" weight="700">
            {project?.name ?? `Project #${projectId}`}
          </ui.Text>
          {project ? (
            <ui.Text variant="footnote" tone="secondary">
              {`${openTasks.length} open · ${project.doneWeek} done this week${project.deadline ? ` · due ${project.deadline}` : ""}`}
            </ui.Text>
          ) : null}
        </ui.View>

        {areas.length > 0 ? (
          <ui.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ flexDirection: "row", gap: theme.spacing.xs }}
          >
            <ui.Chip label="All areas" selected={selectedAreaId === null} onPress={() => setSelectedAreaId(null)} />
            {areas.map((a) => (
              <ui.Chip
                key={a.id}
                label={a.name}
                selected={selectedAreaId === a.id}
                onPress={() => setSelectedAreaId((cur) => (cur === a.id ? null : a.id))}
              />
            ))}
          </ui.ScrollView>
        ) : null}

        <ui.View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
          <ui.TextInput
            testID="project-detail-add-task"
            value={newTaskTitle}
            onChangeText={setNewTaskTitle}
            placeholder="Add task to project…"
            placeholderTextColor={theme.colors.textTertiary}
            returnKeyType="done"
            onSubmitEditing={addTask}
            style={{
              flex: 1,
              fontSize: 15,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              backgroundColor: theme.colors.surface,
              color: theme.colors.text,
            }}
          />
          <ui.Button label="Add" loading={creating} disabled={creating || newTaskTitle.trim() === ""} onPress={addTask} />
        </ui.View>

        {error ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}

        {openTasks.length > 0 ? (
          <ui.Section title="Open work" count={openTasks.length}>
            {openTasks.map((task) => (
              <ui.ListRow
                key={task.id}
                testID={`project-task-row-${task.id}`}
                icon={task.status === "waiting" ? "alert-circle-outline" : "ellipse-outline"}
                title={task.title}
                subtitle={`${task.key} · ${formatTaskStatusLabel(task.status)}`}
                onPress={() => openTask(task)}
              />
            ))}
          </ui.Section>
        ) : (
          <ui.Text tone="secondary">No open tasks in this project.</ui.Text>
        )}

        {doneTasks.length > 0 ? (
          <ui.Section title="Recently done" count={doneTasks.length}>
            {doneTasks.slice(0, 10).map((task) => (
              <ui.ListRow key={task.id} icon="checkmark-circle" title={task.title} subtitle={task.key} onPress={() => openTask(task)} />
            ))}
          </ui.Section>
        ) : null}
      </ui.View>
    </ui.Screen>
  );
}

export default ProjectsScreen;
