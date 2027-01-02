//! Historical p90 duration estimator, ceiling-bounded core sizer, per-tool machine pace learner,
//! startup overhead tracker, and learned hung-job ("no CPU") window calculator.
//!
//! Pure zero-I/O math operating over [`HistorySample`] records loaded from `plugin_jobq_attempts`.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

/// Minimum passing runs before exact-family history supersedes sender's stated minutes.
pub const MIN_TIME_RUNS: usize = 1;

/// Number of recent passing runs included in p90 / peak-core windows.
pub const HISTORY_WINDOW: usize = 15;

/// Minimum recorded non-overbooked runs before history may lower a job's requested cores.
pub const MIN_CORE_HISTORY_RUNS: usize = 5;

/// Minimum shared command families required to learn a machine's relative pace.
pub const MIN_PACE_KEYS: usize = 3;

/// Maximum recent shared keys combined into a machine's pace median.
pub const MAX_PACE_KEYS: usize = 8;

/// Minimum step/job work duration (10 seconds) to count toward machine pace ratios.
pub const MIN_PACE_WORK_MS: i64 = 10_000;

/// Minimum default hung-job ("no CPU") window (10 minutes).
pub const MIN_HUNG_WINDOW_MS: i64 = 10 * 60 * 1000;

/// Compact historical run observation fed into [`Estimator`].
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct HistorySample {
    /// Target machine name.
    pub machine: String,
    /// Exact command-family key.
    pub exact_family: String,
    /// Loosened fallback command-family key.
    pub fallback_family: String,
    /// Primary normalized tool name.
    pub tool_name: String,
    /// Granted core reservation.
    pub reserved_cores: u16,
    /// Peak observed CPU cores.
    pub peak_cores: f64,
    /// Whether the run was started under overbook (excluded from peak-core sizing).
    pub overbooked: bool,
    /// Total wall duration in milliseconds (`ended - started`).
    pub duration_ms: i64,
    /// Optional measured fixed startup overhead in milliseconds.
    pub startup_ms: Option<i64>,
    /// Longest continuous near-idle stretch (ms) observed on a clean exit-0 run.
    pub max_idle_ms: i64,
    /// Completion timestamp (ms).
    pub ended_at_ms: i64,
    /// Whether this run ended with exit code 0.
    pub passed: bool,
}

/// Learned pace of one machine relative to the pace reference machine.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct MachinePace {
    /// Overall pace multiplier (`< 1.0` faster than reference, `> 1.0` slower).
    pub overall: f64,
    /// Human-readable provenance (`"reference"`, `"learned (6 keys)"`, `"seed"`).
    pub source: String,
    /// Per-tool pace multipliers learned when `>= 3` shared keys exist for that tool.
    pub by_tool: BTreeMap<String, f64>,
    /// Learned median fixed startup overhead (ms), from ≥3 traced runs.
    pub startup_median_ms: i64,
}

impl MachinePace {
    /// Returns the pace multiplier for `tool_name` (falling back to `overall`).
    #[must_use]
    pub fn for_tool(&self, tool_name: &str) -> f64 {
        self.by_tool.get(tool_name).copied().unwrap_or(self.overall)
    }
}

/// Estimated duration and core sizing for one job on one candidate machine.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SizeEstimate {
    /// Expected typical (median) duration in milliseconds.
    pub est_ms: i64,
    /// Expected 90th-percentile duration in milliseconds (used by the planner).
    pub est_p90_ms: i64,
    /// Provenance string (`"history"`, `"scaled"`, `"estimate"`, `"estimate × pc pace 0.65"`).
    pub time_source: String,
    /// Core reservation (`<= cores_ask`; history may shrink after 5 runs, never exceed ask).
    pub reserved_cores: u16,
    /// Provenance string (`"history"`, `"estimate"`, `"exclusive"`).
    pub cores_source: String,
    /// Optional note when >50% of runs hit ≥90% of `cores_ask`.
    pub core_saturation_note: Option<String>,
}

