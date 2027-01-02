import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { JOBQ_API_PATHS, createJobqClient } from "../api.js";
import { formatCoresHeld, formatDurationMs, formatOutcome, formatRunningTiming, formatSummaryLine, formatThreadsBusy, formatWaitingPlan, lostCapabilities, missingPeerCapabilities, } from "../format.js";
/** Live single-page Distributed Job Queue dashboard for Desktop. */
export function JobqBoardPage({ http, pollIntervalMs = 5000 }) {
    const client = useMemo(() => createJobqClient(http), [http]);
    const [state, setState] = useState(null);
    const [error, setError] = useState(null);
    const [lastFetchedAt, setLastFetchedAt] = useState(Date.now());
    const [nowMs, setNowMs] = useState(Date.now());
    const [expandedBlockers, setExpandedBlockers] = useState({});
    const [expandedMissingCaps, setExpandedMissingCaps] = useState({});
    const [showAllHistory, setShowAllHistory] = useState(false);
    const [activeLogJobId, setActiveLogJobId] = useState(null);
    const [activeLogText, setActiveLogText] = useState("");
    const [showSubmit, setShowSubmit] = useState(false);
    const [busyAction, setBusyAction] = useState(null);
    // Submit form state
    const [cmd, setCmd] = useState("");
    const [lane, setLane] = useState("default");
    const [kind, setKind] = useState("unit");
    const [priority, setPriority] = useState("normal");
    const [cores, setCores] = useState(2);
    const [minutes, setMinutes] = useState(5);
    const [needsText, setNeedsText] = useState("");
    const [workspacePath, setWorkspacePath] = useState(".");
    const refresh = useCallback(async (force = false) => {
        try {
            const next = await client.getState(force);
            setState(next);
            setError(null);
            setLastFetchedAt(Date.now());
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    }, [client]);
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
    const openLog = useCallback(async (jobId) => {
        setActiveLogJobId(jobId);
        setActiveLogText("Loading log…");
        try {
            const res = await client.getLog(jobId);
            setActiveLogText(res.log || "(no output yet)");
        }
        catch (err) {
            setActiveLogText(`Failed to load log: ${err instanceof Error ? err.message : String(err)}`);
        }
    }, [client]);
    const handleToggleMachine = useCallback(async (machine) => {
        setBusyAction(`machine:${machine.machine}`);
        try {
            await client.patchMachine(machine.machine, { enabled: !machine.enabled });
            await refresh(true);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
        finally {
            setBusyAction(null);
        }
    }, [client, refresh]);
    const handleToggleLane = useCallback(async (laneName, paused) => {
        setBusyAction(`lane:${laneName}`);
        try {
            await client.patchLane(laneName, !paused);
            await refresh(true);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
        finally {
            setBusyAction(null);
        }
    }, [client, refresh]);
    const handleCancelJob = useCallback(async (jobId) => {
        setBusyAction(`cancel:${jobId}`);
        try {
            await client.cancelJob(jobId);
            await refresh(true);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
        finally {
            setBusyAction(null);
        }
    }, [client, refresh]);
    const handleSubmit = useCallback(async (e) => {
        e.preventDefault();
        if (!cmd.trim())
            return;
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
        }
        catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
        finally {
            setBusyAction(null);
        }
    }, [client, cmd, lane, kind, priority, cores, minutes, needsText, workspacePath, refresh]);
    const ageSecs = Math.max(0, Math.floor((nowMs - lastFetchedAt) / 1000));
    const historyRows = state ? (showAllHistory ? state.history : state.history.slice(0, 10)) : [];
    return (_jsxs("div", { className: "jq-page", "data-testid": "jobq-board-page", children: [_jsxs("header", { className: "jq-header", children: [_jsxs("div", { children: [_jsx("h1", { className: "jq-title", children: "Job Queue" }), _jsx("p", { className: "jq-summary", "data-testid": "jobq-summary-line", children: state ? formatSummaryLine(state.summary) : "Loading queue state…" })] }), _jsxs("div", { className: "jq-header-actions", children: [_jsxs("span", { className: ageSecs > 15 ? "jq-freshness jq-freshness-stale" : "jq-freshness", children: ["updated ", ageSecs, "s ago"] }), _jsx("button", { type: "button", className: "jq-btn", onClick: () => {
                                    refresh(true).catch(() => undefined);
                                }, children: "Refresh" }), _jsx("button", { type: "button", className: "jq-btn jq-btn-primary", "data-testid": "jobq-open-submit", onClick: () => setShowSubmit((v) => !v), children: showSubmit ? "Close" : "+ Submit job" })] })] }), error ? (_jsx("div", { className: "jq-chip jq-chip-err", role: "alert", children: error })) : null, showSubmit ? (_jsxs("form", { className: "jq-form", onSubmit: (e) => {
                    handleSubmit(e).catch(() => undefined);
                }, "data-testid": "jobq-submit-form", children: [_jsxs("label", { className: "jq-field", children: ["Command", _jsx("input", { "data-testid": "jobq-cmd-input", value: cmd, onChange: (e) => setCmd(e.target.value), placeholder: "cargo test -p opensecond-core", required: true })] }), _jsxs("label", { className: "jq-field", children: ["Workspace path", _jsx("input", { value: workspacePath, onChange: (e) => setWorkspacePath(e.target.value), placeholder: "." })] }), _jsxs("label", { className: "jq-field", children: ["Lane", _jsx("input", { value: lane, onChange: (e) => setLane(e.target.value), placeholder: "default" })] }), _jsxs("label", { className: "jq-field", children: ["Kind", _jsxs("select", { value: kind, onChange: (e) => setKind(e.target.value), children: [_jsx("option", { value: "check", children: "check" }), _jsx("option", { value: "unit", children: "unit" }), _jsx("option", { value: "spec", children: "spec" }), _jsx("option", { value: "build", children: "build" }), _jsx("option", { value: "measure", children: "measure" }), _jsx("option", { value: "gate", children: "gate" }), _jsx("option", { value: "mobile", children: "mobile" }), _jsx("option", { value: "custom", children: "custom" })] })] }), _jsxs("label", { className: "jq-field", children: ["Priority", _jsxs("select", { value: priority, onChange: (e) => setPriority(e.target.value), children: [_jsx("option", { value: "top", children: "top" }), _jsx("option", { value: "high", children: "high" }), _jsx("option", { value: "normal", children: "normal" }), _jsx("option", { value: "background", children: "background" })] })] }), _jsxs("label", { className: "jq-field", children: ["Cores", _jsx("input", { type: "number", min: 1, max: 64, value: cores, onChange: (e) => setCores(Number(e.target.value)) })] }), _jsxs("label", { className: "jq-field", children: ["Est. minutes", _jsx("input", { type: "number", min: 1, max: 1440, value: minutes, onChange: (e) => setMinutes(Number(e.target.value)) })] }), _jsxs("label", { className: "jq-field", children: ["Needs (comma-separated)", _jsx("input", { value: needsText, onChange: (e) => setNeedsText(e.target.value), placeholder: "browser, gpu, os:macos" })] }), _jsx("div", { className: "jq-field", style: { justifyContent: "flex-end" }, children: _jsx("button", { type: "submit", className: "jq-btn jq-btn-primary", "data-testid": "jobq-submit-btn", disabled: busyAction === "submit", children: "Submit to queue" }) })] })) : null, _jsxs("section", { children: [_jsxs("div", { className: "jq-section-head", children: [_jsx("h2", { className: "jq-section-title", children: "Machines" }), state?.summary.paceReference ? _jsxs("span", { className: "jq-tile-meta", children: ["pace ref: ", state.summary.paceReference] }) : null] }), _jsxs("div", { className: "jq-machines", children: [(state?.machines ?? []).map((m) => {
                                const coresInfo = formatCoresHeld(m);
                                const loadInfo = formatThreadsBusy(m);
                                const missing = missingPeerCapabilities(m, state?.machines ?? []);
                                const lost = lostCapabilities(m);
                                const pct = Math.min(100, Math.round((m.coresHeld / Math.max(1, m.coreBudget)) * 100));
                                const tickPct = m.threadsBusy !== null && m.threadsBusy !== undefined && m.loadMax && m.loadMax > 0
                                    ? Math.min(100, Math.round((m.threadsBusy / m.loadMax) * 100))
                                    : null;
                                return (_jsxs("div", { className: m.online ? "jq-tile" : "jq-tile jq-tile-offline", "data-testid": `jobq-machine-${m.machine}`, children: [_jsxs("div", { className: "jq-tile-top", children: [_jsxs("div", { children: [_jsx("div", { className: "jq-tile-name", children: m.place || m.machine }), _jsxs("div", { className: "jq-tile-meta", children: [m.online ? (m.os ?? "online") : "offline", " \u00B7 pace ", m.pace.toFixed(2), " (", m.paceSource, ")", m.likelyNext > 0 ? ` · ≈${m.likelyNext} likely next` : ""] })] }), _jsx("button", { type: "button", className: m.enabled ? "jq-btn jq-btn-primary" : "jq-btn", "data-testid": `jobq-machine-toggle-${m.machine}`, disabled: busyAction === `machine:${m.machine}`, onClick: () => {
                                                        handleToggleMachine(m).catch(() => undefined);
                                                    }, children: m.enabled ? "On" : "Off" })] }), _jsxs("div", { className: "jq-bar-track", "aria-label": coresInfo.label, children: [_jsx("div", { className: coresInfo.over ? "jq-bar-fill jq-bar-fill-over" : "jq-bar-fill", style: { width: `${pct}%` } }), tickPct !== null ? _jsx("div", { className: "jq-bar-tick", style: { left: `${tickPct}%` } }) : null] }), _jsxs("div", { className: "jq-tile-meta", children: [_jsx("span", { className: coresInfo.over ? "jq-over" : undefined, children: coresInfo.label }), " · ", _jsx("span", { className: loadInfo.over ? "jq-over" : undefined, children: loadInfo.label })] }), _jsxs("div", { className: "jq-tile-meta", children: ["browser ", m.browsersUsed, " of ", m.browserMax, " · ", m.gpuPagesMax > 0 ? `GPU ${m.gpuPagesUsed} of ${m.gpuPagesMax} pages` : "GPU pages not set"] }), m.memoryPressureBlocked ? (_jsx("div", { className: "jq-chip jq-chip-warn", children: m.memoryPressureReason ?? "short of memory: paused" })) : null, m.drainingForJobId ? _jsxs("div", { className: "jq-chip jq-chip-warn", children: ["draining for ", m.drainingForJobId] }) : null, _jsxs("div", { className: "jq-chips", children: [m.capabilities
                                                    .filter((c) => !c.startsWith("os:") && !c.startsWith("arch:"))
                                                    .map((cap) => (_jsx("span", { className: "jq-chip", children: cap }, cap))), lost.map((item) => (_jsxs("span", { className: "jq-chip jq-chip-warn", title: item.why, children: [item.name, " lost at ", item.lostAt] }, `lost-${item.name}`))), missing.length > 0 ? (_jsxs("button", { type: "button", className: "jq-chip", onClick: () => setExpandedMissingCaps((prev) => ({ ...prev, [m.machine]: !prev[m.machine] })), children: ["+", missing.length, " not here"] })) : null] }), expandedMissingCaps[m.machine] && missing.length > 0 ? (_jsx("div", { className: "jq-popover", children: missing.map((item) => (_jsxs("div", { children: [_jsxs("strong", { children: [item.name, ":"] }), " ", item.why] }, item.name))) })) : null] }, m.machine));
                            }), state && state.machines.length === 0 ? (_jsx("div", { className: "jq-tile-meta", children: "No paired runners reported yet. Pair a runner in Settings \u2192 Devices." })) : null] })] }), _jsxs("section", { children: [_jsx("div", { className: "jq-section-head", children: _jsxs("h2", { className: "jq-section-title", children: ["Running (", state?.running.length ?? 0, ")"] }) }), (state?.running.length ?? 0) === 0 ? (_jsx("div", { className: "jq-tile-meta", children: "Nothing running right now." })) : (_jsxs("table", { className: "jq-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Job" }), _jsx("th", { children: "Machine" }), _jsx("th", { children: "Progress" }), _jsx("th", { children: "Actions" })] }) }), _jsx("tbody", { children: (state?.running ?? []).map((job) => {
                                    const timing = formatRunningTiming(job, nowMs);
                                    return (_jsxs("tr", { "data-testid": `jobq-running-${job.id}`, children: [_jsxs("td", { children: [_jsx("div", { className: "jq-job-title", children: job.title }), _jsxs("div", { className: "jq-job-sub", children: [job.lane, " \u00B7 ", job.kind, " \u00B7 ", job.coresReserved, "c (", job.coresSource, ")", job.gpuGranted ? ` · GPU (${job.gpuPages ?? 1}p)` : ""] })] }), _jsx("td", { children: job.machine ?? "–" }), _jsx("td", { className: timing.overTime ? "jq-over" : undefined, children: timing.label }), _jsxs("td", { children: [_jsx("button", { type: "button", className: "jq-btn", onClick: () => {
                                                            openLog(job.id).catch(() => undefined);
                                                        }, children: "Log" }), " ", _jsx("button", { type: "button", className: "jq-btn jq-btn-danger", disabled: busyAction === `cancel:${job.id}`, onClick: () => {
                                                            handleCancelJob(job.id).catch(() => undefined);
                                                        }, children: "Cancel" })] })] }, job.id));
                                }) })] }))] }), _jsxs("section", { children: [_jsxs("div", { className: "jq-section-head", children: [_jsxs("h2", { className: "jq-section-title", children: ["Waiting (", state?.waiting.length ?? 0, ")"] }), _jsx("div", { className: "jq-chips", children: (state?.lanes ?? []).map((l) => (_jsxs("button", { type: "button", className: l.paused ? "jq-chip jq-chip-warn" : "jq-chip", "data-testid": `jobq-lane-${l.lane}`, disabled: busyAction === `lane:${l.lane}`, onClick: () => {
                                        handleToggleLane(l.lane, l.paused).catch(() => undefined);
                                    }, children: [l.lane, " (", l.running, "/", l.waiting, ") \u00B7 ", l.paused ? "Resume" : "Pause"] }, l.lane))) })] }), (state?.waiting.length ?? 0) === 0 ? (_jsx("div", { className: "jq-tile-meta", children: "Queue is empty." })) : (_jsxs("table", { className: "jq-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Job" }), _jsx("th", { children: "Likely" }), _jsx("th", { children: "Why waiting" }), _jsx("th", { children: "Actions" })] }) }), _jsx("tbody", { children: (state?.waiting ?? []).map((job) => {
                                    const open = Boolean(expandedBlockers[job.id]);
                                    return (_jsxs("tr", { "data-testid": `jobq-waiting-${job.id}`, children: [_jsxs("td", { children: [_jsx("div", { className: "jq-job-title", children: job.title }), _jsxs("div", { className: "jq-job-sub", children: [job.lane, " \u00B7 ", job.priority, " \u00B7 ", job.coresAsk, "c", job.needs.length > 0 ? ` · needs: ${job.needs.join(", ")}` : ""] })] }), _jsx("td", { children: formatWaitingPlan(job) }), _jsxs("td", { children: [_jsx("div", { children: job.whyNotNow ?? "starting now" }), job.whyNotElsewhere.length > 0 ? (_jsx("button", { type: "button", className: "jq-btn", style: { marginTop: 4 }, "data-testid": `jobq-why-btn-${job.id}`, onClick: () => setExpandedBlockers((prev) => ({ ...prev, [job.id]: !prev[job.id] })), children: open ? "Hide reasons" : `Why not elsewhere (${job.whyNotElsewhere.length})` })) : null, open ? (_jsx("div", { className: "jq-popover", "data-testid": `jobq-why-popover-${job.id}`, children: job.whyNotElsewhere.map((b, idx) => (_jsxs("div", { children: [_jsxs("strong", { children: [b.machine, ":"] }), " ", b.reason] }, `${b.machine}-${idx}`))) })) : null] }), _jsx("td", { children: _jsx("button", { type: "button", className: "jq-btn jq-btn-danger", "data-testid": `jobq-cancel-${job.id}`, disabled: busyAction === `cancel:${job.id}`, onClick: () => {
                                                        handleCancelJob(job.id).catch(() => undefined);
                                                    }, children: "Cancel" }) })] }, job.id));
                                }) })] }))] }), activeLogJobId ? (_jsxs("section", { "data-testid": "jobq-log-drawer", children: [_jsxs("div", { className: "jq-section-head", children: [_jsxs("h2", { className: "jq-section-title", children: ["Log \u00B7 ", activeLogJobId] }), _jsxs("div", { className: "jq-header-actions", children: [_jsx("button", { type: "button", className: "jq-btn", onClick: () => {
                                            openLog(activeLogJobId).catch(() => undefined);
                                        }, children: "Reload log" }), _jsx("button", { type: "button", className: "jq-btn", onClick: () => setActiveLogJobId(null), children: "Close" })] })] }), _jsx("pre", { className: "jq-log-pre", children: activeLogText })] })) : null, _jsxs("section", { children: [_jsxs("div", { className: "jq-section-head", children: [_jsxs("h2", { className: "jq-section-title", children: ["History (", state?.history.length ?? 0, ")"] }), (state?.history.length ?? 0) > 10 ? (_jsx("button", { type: "button", className: "jq-btn", onClick: () => setShowAllHistory((v) => !v), children: showAllHistory ? "Show 10" : `Show ${state?.history.length ?? 50}` })) : null] }), historyRows.length === 0 ? (_jsx("div", { className: "jq-tile-meta", children: "No finished jobs yet." })) : (_jsxs("table", { className: "jq-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Job" }), _jsx("th", { children: "Machine" }), _jsx("th", { children: "Outcome" }), _jsx("th", { children: "Duration" }), _jsx("th", { children: "Logs" })] }) }), _jsx("tbody", { children: historyRows.map((job) => {
                                    const outcome = formatOutcome(job);
                                    const chipClass = outcome.tone === "ok"
                                        ? "jq-chip jq-chip-ok"
                                        : outcome.tone === "warn"
                                            ? "jq-chip jq-chip-warn"
                                            : outcome.tone === "error"
                                                ? "jq-chip jq-chip-err"
                                                : "jq-chip";
                                    const dur = job.startedAtMs && job.endedAtMs ? formatDurationMs(Math.max(0, job.endedAtMs - job.startedAtMs)) : "–";
                                    return (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("div", { className: "jq-job-title", children: job.title }), _jsxs("div", { className: "jq-job-sub", children: [job.lane, " \u00B7 ", job.kind, job.outcomeReason ? ` · ${job.outcomeReason}` : ""] })] }), _jsx("td", { children: job.machine ?? "–" }), _jsx("td", { children: _jsx("span", { className: chipClass, children: outcome.label }) }), _jsx("td", { children: dur }), _jsxs("td", { children: [_jsx("button", { type: "button", className: "jq-btn", onClick: () => {
                                                            openLog(job.id).catch(() => undefined);
                                                        }, children: "Log" }), job.artifactReady ? (_jsxs(_Fragment, { children: [" ", _jsx("a", { className: "jq-btn", href: JOBQ_API_PATHS.artifacts(job.id), download: true, children: "Artifacts" })] })) : null] })] }, job.id));
                                }) })] }))] })] }));
}
