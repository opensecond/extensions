//! Offline estimator and paired queue replay harness (`replay.rs`).
//!
//! Benchmarks estimator accuracy (MAE and p90 coverage) and paired queue wait-time comparisons
//! across `>= 6` shifted submit-time replays with 95% confidence intervals so planner changes can
//! be judged rigorously before shipping.

use std::collections::{BTreeMap, BTreeSet};

use opensecond_plugin_sdk::FleetMachineInfo;

use crate::estimator::{Estimator, HistorySample};
use crate::model::{AttemptRecord, JobRecord, JobState, MachineConfig};
use crate::planner::{QueueSnapshot, plan_queue};

/// Minimum shifted runs required for a statistically valid paired queue replay comparison.
pub const MIN_PAIRED_SHIFTS: usize = 6;

/// Summary metrics from replaying historical runs through [`Estimator`].
#[derive(Clone, Debug, PartialEq)]
pub struct EstimatorReplayReport {
    /// Total evaluated passing runs.
    pub count: usize,
    /// Mean absolute error in milliseconds between `est_ms` and actual duration.
    pub mae_ms: f64,
    /// Share of runs that finished at or before `est_p90_ms` (`[0.0, 1.0]`).
    pub p90_coverage: f64,
}

/// One recorded job trace event for queue replay simulation.
#[derive(Clone, Debug)]
pub struct TraceJob {
    /// Job definition.
    pub job: JobRecord,
    /// Actual wall-clock duration (ms) when executed on a neutral 1.0-pace machine.
    pub actual_base_duration_ms: i64,
}

/// Paired wait-time delta report across `>= 6` shifted submit timelines.
#[derive(Clone, Debug, PartialEq)]
pub struct PairedQueueReplayReport {
    /// Number of paired shifted runs executed (`>= 6`).
    pub shifts: usize,
    /// Mean wait-time delta (`candidate - baseline`, negative = candidate faster) in ms.
    pub mean_delta_ms: f64,
    /// Lower bound of the 95% confidence interval (`mean_delta_ms - margin`).
    pub ci95_low_ms: f64,
    /// Upper bound of the 95% confidence interval (`mean_delta_ms + margin`).
    pub ci95_high_ms: f64,
    /// True when the 95% CI excludes `0.0` (statistically significant difference).
    pub significant: bool,
}

/// Replays chronological history samples through [`Estimator`] (walk-forward: each run is priced
/// strictly from runs that completed before it).
#[must_use]
pub fn replay_estimator(
    samples: &[HistorySample],
    speed_seeds: &BTreeMap<String, f64>,
) -> EstimatorReplayReport {
    let mut chronological: Vec<HistorySample> = samples
        .iter()
        .filter(|s| s.passed && s.duration_ms > 0)
        .cloned()
        .collect();
    chronological.sort_by_key(|s| s.ended_at_ms);

    let mut seen: Vec<HistorySample> = Vec::with_capacity(chronological.len());
    let eligible: BTreeSet<String> = speed_seeds.keys().cloned().collect();
    let mut abs_err_sum = 0.0;
    let mut covered = 0usize;
    let mut evaluated = 0usize;

    for run in chronological {
        if !seen.is_empty() {
            let est = Estimator::build(&seen, speed_seeds, None, 1.0, &eligible);
            #[expect(
                clippy::cast_possible_truncation,
                clippy::cast_sign_loss,
                reason = "positive minutes"
            )]
            let mins = ((run.duration_ms / 60_000).max(1) as u16).min(1440);
            let pred = est.estimate(
                &run.machine,
                &run.exact_family,
                &run.tool_name,
                run.reserved_cores,
                mins,
                false,
                8,
            );
            #[expect(clippy::cast_precision_loss, reason = "error ms fits in f64")]
            {
                abs_err_sum += (pred.est_ms - run.duration_ms).abs() as f64;
            }
            if run.duration_ms <= pred.est_p90_ms {
                covered += 1;
            }
            evaluated += 1;
        }
        seen.push(run);
    }

    if evaluated == 0 {
        return EstimatorReplayReport {
            count: 0,
            mae_ms: 0.0,
            p90_coverage: 1.0,
        };
    }

    #[expect(clippy::cast_precision_loss, reason = "count fits in f64")]
    let n = evaluated as f64;
    #[expect(clippy::cast_precision_loss, reason = "covered fits in f64")]
    let cov = (covered as f64) / n;
    EstimatorReplayReport {
        count: evaluated,
        mae_ms: abs_err_sum / n,
        p90_coverage: cov,
    }
}

