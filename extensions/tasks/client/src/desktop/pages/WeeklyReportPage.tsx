import { useMemo, useState } from "react";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import {
  DesktopBadge,
  DesktopButton,
  DesktopCard,
  DesktopEmptyState,
  DesktopPageHeader,
  DesktopSegmentedControl,
  ProgressRing,
} from "../primitives.js";
import { DESKTOP_PAGE_STYLE, TASKS_TOKENS, formatShortDay, goalColorVar } from "../theme.js";

export interface WeeklyTrendChartProps {
  readonly weeks: readonly number[];
  readonly weekStarts?: readonly string[] | null;
  readonly since?: string | null;
}

function formatWeekLabel(dayIso: string | undefined, isLast: boolean): string {
  if (isLast) return "This wk";
  if (!dayIso) return "";
  const [y, m, day] = dayIso.split("-").map((p) => Number.parseInt(p, 10));
  if (y === undefined || m === undefined || day === undefined || !Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(day)) {
    return dayIso;
  }
  const d = new Date(y, m - 1, day);
  return d.toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

/** Crisp SVG 8-week throughput visualization using semantic theme tokens. */
export function WeeklyTrendChart({ weeks, weekStarts, since }: WeeklyTrendChartProps) {
  const entries = useMemo(() => {
    const out: Array<{ count: number; label: string; isLast: boolean }> = [];
    const total = weeks.length;
    for (let i = 0; i < total; i += 1) {
      const start = weekStarts?.[i];
      if (since && start) {
        const startDate = new Date(`${start}T00:00:00`);
        startDate.setDate(startDate.getDate() + 7);
        const sinceDate = new Date(`${since}T00:00:00`);
        if (startDate <= sinceDate) continue;
      }
      out.push({
        count: weeks[i] ?? 0,
        label: formatWeekLabel(start, i === total - 1),
        isLast: i === total - 1,
      });
    }
    return out;
  }, [since, weekStarts, weeks]);

  if (entries.length === 0) return null;

  const width = 620;
  const height = 160;
  const padX = 28;
  const padTop = 20;
  const padBottom = 32;
  const chartH = height - padTop - padBottom;
  const maxVal = Math.max(1, ...entries.map((e) => e.count));
  const slotW = (width - padX * 2) / entries.length;
  const barW = Math.min(36, Math.max(16, slotW * 0.56));

  const points = entries.map((e, idx) => {
    const cx = padX + idx * slotW + slotW / 2;
    const barH = Math.max(4, (e.count / maxVal) * chartH);
    const y = padTop + (chartH - barH);
    return { ...e, cx, y, barH };
  });

  const polylinePoints = points.map((p) => `${p.cx.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <div style={{ width: "100%" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ height: 172, width: "100%", overflow: "visible" }}
        role="img"
        aria-label="8-week completion trend chart"
      >
        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = padTop + chartH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke={TASKS_TOKENS.borderLight}
              strokeDasharray="3 4"
              strokeWidth={1}
            />
          );
        })}

        {points.map((p, idx) => (
          <g key={`${p.label}-${idx}`}>
            <rect
              x={p.cx - barW / 2}
              y={p.y}
              width={barW}
              height={p.barH}
              rx={5}
              fill={p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.selected}
              stroke={p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.border}
              strokeWidth={1}
            >
              <title>{`${p.label}: ${p.count} finished`}</title>
            </rect>
            <text
              x={p.cx}
              y={p.y - 6}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={p.isLast ? 700 : 500}
              fill={p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.textMuted}
            >
              {p.count}
            </text>
            <text
              x={p.cx}
              y={height - 10}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={p.isLast ? 600 : 400}
              fill={p.isLast ? TASKS_TOKENS.text : TASKS_TOKENS.textFaint}
            >
              {p.label}
            </text>
          </g>
        ))}

        {points.length > 1 ? (
          <polyline
            fill="none"
            stroke={TASKS_TOKENS.info}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        ) : null}
      </svg>
    </div>
  );
}

export interface WeeklyReportPageProps {
  readonly host?: TasksDesktopHostBridge;
}

/** Weekly Report / Review page with 8-week throughput chart, goal rollups, and finished work list. */
export function WeeklyReportPage({ host: hostProp }: WeeklyReportPageProps) {
  const { state, actions } = useTasksDesktopHost(hostProp);
  const [tab, setTab] = useState<"week" | "today">("week");

  const report = state.report ?? null;
  const goals = useMemo(() => [...(state.goals ?? [])].sort((a, b) => a.rank - b.rank), [state.goals]);
  const finishedIssues = useMemo(() => (state.issues ?? []).filter((i) => i.status === "done").slice(0, 20), [state.issues]);
  const reportDone = report?.done ?? [];
  const ownerDoneCount = reportDone.filter((d) => d.owner === "owner").length;
  const assistantDoneCount = reportDone.filter((d) => d.owner !== "owner").length;
  const trendWeeks = report?.weeks ?? [0, 0, 0, 0, 0, 0, 0, finishedIssues.length];
  const weekDoneTotal = report ? reportDone.length : finishedIssues.length;
  const latestWeekStart = report?.weekStarts && report.weekStarts.length > 0 ? report.weekStarts[report.weekStarts.length - 1] : null;

  return (
    <div data-testid="weekly-report-page" style={DESKTOP_PAGE_STYLE}>
      <DesktopPageHeader
        title="Weekly Review"
        subtitle="8-week throughput, goal rollups, and finished work"
        icon="calendar"
        left={
          <DesktopSegmentedControl<"week" | "today">
            ariaLabel="Review window"
            testId="review-tab"
            value={tab}
            onChange={setTab}
            options={[
              { value: "week", label: "This week" },
              { value: "today", label: "Today" },
            ]}
          />
        }
        right={
          <>
            <DesktopButton variant="secondary" icon="target" onClick={() => actions.navigate("tasks.goals")}>
              Goals
            </DesktopButton>
            {actions.openQuickNote ? (
              <DesktopButton variant="primary" icon="plus" onClick={() => actions.openQuickNote?.()}>
                Quick note
              </DesktopButton>
            ) : null}
          </>
        }
      />

      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `${SPACING.md}px ${SPACING.lg}px` }}>
        <div style={{ margin: "0 auto", maxWidth: 960, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          {/* KPI grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: SPACING.sm }}>
            <DesktopCard>
              <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Finished this week</div>
              <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{weekDoneTotal}</div>
            </DesktopCard>
            <DesktopCard>
              <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Completed by you</div>
              <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{ownerDoneCount}</div>
            </DesktopCard>
            <DesktopCard>
              <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Completed by teammates</div>
              <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{assistantDoneCount}</div>
            </DesktopCard>
            <DesktopCard>
              <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>Active goals</div>
              <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{goals.length}</div>
            </DesktopCard>
          </div>

          {/* 8-week trend chart */}
          <DesktopCard testId="weekly-trend-card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>8-week throughput</b>
              {latestWeekStart ? (
                <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                  Week of {formatShortDay(latestWeekStart)}
                </span>
              ) : null}
            </div>
            <WeeklyTrendChart weeks={trendWeeks} weekStarts={report?.weekStarts} since={report?.since} />
          </DesktopCard>

          {/* Goal rollups */}
          <DesktopCard testId="weekly-goal-rollups">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <b style={{ fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>Goal rollups</b>
              <DesktopButton variant="link" onClick={() => actions.navigate("tasks.goals")}>
                Open compass →
              </DesktopButton>
            </div>
            {goals.length === 0 ? (
              <p style={{ margin: 0, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>No goals tracked yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {goals.map((g) => {
                  const weekDone = (g.week?.owner ?? 0) + (g.week?.assistant ?? 0);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => actions.navigate("tasks.goal-detail", { goalId: g.id })}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "8px 10px",
                        borderRadius: RADII.md,
                        border: `1px solid ${TASKS_TOKENS.borderLight}`,
                        backgroundColor: TASKS_TOKENS.bg,
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <ProgressRing
                        value={weekDone}
                        max={Math.max(1, weekDone + 2)}
                        size={34}
                        strokeWidth={4}
                        color={goalColorVar(g.rank)}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>
                          #{g.rank} {g.title}
                        </div>
                        <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>{g.why}</div>
                      </div>
                      <DesktopBadge tone={weekDone > 0 ? "success" : "neutral"}>{weekDone} finished</DesktopBadge>
                    </button>
                  );
                })}
              </div>
            )}
          </DesktopCard>

          {/* Finished work list */}
          <DesktopCard testId="weekly-finished-work">
            <b style={{ display: "block", marginBottom: 10, fontSize: TYPOGRAPHY.bodyStrong.fontSize }}>
              {tab === "today" ? "Finished recently" : "Finished work"} ({finishedIssues.length})
            </b>
            {finishedIssues.length === 0 ? (
              <DesktopEmptyState
                icon="check-circle"
                title="Nothing finished yet"
                description="Completed tasks and issues will appear here."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {finishedIssues.map((iss) => (
                  <button
                    key={iss.id}
                    type="button"
                    onClick={() => actions.navigate("tasks.detail", { taskId: iss.id })}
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
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontFamily: "monospace", fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                        {iss.key}
                      </span>
                      <span style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{iss.title}</span>
                    </span>
                    <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                      {iss.agent || (iss.owner === "owner" ? "You" : "Teammate")}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </DesktopCard>
        </div>
      </div>
    </div>
  );
}