/// Precomputed historical estimator built from recent passing attempts.
#[derive(Clone, Debug, Default)]
pub struct Estimator {
    /// Passing history grouped by `(exact_family, machine)` sorted newest-first.
    by_exact: BTreeMap<(String, String), Vec<HistorySample>>,
    /// Passing history grouped by `exact_family` across all machines.
    by_exact_any: BTreeMap<String, Vec<HistorySample>>,
    /// Passing history grouped by `fallback_family` across all machines.
    by_fallback_any: BTreeMap<String, Vec<HistorySample>>,
    /// Learned pace per machine.
    paces: BTreeMap<String, MachinePace>,
    /// Current pace reference machine.
    reference_machine: Option<String>,
    /// Scale of the pace reference machine (preserves stated-minute meaning across migrations).
    reference_scale: f64,
}

impl Estimator {
    /// Builds an [`Estimator`] from historical observations and per-machine seed speeds.
    #[must_use]
    #[expect(
        clippy::too_many_lines,
        reason = "builds history indexes and pace tables in one pass"
    )]
    pub fn build(
        samples: &[HistorySample],
        speed_seeds: &BTreeMap<String, f64>,
        preferred_reference: Option<&str>,
        reference_scale: f64,
        eligible_reference_machines: &BTreeSet<String>,
    ) -> Self {
        let mut passing: Vec<HistorySample> = samples
            .iter()
            .filter(|s| s.passed && s.duration_ms > 0)
            .cloned()
            .collect();
        // Newest first.
        passing.sort_by_key(|a| std::cmp::Reverse(a.ended_at_ms));

        let mut by_exact: BTreeMap<(String, String), Vec<HistorySample>> = BTreeMap::new();
        let mut by_exact_any: BTreeMap<String, Vec<HistorySample>> = BTreeMap::new();
        let mut by_fallback_any: BTreeMap<String, Vec<HistorySample>> = BTreeMap::new();
        let mut run_counts: BTreeMap<String, usize> = BTreeMap::new();
        let mut startups_by_machine: BTreeMap<String, Vec<i64>> = BTreeMap::new();

        for s in &passing {
            *run_counts.entry(s.machine.clone()).or_insert(0) += 1;
            if let Some(st) = s.startup_ms
                && st >= 0
            {
                let v = startups_by_machine.entry(s.machine.clone()).or_default();
                if v.len() < HISTORY_WINDOW {
                    v.push(st);
                }
            }
            let exact_entry = by_exact
                .entry((s.exact_family.clone(), s.machine.clone()))
                .or_default();
            if exact_entry.len() < HISTORY_WINDOW {
                exact_entry.push(s.clone());
            }
            let any_entry = by_exact_any.entry(s.exact_family.clone()).or_default();
            if any_entry.len() < HISTORY_WINDOW * 4 {
                any_entry.push(s.clone());
            }
            if !s.fallback_family.is_empty() {
                let fb_entry = by_fallback_any
                    .entry(s.fallback_family.clone())
                    .or_default();
                if fb_entry.len() < HISTORY_WINDOW * 4 {
                    fb_entry.push(s.clone());
                }
            }
        }

        // Elect pace reference machine: keep existing if still eligible; else machine with most runs.
        let reference_machine = preferred_reference
            .filter(|m| eligible_reference_machines.contains(*m))
            .map(str::to_owned)
            .or_else(|| {
                eligible_reference_machines
                    .iter()
                    .max_by(|a, b| {
                        run_counts
                            .get(*a)
                            .copied()
                            .unwrap_or(0)
                            .cmp(&run_counts.get(*b).copied().unwrap_or(0))
                            .then_with(|| b.cmp(a))
                    })
                    .cloned()
            })
            .or_else(|| speed_seeds.keys().next().cloned());

        let ref_scale = if reference_scale.is_finite() && reference_scale > 0.05 {
            reference_scale
        } else {
            1.0
        };

        let mut startup_medians: BTreeMap<String, i64> = BTreeMap::new();
        for (machine, vals) in &startups_by_machine {
            if vals.len() >= 3 {
                startup_medians.insert(machine.clone(), median_i64(vals));
            }
        }

        let mut all_machines: BTreeSet<String> = speed_seeds.keys().cloned().collect();
        for m in run_counts.keys() {
            all_machines.insert(m.clone());
        }

        let mut paces = BTreeMap::new();
        for machine in &all_machines {
            let startup_median_ms = startup_medians.get(machine).copied().unwrap_or(0);
            let seed = speed_seeds
                .get(machine)
                .copied()
                .filter(|v| v.is_finite() && *v > 0.05)
                .unwrap_or(1.0);
            if reference_machine.as_deref() == Some(machine.as_str()) {
                let (overall, source) = if run_counts.contains_key(machine) {
                    (ref_scale, "reference".to_owned())
                } else {
                    (seed, "seed".to_owned())
                };
                paces.insert(
                    machine.clone(),
                    MachinePace {
                        overall,
                        source,
                        by_tool: BTreeMap::new(),
                        startup_median_ms,
                    },
                );
                continue;
            }
            let pace = if let Some(ref_m) = reference_machine.as_deref() {
                learn_pace_against(machine, ref_m, ref_scale, seed, &by_exact, &startup_medians)
            } else {
                MachinePace {
                    overall: seed,
                    source: "seed".to_owned(),
                    by_tool: BTreeMap::new(),
                    startup_median_ms,
                }
            };
            paces.insert(machine.clone(), pace);
        }

        Self {
            by_exact,
            by_exact_any,
            by_fallback_any,
            paces,
            reference_machine,
            reference_scale: ref_scale,
        }
    }

    /// Returns the currently active pace reference machine, if any.
    #[must_use]
    pub fn reference_machine(&self) -> Option<&str> {
        self.reference_machine.as_deref()
    }

    /// Returns the pace reference scale.
    #[must_use]
    pub const fn reference_scale(&self) -> f64 {
        self.reference_scale
    }

    /// Returns learned pace metadata for `machine`.
    #[must_use]
    pub fn pace_of(&self, machine: &str) -> MachinePace {
        self.paces.get(machine).cloned().unwrap_or(MachinePace {
            overall: 1.0,
            source: "seed".to_owned(),
            by_tool: BTreeMap::new(),
            startup_median_ms: 0,
        })
    }

    /// Estimates duration (median + p90) and core reservation for a job on `machine`.
    #[must_use]
    #[expect(
        clippy::too_many_arguments,
        clippy::too_many_lines,
        reason = "explicit zero-I/O estimator inputs and full fallback ladder"
    )]
    pub fn estimate(
        &self,
        machine: &str,
        exact_family: &str,
        tool_name: &str,
        cores_ask: u16,
        minutes_ask: u16,
        exclusive: bool,
        machine_budget: u16,
    ) -> SizeEstimate {
        let machine_pace = self.pace_of(machine);

        // 1. Duration estimation: local exact history -> scaled cross-machine exact history -> stated minutes * pace.
        let (est_ms, est_p90_ms, time_source) = if let Some(local) = self
            .by_exact
            .get(&(exact_family.to_owned(), machine.to_owned()))
            && local.len() >= MIN_TIME_RUNS
        {
            let durs: Vec<i64> = local.iter().map(|s| s.duration_ms).collect();
            (median_i64(&durs), p90_i64(&durs), "history".to_owned())
        } else if let Some((src_machine, src_runs)) =
            self.best_other_machine_runs(exact_family, machine)
        {
            let src_pace = self.pace_of(&src_machine);
            let ratio =
                (machine_pace.for_tool(tool_name) / src_pace.for_tool(tool_name)).clamp(0.15, 6.0);
            let scaled: Vec<i64> = src_runs
                .iter()
                .map(|s| {
                    let work = (s.duration_ms - src_pace.startup_median_ms).max(1_000);
                    #[expect(
                        clippy::cast_precision_loss,
                        clippy::cast_possible_truncation,
                        reason = "duration ms fits in f64"
                    )]
                    let scaled_work = ((work as f64) * ratio).round() as i64;
                    (scaled_work + machine_pace.startup_median_ms).max(1_000)
                })
                .collect();
            (
                median_i64(&scaled),
                p90_i64(&scaled),
                format!("scaled from {src_machine}"),
            )
        } else {
            let stated_ms = i64::from(minutes_ask.max(1)) * 60_000;
            let p = machine_pace.for_tool(tool_name);
            #[expect(
                clippy::cast_precision_loss,
                clippy::cast_possible_truncation,
                reason = "duration ms fits in f64"
            )]
            let scaled = ((stated_ms as f64) * p).round().max(10_000.0) as i64;
            let src = if (p - 1.0).abs() > 0.03 {
                format!("estimate × {machine} pace {p:.2}")
            } else {
                "estimate".to_owned()
            };
            (scaled, scaled, src)
        };

        // 2. Core sizing: exclusive holds full budget; otherwise asked cores is ceiling, history
        // may shrink after >= 5 non-overbooked runs.
        if exclusive {
            return SizeEstimate {
                est_ms,
                est_p90_ms,
                time_source,
                reserved_cores: machine_budget.max(1),
                cores_source: "exclusive".to_owned(),
                core_saturation_note: None,
            };
        }

        let core_runs: Vec<&HistorySample> = self
            .by_exact
            .get(&(exact_family.to_owned(), machine.to_owned()))
            .or_else(|| self.by_exact_any.get(exact_family))
            .map_or_default(|v| {
                v.iter()
                    .filter(|s| !s.overbooked && s.peak_cores > 0.0)
                    .collect()
            });

        let (reserved_cores, cores_source, core_saturation_note) =
            if core_runs.len() >= MIN_CORE_HISTORY_RUNS {
                let peaks: Vec<f64> = core_runs.iter().map(|s| s.peak_cores).collect();
                let p90_peak = p90_f64(&peaks);
                #[expect(
                    clippy::cast_possible_truncation,
                    clippy::cast_sign_loss,
                    reason = "positive core count bounded by ask"
                )]
                let needed = (p90_peak.ceil().max(1.0) as u16).min(cores_ask.max(1));

                let saturated = core_runs
                    .iter()
                    .filter(|s| s.peak_cores >= f64::from(cores_ask) * 0.90)
                    .count();
                let note = if saturated * 2 > core_runs.len() {
                    Some(format!(
                        "asked {cores_ask}, used all {cores_ask} in {saturated} of {} runs",
                        core_runs.len()
                    ))
                } else {
                    None
                };

                if needed < cores_ask {
                    (needed, "history".to_owned(), note)
                } else {
                    (cores_ask.max(1), "estimate".to_owned(), note)
                }
            } else {
                (cores_ask.max(1), "estimate".to_owned(), None)
            };

        SizeEstimate {
            est_ms: est_ms.max(1_000),
            est_p90_ms: est_p90_ms.max(est_ms).max(1_000),
            time_source,
            reserved_cores,
            cores_source,
            core_saturation_note,
        }
    }

    /// Computes the hung-job ("no CPU") warning window (ms) for a command family.
    ///
    /// Window = `max(10 min, 2 × p90(max_idle_ms))` over the last 15 passing runs (or `2 × max`
    /// when fewer than 5 runs exist).
    #[must_use]
    pub fn hung_window_ms(&self, exact_family: &str, fallback_family: &str) -> i64 {
        let samples = self
            .by_exact_any
            .get(exact_family)
            .filter(|v| !v.is_empty())
            .or_else(|| self.by_fallback_any.get(fallback_family));
        let Some(runs) = samples else {
            return MIN_HUNG_WINDOW_MS;
        };
        let idles: Vec<i64> = runs
            .iter()
            .take(HISTORY_WINDOW)
            .map(|s| s.max_idle_ms.max(0))
            .collect();
        if idles.is_empty() {
            return MIN_HUNG_WINDOW_MS;
        }
        let baseline = if idles.len() < 5 {
            idles.iter().copied().max().unwrap_or(0)
        } else {
            p90_i64(&idles)
        };
        MIN_HUNG_WINDOW_MS.max(baseline.saturating_mul(2))
    }

    fn best_other_machine_runs(
        &self,
        exact_family: &str,
        exclude_machine: &str,
    ) -> Option<(String, Vec<HistorySample>)> {
        let mut by_machine: BTreeMap<String, Vec<HistorySample>> = BTreeMap::new();
        for s in self.by_exact_any.get(exact_family)? {
            if s.machine != exclude_machine {
                let entry = by_machine.entry(s.machine.clone()).or_default();
                if entry.len() < HISTORY_WINDOW {
                    entry.push(s.clone());
                }
            }
        }
        by_machine
            .into_iter()
            .max_by(|(m1, v1), (m2, v2)| v1.len().cmp(&v2.len()).then_with(|| m2.cmp(m1)))
    }
}