/// Simulates one queue replay timeline and returns total queue wait time (ms) across all jobs.
#[must_use]
#[expect(
    clippy::too_many_lines,
    reason = "discrete-event queue replay simulation"
)]
pub fn simulate_queue_wait_ms(
    trace: &[TraceJob],
    fleet: &[FleetMachineInfo],
    configs: &BTreeMap<String, MachineConfig>,
    submit_shift_ms: i64,
) -> i64 {
    if trace.is_empty() {
        return 0;
    }
    let mut events: Vec<TraceJob> = trace
        .iter()
        .enumerate()
        .map(|(i, t)| {
            let mut cloned = t.clone();
            // Deterministic per-job jitter scaled by submit_shift_ms.
            let jitter = (i64::try_from(i).unwrap_or(0) % 5) * submit_shift_ms;
            cloned.job.created_at_ms = cloned.job.created_at_ms.saturating_add(jitter);
            cloned
        })
        .collect();
    events.sort_by_key(|e| e.job.created_at_ms);

    let mut now_ms = events[0].job.created_at_ms;
    let mut next_arrival = 0usize;
    let mut jobs: BTreeMap<String, JobRecord> = BTreeMap::new();
    let mut running: Vec<AttemptRecord> = Vec::new();
    let mut total_wait_ms: i64 = 0;

    let actual_dur_map: BTreeMap<String, i64> = events
        .iter()
        .map(|e| (e.job.id.clone(), e.actual_base_duration_ms))
        .collect();
    let seeds: BTreeMap<String, f64> = configs
        .iter()
        .map(|(k, v)| (k.clone(), v.speed_seed))
        .collect();
    let estimator = Estimator::build(&[], &seeds, None, 1.0, &BTreeSet::new());

    for _ in 0..10_000 {
        // Admit arrived jobs.
        while next_arrival < events.len() && events[next_arrival].job.created_at_ms <= now_ms {
            let j = events[next_arrival].job.clone();
            jobs.insert(j.id.clone(), j);
            next_arrival += 1;
        }

        // Complete finished attempts at `now_ms`.
        for att in &mut running {
            if att.state == JobState::Running && att.ended_at_ms.is_some_and(|e| e <= now_ms) {
                att.state = JobState::Done;
                if let Some(j) = jobs.get_mut(&att.job_id) {
                    j.state = JobState::Done;
                }
            }
        }

        // Plan & dispatch all ready jobs at `now_ms`.
        loop {
            let snap = QueueSnapshot {
                fleet: fleet.to_vec(),
                configs: configs.clone(),
                paused_lanes: BTreeSet::new(),
                running_attempts: running
                    .iter()
                    .filter(|a| a.state == JobState::Running)
                    .cloned()
                    .collect(),
                jobs: jobs.clone(),
                available_secrets: BTreeSet::new(),
                estimator: estimator.clone(),
            };
            let plan = plan_queue(&snap, now_ms);
            let Some(next) = plan.waiting.into_iter().find(|w| w.can_start_now) else {
                break;
            };
            let Some(machine) = next.machine else {
                break;
            };
            let Some(j) = jobs.get_mut(&next.job_id) else {
                break;
            };
            j.state = JobState::Running;
            total_wait_ms =
                total_wait_ms.saturating_add(now_ms.saturating_sub(j.created_at_ms).max(0));
            let base_dur = actual_dur_map.get(&j.id).copied().unwrap_or(60_000);
            let speed = configs.get(&machine).map_or(1.0, |c| c.speed_seed);
            #[expect(
                clippy::cast_precision_loss,
                clippy::cast_possible_truncation,
                reason = "duration fits in f64"
            )]
            let actual_dur = ((base_dur as f64) * speed).round().max(1_000.0) as i64;
            running.push(AttemptRecord {
                id: format!("{}-1", j.id),
                job_id: j.id.clone(),
                attempt_no: 1,
                machine,
                runner_run_id: format!("{}-1", j.id),
                state: JobState::Running,
                exit_code: Some(0),
                outcome_reason: None,
                reserved_cores: next.reserved_cores,
                cores_source: next.cores_source,
                est_ms: next.est_ms,
                est_p90_ms: next.est_p90_ms,
                time_source: next.time_source,
                gpu_granted: next.gpu_granted,
                gpu_pages_held: next.gpu_pages_held,
                overbooked: next.overbooked,
                peak_cores: f64::from(next.reserved_cores),
                cpu_cores: f64::from(next.reserved_cores),
                idle_since_ms: None,
                max_idle_ms: 0,
                started_at_ms: now_ms,
                ended_at_ms: Some(now_ms.saturating_add(actual_dur)),
                log_offset: 0,
                artifact_ready: false,
                exact_family: String::new(),
                fallback_family: String::new(),
                tool_name: "shell".to_owned(),
                startup_ms: None,
            });
        }

        // Advance clock to next arrival or next running job completion.
        let next_arr = events.get(next_arrival).map(|e| e.job.created_at_ms);
        let next_end = running
            .iter()
            .filter(|a| a.state == JobState::Running)
            .filter_map(|a| a.ended_at_ms)
            .min();

        let next_tick = match (next_arr, next_end) {
            (Some(a), Some(b)) => a.min(b),
            (Some(a), None) => a,
            (None, Some(b)) => b,
            (None, None) => break,
        };
        now_ms = next_tick.max(now_ms + 1);
    }

    total_wait_ms
}

