import { useEffect, useMemo, useState } from "react";
import type { AreaNode, AreaState, AreaTree, Issue, Project, SettingsRequest } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { formatTaskStatusLabel, getTaskStatusTone } from "../../model.js";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import {
  DesktopBadge,
  DesktopButton,
  DesktopCard,
  DesktopEmptyState,
  DesktopModal,
  DesktopPageHeader,
  DesktopProgressBar,
  DesktopSegmentedControl,
} from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, formatShortDay } from "../theme.js";

export interface ProjectDetailPageProps {
  readonly projectId: number;
  readonly host?: TasksDesktopHostBridge;
  readonly onBack?: () => void;
}

const BOARD_STAGES: readonly { readonly key: AreaState; readonly label: string }[] = [
  { key: "needs_you", label: "Needs you" },
  { key: "not_started", label: "Not started" },
  { key: "working", label: "Working" },
  { key: "scheduled", label: "Scheduled" },
  { key: "done", label: "Done" },
];

function flattenNodes(nodes: readonly AreaNode[], depth = 0): { node: AreaNode; depth: number }[] {
  const out: { node: AreaNode; depth: number }[] = [];
  for (const node of nodes) {
    out.push({ node, depth });
    if (node.kids && node.kids.length > 0) {
      out.push(...flattenNodes(node.kids, depth + 1));
    }
  }
  return out;
}

