import { useMemo, useState } from "react";
import type { AreaTree, Project, SettingsRequest } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import {
  DesktopBadge,
  DesktopButton,
  DesktopCard,
  DesktopEmptyState,
  DesktopModal,
  DesktopPageHeader,
  DesktopSegmentedControl,
  ProgressRing,
  type DesktopTone,
} from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, formatShortDay } from "../theme.js";

export interface ProjectsPageProps {
  readonly host?: TasksDesktopHostBridge;
  readonly onSelectProject?: (projectId: number) => void;
}

const PRIORITY_META: Readonly<Record<number, { readonly label: string; readonly tone: DesktopTone }>> = {
  1: { label: "Urgent", tone: "danger" },
  2: { label: "High", tone: "warn" },
  3: { label: "Medium", tone: "info" },
  4: { label: "Low", tone: "neutral" },
  0: { label: "None", tone: "neutral" },
};

const HEALTH_META: Readonly<Record<"on_track" | "at_risk" | "late", { readonly label: string; readonly tone: DesktopTone }>> = {
  on_track: { label: "On track", tone: "success" },
  at_risk: { label: "At risk", tone: "warn" },
  late: { label: "Late", tone: "danger" },
};

function openFindingsForProject(areas: readonly AreaTree[], projectId: number): number {
  return areas
    .filter((a) => a.pid === projectId)
    .reduce((sum, a) => sum + (a.findings?.notLanded ?? 0) + (a.findings?.partly ?? 0) + (a.findings?.unchecked ?? 0), 0);
}

