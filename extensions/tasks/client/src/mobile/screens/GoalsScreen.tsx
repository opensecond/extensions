import { useCallback, useEffect, useMemo, useState } from "react";
import type { CompassGoal, Goal, GoalCompass, GoalLinks } from "@opensecond/api-types";
import {
  TASKS_MOBILE_ROUTE_IDS,
  openTasksMobileRoute,
  triggerHostHaptic,
  useTasksMobileHost,
  type TasksMobileHostBridge,
} from "../host.js";
import { dayAfter } from "./TasksScreen.js";

/** Props for [`GoalsScreen`]. */
export interface GoalsScreenProps {
  readonly host?: TasksMobileHostBridge;
}

/** Mobile Goals Compass screen powered by `createGoalsAndProjectsEndpoints`: ranked goals, momentum, and drift nudges. */
export function GoalsScreen({ host: hostOverride }: GoalsScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, api } = host;

  const [compass, setCompass] = useState<GoalCompass | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const reload = useCallback(() => setRefreshTick((t) => t + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api.goals
      .getGoalsCompass(controller.signal)
      .then((res) => setCompass(res))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load Goals Compass");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, refreshTick]);

  const fallbackGoals: readonly Goal[] = state?.goals ?? [];

  const snoozeNudge = (goalId: number): void => {
    api.goals
      .snoozeGoalNudge(goalId, { until: dayAfter(7) })
      .then(() => {
        triggerHostHaptic(host, "select");
        host.hostUi.notify({ title: "Nudge snoozed for 7 days", tone: "neutral" });
        reload();
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not snooze nudge"));
  };

  const openGoal = (goalId: number, title: string): void => {
    openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.goalDetail, { id: goalId, title });
  };

  const compassGoals: readonly CompassGoal[] = compass?.goals ?? [];
  const nudges = compass?.nudges ?? [];
  const goalTitleById = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of fallbackGoals) map.set(g.id, g.title);
    for (const g of compassGoals) map.set(g.id, g.title);
    return map;
  }, [fallbackGoals, compassGoals]);

  return (
    <ui.Screen testID="mobile-goals-screen" scroll refreshing={loading} onRefresh={reload}>
      <ui.View style={{ gap: theme.spacing.md }}>
        {nudges.length > 0 ? (
          <ui.Card
            testID="mobile-goals-nudges"
            style={{
              padding: theme.spacing.md,
              borderRadius: theme.radius.lg,
              borderWidth: 1,
              borderColor: theme.warm.sunLine,
              backgroundColor: theme.warm.sunFill,
              gap: theme.spacing.sm,
            }}
          >
            <ui.Text style={{ fontSize: 13, fontWeight: "600", color: theme.warm.waitingInk }}>Drift nudges</ui.Text>
            {nudges.map((nudge) => {
              const title = goalTitleById.get(nudge.goalId) ?? `Goal #${nudge.goalId}`;
              return (
                <ui.View key={nudge.goalId} style={{ gap: theme.spacing.xs }}>
                  <ui.Text weight="600">{title}</ui.Text>
                  <ui.Text variant="footnote" tone="secondary">
                    {nudge.reason}
                  </ui.Text>
                  {nudge.suggestedAction ? (
                    <ui.Text variant="caption" tone="secondary">
                      {nudge.suggestedAction}
                    </ui.Text>
                  ) : null}
                  <ui.View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
                    <ui.Button label="Open goal" variant="secondary" onPress={() => openGoal(nudge.goalId, title)} />
                    {nudge.canSnooze ? <ui.Button label="Snooze 7d" variant="plain" onPress={() => snoozeNudge(nudge.goalId)} /> : null}
                  </ui.View>
                </ui.View>
              );
            })}
          </ui.Card>
        ) : null}

        {compassGoals.length > 0 ? (
          <ui.Section title="Goals Compass" count={compassGoals.length}>
            {compassGoals.map((goal) => (
              <ui.ListRow
                key={goal.id}
                testID={`mobile-goal-row-${goal.id}`}
                icon="compass-outline"
                title={`#${goal.rank} ${goal.title}`}
                subtitle={`${goal.openTasksCount} open tasks${goal.deadline ? ` · due ${goal.deadline}` : ""}`}
                trailing={
                  <ui.Chip
                    label={goal.momentum.health}
                    tone={goal.momentum.health === "drifting" ? "warn" : goal.momentum.health === "moving" ? "success" : "neutral"}
                  />
                }
                onPress={() => openGoal(goal.id, goal.title)}
              />
            ))}
          </ui.Section>
        ) : fallbackGoals.length > 0 ? (
          <ui.Section title="Goals" count={fallbackGoals.length}>
            {fallbackGoals.map((goal) => (
              <ui.ListRow
                key={goal.id}
                testID={`mobile-goal-row-${goal.id}`}
                icon="compass-outline"
                title={`#${goal.rank} ${goal.title}`}
                subtitle={goal.status ?? (goal.deadline ? `Due ${goal.deadline}` : "Active goal")}
                onPress={() => openGoal(goal.id, goal.title)}
              />
            ))}
          </ui.Section>
        ) : loading ? (
          <ui.Text tone="secondary">Loading goals…</ui.Text>
        ) : (
          <ui.Text tone="secondary">No goals configured yet.</ui.Text>
        )}

        {error && compassGoals.length === 0 && fallbackGoals.length === 0 ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}
      </ui.View>
    </ui.Screen>
  );
}