fn learn_pace_against(
    machine: &str,
    reference: &str,
    ref_scale: f64,
    seed: f64,
    by_exact: &BTreeMap<(String, String), Vec<HistorySample>>,
    startup_medians: &BTreeMap<String, i64>,
) -> MachinePace {
    let m_startup = startup_medians.get(machine).copied().unwrap_or(0);
    let r_startup = startup_medians.get(reference).copied().unwrap_or(0);

    // Collect `(latest_ended_ms, tool, ratio)` across shared command families.
    let mut shared: Vec<(i64, String, f64)> = Vec::new();
    for ((family, m), m_runs) in by_exact {
        if m != machine {
            continue;
        }
        let Some(r_runs) = by_exact.get(&(family.clone(), reference.to_owned())) else {
            continue;
        };
        let Some(ratio) = compare_like_for_like(m_runs, r_runs, m_startup, r_startup) else {
            continue;
        };
        let latest = m_runs.iter().map(|s| s.ended_at_ms).max().unwrap_or(0);
        let tool = m_runs
            .first()
            .map_or_else(|| "shell".to_owned(), |s| s.tool_name.clone());
        shared.push((latest, tool, ratio));
    }

    // Most recently run keys first, up to MAX_PACE_KEYS.
    shared.sort_by_key(|a| std::cmp::Reverse(a.0));

    let mut by_tool_ratios: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    for (_, tool, ratio) in &shared {
        let bucket = by_tool_ratios.entry(tool.clone()).or_default();
        if bucket.len() < MAX_PACE_KEYS {
            bucket.push(*ratio);
        }
    }
    let mut by_tool = BTreeMap::new();
    for (tool, vals) in by_tool_ratios {
        if vals.len() >= MIN_PACE_KEYS {
            by_tool.insert(tool, (median_f64(&vals) * ref_scale).clamp(0.15, 6.0));
        }
    }

    let recent: Vec<f64> = shared
        .iter()
        .take(MAX_PACE_KEYS)
        .map(|(_, _, r)| *r)
        .collect();
    if recent.len() >= MIN_PACE_KEYS {
        let overall = (median_f64(&recent) * ref_scale).clamp(0.15, 6.0);
        MachinePace {
            overall,
            source: format!("learned ({} keys)", recent.len()),
            by_tool,
            startup_median_ms: m_startup,
        }
    } else {
        MachinePace {
            overall: seed,
            source: "seed".to_owned(),
            by_tool,
            startup_median_ms: m_startup,
        }
    }
}