/** Projects directory with Active/Paused/Archived filters, health, deadlines, areas preview, and pause/resume/archive controls. */
export function ProjectsPage({ host: hostProp, onSelectProject }: ProjectsPageProps) {
  const { ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused" | "archived">("active");
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<"deliverable" | "ongoing">("deliverable");
  const [newPriority, setNewPriority] = useState("2");
  const [newDeadline, setNewDeadline] = useState("");
  const [newHard, setNewHard] = useState(false);
  const [newAreaName, setNewAreaName] = useState("");

  const projects = useMemo(() => state.projects ?? [], [state.projects]);
  const areas = useMemo(() => state.areas ?? [], [state.areas]);
  const goals = useMemo(() => state.goals ?? [], [state.goals]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter((p) => (statusFilter === "all" ? true : p.status === statusFilter))
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .sort((a, b) => (a.priority || 99) - (b.priority || 99) || a.id - b.id);
  }, [projects, query, statusFilter]);

  const openProject = (projectId: number) => {
    if (onSelectProject) onSelectProject(projectId);
    else actions.navigate("tasks.project-detail", { projectId });
  };

  const applyProjectChange = async (change: NonNullable<SettingsRequest["projectSet"]>, toastTitle: string) => {
    if (isPreview || !actions.applySettings) {
      actions.patchLocalState?.((prev) => ({
        projects: (prev.projects ?? []).map((p) =>
          p.id === change.id
            ? {
                ...p,
                ...(change.status !== undefined ? { status: change.status as Project["status"] } : {}),
                ...(change.pausedUntil !== undefined ? { pausedUntil: change.pausedUntil } : {}),
                ...(change.priority !== undefined ? { priority: change.priority ?? p.priority } : {}),
                ...(change.deadline !== undefined ? { deadline: change.deadline } : {}),
              }
            : p,
        ),
      }));
      ui.notify({ title: toastTitle, tone: "success" });
      return;
    }
    try {
      await actions.applySettings({ projectSet: change });
      await actions.refreshState?.();
      ui.notify({ title: toastTitle, tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not update project", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    }
  };

  const handleCreateProject = async () => {
    const cleanName = newName.trim();
    if (!cleanName) return;
    const priorityNum = Number.parseInt(newPriority, 10) || 2;

    if (isPreview || !actions.sendMessage) {
      const nextId = Math.max(20, ...projects.map((p) => p.id)) + 1;
      const created: Project = {
        id: nextId,
        name: cleanName,
        goal: goals[0]?.id ?? null,
        priority: priorityNum,
        kind: newKind,
        deadline: newKind === "deliverable" && newDeadline ? newDeadline : null,
        hard: newKind === "deliverable" && newDeadline ? newHard : false,
        status: "active",
        open: 0,
        doneWeek: 0,
        health: "on_track",
        hoursLeft: 4,
      };
      const nextArea: AreaTree | null = newAreaName.trim()
        ? {
            id: Date.now(),
            pid: nextId,
            name: newAreaName.trim(),
            status: "active",
            state: "not_started",
            counts: { done: 0, working: 0, needsYou: 0, notStarted: 0, total: 0 },
            questions: [],
            findings: { total: 0, landed: 0, partly: 0, notLanded: 0, superseded: 0, unchecked: 0, open: 0, unlanded: [] },
            tree: [],
          }
        : null;
      actions.patchLocalState?.((prev) => ({
        projects: [...(prev.projects ?? []), created],
        ...(nextArea ? { areas: [...(prev.areas ?? []), nextArea] } : {}),
      }));
      ui.notify({ title: `Created project "${cleanName}"`, tone: "success" });
    } else {
      const deadlineClause = newKind === "deliverable" && newDeadline ? ` with ${newHard ? "hard" : "soft"} deadline ${newDeadline}` : "";
      const areaClause = newAreaName.trim() ? ` and initial area "${newAreaName.trim()}"` : "";
      await actions.sendMessage(
        1,
        `Create a ${newKind} project named "${cleanName}" (priority ${priorityNum})${deadlineClause}${areaClause}.`,
      );
      await actions.refreshState?.();
      ui.notify({ title: "Sent project creation to assistant", tone: "success" });
    }

    setCreateOpen(false);
    setNewName("");
    setNewAreaName("");
    setNewDeadline("");
    setNewHard(false);
  };

  return (
    <div data-testid="projects-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title="Projects"
        subtitle="Track project health, priorities, deadlines, areas, and active milestones"
        icon="folder"
        right={
          <>
            <DesktopButton variant="secondary" icon="target" testId="projects-goals" onClick={() => actions.navigate("tasks.goals")}>
              Goals
            </DesktopButton>
            <DesktopButton variant="primary" icon="plus" testId="projects-create-btn" onClick={() => setCreateOpen(true)}>
              New Project
            </DesktopButton>
          </>
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 1040, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <DesktopSegmentedControl
                ariaLabel="Filter project status"
                testId="projects-status-filter"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "active", label: `Active (${projects.filter((p) => p.status === "active").length})` },
                  { value: "paused", label: `Paused (${projects.filter((p) => p.status === "paused").length})` },
                  { value: "archived", label: `Archived (${projects.filter((p) => p.status === "archived").length})` },
                  { value: "all", label: "All" },
                ]}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter projects…"
                aria-label="Filter projects"
                style={{ ...DESKTOP_INPUT_STYLE, width: 210, height: 30 }}
              />
            </div>

            <DesktopSegmentedControl
              ariaLabel="Project layout"
              value={layout}
              onChange={setLayout}
              options={[
                { value: "grid", label: "Grid" },
                { value: "list", label: "List" },
              ]}
            />
          </div>

          {filteredProjects.length === 0 ? (
            <DesktopEmptyState
              icon="folder"
              title={query.trim() ? "No matching projects" : `No ${statusFilter === "all" ? "" : `${statusFilter} `}projects`}
              description="Create a project to group areas, milestones, linked rooms, and tasks."
              action={
                <DesktopButton variant="primary" icon="plus" onClick={() => setCreateOpen(true)}>
                  New Project
                </DesktopButton>
              }
            />
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: layout === "grid" ? "repeat(auto-fill, minmax(300px, 1fr))" : "1fr",
                gap: SPACING.md,
              }}
            >
              {filteredProjects.map((project) => {
                const projAreas = areas.filter((a) => a.pid === project.id && a.status === "active");
                const findings = openFindingsForProject(areas, project.id);
                const done = projAreas.reduce((s, a) => s + (a.counts?.done ?? 0), 0) + project.doneWeek;
                const open =
                  project.open +
                  projAreas.reduce((s, a) => s + (a.counts?.working ?? 0) + (a.counts?.needsYou ?? 0) + (a.counts?.notStarted ?? 0), 0);
                const total = Math.max(1, done + open);
                const priority = PRIORITY_META[project.priority] ?? PRIORITY_META[0]!;
                const health =
                  project.health && project.health in HEALTH_META ? HEALTH_META[project.health as keyof typeof HEALTH_META] : null;

                return (
                  <DesktopCard
                    key={project.id}
                    testId={`project-card-${project.id}`}
                    style={{ display: "flex", flexDirection: "column", gap: 12 }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                      <button
                        type="button"
                        onClick={() => openProject(project.id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          minWidth: 0,
                          flex: 1,
                          border: "none",
                          background: "transparent",
                          padding: 0,
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <ProgressRing value={done} max={total} size={40} strokeWidth={4} label={`${project.name} progress`} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }}>
                            {project.name}
                          </div>
                          <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                            {open} open · {done} done · {projAreas.length} {projAreas.length === 1 ? "area" : "areas"}
                          </div>
                        </div>
                      </button>

                      {health ? (
                        <DesktopBadge tone={health.tone} dot>
                          {health.label}
                        </DesktopBadge>
                      ) : null}
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      <DesktopBadge tone={priority.tone}>{priority.label}</DesktopBadge>
                      <DesktopBadge tone="neutral">{project.kind}</DesktopBadge>
                      {project.deadline ? (
                        <DesktopBadge tone={project.hard ? "warn" : "neutral"}>
                          {project.hard ? "Hard " : ""}
                          {formatShortDay(project.deadline)}
                        </DesktopBadge>
                      ) : null}
                      {findings > 0 ? <DesktopBadge tone="warn">{findings} findings</DesktopBadge> : null}
                    </div>

                    {projAreas.length > 0 ? (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {projAreas.slice(0, 4).map((a) => (
                          <span
                            key={a.id}
                            style={{
                              padding: "2px 8px",
                              borderRadius: RADII.sm,
                              backgroundColor: TASKS_TOKENS.bgSecondary,
                              fontSize: TYPOGRAPHY.micro.fontSize,
                              color: TASKS_TOKENS.textMuted,
                            }}
                          >
                            {a.name}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
                        paddingTop: 10,
                      }}
                    >
                      <DesktopButton variant="link" onClick={() => openProject(project.id)}>
                        Open project →
                      </DesktopButton>
                      <div style={{ display: "flex", gap: 6 }}>
                        {project.status === "active" ? (
                          <DesktopButton
                            variant="ghost"
                            icon="pause"
                            onClick={() => {
                              applyProjectChange({ id: project.id, status: "paused" }, `Paused "${project.name}"`).catch(() => undefined);
                            }}
                          >
                            Pause
                          </DesktopButton>
                        ) : (
                          <DesktopButton
                            variant="ghost"
                            icon="play"
                            onClick={() => {
                              applyProjectChange(
                                { id: project.id, status: "active", pausedUntil: null },
                                `Resumed "${project.name}"`,
                              ).catch(() => undefined);
                            }}
                          >
                            Resume
                          </DesktopButton>
                        )}
                        {project.status !== "archived" ? (
                          <DesktopButton
                            variant="ghost"
                            icon="archive"
                            onClick={() => {
                              applyProjectChange({ id: project.id, status: "archived" }, `Archived "${project.name}"`).catch(
                                () => undefined,
                              );
                            }}
                          >
                            Archive
                          </DesktopButton>
                        ) : null}
                      </div>
                    </div>
                  </DesktopCard>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <DesktopModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        testId="create-project-modal"
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <TasksDesktopIcon name="folder" size={16} />
            <span>New project</span>
          </span>
        }
        footer={
          <>
            <DesktopButton variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </DesktopButton>
            <DesktopButton
              variant="primary"
              disabled={!newName.trim()}
              onClick={() => {
                handleCreateProject().catch(() => undefined);
              }}
            >
              Create project
            </DesktopButton>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name"
            style={DESKTOP_INPUT_STYLE}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <select value={newKind} onChange={(e) => setNewKind(e.target.value as "deliverable" | "ongoing")} style={DESKTOP_SELECT_STYLE}>
              <option value="deliverable">Deliverable</option>
              <option value="ongoing">Ongoing</option>
            </select>
            <select value={newPriority} onChange={(e) => setNewPriority(e.target.value)} style={DESKTOP_SELECT_STYLE}>
              <option value="1">Urgent</option>
              <option value="2">High</option>
              <option value="3">Medium</option>
              <option value="4">Low</option>
            </select>
          </div>
          {newKind === "deliverable" ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                type="date"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                style={{ ...DESKTOP_SELECT_STYLE, flex: 1 }}
              />
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: TYPOGRAPHY.caption.fontSize }}>
                <input type="checkbox" checked={newHard} onChange={(e) => setNewHard(e.target.checked)} />
                Hard deadline
              </label>
            </div>
          ) : null}
          <input
            type="text"
            value={newAreaName}
            onChange={(e) => setNewAreaName(e.target.value)}
            placeholder="Initial area name (optional)"
            style={DESKTOP_INPUT_STYLE}
          />
        </div>
      </DesktopModal>
    </div>
  );
}
