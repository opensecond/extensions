import type { JobRowDto, MachineTileDto, QueueSummaryDto } from "./model.js";

/** Formats a duration in milliseconds concisely (`45s`, `3m`, `1h 12m`). */
export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const totalSecs = Math.round(ms / 1000);
  if (totalSecs < 60) return `${totalSecs}s`;
  const mins = Math.floor(totalSecs / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/** Formats an absolute timestamp as `HH:MM` in UTC or local time string. */
export function formatClockHm(tsMs: number): string {
  const d = new Date(tsMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Formats the top one-line health summary bar. */
export function formatSummaryLine(summary: QueueSummaryDto): string {
  const parts: string[] = [`${summary.running} running`, `${summary.waiting} waiting`];
  if (summary.overTime > 0) parts.push(`${summary.overTime} over time`);
  if (summary.likelyHung > 0) parts.push(`${summary.likelyHung} likely hung`);
  for (const alert of summary.alerts) {
    parts.push(alert);
  }
  return parts.join(" · ");
}

/** Formats a machine's cores-held status line (amber when past budget). */
export function formatCoresHeld(machine: MachineTileDto): { readonly label: string; readonly over: boolean } {
  const over = machine.coresHeld > machine.coreBudget;
  if (over) {
    const diff = machine.coresHeld - machine.coreBudget;
    return { label: `${machine.coresHeld} of ${machine.coreBudget} cores held (over by ${diff})`, over: true };
  }
  return { label: `${machine.coresHeld} of ${machine.coreBudget} cores held`, over: false };
}

/** Formats a machine's real-load (`threads busy`) status line. */
export function formatThreadsBusy(machine: MachineTileDto): { readonly label: string; readonly over: boolean } {
  if (machine.threadsBusy === null || machine.threadsBusy === undefined) {
    return { label: "– threads busy", over: false };
  }
  const busy = Number(machine.threadsBusy.toFixed(1));
  if (machine.loadMax !== null && machine.loadMax !== undefined && machine.loadMax > 0) {
    const over = busy > machine.loadMax;
    if (over) {
      const diff = Number((busy - machine.loadMax).toFixed(1));
      return { label: `${busy} of ${machine.loadMax} threads busy (over by ${diff})`, over: true };
    }
    return { label: `${busy} of ${machine.loadMax} threads busy`, over: false };
  }
  return { label: `${busy} threads busy`, over: false };
}

/** Returns missing capabilities offered by at least one peer machine in the fleet. */
export function missingPeerCapabilities(
  machine: MachineTileDto,
  allMachines: readonly MachineTileDto[],
): readonly { readonly name: string; readonly why: string }[] {
  const offered = new Set(machine.capabilities);
  const fleetCaps = new Set<string>();
  for (const peer of allMachines) {
    for (const cap of peer.capabilities) {
      if (!cap.startsWith("os:") && !cap.startsWith("arch:")) {
        fleetCaps.add(cap);
      }
    }
  }
  const missing: { name: string; why: string }[] = [];
  for (const cap of [...fleetCaps].sort()) {
    if (offered.has(cap)) continue;
    if (machine.neverCaps.includes(cap)) {
      missing.push({ name: cap, why: "never, by config" });
    } else {
      const detail = machine.capabilityDetails[cap];
      missing.push({ name: cap, why: detail ? detail.why : "not reported" });
    }
  }
  return missing;
}

/** Returns capabilities that drifted from healthy to unhealthy (`lostSinceMs` set). */
export function lostCapabilities(
  machine: MachineTileDto,
): readonly { readonly name: string; readonly lostAt: string; readonly why: string }[] {
  const out: { name: string; lostAt: string; why: string }[] = [];
  for (const [name, detail] of Object.entries(machine.capabilityDetails)) {
    if (!detail.ok && detail.lostSinceMs !== null && detail.lostSinceMs !== undefined && !machine.neverCaps.includes(name)) {
      out.push({ name, lostAt: formatClockHm(detail.lostSinceMs), why: detail.why });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Formats a running job's elapsed vs expected p90 timing line. */
export function formatRunningTiming(job: JobRowDto, nowMs: number): { readonly label: string; readonly overTime: boolean } {
  const started = job.startedAtMs ?? job.createdAtMs;
  const elapsed = Math.max(0, nowMs - started);
  const overTime = elapsed > job.estP90Ms;
  const base = overTime
    ? `${formatDurationMs(elapsed)} · over by ${formatDurationMs(elapsed - job.estP90Ms)} (expected ~${formatDurationMs(job.estP90Ms)})`
    : `${formatDurationMs(elapsed)} / ~${formatDurationMs(job.estP90Ms)}`;
  if (job.noCpuSinceMs !== null && job.noCpuSinceMs !== undefined) {
    const idleFor = Math.max(0, nowMs - job.noCpuSinceMs);
    return { label: `${base} · no CPU for ${formatDurationMs(idleFor)}`, overTime: true };
  }
  return { label: base, overTime };
}

/** Formats a waiting job's likely placement and ETA line. */
export function formatWaitingPlan(job: JobRowDto): string {
  if (!job.machine) return "unplaced";
  const when = job.plannedStartMs ? `~${formatClockHm(job.plannedStartMs)}` : "soon";
  const dur = `~${formatDurationMs(job.estP90Ms)}`;
  const gpuTag = job.gpuGranted ? ` · GPU (${job.gpuPages ?? 1}p)` : "";
  return `${job.machine} at ${when} (${dur}${gpuTag})`;
}

/** Formats a terminal job's outcome pill label and tone. */
export function formatOutcome(job: JobRowDto): { readonly label: string; readonly tone: "ok" | "warn" | "error" | "muted" } {
  if (job.state === "done") return { label: "done", tone: "ok" };
  if (job.state === "cancelled") return { label: "cancelled", tone: "muted" };
  if (job.state === "lost") return { label: "lost", tone: "warn" };
  if (job.exitCode === 124) return { label: "timed out", tone: "warn" };
  if (job.exitCode !== null && job.exitCode !== undefined) {
    return { label: `exit ${job.exitCode}`, tone: "error" };
  }
  return { label: job.state, tone: "error" };
}