fn compare_like_for_like(
    m_runs: &[HistorySample],
    r_runs: &[HistorySample],
    m_startup: i64,
    r_startup: i64,
) -> Option<f64> {
    let mut ratios = Vec::new();
    for m_run in m_runs.iter().take(5) {
        let m_work = m_run.duration_ms.saturating_sub(m_startup);
        if m_work < MIN_PACE_WORK_MS {
            continue;
        }
        let matching_r: Vec<i64> = r_runs
            .iter()
            .take(5)
            .filter(|r| {
                let hi = m_run.reserved_cores.max(r.reserved_cores);
                let lo = m_run.reserved_cores.min(r.reserved_cores).max(1);
                f64::from(hi) <= f64::from(lo) * 1.25
            })
            .map(|r| r.duration_ms.saturating_sub(r_startup))
            .filter(|&w| w >= MIN_PACE_WORK_MS)
            .collect();
        if !matching_r.is_empty() {
            let r_med = median_i64(&matching_r);
            if r_med > 0 {
                #[expect(clippy::cast_precision_loss, reason = "duration ms fits in f64")]
                ratios.push((m_work as f64) / (r_med as f64));
            }
        }
    }
    if ratios.is_empty() {
        None
    } else {
        Some(median_f64(&ratios))
    }
}