/** Props for [`GoalDetailScreen`]. */
export interface GoalDetailScreenProps {
  readonly goalId: number;
  readonly host?: TasksMobileHostBridge;
}

/** Mobile Goal Detail screen showing linked projects, links, deadline/title editing, and drift snooze. */
export function GoalDetailScreen({ goalId, host: hostOverride }: GoalDetailScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, api } = host;

  const [links, setLinks] = useState<GoalLinks | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [deadlineDraft, setDeadlineDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goal = useMemo(() => (state?.goals ?? []).find((g) => g.id === goalId), [state?.goals, goalId]);
  const linkedProjects = useMemo(() => (state?.projects ?? []).filter((p) => p.goal === goalId), [state?.projects, goalId]);

  useEffect(() => {
    const controller = new AbortController();
    api.goals
      .getGoalLinks(goalId, controller.signal)
      .then((res) => setLinks(res))
      .catch(() => undefined);
    return () => controller.abort();
  }, [api, goalId]);

  const openEdit = (): void => {
    setTitleDraft(goal?.title ?? "");
    setDeadlineDraft(goal?.deadline ?? "");
    setEditOpen(true);
  };

  const saveEdit = (): void => {
    const cleanTitle = titleDraft.trim();
    if (!cleanTitle || saving) return;
    setSaving(true);
    setError(null);
    api.goals
      .patchGoal(goalId, {
        title: cleanTitle,
        deadline: deadlineDraft.trim() || null,
      })
      .then(() => {
        setEditOpen(false);
        triggerHostHaptic(host, "success");
        return host.refreshState?.();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not save goal");
      })
      .finally(() => setSaving(false));
  };

  return (
    <ui.Screen testID={`mobile-goal-detail-${goalId}`} scroll>
      <ui.View style={{ gap: theme.spacing.md }}>
        <ui.View style={{ gap: theme.spacing.xs }}>
          <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
            <ui.StageTag word={goal ? `Goal #${goal.rank}` : `Goal ${goalId}`} />
            <ui.Button label="Edit" variant="secondary" onPress={openEdit} />
          </ui.View>
          <ui.Text variant="title" weight="700">
            {goal?.title ?? `Goal #${goalId}`}
          </ui.Text>
          {goal?.status ? (
            <ui.Text variant="body" tone="secondary">
              {goal.status}
            </ui.Text>
          ) : null}
          {goal?.deadline ? (
            <ui.Text variant="footnote" tone="secondary">
              {`Target deadline: ${goal.deadline}`}
            </ui.Text>
          ) : null}
        </ui.View>

        {linkedProjects.length > 0 ? (
          <ui.Section title="Linked projects" count={linkedProjects.length}>
            {linkedProjects.map((project) => (
              <ui.ListRow
                key={project.id}
                icon="folder-outline"
                title={project.name}
                subtitle={`${project.doneWeek} done this week`}
                onPress={() => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.projectDetail, { id: project.id, name: project.name })}
              />
            ))}
          </ui.Section>
        ) : null}

        {links && links.links.length > 0 ? (
          <ui.Section title="Connected targets" count={links.links.length}>
            {links.links.map((link, idx) => (
              <ui.ListRow
                key={`${link.targetKind}-${link.targetId}-${idx}`}
                icon="link-outline"
                title={link.name || `${link.targetKind} #${link.targetId}`}
                subtitle={link.targetKind}
              />
            ))}
          </ui.Section>
        ) : null}

        {error ? (
          <ui.Text variant="footnote" tone="danger">
            {error}
          </ui.Text>
        ) : null}
      </ui.View>

      <ui.Sheet visible={editOpen} title="Edit goal" onClose={() => setEditOpen(false)}>
        <ui.View style={{ gap: theme.spacing.sm }}>
          <ui.TextInput
            value={titleDraft}
            onChangeText={setTitleDraft}
            placeholder="Goal title"
            placeholderTextColor={theme.colors.textTertiary}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.TextInput
            value={deadlineDraft}
            onChangeText={setDeadlineDraft}
            placeholder="Deadline (YYYY-MM-DD, optional)"
            placeholderTextColor={theme.colors.textTertiary}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.borderDefault,
              borderRadius: theme.radius.md,
              padding: 12,
              fontSize: 15,
              color: theme.colors.text,
            }}
          />
          <ui.Button label="Save goal" loading={saving} disabled={saving || titleDraft.trim() === ""} onPress={saveEdit} />
        </ui.View>
      </ui.Sheet>
    </ui.Screen>
  );
}

export default GoalsScreen;
