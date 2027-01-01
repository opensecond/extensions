import { useCallback, useEffect, useMemo, useState } from "react";
import type { Job, JobsPage } from "@opensecond/api-types";
import { RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { useTasksDesktopHost, type TasksDesktopHostBridge } from "../host.js";
import { AvatarBadge, TasksDesktopIcon } from "../icons.js";
import {
  DesktopBadge,
  DesktopButton,
  DesktopCard,
  DesktopEmptyState,
  DesktopPageHeader,
  DesktopProgressBar,
  DesktopSegmentedControl,
} from "../primitives.js";
import { DESKTOP_INPUT_STYLE, DESKTOP_PAGE_STYLE, TASKS_TOKENS, formatRelativeTime } from "../theme.js";

export type WorkingTab = "running" | "sessions" | "services" | "scheduled";

export interface WorkingPageProps {
  readonly initialTab?: WorkingTab;
  readonly embedded?: boolean;
  readonly host?: TasksDesktopHostBridge;
}

/** Live execution / Working page: active agent work, running tasks with live progress, device sessions, and background jobs. */
export function WorkingPage({ initialTab = "running", embedded = false, host: hostProp }: WorkingPageProps) {
  const { ui, state, actions, isPreview, customRenderers } = useTasksDesktopHost(hostProp);

  const [activeTab, setActiveTab] = useState<WorkingTab>(initialTab);
  const [jobsPage, setJobsPage] = useState<JobsPage | null>(null);
  const [query, setQuery] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);

  const loadJobs = useCallback(
    async (fresh = false) => {
      if (isPreview || !actions.listJobs) return;
      try {
        const res = await actions.listJobs({ fresh });
        setJobsPage(res);
      } catch {
        // Keep last snapshot.
      }
    },
    [actions, isPreview],
  );

  useEffect(() => {
    loadJobs().catch(() => undefined);
  }, [loadJobs]);

  const activeIssues = useMemo(
    () => (state.issues ?? []).filter((i) => i.status === "working" || i.live?.state === "running"),
    [state.issues],
  );
  const activeWorkers = useMemo(() => (state.working ?? []).filter((w) => w.state === "working" || w.state === "running"), [state.working]);
  const sessions = useMemo(() => state.sessions ?? [], [state.sessions]);

  const q = query.trim().toLowerCase();
  const filteredJobs = useMemo(() => {
    const list = jobsPage?.jobs ?? [];
    return list.filter((j) => {
      const isService = j.kind === "service" || j.kind === "server";
      if (activeTab === "services" && !isService) return false;
      if (activeTab === "running" && isService && j.state !== "failed") return false;
      if (!q) return true;
      return `${j.title ?? ""} ${j.name ?? ""} ${j.command ?? ""} ${j.place}`.toLowerCase().includes(q);
    });
  }, [activeTab, jobsPage?.jobs, q]);

  const filteredSessions = useMemo(
    () =>
      sessions.filter((s) => (!q ? true : `${s.title} ${s.place} ${s.machine} ${s.project} ${s.doing ?? ""}`.toLowerCase().includes(q))),
    [q, sessions],
  );

  const handleJobAction = async (job: Job, action: "stop" | "clear") => {
    setActingId(job.id);
    try {
      if (action === "stop") await actions.stopJob?.(job.id);
      else await actions.clearJob?.(job.id);
      await loadJobs(true);
      ui.notify({ title: action === "stop" ? `Stopped ${job.name ?? job.id}` : `Cleared ${job.name ?? job.id}`, tone: "neutral" });
    } catch (err) {
      ui.notify({ title: `Could not ${action} job`, body: err instanceof Error ? err.message : undefined, tone: "danger" });
    } finally {
      setActingId(null);
    }
  };

  return (
    <div data-testid="working-page" style={embedded ? { display: "flex", flexDirection: "column", gap: SPACING.md } : DESKTOP_PAGE_STYLE}>
      {!embedded ? (
        <DesktopPageHeader
          title="Working"
          subtitle="Live teammate runs, device sessions, and background services"
          icon="terminal"
          right={
            <>
              <DesktopButton
                variant="secondary"
                icon="refresh"
                onClick={() => {
                  loadJobs(true).catch(() => undefined);
                }}
              >
                Refresh
              </DesktopButton>
              <DesktopButton variant="primary" icon="play" onClick={() => actions.openTaskLauncher?.({ mode: "run" })}>
                Run on device
              </DesktopButton>
            </>
          }
        />
      ) : null}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: embedded ? undefined : "auto",
          padding: embedded ? 0 : `${SPACING.md}px ${SPACING.lg}px`,
        }}
      >
        <div style={{ margin: "0 auto", maxWidth: 1000, display: "flex", flexDirection: "column", gap: SPACING.md }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <DesktopSegmentedControl<WorkingTab>
              ariaLabel="Working tab"
              testId="working-tabs"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: "running", label: `Running (${activeIssues.length + activeWorkers.length})` },
                { value: "sessions", label: `Sessions (${sessions.length})` },
                { value: "services", label: "Services" },
                { value: "scheduled", label: "Scheduled" },
              ]}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter activity…"
              aria-label="Filter working activity"
              style={{ ...DESKTOP_INPUT_STYLE, width: 220, height: 30 }}
            />
          </div>

          {activeTab === "running" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
              {activeIssues.map((iss) => {
                const progress =
                  iss.total && iss.total > 0 && iss.progress != null
                    ? Math.round((iss.progress / iss.total) * 100)
                    : iss.plan && iss.plan.total > 0
                      ? Math.round((iss.plan.done / iss.plan.total) * 100)
                      : null;
                return (
                  <DesktopCard
                    key={`issue-${iss.id}`}
                    testId={`working-issue-${iss.id}`}
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <AvatarBadge name={iss.agent || "Teammate"} seed={iss.assigneeAgentId ?? iss.agent ?? "main"} size={28} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: TASKS_TOKENS.text }}>{iss.title}</div>
                          <div style={{ fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                            {iss.live?.doing ?? iss.plan?.current?.title ?? iss.live?.statusSummary ?? "In progress"}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <DesktopBadge tone="info" dot>
                          Running
                        </DesktopBadge>
                        <DesktopButton variant="secondary" onClick={() => actions.navigate("tasks.detail", { taskId: iss.id })}>
                          Open
                        </DesktopButton>
                      </div>
                    </div>
                    {progress !== null ? <DesktopProgressBar value={progress} tone="accent" /> : null}
                  </DesktopCard>
                );
              })}

              {filteredJobs.map((job) => (
                <DesktopCard key={job.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: TASKS_TOKENS.text }}>{job.title || job.name || job.id}</div>
                    <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>
                      {[job.place, job.kind, job.state].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <DesktopBadge tone={job.state === "failed" ? "danger" : job.state === "running" ? "info" : "neutral"}>
                      {job.state}
                    </DesktopBadge>
                    {job.stop && actions.stopJob ? (
                      <DesktopButton
                        variant="danger"
                        disabled={actingId === job.id}
                        onClick={() => {
                          handleJobAction(job, "stop").catch(() => undefined);
                        }}
                      >
                        Stop
                      </DesktopButton>
                    ) : null}
                  </div>
                </DesktopCard>
              ))}

              {activeIssues.length === 0 && filteredJobs.length === 0 ? (
                <DesktopEmptyState
                  icon="sparkles"
                  title="Nothing running right now"
                  description="Active teammate tasks and live background jobs appear here with real-time progress."
                />
              ) : null}
            </div>
          ) : activeTab === "sessions" ? (
            filteredSessions.length === 0 ? (
              <DesktopEmptyState
                icon="terminal"
                title="No device sessions"
                description="Start a device run from any task to inspect live terminal/runner sessions here."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: SPACING.sm }}>
                {filteredSessions.map((sess) => (
                  <DesktopCard
                    key={sess.id}
                    testId={`working-session-${sess.id}`}
                    style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <TasksDesktopIcon name="terminal" size={15} color={TASKS_TOKENS.textMuted} />
                        <b style={{ color: TASKS_TOKENS.text }}>{sess.title || sess.id}</b>
                        <DesktopBadge tone={sess.status === "running" ? "info" : sess.status === "failed" ? "danger" : "neutral"}>
                          {sess.status}
                        </DesktopBadge>
                      </div>
                      <div style={{ marginTop: 3, fontSize: TYPOGRAPHY.caption.fontSize, color: TASKS_TOKENS.textMuted }}>
                        {[sess.machine, sess.place, sess.doing ?? sess.statusLine].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textFaint }}>
                        {formatRelativeTime(sess.updatedAt)}
                      </span>
                      <DesktopButton variant="secondary" onClick={() => actions.navigate("tasks.session", { sessionId: sess.id })}>
                        Inspect
                      </DesktopButton>
                    </div>
                  </DesktopCard>
                ))}
              </div>
            )
          ) : activeTab === "services" ? (
            filteredJobs.length === 0 ? (
              <DesktopEmptyState
                icon="sliders"
                title="No background services"
                description="Long-running services and servers appear here."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {filteredJobs.map((job) => (
                  <div
                    key={job.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 12px",
                      borderRadius: RADII.md,
                      border: `1px solid ${TASKS_TOKENS.borderLight}`,
                      backgroundColor: TASKS_TOKENS.cardBg,
                    }}
                  >
                    <div>
                      <b style={{ color: TASKS_TOKENS.text }}>{job.title || job.name || job.id}</b>
                      <div style={{ fontSize: TYPOGRAPHY.micro.fontSize, color: TASKS_TOKENS.textMuted }}>{job.place}</div>
                    </div>
                    <DesktopBadge tone={job.state === "running" ? "success" : "neutral"}>{job.state}</DesktopBadge>
                  </div>
                ))}
              </div>
            )
          ) : customRenderers?.renderScheduledTab ? (
            customRenderers.renderScheduledTab()
          ) : (
            <DesktopEmptyState
              icon="calendar"
              title="Scheduled routines"
              description="Scheduled jobs and recurring routines are managed by the host schedule view."
            />
          )}
        </div>
      </div>
    </div>
  );
}