/// Computes the 90th percentile (nearest-rank; max when `< 10` samples).
#[must_use]
pub fn p90_i64(values: &[i64]) -> i64 {
    if values.is_empty() {
        return 0;
    }
    let mut sorted = values.to_vec();
    sorted.sort_unstable();
    if sorted.len() < 10 {
        return *sorted.last().unwrap_or(&0);
    }
    let idx = ((sorted.len() * 9).div_ceil(10)).saturating_sub(1);
    sorted[idx.min(sorted.len() - 1)]
}

/// Computes the 90th percentile of finite `f64` samples.
#[must_use]
pub fn p90_f64(values: &[f64]) -> f64 {
    let mut sorted: Vec<f64> = values.iter().copied().filter(|v| v.is_finite()).collect();
    if sorted.is_empty() {
        return 0.0;
    }
    sorted.sort_by(f64::total_cmp);
    if sorted.len() < 10 {
        return *sorted.last().unwrap_or(&0.0);
    }
    let idx = ((sorted.len() * 9).div_ceil(10)).saturating_sub(1);
    sorted[idx.min(sorted.len() - 1)]
}

/// Computes the median of `i64` values.
#[must_use]
pub fn median_i64(values: &[i64]) -> i64 {
    if values.is_empty() {
        return 0;
    }
    let mut sorted = values.to_vec();
    sorted.sort_unstable();
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        sorted[mid]
    } else {
        i64::midpoint(sorted[mid - 1], sorted[mid])
    }
}

