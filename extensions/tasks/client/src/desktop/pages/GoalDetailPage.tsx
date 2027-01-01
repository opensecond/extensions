import { useCallback, useEffect, useMemo, useState } from "react";
import type { CompassGoal, DriftNudge, GoalHealth, GoalLinkKind, GoalLinkRef } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { TasksDesktopIcon } from "../icons.js";
import {
  DesktopBadge,
  DesktopButton,
  DesktopCard,
  DesktopEmptyState,
  DesktopPageHeader,
  MomentumSparkline,
  ProgressRing,
} from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, DESKTOP_SELECT_STYLE, TASKS_TOKENS, goalColorVar } from "../theme.js";

export interface GoalDetailPageProps {
  readonly goalId: number;
  readonly host?: TasksDesktopHostBridge;
  readonly onBack?: () => void;
}

/** Goal detail page with momentum ring, 8-week sparkline, drift nudge snooze, goal links editor, and weekly todos. */
export function GoalDetailPage({ goalId, host: hostProp, onBack }: GoalDetailPageProps) {
  const { api, ui, state, actions, isPreview } = useTasksDesktopHost(hostProp);

  const [compassGoal, setCompassGoal] = useState<CompassGoal | null>(null);
  const [nudge, setNudge] = useState<DriftNudge | null>(null);
  const [links, setLinks] = useState<readonly GoalLinkRef[]>([]);
  const [linkKind, setLinkKind] = useState<GoalLinkKind>("space");
  const [linkTargetId, setLinkTargetId] = useState("");
  const [savingLink, setSavingLink] = useState(false);
  const [snoozing, setSnoozing] = useState(false);
  const [completedTodoIds, setCompletedTodoIds] = useState<ReadonlySet<number>>(() => new Set());

  const loadLive = useCallback(
    async (signal?: AbortSignal) => {
      if (isPreview || !api) return;
      const [compassRes, linksRes] = await Promise.allSettled([api.goals.getGoalsCompass(signal), api.goals.getGoalLinks(goalId, signal)]);
      if (signal?.aborted) return;
      if (compassRes.status === "fulfilled") {
        setCompassGoal(compassRes.value.goals.find((g) => g.id === goalId) ?? null);
        setNudge(compassRes.value.nudges.find((n) => n.goalId === goalId) ?? null);
      }
      if (linksRes.status === "fulfilled" && Array.isArray(linksRes.value?.links)) {
        setLinks(linksRes.value.links);
      }
    },
    [api, goalId, isPreview],
  );

  useEffect(() => {
    if (isPreview || !api) return undefined;
    const ctrl = new AbortController();
    loadLive(ctrl.signal).catch(() => undefined);
    return () => ctrl.abort();
  }, [api, isPreview, loadLive, state.goalsVersion]);

  const goal = useMemo(() => (state.goals ?? []).find((g) => g.id === goalId) ?? null, [goalId, state.goals]);
  const goalTodos = useMemo(() => (state.todos ?? []).filter((t) => t.goal === goalId), [goalId, state.todos]);

  const targetOptions = useMemo(() => {
    if (linkKind === "space") {
      return (state.spaces ?? []).map((sp) => ({ value: String(sp.id), label: sp.name }));
    }
    if (linkKind === "channel") {
      return (state.rooms ?? []).filter((r) => !r.task && r.status !== "archived").map((r) => ({ value: String(r.id), label: r.name }));
    }
    return (state.issues ?? []).map((iss) => ({ value: String(iss.id), label: `${iss.key} · ${iss.title}` }));
  }, [linkKind, state.issues, state.rooms, state.spaces]);

  if (!goal && !compassGoal) {
    return (
      <div data-testid="goal-detail-page" style={DESKTOP_PAGE_STYLE}>
        <DesktopPageHeader
          title="Goal"
          left={
            <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.goals"))}>
              Goals
            </DesktopButton>
          }
        />
        <div style={{ padding: SPACING.xl }}>
          <DesktopEmptyState
            icon="target"
            title="Goal not found"
            description="This goal is no longer present in workspace state."
            action={
              <DesktopButton variant="secondary" onClick={() => (onBack ? onBack() : actions.navigate("tasks.goals"))}>
                Back to Goals
              </DesktopButton>
            }
          />
        </div>
      </div>
    );
  }

  const displayTitle = compassGoal?.title ?? goal!.title;
  const displayWhy = compassGoal?.why ?? goal!.why;
  const displayRank = compassGoal?.rank ?? goal!.rank;
  const displayDeadline = compassGoal?.deadline ?? goal?.deadline ?? "";
  const doneCount = compassGoal?.momentum.doneThisWeek ?? goalTodos.filter((t) => Boolean(t.done)).length;
  const totalCount = compassGoal ? doneCount + compassGoal.openTasksCount : goalTodos.length;
  const health: GoalHealth = compassGoal?.momentum.health ?? (doneCount > 0 ? "moving" : "quiet");
  const trend = compassGoal?.momentum.weeklyTrend ?? [0, 0, 0, 0, 0, 0, 0, doneCount];
  const weekStarts = compassGoal?.momentum.weekStarts ?? [];
  const effectiveLinks = links.length > 0 ? links : (compassGoal?.links ?? []);

  const handleDeadlineChange = async (value: string) => {
    const nextDeadline = value.trim() || null;
    if (!isPreview && api) {
      try {
        await api.goals.patchGoal(goalId, { deadline: nextDeadline });
        await loadLive();
        ui.notify({ title: "Deadline updated", tone: "success" });
      } catch (err) {
        ui.notify({ title: "Could not update deadline", body: err instanceof Error ? err.message : undefined, tone: "danger" });
      }
    } else {
      actions.patchLocalState?.((prev) => ({
        goals: (prev.goals ?? []).map((g) => (g.id === goalId ? { ...g, deadline: nextDeadline } : g)),
      }));
    }
  };

  const handleSnooze = async () => {
    setSnoozing(true);
    try {
      if (!isPreview && api) {
        await api.goals.snoozeGoalNudge(goalId, {});
        await loadLive();
      } else {
        setNudge(null);
      }
      ui.notify({ title: "Drift nudge snoozed for 1 week", tone: "neutral" });
    } catch (err) {
      ui.notify({ title: "Could not snooze nudge", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setSnoozing(false);
    }
  };

  const handleAddLink = async () => {
    const chosenId = linkTargetId || targetOptions[0]?.value;
    if (!chosenId) return;
    setSavingLink(true);
    try {
      if (!isPreview && api) {
        const res = await api.goals.addGoalLink(goalId, { targetKind: linkKind, targetId: chosenId });
        setLinks(res.links);
        await loadLive();
      } else {
        const opt = targetOptions.find((o) => o.value === chosenId);
        setLinks((prev) => [
          ...prev.filter((l) => !(l.targetKind === linkKind && l.targetId === chosenId)),
          { targetKind: linkKind, targetId: chosenId, name: opt?.label ?? chosenId },
        ]);
      }
      setLinkTargetId("");
      ui.notify({ title: "Link added", tone: "success" });
    } catch (err) {
      ui.notify({ title: "Could not add link", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setSavingLink(false);
    }
  };

  const handleRemoveLink = async (link: GoalLinkRef) => {
    try {
      if (!isPreview && api) {
        const res = await api.goals.deleteGoalLink(goalId, { targetKind: link.targetKind, targetId: link.targetId });
        setLinks(res.links);
        await loadLive();
      } else {
        setLinks((prev) => prev.filter((l) => !(l.targetKind === link.targetKind && l.targetId === link.targetId)));
      }
      ui.notify({ title: "Link removed", tone: "neutral" });
    } catch (err) {
      ui.notify({ title: "Could not remove link", body: err instanceof Error ? err.message : undefined, tone: "danger" });
    }
  };

  return (
    <div data-testid="goal-detail-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title={`#${displayRank} · ${displayTitle}`}
        subtitle={displayWhy}
        left={
          <DesktopButton variant="ghost" icon="arrow-left" onClick={() => (onBack ? onBack() : actions.navigate("tasks.goals"))}>
            Goals
          </DesktopButton>
        }
        right={<DesktopBadge tone={health === "moving" ? "success" : health === "drifting" ? "warn" : "neutral"}>{health}</DesktopBadge>}
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 920, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          {/* Momentum summary card */}
          <DesktopCard style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <ProgressRing
                value={doneCount}
                max={Math.max(1, totalCount)}
                size={54}
                strokeWidth={5}
                color={goalColorVar(displayRank)}
                health={health}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>{doneCount} done this week</div>
                <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                  {Math.max(0, totalCount - doneCount)} open tasks linked
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <MomentumSparkline trend={trend} weekStarts={weekStarts} />
              <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Target date</span>
                <input
                  type="date"
                  value={displayDeadline ?? ""}
                  onChange={(e) => {
                    handleDeadlineChange(e.target.value).catch(() => undefined);
                  }}
                  style={{ ...DESKTOP_INPUT_STYLE, width: 150, height: 30 }}
                />
              </label>
            </div>
          </DesktopCard>

          {nudge ? (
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
                <b style={{ color: TASKS_TOKENS.sunText }}>Drift nudge</b>
                <div style={{ fontSize: TYPOGRAPHY.caption.fontSize }}>{nudge.reason}</div>
              </div>
              <DesktopButton
                variant="secondary"
                disabled={snoozing}
                onClick={() => {
                  handleSnooze().catch(() => undefined);
                }}
              >
                Snooze 1 week
              </DesktopButton>
            </DesktopCard>
          ) : null}

          {/* Goal links editor */}
          <DesktopCard testId="goal-links-editor">
            <b style={{ display: "block", marginBottom: 10, fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>
              Linked Spaces, Channels &amp; Tasks ({effectiveLinks.length})
            </b>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <select
                value={linkKind}
                onChange={(e) => {
                  setLinkKind(e.target.value);
                  setLinkTargetId("");
                }}
                aria-label="Link kind"
                style={DESKTOP_SELECT_STYLE}
              >
                <option value="space">Space</option>
                <option value="channel">Channel</option>
                <option value="task">Task</option>
              </select>
              <select
                value={linkTargetId || targetOptions[0]?.value || ""}
                onChange={(e) => setLinkTargetId(e.target.value)}
                aria-label="Link target"
                style={{ ...DESKTOP_SELECT_STYLE, flex: "1 1 200px" }}
              >
                {targetOptions.length === 0 ? <option value="">No targets available</option> : null}
                {targetOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <DesktopButton
                variant="primary"
                disabled={savingLink || targetOptions.length === 0}
                onClick={() => {
                  handleAddLink().catch(() => undefined);
                }}
              >
                Add link
              </DesktopButton>
            </div>

            {effectiveLinks.length === 0 ? (
              <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                No Spaces, Channels, or Tasks linked yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {effectiveLinks.map((link) => (
                  <div
                    key={`${link.targetKind}:${link.targetId}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "4px 10px",
                      borderRadius: RADII.full,
                      border: `1px solid ${TASKS_TOKENS.border}`,
                      backgroundColor: TASKS_TOKENS.bgSecondary,
                      fontSize: TYPOGRAPHY.caption.fontSize,
                    }}
                  >
                    <TasksDesktopIcon name={link.targetKind === "channel" ? "hash" : "folder"} size={12} />
                    <span>{link.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove link ${link.name}`}
                      onClick={() => {
                        handleRemoveLink(link).catch(() => undefined);
                      }}
                      style={{ border: "none", background: "transparent", cursor: "pointer", color: TASKS_TOKENS.textFaint, padding: 0 }}
                    >
                      <TasksDesktopIcon name="x" size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </DesktopCard>

          {/* Goal todos */}
          <DesktopCard testId="goal-todos-list">
            <b style={{ display: "block", marginBottom: 10, fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>
              This week&apos;s items ({goalTodos.length})
            </b>
            {goalTodos.length === 0 ? (
              <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                No items scheduled against this goal yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {goalTodos.map((todo) => {
                  const checked = Boolean(todo.done) || completedTodoIds.has(todo.id);
                  return (
                    <label
                      key={todo.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 8px",
                        borderRadius: RADII.sm,
                        backgroundColor: TASKS_TOKENS.bgSecondary,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setCompletedTodoIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(todo.id);
                            else next.delete(todo.id);
                            return next;
                          });
                        }}
                      />
                      <span
                        style={{
                          flex: 1,
                          textDecoration: checked ? "line-through" : "none",
                          color: checked ? TASKS_TOKENS.textFaint : TASKS_TOKENS.text,
                        }}
                      >
                        {todo.text}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </DesktopCard>
        </div>
      </div>
    </div>
  );
}
