import type { HostHttpClient } from "@opensecond/client-kernel";
import { useCallback, useEffect, useMemo, useState } from "react";
import { JOBQ_API_PATHS, createJobqClient, type JobqApiClient } from "../api.js";
import {
  formatCoresHeld,
  formatDurationMs,
  formatOutcome,
  formatRunningTiming,
  formatSummaryLine,
  formatThreadsBusy,
  formatWaitingPlan,
  lostCapabilities,
  missingPeerCapabilities,
} from "../format.js";
import type { JobKind, JobPriority, JobRowDto, JobqStateResponse, MachineTileDto } from "../model.js";

/** Props injected by the Desktop host shell into the Job Queue board page. */
export interface JobqBoardPageProps {
  readonly http: HostHttpClient;
  readonly pollIntervalMs?: number;
}

/** Live single-page Distributed Job Queue dashboard for Desktop. */
export function JobqBoardPage({ http, pollIntervalMs = 5000 }: JobqBoardPageProps) {
  const client: JobqApiClient = useMemo(() => createJobqClient(http), [http]);
  const [state, setState] = useState<JobqStateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<number>(Date.now());
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [expandedBlockers, setExpandedBlockers] = useState<Record<string, boolean>>({});
  const [expandedMissingCaps, setExpandedMissingCaps] = useState<Record<string, boolean>>({});
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [activeLogJobId, setActiveLogJobId] = useState<string | null>(null);
  const [activeLogText, setActiveLogText] = useState<string>("");
  const [showSubmit, setShowSubmit] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Submit form state
  const [cmd, setCmd] = useState("");
  const [lane, setLane] = useState("default");
  const [kind, setKind] = useState<JobKind>("unit");
  const [priority, setPriority] = useState<JobPriority>("normal");
  const [cores, setCores] = useState(2);
  const [minutes, setMinutes] = useState(5);
  const [needsText, setNeedsText] = useState("");
  const [workspacePath, setWorkspacePath] = useState(".");

  const refresh = useCallback(
    async (force = false) => {
      try {
        const next = await client.getState(force);
        setState(next);
        setError(null);
        setLastFetchedAt(Date.now());
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [client],
  );

  useEffect(() => {
    refresh(true).catch(() => undefined);
    const poll = setInterval(() => {
      refresh(false).catch(() => undefined);
    }, pollIntervalMs);
    const tick = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh, pollIntervalMs]);

  const openLog = useCallback(
    async (jobId: string) => {
      setActiveLogJobId(jobId);
      setActiveLogText("Loading log…");
      try {
        const res = await client.getLog(jobId);
        setActiveLogText(res.log || "(no output yet)");
      } catch (err) {
        setActiveLogText(`Failed to load log: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [client],
  );

  const handleToggleMachine = useCallback(
    async (machine: MachineTileDto) => {
      setBusyAction(`machine:${machine.machine}`);
      try {
        await client.patchMachine(machine.machine, { enabled: !machine.enabled });
        await refresh(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusyAction(null);
      }
    },
    [client, refresh],
  );

  const handleToggleLane = useCallback(
    async (laneName: string, paused: boolean) => {
      setBusyAction(`lane:${laneName}`);
      try {
        await client.patchLane(laneName, !paused);
        await refresh(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusyAction(null);
      }
    },
    [client, refresh],
  );

  const handleCancelJob = useCallback(
    async (jobId: string) => {
      setBusyAction(`cancel:${jobId}`);
      try {
        await client.cancelJob(jobId);
        await refresh(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusyAction(null);
      }
    },
    [client, refresh],
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!cmd.trim()) return;
      setBusyAction("submit");
      try {
        const needs = needsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        await client.submitJob({
          command: cmd.trim(),
          lane: lane.trim() || "default",
          kind,
          priority,
          cores: Math.max(1, cores),
          minutes: Math.max(1, minutes),
          needs,
          mode: "workspace_snapshot",
          workspacePath: workspacePath.trim() || ".",
        });
        setCmd("");
        setShowSubmit(false);
        await refresh(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusyAction(null);
      }
    },
    [client, cmd, lane, kind, priority, cores, minutes, needsText, workspacePath, refresh],
  );

  const ageSecs = Math.max(0, Math.floor((nowMs - lastFetchedAt) / 1000));
  const historyRows = state ? (showAllHistory ? state.history : state.history.slice(0, 10)) : [];

  return (
    <div className="jq-page" data-testid="jobq-board-page">
      <header className="jq-header">
        <div>
          <h1 className="jq-title">Job Queue</h1>
          <p className="jq-summary" data-testid="jobq-summary-line">
            {state ? formatSummaryLine(state.summary) : "Loading queue state…"}
          </p>
        </div>
        <div className="jq-header-actions">
          <span className={ageSecs > 15 ? "jq-freshness jq-freshness-stale" : "jq-freshness"}>updated {ageSecs}s ago</span>
          <button
            type="button"
            className="jq-btn"
            onClick={() => {
              refresh(true).catch(() => undefined);
            }}
          >
            Refresh
          </button>
          <button type="button" className="jq-btn jq-btn-primary" data-testid="jobq-open-submit" onClick={() => setShowSubmit((v) => !v)}>
            {showSubmit ? "Close" : "+ Submit job"}
          </button>
        </div>
      </header>

      {error ? (
        <div className="jq-chip jq-chip-err" role="alert">
          {error}
        </div>
      ) : null}

      {showSubmit ? (
        <form
          className="jq-form"
          onSubmit={(e) => {
            handleSubmit(e).catch(() => undefined);
          }}
          data-testid="jobq-submit-form"
        >
          <label className="jq-field">
            Command
            <input
              data-testid="jobq-cmd-input"
              value={cmd}
              onChange={(e) => setCmd(e.target.value)}
              placeholder="cargo test -p opensecond-core"
              required
            />
          </label>
          <label className="jq-field">
            Workspace path
            <input value={workspacePath} onChange={(e) => setWorkspacePath(e.target.value)} placeholder="." />
          </label>
          <label className="jq-field">
            Lane
            <input value={lane} onChange={(e) => setLane(e.target.value)} placeholder="default" />
          </label>
          <label className="jq-field">
            Kind
            <select value={kind} onChange={(e) => setKind(e.target.value as JobKind)}>
              <option value="check">check</option>
              <option value="unit">unit</option>
              <option value="spec">spec</option>
              <option value="build">build</option>
              <option value="measure">measure</option>
              <option value="gate">gate</option>
              <option value="mobile">mobile</option>
              <option value="custom">custom</option>
            </select>
          </label>
          <label className="jq-field">
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as JobPriority)}>
              <option value="top">top</option>
              <option value="high">high</option>
              <option value="normal">normal</option>
              <option value="background">background</option>
            </select>
          </label>
          <label className="jq-field">
            Cores
            <input type="number" min={1} max={64} value={cores} onChange={(e) => setCores(Number(e.target.value))} />
          </label>
          <label className="jq-field">
            Est. minutes
            <input type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </label>
          <label className="jq-field">
            Needs (comma-separated)
            <input value={needsText} onChange={(e) => setNeedsText(e.target.value)} placeholder="browser, gpu, os:macos" />
          </label>
          <div className="jq-field" style={{ justifyContent: "flex-end" }}>
            <button type="submit" className="jq-btn jq-btn-primary" data-testid="jobq-submit-btn" disabled={busyAction === "submit"}>
              Submit to queue
            </button>
          </div>
        </form>
      ) : null}

      <section>
        <div className="jq-section-head">
          <h2 className="jq-section-title">Machines</h2>
          {state?.summary.paceReference ? <span className="jq-tile-meta">pace ref: {state.summary.paceReference}</span> : null}
        </div>
        <div className="jq-machines">
          {(state?.machines ?? []).map((m) => {
            const coresInfo = formatCoresHeld(m);
            const loadInfo = formatThreadsBusy(m);
            const missing = missingPeerCapabilities(m, state?.machines ?? []);
            const lost = lostCapabilities(m);
            const pct = Math.min(100, Math.round((m.coresHeld / Math.max(1, m.coreBudget)) * 100));
            const tickPct =
              m.threadsBusy !== null && m.threadsBusy !== undefined && m.loadMax && m.loadMax > 0
                ? Math.min(100, Math.round((m.threadsBusy / m.loadMax) * 100))
                : null;
            return (
              <div key={m.machine} className={m.online ? "jq-tile" : "jq-tile jq-tile-offline"} data-testid={`jobq-machine-${m.machine}`}>
                <div className="jq-tile-top">
                  <div>
                    <div className="jq-tile-name">{m.place || m.machine}</div>
                    <div className="jq-tile-meta">
                      {m.online ? (m.os ?? "online") : "offline"} · pace {m.pace.toFixed(2)} ({m.paceSource})
                      {m.likelyNext > 0 ? ` · ≈${m.likelyNext} likely next` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={m.enabled ? "jq-btn jq-btn-primary" : "jq-btn"}
                    data-testid={`jobq-machine-toggle-${m.machine}`}
                    disabled={busyAction === `machine:${m.machine}`}
                    onClick={() => {
                      handleToggleMachine(m).catch(() => undefined);
                    }}
                  >
                    {m.enabled ? "On" : "Off"}
                  </button>
                </div>

                <div className="jq-bar-track" aria-label={coresInfo.label}>
                  <div className={coresInfo.over ? "jq-bar-fill jq-bar-fill-over" : "jq-bar-fill"} style={{ width: `${pct}%` }} />
                  {tickPct !== null ? <div className="jq-bar-tick" style={{ left: `${tickPct}%` }} /> : null}
                </div>

                <div className="jq-tile-meta">
                  <span className={coresInfo.over ? "jq-over" : undefined}>{coresInfo.label}</span>
                  {" · "}
                  <span className={loadInfo.over ? "jq-over" : undefined}>{loadInfo.label}</span>
                </div>

                <div className="jq-tile-meta">
                  browser {m.browsersUsed} of {m.browserMax}
                  {" · "}
                  {m.gpuPagesMax > 0 ? `GPU ${m.gpuPagesUsed} of ${m.gpuPagesMax} pages` : "GPU pages not set"}
                </div>

                {m.memoryPressureBlocked ? (
                  <div className="jq-chip jq-chip-warn">{m.memoryPressureReason ?? "short of memory: paused"}</div>
                ) : null}

                {m.drainingForJobId ? <div className="jq-chip jq-chip-warn">draining for {m.drainingForJobId}</div> : null}

                <div className="jq-chips">
                  {m.capabilities
                    .filter((c) => !c.startsWith("os:") && !c.startsWith("arch:"))
                    .map((cap) => (
                      <span key={cap} className="jq-chip">
                        {cap}
                      </span>
                    ))}
                  {lost.map((item) => (
                    <span key={`lost-${item.name}`} className="jq-chip jq-chip-warn" title={item.why}>
                      {item.name} lost at {item.lostAt}
                    </span>
                  ))}
                  {missing.length > 0 ? (
                    <button
                      type="button"
                      className="jq-chip"
                      onClick={() => setExpandedMissingCaps((prev) => ({ ...prev, [m.machine]: !prev[m.machine] }))}
                    >
                      +{missing.length} not here
                    </button>
                  ) : null}
                </div>

                {expandedMissingCaps[m.machine] && missing.length > 0 ? (
                  <div className="jq-popover">
                    {missing.map((item) => (
                      <div key={item.name}>
                        <strong>{item.name}:</strong> {item.why}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
          {state && state.machines.length === 0 ? (
            <div className="jq-tile-meta">No paired runners reported yet. Pair a runner in Settings → Devices.</div>
          ) : null}
        </div>
      </section>

      <section>
        <div className="jq-section-head">
          <h2 className="jq-section-title">Running ({state?.running.length ?? 0})</h2>
        </div>
        {(state?.running.length ?? 0) === 0 ? (
          <div className="jq-tile-meta">Nothing running right now.</div>
        ) : (
          <table className="jq-table">
            <thead>
              <tr>
                <th>Job</th>
                <th>Machine</th>
                <th>Progress</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(state?.running ?? []).map((job) => {
                const timing = formatRunningTiming(job, nowMs);
                return (
                  <tr key={job.id} data-testid={`jobq-running-${job.id}`}>
                    <td>
                      <div className="jq-job-title">{job.title}</div>
                      <div className="jq-job-sub">
                        {job.lane} · {job.kind} · {job.coresReserved}c ({job.coresSource})
                        {job.gpuGranted ? ` · GPU (${job.gpuPages ?? 1}p)` : ""}
                      </div>
                    </td>
                    <td>{job.machine ?? "–"}</td>
                    <td className={timing.overTime ? "jq-over" : undefined}>{timing.label}</td>
                    <td>
                      <button
                        type="button"
                        className="jq-btn"
                        onClick={() => {
                          openLog(job.id).catch(() => undefined);
                        }}
                      >
                        Log
                      </button>{" "}
                      <button
                        type="button"
                        className="jq-btn jq-btn-danger"
                        disabled={busyAction === `cancel:${job.id}`}
                        onClick={() => {
                          handleCancelJob(job.id).catch(() => undefined);
                        }}
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <div className="jq-section-head">
          <h2 className="jq-section-title">Waiting ({state?.waiting.length ?? 0})</h2>
          <div className="jq-chips">
            {(state?.lanes ?? []).map((l) => (
              <button
                key={l.lane}
                type="button"
                className={l.paused ? "jq-chip jq-chip-warn" : "jq-chip"}
                data-testid={`jobq-lane-${l.lane}`}
                disabled={busyAction === `lane:${l.lane}`}
                onClick={() => {
                  handleToggleLane(l.lane, l.paused).catch(() => undefined);
                }}
              >
                {l.lane} ({l.running}/{l.waiting}) · {l.paused ? "Resume" : "Pause"}
              </button>
            ))}
          </div>
        </div>
        {(state?.waiting.length ?? 0) === 0 ? (
          <div className="jq-tile-meta">Queue is empty.</div>
        ) : (
          <table className="jq-table">
            <thead>
              <tr>
                <th>Job</th>
                <th>Likely</th>
                <th>Why waiting</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(state?.waiting ?? []).map((job: JobRowDto) => {
                const open = Boolean(expandedBlockers[job.id]);
                return (
                  <tr key={job.id} data-testid={`jobq-waiting-${job.id}`}>
                    <td>
                      <div className="jq-job-title">{job.title}</div>
                      <div className="jq-job-sub">
                        {job.lane} · {job.priority} · {job.coresAsk}c{job.needs.length > 0 ? ` · needs: ${job.needs.join(", ")}` : ""}
                      </div>
                    </td>
                    <td>{formatWaitingPlan(job)}</td>
                    <td>
                      <div>{job.whyNotNow ?? "starting now"}</div>
                      {job.whyNotElsewhere.length > 0 ? (
                        <button
                          type="button"
                          className="jq-btn"
                          style={{ marginTop: 4 }}
                          data-testid={`jobq-why-btn-${job.id}`}
                          onClick={() => setExpandedBlockers((prev) => ({ ...prev, [job.id]: !prev[job.id] }))}
                        >
                          {open ? "Hide reasons" : `Why not elsewhere (${job.whyNotElsewhere.length})`}
                        </button>
                      ) : null}
                      {open ? (
                        <div className="jq-popover" data-testid={`jobq-why-popover-${job.id}`}>
                          {job.whyNotElsewhere.map((b, idx) => (
                            <div key={`${b.machine}-${idx}`}>
                              <strong>{b.machine}:</strong> {b.reason}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="jq-btn jq-btn-danger"
                        data-testid={`jobq-cancel-${job.id}`}
                        disabled={busyAction === `cancel:${job.id}`}
                        onClick={() => {
                          handleCancelJob(job.id).catch(() => undefined);
                        }}
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {activeLogJobId ? (
        <section data-testid="jobq-log-drawer">
          <div className="jq-section-head">
            <h2 className="jq-section-title">Log · {activeLogJobId}</h2>
            <div className="jq-header-actions">
              <button
                type="button"
                className="jq-btn"
                onClick={() => {
                  openLog(activeLogJobId).catch(() => undefined);
                }}
              >
                Reload log
              </button>
              <button type="button" className="jq-btn" onClick={() => setActiveLogJobId(null)}>
                Close
              </button>
            </div>
          </div>
          <pre className="jq-log-pre">{activeLogText}</pre>
        </section>
      ) : null}

      <section>
        <div className="jq-section-head">
          <h2 className="jq-section-title">History ({state?.history.length ?? 0})</h2>
          {(state?.history.length ?? 0) > 10 ? (
            <button type="button" className="jq-btn" onClick={() => setShowAllHistory((v) => !v)}>
              {showAllHistory ? "Show 10" : `Show ${state?.history.length ?? 50}`}
            </button>
          ) : null}
        </div>
        {historyRows.length === 0 ? (
          <div className="jq-tile-meta">No finished jobs yet.</div>
        ) : (
          <table className="jq-table">
            <thead>
              <tr>
                <th>Job</th>
                <th>Machine</th>
                <th>Outcome</th>
                <th>Duration</th>
                <th>Logs</th>
              </tr>
            </thead>
            <tbody>
              {historyRows.map((job) => {
                const outcome = formatOutcome(job);
                const chipClass =
                  outcome.tone === "ok"
                    ? "jq-chip jq-chip-ok"
                    : outcome.tone === "warn"
                      ? "jq-chip jq-chip-warn"
                      : outcome.tone === "error"
                        ? "jq-chip jq-chip-err"
                        : "jq-chip";
                const dur = job.startedAtMs && job.endedAtMs ? formatDurationMs(Math.max(0, job.endedAtMs - job.startedAtMs)) : "–";
                return (
                  <tr key={job.id}>
                    <td>
                      <div className="jq-job-title">{job.title}</div>
                      <div className="jq-job-sub">
                        {job.lane} · {job.kind}
                        {job.outcomeReason ? ` · ${job.outcomeReason}` : ""}
                      </div>
                    </td>
                    <td>{job.machine ?? "–"}</td>
                    <td>
                      <span className={chipClass}>{outcome.label}</span>
                    </td>
                    <td>{dur}</td>
                    <td>
                      <button
                        type="button"
                        className="jq-btn"
                        onClick={() => {
                          openLog(job.id).catch(() => undefined);
                        }}
                      >
                        Log
                      </button>
                      {job.artifactReady ? (
                        <>
                          {" "}
                          <a className="jq-btn" href={JOBQ_API_PATHS.artifacts(job.id)} download>
                            Artifacts
                          </a>
                        </>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