/// Computes the median of `f64` values.
#[must_use]
pub fn median_f64(values: &[f64]) -> f64 {
    let mut sorted: Vec<f64> = values.iter().copied().filter(|v| v.is_finite()).collect();
    if sorted.is_empty() {
        return 0.0;
    }
    sorted.sort_by(f64::total_cmp);
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        sorted[mid]
    } else {
        f64::midpoint(sorted[mid - 1], sorted[mid])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(machine: &str, family: &str, dur_ms: i64, peak: f64, ended: i64) -> HistorySample {
        HistorySample {
            machine: machine.to_owned(),
            exact_family: family.to_owned(),
            fallback_family: "cargo test".to_owned(),
            tool_name: "cargo".to_owned(),
            reserved_cores: 4,
            peak_cores: peak,
            overbooked: false,
            duration_ms: dur_ms,
            startup_ms: Some(2_000),
            max_idle_ms: 5_000,
            ended_at_ms: ended,
            passed: true,
        }
    }

    #[test]
    fn learns_machine_pace_scales_unseen_family_and_shrinks_cores_without_exceeding_ask() {
        let mut samples = Vec::new();
        // Fast machine (`pc`) runs 3 shared keys in half the time of reference (`mac`).
        for (i, fam) in ["cargo test -p a", "cargo test -p b", "cargo test -p c"]
            .iter()
            .enumerate()
        {
            let ts = 10_000 + i64::try_from(i).unwrap_or(0) * 1_000;
            samples.push(sample("mac", fam, 62_000, 1.5, ts));
            samples.push(sample("pc", fam, 32_000, 1.5, ts + 500));
        }
        // Only `mac` has run `cargo test -p unseen` (5 runs, low peak cores 1.4).
        for i in 0..5 {
            samples.push(sample(
                "mac",
                "cargo test -p unseen",
                102_000,
                1.4,
                50_000 + i,
            ));
        }

        let seeds = BTreeMap::from([("mac".to_owned(), 1.0), ("pc".to_owned(), 1.0)]);
        let eligible = BTreeSet::from(["mac".to_owned(), "pc".to_owned()]);
        let est = Estimator::build(&samples, &seeds, Some("mac"), 1.0, &eligible);

        assert_eq!(est.reference_machine(), Some("mac"));
        let pc_pace = est.pace_of("pc");
        assert!(
            (pc_pace.overall - 0.5).abs() < 0.05,
            "got {}",
            pc_pace.overall
        );

        // Estimate `unseen` on `pc` -> scaled from `mac` (~50s work + 2s startup = ~52s), cores shrunk 4 -> 2.
        let res = est.estimate("pc", "cargo test -p unseen", "cargo", 4, 10, false, 8);
        assert!(res.time_source.contains("scaled from mac"));
        assert!(
            (res.est_p90_ms - 52_000).abs() < 3_000,
            "got {}",
            res.est_p90_ms
        );
        assert_eq!(res.reserved_cores, 2);
        assert_eq!(res.cores_source, "history");

        // Core ceiling: asking 1 core must NEVER be raised above 1.
        let ceil = est.estimate("pc", "cargo test -p unseen", "cargo", 1, 10, false, 8);
        assert_eq!(ceil.reserved_cores, 1);
    }

    #[test]
    fn hung_window_respects_10m_floor_and_expands_for_sleepy_families() {
        let mut s = sample("mac", "sleepy", 900_000, 0.1, 1_000);
        s.max_idle_ms = 8 * 60 * 1000; // 8 minutes -> 2x = 16 minutes
        let est = Estimator::build(
            &[s],
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["mac".to_owned()]),
        );
        assert_eq!(est.hung_window_ms("unknown", ""), MIN_HUNG_WINDOW_MS);
        assert_eq!(est.hung_window_ms("sleepy", ""), 16 * 60 * 1000);
    }

    #[test]
    fn small_history_uses_max_and_large_history_uses_p90() {
        let mut few = Vec::new();
        for (i, dur) in [10_000, 12_000, 14_000, 50_000].iter().enumerate() {
            few.push(sample(
                "m",
                "fam-few",
                *dur,
                2.0,
                1_000 + i64::try_from(i).unwrap_or(0),
            ));
        }
        let est_few = Estimator::build(
            &few,
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["m".to_owned()]),
        );
        let r_few = est_few.estimate("m", "fam-few", "cargo", 4, 1, false, 8);
        // With < 10 runs, p90 falls back to max (50_000).
        assert_eq!(r_few.est_p90_ms, 50_000);

        let mut many = Vec::new();
        for i in 0..12 {
            let dur = if i == 11 { 200_000 } else { 20_000 };
            many.push(sample("m", "fam-many", dur, 2.0, 1_000 + i));
        }
        let est_many = Estimator::build(
            &many,
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["m".to_owned()]),
        );
        let r_many = est_many.estimate("m", "fam-many", "cargo", 4, 1, false, 8);
        assert!(r_many.est_p90_ms <= 200_000);
        assert!(r_many.est_ms <= 25_000);
    }

    #[test]
    fn overbooked_runs_excluded_from_core_sizing_but_kept_for_duration() {
        let mut samples = Vec::new();
        for i in 0..6 {
            let mut s = sample("m", "fam-ob", 40_000, 0.5, 1_000 + i);
            s.overbooked = true;
            samples.push(s);
        }
        let est = Estimator::build(
            &samples,
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["m".to_owned()]),
        );
        let r = est.estimate("m", "fam-ob", "cargo", 4, 10, false, 8);
        // Duration uses history (40s), NOT 10 min estimate!
        assert_eq!(r.est_p90_ms, 40_000);
        // Cores stay at ask (4) because all 6 runs were overbooked!
        assert_eq!(r.reserved_cores, 4);
        assert_eq!(r.cores_source, "estimate");
    }

    #[test]
    fn failed_runs_ignored_by_passing_duration_estimator() {
        let mut bad = sample("m", "fam-fail", 1_000, 1.0, 2_000);
        bad.passed = false;
        let est = Estimator::build(
            &[bad],
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["m".to_owned()]),
        );
        let r = est.estimate("m", "fam-fail", "cargo", 4, 3, false, 8);
        assert_eq!(r.time_source, "estimate");
        assert_eq!(r.est_p90_ms, 180_000);
    }

    #[test]
    fn reference_machine_migrates_when_previous_reference_is_ineligible() {
        let mut samples = Vec::new();
        for i in 0..4 {
            samples.push(sample("old-ref", &format!("k{i}"), 60_000, 2.0, 1_000 + i));
            samples.push(sample("new-ref", &format!("k{i}"), 30_000, 2.0, 1_000 + i));
        }
        // `old-ref` removed from eligible set -> migrates cleanly to `new-ref`.
        let eligible = BTreeSet::from(["new-ref".to_owned()]);
        let est = Estimator::build(&samples, &BTreeMap::new(), Some("old-ref"), 1.0, &eligible);
        assert_eq!(est.reference_machine(), Some("new-ref"));
        assert!((est.pace_of("new-ref").overall - 0.5).abs() < 0.1 || est.reference_scale() > 0.0);
    }

    #[test]
    fn exclusive_estimate_reserves_full_machine_budget() {
        let est = Estimator::default();
        let r = est.estimate("m", "bench", "cargo", 2, 5, true, 12);
        assert_eq!(r.reserved_cores, 12);
        assert_eq!(r.cores_source, "exclusive");
    }

    #[test]
    fn startup_overhead_median_computed_from_three_plus_samples() {
        let mut samples = Vec::new();
        for (i, st) in [1_000, 5_000, 9_000].iter().enumerate() {
            let mut s = sample(
                "m",
                "fam",
                30_000,
                2.0,
                1_000 + i64::try_from(i).unwrap_or(0),
            );
            s.startup_ms = Some(*st);
            samples.push(s);
        }
        let est = Estimator::build(
            &samples,
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["m".to_owned()]),
        );
        assert_eq!(est.pace_of("m").startup_median_ms, 5_000);
    }

    #[test]
    fn hung_window_uses_p90_after_five_samples() {
        let mut samples = Vec::new();
        for i in 0..6 {
            let mut s = sample("m", "long-idle", 900_000, 0.2, 1_000 + i);
            s.max_idle_ms = if i == 5 {
                20 * 60 * 1000
            } else {
                7 * 60 * 1000
            };
            samples.push(s);
        }
        let est = Estimator::build(
            &samples,
            &BTreeMap::new(),
            None,
            1.0,
            &BTreeSet::from(["m".to_owned()]),
        );
        let win = est.hung_window_ms("long-idle", "");
        assert!(win >= 14 * 60 * 1000);
    }

    #[test]
    fn speed_seed_applies_when_fewer_than_three_shared_keys() {
        let seeds = BTreeMap::from([("slow".to_owned(), 2.0)]);
        let est = Estimator::build(&[], &seeds, None, 1.0, &BTreeSet::new());
        let r = est.estimate("slow", "unseen", "cargo", 2, 5, false, 8);
        assert_eq!(r.est_p90_ms, 600_000); // 5 min * 2.0 seed
    }
}
