import { useCallback, useEffect, useMemo, useState } from "react";
import type { CompassGoal, Goal, GoalCompass, GoalLinkRef } from "@opensecond/api-types";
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
  MomentumSparkline,
  ProgressRing,
} from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_TEXTAREA_STYLE, TASKS_TOKENS, formatShortDay, goalColorVar } from "../theme.js";

export interface GoalsPageProps {
  readonly host?: TasksDesktopHostBridge;
  readonly onSelectGoal?: (goalId: number) => void;
}

/**
 * Goals Compass: ultimate concern, ranked goals, 8-week momentum rings & sparklines,
 * drift nudges with inline 1-week snooze, and goal creation/editing.
 */
export function GoalsPage({ host: hostProp, onSelectGoal }: GoalsPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const [compass, setCompass] = useState<GoalCompass | null>(null);
  const [snoozingId, setSnoozingId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [titleInput, setTitleInput] = useState("");
  const [whyInput, setWhyInput] = useState("");
  const [deadlineInput, setDeadlineInput] = useState("");

  const loadCompass = useCallback(
    async (signal?: AbortSignal) => {
      if (isPreview || !api) return;
      try {
        const next = await api.goals.getGoalsCompass(signal);
        if (!signal?.aborted) setCompass(next);
      } catch {
        // Fallback to state.goals.
      }
    },
    [api, isPreview],
  );

  useEffect(() => {
    if (isPreview || !api) return undefined;
    const ctrl = new AbortController();
    loadCompass(ctrl.signal).catch(() => undefined);
    return () => ctrl.abort();
  }, [api, isPreview, loadCompass, state.goalsVersion]);

  const goals = useMemo(() => [...(state.goals ?? [])].sort((a, b) => a.rank - b.rank), [state.goals]);
  const todos = useMemo(() => state.todos ?? [], [state.todos]);

  const effectiveCompass = useMemo<GoalCompass>(() => {
    if (compass) return compass;
    const fallbackGoals: CompassGoal[] = goals.map((g) => {
      const gTodos = todos.filter((t) => t.goal === g.id);
      const done = gTodos.filter((t) => Boolean(t.done)).length;
      const open = gTodos.filter((t) => !t.done).length;
      return {
        id: g.id,
        rank: g.rank,
        title: g.title,
        short: g.short ?? null,
        why: g.why,
        status: g.status ?? null,
        deadline: g.deadline ?? null,
        nudgeSnoozedUntil: g.nudgeSnoozedUntil ?? null,
        links: [],
        momentum: {
          doneThisWeek: done,
          doneLastWeek: 0,
          weeklyTrend: [0, 0, 0, 0, 0, 0, 0, done],
          weekStarts: [],
          health: done > 0 ? "moving" : "quiet",
        },
        openTasksCount: open,
        nextDeadline: g.deadline ?? null,
      };
    });
    return {
      ultimateConcern: state.report?.concern ?? null,
      goals: fallbackGoals,
      nudges: [],
      weekStart: "",
    };
  }, [compass, goals, state.report?.concern, todos]);

  const compassGoals = useMemo(() => [...effectiveCompass.goals].sort((a, b) => a.rank - b.rank), [effectiveCompass.goals]);
  const concern = effectiveCompass.ultimateConcern ?? state.report?.concern ?? null;

  const openGoal = (goalId: number) => {
    if (onSelectGoal) onSelectGoal(goalId);
    else actions.navigate("tasks.goal-detail", { goalId });
  };

  const openCreate = () => {
    setEditingGoal(null);
    setTitleInput("");
    setWhyInput("");
    setDeadlineInput("");
    setEditorOpen(true);
  };

  const openEdit = (cg: CompassGoal) => {
    const raw = goals.find((g) => g.id === cg.id);
    setEditingGoal(
      raw ?? {
        id: cg.id,
        rank: cg.rank,
        title: cg.title,
        why: cg.why,
        status: cg.status ?? null,
        short: cg.short ?? null,
        deadline: cg.deadline ?? null,
        nudgeSnoozedUntil: cg.nudgeSnoozedUntil ?? null,
        week: { owner: cg.momentum.doneThisWeek, assistant: 0 },
      },
    );
    setTitleInput(cg.title);
    setWhyInput(cg.why);
    setDeadlineInput(cg.deadline ?? "");
    setEditorOpen(true);
  };

  const saveGoal = async () => {
    const cleanTitle = titleInput.trim();
    if (!cleanTitle) return;
    if (isPreview || !api) {
      if (editingGoal) {
        actions.patchLocalState?.((prev) => ({
          goals: (prev.goals ?? []).map((g) =>
            g.id === editingGoal.id
              ? { ...g, title: cleanTitle, why: whyInput.trim() || g.why, deadline: deadlineInput.trim() || null }
              : g,
          ),
        }));
      } else {
        const created: Goal = {
          id: Math.max(10, ...goals.map((g) => g.id)) + 1,
          title: cleanTitle,
          why: whyInput.trim() || "Focused outcome",
          rank: goals.length + 1,
          status: null,
          short: cleanTitle.split(/\s+/).slice(0, 2).join(" "),
          deadline: deadlineInput.trim() || null,
          week: { owner: 0, assistant: 0 },
        };
        actions.patchLocalState?.((prev) => ({ goals: [...(prev.goals ?? []), created] }));
      }
      ui.notify({ title: editingGoal ? `Updated "${cleanTitle}"` : `Added "${cleanTitle}"`, tone: "success" });
    } else if (editingGoal) {
      await api.goals.patchGoal(editingGoal.id, {
        title: cleanTitle,
        why: whyInput.trim() || editingGoal.why,
        deadline: deadlineInput.trim() || null,
      });
      await loadCompass();
      await actions.refreshState?.();
      ui.notify({ title: `Updated "${cleanTitle}"`, tone: "success" });
    } else if (actions.sendMessage) {
      await actions.sendMessage(1, `Create a new ranked goal: title "${cleanTitle}", why "${whyInput.trim()}".`);
      await actions.refreshState?.();
      ui.notify({ title: "Sent goal to assistant", tone: "success" });
    }
    setEditorOpen(false);
  };

  const handleSnoozeNudge = async (goalId: number) => {
    setSnoozingId(goalId);
    try {
      if (!isPreview && api) {
        await api.goals.snoozeGoalNudge(goalId, {});
        await loadCompass();
      } else {
        setCompass((prev) => (prev ? { ...prev, nudges: prev.nudges.filter((n) => n.goalId !== goalId) } : prev));
      }
      ui.notify({ title: "Drift nudge snoozed for 1 week", tone: "neutral" });
    } catch (err) {
      ui.notify({ title: "Could not snooze nudge", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setSnoozingId(null);
    }
  };

  const openLink = (link: GoalLinkRef) => {
    if (link.targetKind === "channel") {
      const roomId = Number.parseInt(link.targetId, 10);
      if (Number.isFinite(roomId)) actions.openRoom(roomId);
    } else if (link.targetKind === "task") {
      const taskId = Number.parseInt(link.targetId, 10);
      if (Number.isFinite(taskId)) actions.navigate("tasks.detail", { taskId });
    }
  };

  return (
    <div data-testid="goals-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title="Goals Compass"
        subtitle="Ranked priorities, 8-week momentum rings, and drift nudges"
        icon="target"
        right={
          <>
            <DesktopButton variant="secondary" icon="calendar" onClick={() => actions.navigate("tasks.weekly")}>
              Weekly review
            </DesktopButton>
            <DesktopButton variant="primary" icon="plus" testId="goals-create-btn" onClick={openCreate}>
              Add goal
            </DesktopButton>
          </>
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 960, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          {/* Ultimate concern */}
          {concern ? (
            <DesktopCard
              testId="goals-ultimate-concern"
              style={{ backgroundColor: TASKS_TOKENS.bgSecondary, borderColor: TASKS_TOKENS.border }}
            >
              <div
                style={{ fontSize: TYPOGRAPHY.micro.fontSize, fontWeight: 700, textTransform: "uppercase", color: TASKS_TOKENS.textFaint }}
              >
                Ultimate concern
              </div>
              <p style={{ margin: "6px 0 0", fontSize: TYPOGRAPHY.bodyStrong.fontSize, fontWeight: 600, color: TASKS_TOKENS.text }}>
                {concern.title}
              </p>
              {concern.why ? (
                <p style={{ margin: "4px 0 0", fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{concern.why}</p>
              ) : null}
            </DesktopCard>
          ) : null}

          {/* Drift nudges */}
          {effectiveCompass.nudges.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {effectiveCompass.nudges.map((nudge) => (
                <DesktopCard
                  key={nudge.goalId}
                  testId={`goal-nudge-${nudge.goalId}`}
                  style={{
                    borderColor: TASKS_TOKENS.warn,
                    backgroundColor: TASKS_TOKENS.sunSoft,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <b style={{ color: TASKS_TOKENS.sunText }}>
                      {compassGoals.find((g) => g.id === nudge.goalId)?.title ?? `Goal #${nudge.goalId}`}
                    </b>
                    <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.text }}>{nudge.reason}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <DesktopButton variant="secondary" onClick={() => openGoal(nudge.goalId)}>
                      Open
                    </DesktopButton>
                    <DesktopButton
                      variant="ghost"
                      disabled={snoozingId === nudge.goalId}
                      testId={`goal-nudge-snooze-${nudge.goalId}`}
                      onClick={() => {
                        handleSnoozeNudge(nudge.goalId).catch(() => undefined);
                      }}
                    >
                      Snooze 1w
                    </DesktopButton>
                  </div>
                </DesktopCard>
              ))}
            </div>
          ) : null}

          {/* Ranked Goals */}
          {compassGoals.length === 0 ? (
            <DesktopEmptyState
              icon="target"
              title="No goals yet"
              description="Define your ranked goals so weekly work stays anchored to what matters most."
              action={
                <DesktopButton variant="primary" icon="plus" onClick={openCreate}>
                  Add your first goal
                </DesktopButton>
              }
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
              {compassGoals.map((cg) => {
                const color = goalColorVar(cg.rank);
                const done = cg.momentum.doneThisWeek;
                const total = Math.max(1, done + cg.openTasksCount);
                return (
                  <DesktopCard key={cg.id} testId={`goal-card-${cg.id}`} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <ProgressRing
                        value={done}
                        max={total}
                        size={46}
                        strokeWidth={5}
                        color={color}
                        health={cg.momentum.health}
                        label={`${cg.title} momentum`}
                      />
                      <button
                        type="button"
                        onClick={() => openGoal(cg.id)}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          border: "none",
                          background: "transparent",
                          padding: 0,
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <DesktopBadge tone="neutral">#{cg.rank}</DesktopBadge>
                          <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize, color: TASKS_TOKENS.text }}>{cg.title}</b>
                          <DesktopBadge
                            tone={cg.momentum.health === "moving" ? "success" : cg.momentum.health === "drifting" ? "warn" : "neutral"}
                          >
                            {cg.momentum.health}
                          </DesktopBadge>
                        </div>
                        <div style={{ marginTop: 3, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>{cg.why}</div>
                      </button>

                      <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
                        <MomentumSparkline trend={cg.momentum.weeklyTrend} weekStarts={cg.momentum.weekStarts} />
                        <DesktopButton variant="ghost" icon="edit" onClick={() => openEdit(cg)}>
                          Edit
                        </DesktopButton>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        borderTop: `1px solid ${TASKS_TOKENS.borderLight}`,
                        paddingTop: 8,
                        fontSize: TYPOGRAPHY.micro.fontSize,
                        color: TASKS_TOKENS.textMuted,
                      }}
                    >
                      <span>
                        {done} done this week · {cg.openTasksCount} open
                        {cg.deadline ? ` · Target ${formatShortDay(cg.deadline)}` : ""}
                      </span>
                      {(cg.links ?? []).length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {(cg.links ?? []).map((link) => (
                            <button
                              key={`${link.targetKind}:${link.targetId}`}
                              type="button"
                              onClick={() => openLink(link)}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "2px 8px",
                                borderRadius: RADII.full,
                                border: `1px solid ${TASKS_TOKENS.borderLight}`,
                                backgroundColor: TASKS_TOKENS.bgSecondary,
                                color: TASKS_TOKENS.textMuted,
                                fontSize: TYPOGRAPHY.micro.fontSize,
                                cursor: "pointer",
                              }}
                            >
                              <TasksDesktopIcon name={link.targetKind === "channel" ? "hash" : "folder"} size={11} />
                              {link.name}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </DesktopCard>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <DesktopModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingGoal ? "Edit goal" : "Add goal"}
        footer={
          <>
            <DesktopButton variant="ghost" onClick={() => setEditorOpen(false)}>
              Cancel
            </DesktopButton>
            <DesktopButton
              variant="primary"
              disabled={!titleInput.trim()}
              onClick={() => {
                saveGoal().catch(() => undefined);
              }}
            >
              {editingGoal ? "Save goal" : "Add goal"}
            </DesktopButton>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Goal title"
            style={DESKTOP_INPUT_STYLE}
          />
          <textarea
            value={whyInput}
            onChange={(e) => setWhyInput(e.target.value)}
            rows={3}
            placeholder="Why this goal matters"
            style={DESKTOP_TEXTAREA_STYLE}
          />
          <input type="date" value={deadlineInput} onChange={(e) => setDeadlineInput(e.target.value)} style={DESKTOP_INPUT_STYLE} />
        </div>
      </DesktopModal>
    </div>
  );
}