/** Project detail page with areas tree, linked rooms, milestones, active tasks, and pause/resume/archive controls. */
export function ProjectDetailPage({ projectId, host: hostProp, onBack }: ProjectDetailPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const [layout, setLayout] = useState<"list" | "board">("list");
  const [doneIssues, setDoneIssues] = useState<readonly Issue[]>([]);
  const [addAreaOpen, setAddAreaOpen] = useState(false);
  const [newAreaName, setNewAreaName] = useState("");
  const [newAreaAbout, setNewAreaAbout] = useState("");
  const [collapsedAreas, setCollapsedAreas] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    if (isPreview || !api) return;
    api.tasks
      .list({ project: projectId, closed: true, limit: 200 })
      .then(setDoneIssues)
      .catch(() => undefined);
  }, [api, isPreview, projectId]);

  const project = useMemo(() => (state.projects ?? []).find((p) => p.id === projectId) ?? null, [projectId, state.projects]);
  const allAreas = useMemo(() => (state.areas ?? []).filter((a) => a.pid === projectId), [projectId, state.areas]);
  const activeAreas = useMemo(() => allAreas.filter((a) => a.status === "active"), [allAreas]);
  const goal = useMemo(() => (state.goals ?? []).find((g) => g.id === project?.goal) ?? null, [project?.goal, state.goals]);
  const linkedRooms = useMemo(() => (state.rooms ?? []).filter((r) => r.project === projectId), [projectId, state.rooms]);
  const projectNeeds = useMemo(
    () => (state.working ?? []).filter((w) => w.pid === projectId && (w.state === "waiting" || w.state === "needs_you")),
    [projectId, state.working],
  );

  const projectTasks = useMemo(() => {
    const merged = new Map<number, Issue>();
    for (const i of [...(state.issues ?? []), ...doneIssues]) {
      if (i.pid === projectId && !i.parent && i.kind !== "finding") {
        merged.set(i.id, i);
      }
    }
    return [...merged.values()];
  }, [doneIssues, projectId, state.issues]);

  if (!project) {
    return (
      <div data-testid="project-detail-page" style={DESKTOP_PAGE_STYLE}>
        <DesktopPageHeader
          title="Project"
          left={
            <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.projects"))}>
              Projects
            </DesktopButton>
          }
        />
        <div style={{ padding: SPACING.xl }}>
          <DesktopEmptyState
            icon="folder"
            title="Project not found"
            description="This project is no longer present in workspace state."
            action={
              <DesktopButton variant="secondary" onClick={() => (onBack ? onBack() : actions.navigate("tasks.projects"))}>
                Back to Projects
              </DesktopButton>
            }
          />
        </div>
      </div>
    );
  }

  const doneCount = activeAreas.reduce((sum, a) => sum + (a.counts?.done ?? 0), 0) + project.doneWeek;
  const openCount =
    project.open +
    activeAreas.reduce((sum, a) => sum + (a.counts?.working ?? 0) + (a.counts?.needsYou ?? 0) + (a.counts?.notStarted ?? 0), 0);
  const totalCount = doneCount + openCount;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const updateProject = async (patch: NonNullable<SettingsRequest["projectSet"]>, label: string) => {
    if (isPreview || !actions.applySettings) {
      actions.patchLocalState?.((prev) => ({
        projects: (prev.projects ?? []).map((p) =>
          p.id === patch.id
            ? {
                ...p,
                ...(patch.priority !== undefined ? { priority: patch.priority ?? p.priority } : {}),
                ...(patch.deadline !== undefined ? { deadline: patch.deadline } : {}),
                ...(patch.status !== undefined ? { status: patch.status as Project["status"] } : {}),
                ...(patch.pausedUntil !== undefined ? { pausedUntil: patch.pausedUntil } : {}),
              }
            : p,
        ),
      }));
      ui.notify({ title: label, tone: "success" });
      return;
    }
    try {
      await actions.applySettings({ projectSet: patch });
      await actions.refreshState?.();
      ui.notify({ title: label, tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not update project", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    }
  };

  const handleAddArea = async () => {
    const name = newAreaName.trim();
    if (!name) return;
    if (isPreview || !actions.sendMessage) {
      const created: AreaTree = {
        id: Date.now(),
        pid: projectId,
        name,
        about: newAreaAbout.trim() || undefined,
        status: "active",
        state: "not_started",
        counts: { done: 0, working: 0, needsYou: 0, notStarted: 0, total: 0 },
        questions: [],
        findings: { total: 0, landed: 0, partly: 0, notLanded: 0, superseded: 0, unchecked: 0, open: 0, unlanded: [] },
        tree: [],
      };
      actions.patchLocalState?.((prev) => ({ areas: [...(prev.areas ?? []), created] }));
      ui.notify({ title: `Added area "${name}"`, tone: "success" });
    } else {
      await actions.sendMessage(
        linkedRooms[0]?.id ?? 1,
        `Add a new area named "${name}" to project "${project.name}"${newAreaAbout.trim() ? ` (${newAreaAbout.trim()})` : ""}.`,
      );
      await actions.refreshState?.();
      ui.notify({ title: "Sent area creation to assistant", tone: "success" });
    }
    setAddAreaOpen(false);
    setNewAreaName("");
    setNewAreaAbout("");
  };

  return (
    <div data-testid="project-detail-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title={project.name}
        subtitle={`${openCount} open · ${doneCount} done · ${pct}% complete`}
        left={
          <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.projects"))}>
            Projects
          </DesktopButton>
        }
        right={
          <>
            <DesktopButton variant="secondary" icon="plus" onClick={() => setAddAreaOpen(true)}>
              Add area
            </DesktopButton>
            {project.status === "active" ? (
              <DesktopButton
                variant="secondary"
                icon="pause"
                onClick={() => {
                  updateProject({ id: project.id, status: "paused" }, "Project paused").catch(() => undefined);
                }}
              >
                Pause
              </DesktopButton>
            ) : (
              <DesktopButton
                variant="primary"
                icon="play"
                onClick={() => {
                  updateProject({ id: project.id, status: "active", pausedUntil: null }, "Project resumed").catch(() => undefined);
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
                  updateProject({ id: project.id, status: "archived" }, "Project archived").catch(() => undefined);
                }}
              >
                Archive
              </DesktopButton>
            ) : null}
          </>
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 1080, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          {/* Summary & metadata bar */}
          <DesktopCard style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <DesktopBadge tone={project.status === "active" ? "success" : project.status === "paused" ? "warn" : "neutral"}>
                {project.status}
              </DesktopBadge>
              {project.health ? (
                <DesktopBadge tone={project.health === "late" ? "danger" : project.health === "at_risk" ? "warn" : "success"} dot>
                  {project.health === "late" ? "Late" : project.health === "at_risk" ? "At risk" : "On track"}
                </DesktopBadge>
              ) : null}
              <div style={{ width: 160 }}>
                <DesktopProgressBar value={pct} tone={project.health === "late" ? "danger" : "success"} />
              </div>
              {goal ? (
                <DesktopButton variant="ghost" icon="target" onClick={() => actions.navigate("tasks.goal-detail", { goalId: goal.id })}>
                  {goal.title}
                </DesktopButton>
              ) : null}
              {linkedRooms.map((r) => (
                <DesktopButton key={r.id} variant="ghost" icon="hash" onClick={() => actions.openRoom(r.id)}>
                  {r.name}
                </DesktopButton>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <select
                aria-label="Project priority"
                value={String(project.priority)}
                onChange={(e) => {
                  updateProject({ id: project.id, priority: Number.parseInt(e.target.value, 10) }, "Updated priority").catch(
                    () => undefined,
                  );
                }}
                style={DESKTOP_SELECT_STYLE}
              >
                <option value="1">Urgent</option>
                <option value="2">High</option>
                <option value="3">Medium</option>
                <option value="4">Low</option>
                <option value="0">None</option>
              </select>
              {project.deadline ? (
                <DesktopBadge tone={project.hard ? "warn" : "neutral"}>Due {formatShortDay(project.deadline)}</DesktopBadge>
              ) : null}
              <DesktopSegmentedControl
                ariaLabel="Areas view"
                value={layout}
                onChange={setLayout}
                options={[
                  { value: "list", label: "Tree" },
                  { value: "board", label: "Stages" },
                ]}
              />
            </div>
          </DesktopCard>

          {projectNeeds.length > 0 ? (
            <DesktopCard
              style={{
                borderColor: TASKS_TOKENS.warn,
                backgroundColor: TASKS_TOKENS.sunSoft,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <b style={{ color: TASKS_TOKENS.sunText }}>{projectNeeds.length} waiting on you in this project</b>
                <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{projectNeeds[0]?.title}</div>
              </div>
              <DesktopButton variant="sun" onClick={() => actions.navigate("tasks.needs-you")}>
                Review needs
              </DesktopButton>
            </DesktopCard>
          ) : null}

          {/* Areas Tree or Stage Board */}
          {layout === "list" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
              <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Areas ({activeAreas.length})</b>
              {activeAreas.length === 0 ? (
                <DesktopEmptyState
                  icon="folder"
                  title="No areas yet"
                  description="Split a project into areas to track milestones and verification findings."
                  action={
                    <DesktopButton variant="secondary" icon="plus" onClick={() => setAddAreaOpen(true)}>
                      Add area
                    </DesktopButton>
                  }
                />
              ) : (
                activeAreas.map((area) => {
                  const collapsed = collapsedAreas.has(area.id);
                  const flatNodes = flattenNodes(area.tree ?? []);
                  const openFindings = (area.findings?.notLanded ?? 0) + (area.findings?.partly ?? 0) + (area.findings?.unchecked ?? 0);
                  return (
                    <DesktopCard key={area.id} testId={`project-area-${area.id}`}>
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedAreas((prev) => {
                            const next = new Set(prev);
                            if (next.has(area.id)) next.delete(area.id);
                            else next.add(area.id);
                            return next;
                          })
                        }
                        style={{
                          display: "flex",
                          width: "100%",
                          alignItems: "center",
                          justifyContent: "space-between",
                          border: "none",
                          background: "transparent",
                          padding: 0,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <TasksDesktopIcon name={collapsed ? "chevron-right" : "chevron-down"} size={15} color={TASKS_TOKENS.textMuted} />
                          <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }}>{area.name}</b>
                          {area.about ? (
                            <span style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>— {area.about}</span>
                          ) : null}
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          {openFindings > 0 ? <DesktopBadge tone="warn">{openFindings} findings</DesktopBadge> : null}
                          <DesktopBadge tone="neutral">
                            {area.counts?.done ?? 0}/{area.counts?.total ?? flatNodes.length}
                          </DesktopBadge>
                        </span>
                      </button>

                      {!collapsed && flatNodes.length > 0 ? (
                        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                          {flatNodes.map(({ node, depth }) => (
                            <button
                              key={node.id}
                              type="button"
                              onClick={() => actions.navigate("tasks.detail", { taskId: node.id })}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                padding: "6px 10px",
                                marginLeft: depth * 18,
                                borderRadius: RADII.sm,
                                border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                backgroundColor: TASKS_TOKENS.bgSecondary,
                                textAlign: "left",
                                cursor: "pointer",
                              }}
                            >
                              <span style={{ fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: 500, color: TASKS_TOKENS.text }}>
                                {node.title}
                              </span>
                              <DesktopBadge tone={node.state === "done" ? "success" : node.state === "needs_you" ? "warn" : "neutral"}>
                                {node.state.replace("_", " ")}
                              </DesktopBadge>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </DesktopCard>
                  );
                })
              )}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(180px, 1fr))", gap: 10 }}>
              {BOARD_STAGES.map((stage) => {
                const nodes = activeAreas
                  .flatMap((a) => flattenNodes(a.tree ?? []).map((x) => x.node))
                  .filter((n) => n.state === stage.key);
                return (
                  <DesktopCard key={stage.key} style={{ backgroundColor: TASKS_TOKENS.bgSecondary, padding: 10 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: TYPOGRAPHY.caption.fontSize,
                        fontWeight: 700,
                        marginBottom: 8,
                      }}
                    >
                      <span>{stage.label}</span>
                      <span style={{ color: TASKS_TOKENS.textFaint }}>{nodes.length}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {nodes.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => actions.navigate("tasks.detail", { taskId: n.id })}
                          style={{
                            padding: 8,
                            borderRadius: RADII.sm,
                            border: `1px solid ${TASKS_TOKENS.borderLight}`,
                            backgroundColor: TASKS_TOKENS.cardBg,
                            textAlign: "left",
                            fontSize: TYPOGRAPHY.caption.fontSize,
                            color: TASKS_TOKENS.text,
                            cursor: "pointer",
                          }}
                        >
                          {n.title}
                        </button>
                      ))}
                    </div>
                  </DesktopCard>
                );
              })}
            </div>
          )}

          {/* Active tasks in project */}
          <DesktopCard>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Project tasks ({projectTasks.length})</b>
            </div>
            {projectTasks.length === 0 ? (
              <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                No standalone tasks linked directly to this project.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {projectTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => actions.navigate("tasks.detail", { taskId: task.id })}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "8px 10px",
                      borderRadius: RADII.sm,
                      border: `1px solid ${TASKS_TOKENS.borderLight}`,
                      backgroundColor: TASKS_TOKENS.bg,
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <span style={{ fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                        {task.key}
                      </span>
                      <span style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{task.title}</span>
                    </span>
                    <DesktopBadge tone={getTaskStatusTone(task.status)}>{formatTaskStatusLabel(task.status)}</DesktopBadge>
                  </button>
                ))}
              </div>
            )}
          </DesktopCard>
        </div>
      </div>

      <DesktopModal
        open={addAreaOpen}
        onClose={() => setAddAreaOpen(false)}
        title="Add area"
        footer={
          <>
            <DesktopButton variant="ghost" onClick={() => setAddAreaOpen(false)}>
              Cancel
            </DesktopButton>
            <DesktopButton
              variant="primary"
              disabled={!newAreaName.trim()}
              onClick={() => {
                handleAddArea().catch(() => undefined);
              }}
            >
              Add area
            </DesktopButton>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
          <input
            type="text"
            value={newAreaName}
            onChange={(e) => setNewAreaName(e.target.value)}
            placeholder="Area name"
            style={DESKTOP_INPUT_STYLE}
          />
          <input
            type="text"
            value={newAreaAbout}
            onChange={(e) => setNewAreaAbout(e.target.value)}
            placeholder="Short description (optional)"
            style={DESKTOP_INPUT_STYLE}
          />
        </div>
      </DesktopModal>
    </div>
  );
}