/// Runs a paired wait-time comparison across `shifts` (`>= 6` required) between two fleet/config
/// setups and computes the 95% confidence interval of `(candidate - baseline)`.
///
/// # Errors
///
/// Returns `Err` if `shifts.len() < MIN_PAIRED_SHIFTS`.
pub fn paired_queue_replay(
    trace: &[TraceJob],
    baseline_fleet: &[FleetMachineInfo],
    baseline_cfg: &BTreeMap<String, MachineConfig>,
    candidate_fleet: &[FleetMachineInfo],
    candidate_cfg: &BTreeMap<String, MachineConfig>,
    shifts: &[i64],
) -> Result<PairedQueueReplayReport, String> {
    if shifts.len() < MIN_PAIRED_SHIFTS {
        return Err(format!(
            "paired queue replay requires at least {MIN_PAIRED_SHIFTS} shifted runs (got {})",
            shifts.len()
        ));
    }

    let mut deltas = Vec::with_capacity(shifts.len());
    for &shift in shifts {
        let base_wait = simulate_queue_wait_ms(trace, baseline_fleet, baseline_cfg, shift);
        let cand_wait = simulate_queue_wait_ms(trace, candidate_fleet, candidate_cfg, shift);
        #[expect(clippy::cast_precision_loss, reason = "wait delta fits in f64")]
        deltas.push((cand_wait - base_wait) as f64);
    }

    #[expect(clippy::cast_precision_loss, reason = "shift count fits in f64")]
    let n = deltas.len() as f64;
    let mean = deltas.iter().sum::<f64>() / n;
    let var = if deltas.len() > 1 {
        deltas.iter().map(|d| (d - mean).powi(2)).sum::<f64>() / (n - 1.0)
    } else {
        0.0
    };
    let se = (var / n).sqrt();
    // Conservative t_{0.975, df>=5} = 2.571 (tightens toward 1.96 for larger N).
    let t_crit = if deltas.len() <= 6 {
        2.571
    } else if deltas.len() <= 10 {
        2.262
    } else {
        1.96
    };
    let margin = t_crit * se;
    let low = mean - margin;
    let high = mean + margin;
    let significant = high < 0.0 || low > 0.0;

    Ok(PairedQueueReplayReport {
        shifts: deltas.len(),
        mean_delta_ms: mean,
        ci95_low_ms: low,
        ci95_high_ms: high,
        significant,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use opensecond_plugin_sdk::FleetBatchSource;

    fn mk_machine(name: &str, budget: u16) -> (FleetMachineInfo, MachineConfig) {
        let info = FleetMachineInfo {
            machine: name.to_owned(),
            place: name.to_owned(),
            online: true,
            last_seen_ms: Some(1_000),
            os: Some("linux".to_owned()),
            arch: Some("x86_64".to_owned()),
            cpu_cores: Some(u32::from(budget)),
            load1: Some(0.2),
            cpu_usage: Some(0.1),
            memory_pressure_blocked: false,
            memory_pressure_until_ms: None,
            memory_pressure_reason: None,
            ram_available_bytes: Some(32 << 30),
            ram_total_bytes: Some(64 << 30),
            disk_free_bytes: Some(200 << 30),
            capabilities: BTreeMap::new(),
            active_sessions: 0,
        };
        let mut cfg = MachineConfig::default_for(name, Some(u32::from(budget)), 1_000);
        cfg.enabled = true;
        (info, cfg)
    }

    #[test]
    fn paired_replay_enforces_six_shifts_and_detects_capacity_improvement() {
        let (m1, c1) = mk_machine("box1", 4);
        let (m2, c2) = mk_machine("box2", 4);

        let mut trace = Vec::new();
        for i in 0..8 {
            trace.push(TraceJob {
                job: JobRecord {
                    id: format!("j{i}"),
                    space_id: 0,
                    lane: format!("lane{}", i % 2),
                    priority: crate::model::JobPriority::Normal,
                    kind: crate::model::JobKind::Unit,
                    source: FleetBatchSource::WorkspaceSnapshot {
                        workspace_path: "/tmp".to_owned(),
                        patch_base64: None,
                    },
                    command: "cargo test".to_owned(),
                    steps: Vec::new(),
                    needs: Vec::new(),
                    prefers: Vec::new(),
                    env: BTreeMap::new(),
                    secret_refs: Vec::new(),
                    cores_ask: 4,
                    minutes_ask: 2,
                    max_minutes: Some(15),
                    gpu_pages: None,
                    exclusive: false,
                    pin_machine: None,
                    after_job_id: None,
                    after_end_job_id: None,
                    same_machine_as: None,
                    replace_key: None,
                    keep_globs: Vec::new(),
                    state: JobState::Queued,
                    drain_bound_ms: None,
                    outcome_reason: None,
                    exit_code: None,
                    created_at_ms: 1_000 + i * 10_000,
                    updated_at_ms: 1_000 + i * 10_000,
                    created_by: "test".to_owned(),
                },
                actual_base_duration_ms: 60_000,
            });
        }

        // Fewer than 6 shifts rejected.
        assert!(
            paired_queue_replay(
                &trace,
                std::slice::from_ref(&m1),
                &BTreeMap::from([("box1".to_owned(), c1.clone())]),
                &[m1.clone(), m2.clone()],
                &BTreeMap::from([
                    ("box1".to_owned(), c1.clone()),
                    ("box2".to_owned(), c2.clone())
                ]),
                &[0, 1_000, 2_000],
            )
            .is_err()
        );

        let single = [m1.clone()];
        let report = paired_queue_replay(
            &trace,
            &single,
            &BTreeMap::from([("box1".to_owned(), c1.clone())]),
            &[m1, m2],
            &BTreeMap::from([("box1".to_owned(), c1), ("box2".to_owned(), c2)]),
            &[0, 1_000, 2_000, 3_000, 4_000, 5_000],
        )
        .expect("6 shifts valid");

        assert_eq!(report.shifts, 6);
        assert!(
            report.mean_delta_ms < 0.0,
            "2 machines must wait less than 1"
        );
        assert!(report.significant);
    }

    #[test]
    fn estimator_replay_reports_mae_and_p90_coverage() {
        let mut samples = Vec::new();
        for i in 0..12 {
            samples.push(HistorySample {
                machine: "box".to_owned(),
                exact_family: "cargo test".to_owned(),
                fallback_family: "cargo test".to_owned(),
                tool_name: "cargo".to_owned(),
                reserved_cores: 4,
                peak_cores: 3.0,
                overbooked: false,
                duration_ms: 60_000 + (i % 3) * 5_000,
                startup_ms: Some(1_000),
                max_idle_ms: 2_000,
                ended_at_ms: 10_000 + i * 1_000,
                passed: true,
            });
        }
        let report = replay_estimator(&samples, &BTreeMap::from([("box".to_owned(), 1.0)]));
        assert_eq!(report.count, 11);
        assert!(report.mae_ms < 10_000.0);
        assert!(report.p90_coverage >= 0.7);
    }
}
