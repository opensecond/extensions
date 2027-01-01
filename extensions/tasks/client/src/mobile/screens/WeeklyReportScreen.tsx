import { useMemo } from "react";
import { countPendingNeeds } from "../../needs.js";
import { computePr5BoardCounts, projectIssuesBoard } from "../../work-items.js";
import { TASKS_MOBILE_ROUTE_IDS, openTasksMobileRoute, useTasksMobileHost, type TasksMobileHostBridge } from "../host.js";
import { agentWork, parseInstant } from "../liveWork/agentWork.js";

const SEVEN_DAYS_MS = 7 * 86_400_000;

/** Props for [`WeeklyReportScreen`]. */
export interface WeeklyReportScreenProps {
  readonly host?: TasksMobileHostBridge;
  readonly nowMs?: number;
}

/**
 * Mobile Weekly Report screen summarizing the past 7 days:
 * completed tasks/issues, live board stage counts, pending Needs You count, goal momentum,
 * and a one-tap copy-summary action via `HostUiBridge.copyText`.
 */
export function WeeklyReportScreen({ host: hostOverride, nowMs }: WeeklyReportScreenProps) {
  const host = useTasksMobileHost(hostOverride);
  const { ui, theme, state, gone } = host;

  const stats = useMemo(() => {
    const cutoff = (nowMs ?? Date.now()) - SEVEN_DAYS_MS;
    const issues = state?.issues ?? [];
    const completedThisWeek = issues.filter((issue) => {
      if (issue.status !== "done") return false;
      const at = parseInstant(issue.doneAt ?? issue.updated)?.getTime() ?? 0;
      return at >= cutoff;
    });

    const openTasks = issues.filter(
      (issue) => issue.kind !== "finding" && !gone.has(issue.id) && issue.status !== "done" && issue.status !== "canceled",
    );
    const pendingNeeds = countPendingNeeds({
      items: openTasks.filter((t) => t.status === "waiting").map((t) => ({ id: `task:${t.id}`, horizon: "today" })),
      approvals: state?.approvals ?? [],
    });

    const mirrorThreads = host.mirror ? host.mirror.listThreads(host.serverId ?? "default") : [];
    const boardCounts = computePr5BoardCounts(projectIssuesBoard(mirrorThreads));
    const liveWork = agentWork(state);
    const goals = state?.goals ?? [];
    const projects = (state?.projects ?? []).filter((p) => p.status === "active");

    return {
      completedThisWeek,
      openCount: openTasks.length,
      pendingNeeds,
      boardCounts,
      liveRunningCount: liveWork.filter((w) => w.state === "running" || w.state === "queued").length,
      goals,
      projects,
    };
  }, [state, gone, host.mirror, nowMs]);

  const copySummary = (): void => {
    const lines = [
      "Weekly Work Summary",
      `- Completed this week: ${stats.completedThisWeek.length}`,
      `- Open tasks & issues: ${stats.openCount}`,
      `- Waiting on you: ${stats.pendingNeeds}`,
      `- Active projects: ${stats.projects.length}`,
      `- Tracked goals: ${stats.goals.length}`,
    ];
    host.hostUi
      .copyText(lines.join("\n"))
      .then((ok) => {
        if (ok) host.hostUi.notify({ title: "Weekly summary copied", tone: "success" });
      })
      .catch(() => undefined);
  };

  return (
    <ui.Screen testID="mobile-weekly-report-screen" scroll>
      <ui.View style={{ gap: theme.spacing.md }}>
        <ui.View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: theme.spacing.sm }}>
          <ui.Text variant="title" weight="700">
            Weekly report
          </ui.Text>
          <ui.Button testID="weekly-report-copy" label="Copy" icon="copy-outline" variant="secondary" onPress={copySummary} />
        </ui.View>

        {/* Key metrics */}
        <ui.Card
          style={{
            padding: theme.spacing.md,
            borderRadius: theme.radius.lg,
            borderWidth: 1,
            borderColor: theme.colors.borderDefault,
            backgroundColor: theme.colors.surface,
            gap: theme.spacing.sm,
          }}
        >
          <ui.Text variant="headline">Last 7 days</ui.Text>
          <ui.View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.xs }}>
            <ui.Chip label={`${stats.completedThisWeek.length} completed`} tone="success" />
            <ui.Chip label={`${stats.openCount} open`} tone="accent" />
            <ui.Chip label={`${stats.pendingNeeds} needs you`} tone={stats.pendingNeeds > 0 ? "warn" : "neutral"} />
            {stats.liveRunningCount > 0 ? <ui.Chip label={`${stats.liveRunningCount} running now`} tone="running" /> : null}
          </ui.View>
          {stats.boardCounts.openTotal > 0 ? (
            <ui.Text variant="footnote" tone="secondary">
              {`Issues board: ${stats.boardCounts.todo} to do · ${stats.boardCounts.working} working · ${stats.boardCounts.inReview} in review · ${stats.boardCounts.done} done`}
            </ui.Text>
          ) : null}
        </ui.Card>

        {/* Completed this week */}
        <ui.Section title="Shipped & completed" count={stats.completedThisWeek.length}>
          {stats.completedThisWeek.length === 0 ? (
            <ui.ListRow icon="time-outline" title="No completed items yet this week" />
          ) : (
            stats.completedThisWeek
              .slice(0, 12)
              .map((item) => (
                <ui.ListRow
                  key={item.id}
                  testID={`weekly-completed-${item.id}`}
                  icon="checkmark-circle"
                  title={item.title}
                  subtitle={item.key}
                  onPress={() => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.taskDetail, { id: item.id })}
                />
              ))
          )}
        </ui.Section>

        {/* Project velocity */}
        {stats.projects.length > 0 ? (
          <ui.Section title="Project velocity" count={stats.projects.length}>
            {stats.projects.map((p) => (
              <ui.ListRow
                key={p.id}
                icon="folder-outline"
                title={p.name}
                subtitle={`${p.doneWeek} done this week${p.deadline ? ` · due ${p.deadline}` : ""}`}
                onPress={() => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.projectDetail, { id: p.id, name: p.name })}
              />
            ))}
          </ui.Section>
        ) : null}

        {/* Goals snapshot */}
        {stats.goals.length > 0 ? (
          <ui.Section title="Goals" count={stats.goals.length}>
            {stats.goals.map((g) => (
              <ui.ListRow
                key={g.id}
                icon="compass-outline"
                title={`#${g.rank} ${g.title}`}
                subtitle={g.status ?? (g.deadline ? `Due ${g.deadline}` : "Active")}
                onPress={() => openTasksMobileRoute(host, TASKS_MOBILE_ROUTE_IDS.goalDetail, { id: g.id, title: g.title })}
              />
            ))}
          </ui.Section>
        ) : null}
      </ui.View>
    </ui.Screen>
  );
}

export default WeeklyReportScreen;
