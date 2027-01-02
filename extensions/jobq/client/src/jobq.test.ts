import { describe, expect, it } from "vitest";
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
} from "./format.js";
import { JOBQ_BOARD_ROUTE_ID, JOBQ_PLUGIN_ID, createJobqDesktopManifest, createJobqMobileManifest } from "./manifest.js";
import type { JobRowDto, MachineTileDto } from "./model.js";

function sampleMachine(overrides?: Partial<MachineTileDto>): MachineTileDto {
  return {
    machine: "box1",
    place: "Linux Box",
    enabled: true,
    online: true,
    coreBudget: 8,
    coresHeld: 4,
    threadsBusy: 2.5,
    loadMax: 8,
    browsersUsed: 0,
    browserMax: 2,
    gpuPagesUsed: 0,
    gpuPagesMax: 4,
    memoryPressureBlocked: false,
    pace: 0.85,
    paceSource: "learned (5 keys)",
    likelyNext: 2,
    capabilities: ["os:linux", "browser", "cargo"],
    capabilityDetails: {
      browser: { ok: true, why: "chromium ok", checkedAtMs: 1_000, lostSinceMs: null },
      gpu: { ok: false, why: "no driver", checkedAtMs: 1_000, lostSinceMs: 5_000 },
    },
    neverCaps: [],
    ...overrides,
  };
}

function sampleJob(overrides?: Partial<JobRowDto>): JobRowDto {
  return {
    id: "jq-1",
    title: "cargo test",
    command: "cargo test",
    lane: "main",
    priority: "normal",
    kind: "unit",
    state: "queued",
    coresAsk: 4,
    coresReserved: 4,
    coresSource: "estimate",
    minutesAsk: 5,
    estP90Ms: 120_000,
    timeSource: "history",
    machine: "box1",
    plannedStartMs: 1_700_000_000_000,
    plannedEndMs: 1_700_000_120_000,
    createdAtMs: 1_700_000_000_000,
    needs: ["browser"],
    prefers: [],
    gpuGranted: false,
    exclusive: false,
    artifactReady: false,
    whyNotNow: "box1: 8 of 8 cores held",
    whyNotElsewhere: [],
    ...overrides,
  };
}

describe("@opensecond/ext-jobq", () => {
  it("validates Desktop and Mobile manifests with defaultEnabled=false", () => {
    const desktop = createJobqDesktopManifest();
    const mobile = createJobqMobileManifest();
    expect(desktop.id).toBe(JOBQ_PLUGIN_ID);
    expect(desktop.defaultEnabled).toBe(false);
    expect(desktop.serverManaged).toBe(true);
    expect(desktop.routes?.[0]?.routeId).toBe(JOBQ_BOARD_ROUTE_ID);
    expect(mobile.defaultEnabled).toBe(false);
    expect(mobile.platforms).toEqual(["mobile"]);
  });

  it("formats durations, summary, cores, load, missing peer capabilities, and drift", () => {
    expect(formatDurationMs(45_000)).toBe("45s");
    expect(formatDurationMs(185_000)).toBe("3m");
    expect(formatDurationMs(4_320_000)).toBe("1h 12m");

    expect(
      formatSummaryLine({
        running: 2,
        waiting: 3,
        overTime: 1,
        likelyHung: 1,
        alerts: ["mac draining"],
      }),
    ).toBe("2 running · 3 waiting · 1 over time · 1 likely hung · mac draining");

    const m1 = sampleMachine({ coresHeld: 10, coreBudget: 8, threadsBusy: 9.5, loadMax: 8 });
    const m2 = sampleMachine({ machine: "mac", capabilities: ["os:macos", "xcode", "browser"] });
    expect(formatCoresHeld(m1)).toEqual({ label: "10 of 8 cores held (over by 2)", over: true });
    expect(formatThreadsBusy(m1)).toEqual({ label: "9.5 of 8 threads busy (over by 1.5)", over: true });

    const missing = missingPeerCapabilities(m1, [m1, m2]);
    expect(missing).toEqual([{ name: "xcode", why: "not reported" }]);

    const lost = lostCapabilities(m1);
    expect(lost.length).toBe(1);
    expect(lost[0]?.name).toBe("gpu");
  });

  it("formats running timing, hung warning, waiting plan, and outcomes", () => {
    const running = sampleJob({
      state: "running",
      startedAtMs: 1_000,
      estP90Ms: 60_000,
      noCpuSinceMs: 70_000,
    });
    const timing = formatRunningTiming(running, 190_000);
    expect(timing.overTime).toBe(true);
    expect(timing.label).toContain("over by");
    expect(timing.label).toContain("no CPU for");

    expect(formatWaitingPlan(sampleJob({ gpuGranted: true, gpuPages: 2 }))).toContain("GPU (2p)");
    expect(formatOutcome(sampleJob({ state: "done", exitCode: 0 }))).toEqual({ label: "done", tone: "ok" });
    expect(formatOutcome(sampleJob({ state: "failed", exitCode: 124 }))).toEqual({ label: "timed out", tone: "warn" });
    expect(formatOutcome(sampleJob({ state: "failed", exitCode: 2 }))).toEqual({ label: "exit 2", tone: "error" });
  });
});
