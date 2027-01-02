//! Core queue coordinator (`JobqService`): cached 3-second lookahead planning, atomic runner
//! dispatch, incremental masked log streaming, silent-runner loss recovery, hung-job flagging,
//! SSE live notifications, and kernel event emission.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use base64::Engine as _;
use opensecond_core::Clock;
use opensecond_plugin_sdk::{
    FleetBatchPort, FleetBatchRunState, FleetBatchSource, FleetBatchStartRequest,
    KernelEventPublisher, PluginError,
};
use serde_json::json;
use tokio::sync::broadcast;

use crate::estimator::Estimator;
use crate::model::{
    AttemptRecord, CapabilityDetailDto, JobKind, JobPriority, JobRecord, JobRowDto, JobState,
    JobSubmitRequest, JobqStateResponse, LaneConfig, LaneSummaryDto, MachineConfig,
    MachineConfigPatch, MachineTileDto, QueueSummaryDto,
};
use crate::planner::{QueuePlan, QueueSnapshot, plan_queue};
use crate::steps::classify_command;
use crate::storage::JobqStore;

/// Maximum age of the shared cached state snapshot served to UI/CLI/status callers (3 seconds).
const STATE_CACHE_TTL_MS: i64 = 3_000;

/// Silent runner threshold (90 seconds) past which active attempts are marked `lost`.
const RUNNER_LOST_MS: i64 = 90_000;

/// Maximum history rows returned in `GET /api/plugins/jobq/state`.
const STATE_HISTORY_LIMIT: i64 = 50;

/// Service-level errors mapped cleanly into HTTP status codes or MCP tool errors.
#[derive(Debug, thiserror::Error)]
pub enum JobqError {
    /// Validation or domain refusal (`400`).
    #[error("{0}")]
    Invalid(String),
    /// Missing job, machine, or artifact (`404`).
    #[error("{0}")]
    NotFound(String),
    /// Underlying plugin storage or fleet transport error (`500`).
    #[error("{0}")]
    Internal(String),
}

impl From<PluginError> for JobqError {
    fn from(value: PluginError) -> Self {
        Self::Internal(value.to_string())
    }
}

#[derive(Debug, Default)]
struct CachedState {
    generated_at_ms: i64,
    response: Option<JobqStateResponse>,
}

/// Self-contained coordinator owning `jobq` state, planning, dispatch, and SSE fan-out.
#[derive(Clone, Debug)]
pub struct JobqService {
    store: JobqStore,
    fleet: Arc<dyn FleetBatchPort>,
    clock: Arc<dyn Clock>,
    events: Option<KernelEventPublisher>,
    cache: Arc<Mutex<CachedState>>,
    dispatch_lock: Arc<tokio::sync::Mutex<()>>,
    sse_tx: broadcast::Sender<String>,
    seq: Arc<AtomicU64>,
}

impl JobqService {
    /// Creates a new [`JobqService`].
    #[must_use]
    pub fn new(
        store: JobqStore,
        fleet: Arc<dyn FleetBatchPort>,
        clock: Arc<dyn Clock>,
        events: Option<KernelEventPublisher>,
    ) -> Self {
        let (sse_tx, _) = broadcast::channel(128);
        Self {
            store,
            fleet,
            clock,
            events,
            cache: Arc::new(Mutex::new(CachedState::default())),
            dispatch_lock: Arc::new(tokio::sync::Mutex::new(())),
            sse_tx,
            seq: Arc::new(AtomicU64::new(1)),
        }
    }

    /// Subscribes to SSE JSON state-change notifications.
    #[must_use]
    pub fn subscribe_sse(&self) -> broadcast::Receiver<String> {
        self.sse_tx.subscribe()
    }

    /// Invalidates the shared 3-second plan cache and notifies SSE listeners.
    pub fn invalidate_cache(&self, reason: &str) {
        if let Ok(mut guard) = self.cache.lock() {
            guard.generated_at_ms = 0;
            guard.response = None;
        }
        let payload = json!({
            "type": "jobq.changed",
            "reason": reason,
            "atMs": self.now_ms(),
        })
        .to_string();
        drop(self.sse_tx.send(payload));
    }

    fn now_ms(&self) -> i64 {
        self.clock.now().as_millisecond()
    }

    fn next_job_id(&self) -> String {
        let n = self.seq.fetch_add(1, Ordering::Relaxed);
        let ts = self.now_ms().max(0);
        format!("jq-{ts}-{n}")
    }

    /// Submits a new batch job, validates constraints, handles `replace_key`, and immediately
    /// triggers a dispatch pass.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError::Invalid`] on malformed inputs or [`JobqError::Internal`] on storage error.
    #[expect(
        clippy::too_many_lines,
        reason = "validates and constructs new job record"
    )]
    pub async fn submit(&self, req: JobSubmitRequest) -> Result<JobRowDto, JobqError> {
        let command = req.command.trim().to_owned();
        if command.is_empty() {
            return Err(JobqError::Invalid("command must not be empty".to_owned()));
        }
        if req.cores == 0 || req.cores > 64 {
            return Err(JobqError::Invalid("cores must be in 1..=64".to_owned()));
        }
        if req.minutes == 0 || req.minutes > 1440 {
            return Err(JobqError::Invalid("minutes must be in 1..=1440".to_owned()));
        }
        if req.exclusive && req.max_minutes.is_none_or(|m| m == 0) {
            return Err(JobqError::Invalid(
                "exclusive jobs require an explicit positive maxMinutes".to_owned(),
            ));
        }

        let needs: Vec<String> = req
            .needs
            .into_iter()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty())
            .collect();
        let prefers: Vec<String> = req
            .prefers
            .into_iter()
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty())
            .collect();
        if (needs.iter().any(|n| n == "gpu") || prefers.iter().any(|p| p == "gpu"))
            && req.gpu_pages.is_none_or(|p| p == 0)
        {
            return Err(JobqError::Invalid(
                "gpuPages (>= 1) is required when needs or prefers includes 'gpu'".to_owned(),
            ));
        }

        let mode = req
            .mode
            .as_deref()
            .unwrap_or("workspace_snapshot")
            .trim()
            .to_ascii_lowercase();
        let source = if mode == "clean_commit" {
            let repo = req.repo.unwrap_or_default().trim().to_owned();
            let commit_sha = req.commit_sha.unwrap_or_default().trim().to_owned();
            if repo.is_empty() || commit_sha.is_empty() {
                return Err(JobqError::Invalid(
                    "clean_commit mode requires non-empty repo and commitSha".to_owned(),
                ));
            }
            FleetBatchSource::CleanCommit {
                repo,
                commit_sha,
                ref_hint: req.ref_hint,
            }
        } else {
            let workspace_path = req
                .workspace_path
                .unwrap_or_else(|| ".".to_owned())
                .trim()
                .to_owned();
            FleetBatchSource::WorkspaceSnapshot {
                workspace_path,
                patch_base64: req.patch_base64,
            }
        };

        let mut secret_refs = req.secret_refs;
        for need in &needs {
            if let Some(s) = need.strip_prefix("vault:")
                && !secret_refs.iter().any(|r| r == need || r == s)
            {
                secret_refs.push(need.clone());
            }
        }

        let lane = req
            .lane
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("default")
            .to_owned();

        let now = self.now_ms();
        let job_id = self.next_job_id();
        let record = JobRecord {
            id: job_id.clone(),
            space_id: req.space_id.unwrap_or(0),
            lane,
            priority: req.priority.unwrap_or(JobPriority::Normal),
            kind: req.kind.unwrap_or(JobKind::Unit),
            source,
            command,
            steps: req.steps,
            needs,
            prefers,
            env: req.env,
            secret_refs,
            cores_ask: req.cores,
            minutes_ask: req.minutes,
            max_minutes: req.max_minutes,
            gpu_pages: req.gpu_pages,
            exclusive: req.exclusive,
            pin_machine: req.pin_machine.filter(|s| !s.trim().is_empty()),
            after_job_id: req.after_job_id.filter(|s| !s.trim().is_empty()),
            after_end_job_id: req.after_end_job_id.filter(|s| !s.trim().is_empty()),
            same_machine_as: req.same_machine_as.filter(|s| !s.trim().is_empty()),
            replace_key: req.replace_key.filter(|s| !s.trim().is_empty()),
            keep_globs: req.keep_globs,
            state: JobState::Queued,
            drain_bound_ms: None,
            outcome_reason: None,
            exit_code: None,
            created_at_ms: now,
            updated_at_ms: now,
            created_by: req.created_by.unwrap_or_else(|| "owner".to_owned()),
        };

        drop(self.store.insert_job(&record).await?);
        self.invalidate_cache("job_submitted");

        // Attempt an immediate dispatch tick so callers see running state right away when a box is free.
        drop(self.tick().await);

        self.get_job_row(&job_id)
            .await?
            .ok_or_else(|| JobqError::Internal("submitted job disappeared".to_owned()))
    }

    /// Cancels a queued or running job.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError::NotFound`] if the job does not exist.
    pub async fn cancel(&self, job_id: &str) -> Result<JobRowDto, JobqError> {
        let Some(job) = self.store.get_job(job_id).await? else {
            return Err(JobqError::NotFound(format!("unknown job: {job_id}")));
        };
        if job.state.is_terminal() {
            return self
                .get_job_row(job_id)
                .await?
                .ok_or_else(|| JobqError::NotFound(format!("unknown job: {job_id}")));
        }

        let now = self.now_ms();
        if job.state == JobState::Running {
            let running = self.store.list_running_attempts().await?;
            for att in running.into_iter().filter(|a| a.job_id == job_id) {
                drop(
                    self.fleet
                        .cancel_batch_run(&att.machine, &att.runner_run_id)
                        .await,
                );
                let chunk = self
                    .fleet
                    .read_batch_log(&att.machine, &att.runner_run_id, att.log_offset, 262_144)
                    .await
                    .ok();
                let (next_off, appended) =
                    chunk.map_or((att.log_offset, String::new()), |c| (c.next_offset, c.text));
                self.store
                    .update_attempt_progress(
                        &att.id,
                        JobState::Cancelled,
                        None,
                        Some("cancelled"),
                        att.cpu_cores,
                        att.peak_cores,
                        att.idle_since_ms,
                        att.max_idle_ms,
                        Some(now),
                        next_off,
                        &appended,
                        false,
                        None,
                    )
                    .await?;
                drop(
                    self.fleet
                        .ack_batch_run(&att.machine, &att.runner_run_id)
                        .await,
                );
            }
        }
        self.store
            .update_job_state(job_id, JobState::Cancelled, None, Some("cancelled"), now)
            .await?;
        self.invalidate_cache("job_cancelled");

        self.get_job_row(job_id)
            .await?
            .ok_or_else(|| JobqError::NotFound(format!("unknown job: {job_id}")))
    }

    /// Updates a queued job's priority.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError::NotFound`] or [`JobqError::Invalid`].
    pub async fn set_priority(
        &self,
        job_id: &str,
        priority: JobPriority,
    ) -> Result<JobRowDto, JobqError> {
        let Some(job) = self.store.get_job(job_id).await? else {
            return Err(JobqError::NotFound(format!("unknown job: {job_id}")));
        };
        if job.state != JobState::Queued {
            return Err(JobqError::Invalid(
                "only queued jobs can change priority".to_owned(),
            ));
        }
        self.store
            .update_job_priority(job_id, priority, self.now_ms())
            .await?;
        self.invalidate_cache("priority_changed");
        self.get_job_row(job_id)
            .await?
            .ok_or_else(|| JobqError::NotFound(format!("unknown job: {job_id}")))
    }

    /// Updates a machine's scheduler config (on/off toggle, core budget, loadMax, browserMax,
    /// gpuPages, overbook, never caps, speed seed) and triggers a dispatch pass.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError`] on invalid values or storage failure.
    pub async fn patch_machine(
        &self,
        machine: &str,
        patch: MachineConfigPatch,
    ) -> Result<MachineConfig, JobqError> {
        let now = self.now_ms();
        let fleet = self.fleet.list_machines().await.unwrap_or_default();
        let info = fleet.iter().find(|m| m.machine == machine);
        let configs = self.store.load_machine_configs().await?;
        let mut cfg = configs.get(machine).cloned().unwrap_or_else(|| {
            MachineConfig::default_for(machine, info.and_then(|i| i.cpu_cores), now)
        });

        if let Some(enabled) = patch.enabled {
            cfg.enabled = enabled;
        }
        if let Some(budget) = patch.core_budget {
            if budget == 0 || budget > 256 {
                return Err(JobqError::Invalid(
                    "coreBudget must be in 1..=256".to_owned(),
                ));
            }
            cfg.core_budget = budget;
        }
        if let Some(load_max) = patch.load_max {
            cfg.load_max = if load_max <= 0.0 {
                None
            } else {
                Some(load_max)
            };
        }
        if let Some(browser_max) = patch.browser_max {
            cfg.browser_max = browser_max;
        }
        if let Some(gpu_pages) = patch.gpu_pages {
            cfg.gpu_pages = gpu_pages;
        }
        if let Some(after) = patch.overbook_after_secs {
            cfg.overbook_after_secs = if after == 0 { None } else { Some(after) };
        }
        if let Some(extra) = patch.overbook_extra_cores {
            cfg.overbook_extra_cores = extra;
        }
        if let Some(never) = patch.never_caps {
            cfg.never_caps = never
                .into_iter()
                .map(|c| c.trim().to_ascii_lowercase())
                .filter(|c| !c.is_empty())
                .collect();
        }
        if let Some(seed) = patch.speed_seed {
            if !seed.is_finite() || seed <= 0.05 || seed > 10.0 {
                return Err(JobqError::Invalid(
                    "speedSeed must be finite in (0.05, 10.0]".to_owned(),
                ));
            }
            cfg.speed_seed = seed;
        }
        cfg.updated_at_ms = now;
        self.store.upsert_machine_config(&cfg).await?;
        self.invalidate_cache("machine_updated");
        if cfg.enabled {
            drop(self.tick().await);
        }
        Ok(cfg)
    }

    /// Pauses or resumes a fairness lane.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError`] on invalid lane or storage failure.
    pub async fn patch_lane(&self, lane: &str, paused: bool) -> Result<LaneConfig, JobqError> {
        let trimmed = lane.trim();
        if trimmed.is_empty() {
            return Err(JobqError::Invalid("lane must not be empty".to_owned()));
        }
        let now = self.now_ms();
        self.store.set_lane_paused(trimmed, paused, now).await?;
        self.invalidate_cache("lane_updated");
        if !paused {
            drop(self.tick().await);
        }
        Ok(LaneConfig {
            lane: trimmed.to_owned(),
            paused,
            updated_at_ms: now,
        })
    }

    /// Reads the latest masked log for `job_id` (polling the runner first if currently running).
    ///
    /// # Errors
    ///
    /// Returns [`JobqError::NotFound`] if the job does not exist.
    pub async fn read_log(&self, job_id: &str) -> Result<String, JobqError> {
        let Some(job) = self.store.get_job(job_id).await? else {
            return Err(JobqError::NotFound(format!("unknown job: {job_id}")));
        };
        if job.state == JobState::Running {
            drop(self.poll_running_attempts().await);
        }
        Ok(self
            .store
            .read_job_log(job_id)
            .await?
            .map_or_else(String::new, |(_, text)| text))
    }

    /// Returns the gzip-compressed artifact tarball for `job_id`, if present.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError::NotFound`] if missing.
    pub async fn read_artifact(&self, job_id: &str) -> Result<Vec<u8>, JobqError> {
        self.store
            .read_job_artifact(job_id)
            .await?
            .ok_or_else(|| JobqError::NotFound(format!("no artifact for job: {job_id}")))
    }

    /// Returns one job's full [`JobRowDto`] (including live `why_not_now` & `why_not_elsewhere`
    /// when queued).
    ///
    /// # Errors
    ///
    /// Returns [`JobqError`] on storage error.
    pub async fn get_job_row(&self, job_id: &str) -> Result<Option<JobRowDto>, JobqError> {
        let state = self.state(false).await?;
        Ok(state
            .running
            .into_iter()
            .chain(state.waiting)
            .chain(state.history)
            .find(|r| r.id == job_id))
    }

    /// Returns the unified dashboard snapshot (using the shared 3-second plan cache unless
    /// `force_refresh` is set).
    ///
    /// # Errors
    ///
    /// Returns [`JobqError`] on storage or fleet error.
    pub async fn state(&self, force_refresh: bool) -> Result<JobqStateResponse, JobqError> {
        let now = self.now_ms();
        if !force_refresh
            && let Ok(guard) = self.cache.lock()
            && let Some(ref cached) = guard.response
            && now.saturating_sub(guard.generated_at_ms) < STATE_CACHE_TTL_MS
        {
            return Ok(cached.clone());
        }

        let (snap, plan, lanes_cfg, latest_attempts) = self.build_snapshot_and_plan(now).await?;
        let response =
            Self::assemble_state_response(now, &snap, &plan, &lanes_cfg, &latest_attempts);

        if let Ok(mut guard) = self.cache.lock() {
            guard.generated_at_ms = now;
            guard.response = Some(response.clone());
        }
        Ok(response)
    }

    /// Executes one full coordinator tick: polls running attempts from runners, handles lost
    /// runners, computes a fresh lookahead plan, persists newly latched exclusive drain bounds,
    /// and dispatches every immediately runnable job.
    ///
    /// # Errors
    ///
    /// Returns [`JobqError`] on fatal storage failures.
    pub async fn tick(&self) -> Result<(), JobqError> {
        let _guard = self.dispatch_lock.lock().await;
        let changed_poll = self.poll_running_attempts().await?;

        let now = self.now_ms();
        let (snap, plan, _, _) = self.build_snapshot_and_plan(now).await?;

        // Persist newly latched exclusive drain bounds & pace reference.
        for (job_id, bound_ms) in &plan.new_drain_bounds {
            self.store.latch_drain_bound(job_id, *bound_ms).await?;
        }
        if let Some(ref_m) = snap.estimator.reference_machine() {
            drop(self.store.set_meta("pace_reference_machine", ref_m).await);
            drop(
                self.store
                    .set_meta(
                        "pace_reference_scale",
                        &format!("{:.4}", snap.estimator.reference_scale()),
                    )
                    .await,
            );
        }

        let mut dispatched = false;
        for planned in plan.waiting {
            if !planned.can_start_now {
                continue;
            }
            let Some(machine) = planned.machine.clone() else {
                continue;
            };
            let Some(job) = snap.jobs.get(&planned.job_id) else {
                continue;
            };
            let attempt_no = self.store.next_attempt_no(&job.id).await?;
            let attempt_id = format!("{}-{attempt_no}", job.id);
            let runner_run_id = attempt_id.clone();

            let max_secs = job.max_minutes.map(|m| u64::from(m) * 60);
            let start_req = FleetBatchStartRequest {
                run_id: runner_run_id.clone(),
                source: job.source.clone(),
                command: job.command.clone(),
                env: job.env.clone(),
                secret_refs: job.secret_refs.clone(),
                max_secs,
                keep_globs: job.keep_globs.clone(),
                cache_key: Some(job.lane.clone()),
                gpu_granted: planned.gpu_granted,
            };

            match self.fleet.start_batch_run(&machine, start_req).await {
                Ok(_status) => {
                    let shape = classify_command(&job.command);
                    let attempt = AttemptRecord {
                        id: attempt_id,
                        job_id: job.id.clone(),
                        attempt_no,
                        machine: machine.clone(),
                        runner_run_id,
                        state: JobState::Running,
                        exit_code: None,
                        outcome_reason: None,
                        reserved_cores: planned.reserved_cores,
                        cores_source: planned.cores_source,
                        est_ms: planned.est_ms,
                        est_p90_ms: planned.est_p90_ms,
                        time_source: planned.time_source,
                        gpu_granted: planned.gpu_granted,
                        gpu_pages_held: planned.gpu_pages_held,
                        overbooked: planned.overbooked,
                        peak_cores: 0.0,
                        cpu_cores: 0.0,
                        idle_since_ms: None,
                        max_idle_ms: 0,
                        started_at_ms: now,
                        ended_at_ms: None,
                        log_offset: 0,
                        artifact_ready: false,
                        exact_family: shape.exact_family,
                        fallback_family: shape.fallback_family,
                        tool_name: shape.tool_name,
                        startup_ms: None,
                    };
                    self.store.insert_attempt(&attempt).await?;
                    dispatched = true;
                }
                Err(err) => {
                    tracing::warn!(job_id = %job.id, %machine, error = %err, "jobq dispatch failed");
                }
            }
        }

        if changed_poll || dispatched {
            self.invalidate_cache("tick");
        }
        Ok(())
    }

    #[expect(
        clippy::too_many_lines,
        reason = "polls per-machine runner runs, logs, artifacts, and silent loss"
    )]
    async fn poll_running_attempts(&self) -> Result<bool, JobqError> {
        let running = self.store.list_running_attempts().await?;
        if running.is_empty() {
            return Ok(false);
        }

        let now = self.now_ms();
        let fleet = self.fleet.list_machines().await.unwrap_or_default();
        let fleet_map: BTreeMap<&str, &opensecond_plugin_sdk::FleetMachineInfo> =
            fleet.iter().map(|m| (m.machine.as_str(), m)).collect();

        // Group running attempts by machine so we query each runner once per tick.
        let mut by_machine: BTreeMap<String, Vec<AttemptRecord>> = BTreeMap::new();
        for att in running {
            by_machine.entry(att.machine.clone()).or_default().push(att);
        }

        let mut any_changed = false;
        for (machine, attempts) in by_machine {
            if let Ok(remote_runs) = self.fleet.list_batch_runs(&machine).await {
                let remote_map: BTreeMap<&str, &opensecond_plugin_sdk::FleetBatchRunStatus> =
                    remote_runs.iter().map(|r| (r.run_id.as_str(), r)).collect();

                for att in attempts {
                    let Some(remote) = remote_map.get(att.runner_run_id.as_str()) else {
                        self.handle_lost_attempt(&att, "runner lost track of run", now)
                            .await?;
                        any_changed = true;
                        continue;
                    };

                    // Pull any newly appended masked log bytes.
                    let chunk = self
                        .fleet
                        .read_batch_log(&machine, &att.runner_run_id, att.log_offset, 262_144)
                        .await
                        .ok();
                    let (next_off, appended) =
                        chunk.map_or((att.log_offset, String::new()), |c| (c.next_offset, c.text));

                    let new_state = map_batch_state(remote.state);
                    let mut artifact_b64 = None;
                    if new_state.is_terminal()
                        && remote.artifact_ready
                        && let Ok(Some(bytes)) = self
                            .fleet
                            .fetch_batch_artifact(&machine, &att.runner_run_id)
                            .await
                    {
                        artifact_b64 =
                            Some(base64::engine::general_purpose::STANDARD.encode(&bytes));
                    }

                    if new_state != att.state
                        || !appended.is_empty()
                        || (remote.peak_cores - att.peak_cores).abs() > 0.05
                    {
                        any_changed = true;
                    }

                    self.store
                        .update_attempt_progress(
                            &att.id,
                            new_state,
                            remote.exit_code,
                            remote.outcome_reason.as_deref(),
                            remote.cpu_cores,
                            remote.peak_cores,
                            remote.idle_since_ms,
                            remote.max_idle_ms,
                            remote.ended_at_ms,
                            next_off,
                            &appended,
                            remote.artifact_ready,
                            artifact_b64.as_deref(),
                        )
                        .await?;

                    if new_state.is_terminal() {
                        if new_state == JobState::Lost {
                            self.handle_lost_attempt(
                                &att,
                                remote
                                    .outcome_reason
                                    .as_deref()
                                    .unwrap_or("run lost on runner"),
                                now,
                            )
                            .await?;
                        } else {
                            self.store
                                .update_job_state(
                                    &att.job_id,
                                    new_state,
                                    remote.exit_code,
                                    remote.outcome_reason.as_deref(),
                                    now,
                                )
                                .await?;
                            self.emit_job_finished(&att, new_state, remote.exit_code);
                        }
                        drop(self.fleet.ack_batch_run(&machine, &att.runner_run_id).await);
                    }
                }
            } else {
                // Check if machine has been silent past 90s; if so, mark attempts lost.
                let silent = fleet_map.get(machine.as_str()).is_none_or(|m| {
                    !m.online
                        && m.last_seen_ms
                            .is_none_or(|seen| now.saturating_sub(seen) >= RUNNER_LOST_MS)
                });
                if silent {
                    for att in attempts {
                        self.handle_lost_attempt(&att, "runner silent for > 90s", now)
                            .await?;
                        any_changed = true;
                    }
                }
            }
        }
        Ok(any_changed)
    }

    async fn handle_lost_attempt(
        &self,
        att: &AttemptRecord,
        reason: &str,
        now_ms: i64,
    ) -> Result<(), JobqError> {
        self.store
            .update_attempt_progress(
                &att.id,
                JobState::Lost,
                None,
                Some(reason),
                att.cpu_cores,
                att.peak_cores,
                att.idle_since_ms,
                att.max_idle_ms,
                Some(now_ms),
                att.log_offset,
                "",
                false,
                None,
            )
            .await?;

        // Requeue portable jobs (up to 3 attempts); keep pinned/gate jobs marked `lost`.
        let job = self.store.get_job(&att.job_id).await?;
        let can_requeue = job.as_ref().is_some_and(|j| {
            j.pin_machine.is_none() && j.kind != JobKind::Gate && att.attempt_no < 3
        });
        if can_requeue {
            self.store
                .update_job_state(
                    &att.job_id,
                    JobState::Queued,
                    None,
                    Some(&format!(
                        "requeued after lost attempt on {}: {reason}",
                        att.machine
                    )),
                    now_ms,
                )
                .await?;
        } else {
            self.store
                .update_job_state(&att.job_id, JobState::Lost, None, Some(reason), now_ms)
                .await?;
        }
        Ok(())
    }

    fn emit_job_finished(&self, att: &AttemptRecord, state: JobState, exit_code: Option<i32>) {
        if let Some(ref pub_) = self.events {
            pub_.publish(
                "jobq.job.finished",
                json!({
                    "jobId": att.job_id,
                    "attemptId": att.id,
                    "machine": att.machine,
                    "state": state.as_str(),
                    "exitCode": exit_code,
                }),
            )
            .ok();
        }
    }

    async fn build_snapshot_and_plan(
        &self,
        now_ms: i64,
    ) -> Result<
        (
            QueueSnapshot,
            QueuePlan,
            BTreeMap<String, LaneConfig>,
            BTreeMap<String, AttemptRecord>,
        ),
        JobqError,
    > {
        let fleet = self.fleet.list_machines().await.unwrap_or_default();
        let configs = self.store.load_machine_configs().await?;
        let lanes_cfg = self.store.load_lanes().await?;
        let paused_lanes: BTreeSet<String> = lanes_cfg
            .values()
            .filter(|l| l.paused)
            .map(|l| l.lane.clone())
            .collect();

        let job_list = self
            .store
            .list_active_and_recent_jobs(STATE_HISTORY_LIMIT)
            .await?;
        let jobs: BTreeMap<String, JobRecord> =
            job_list.into_iter().map(|j| (j.id.clone(), j)).collect();
        let running_attempts = self.store.list_running_attempts().await?;
        let latest_attempts = self.store.latest_attempts_by_job(200).await?;

        // Collect all referenced vault secret names and check existence without reading values.
        let mut secret_names = BTreeSet::new();
        for job in jobs.values() {
            for need in &job.needs {
                if let Some(s) = need.strip_prefix("vault:") {
                    secret_names.insert(s.to_owned());
                }
            }
            for sref in &job.secret_refs {
                let s = sref.strip_prefix("vault:").unwrap_or(sref);
                secret_names.insert(s.to_owned());
            }
        }
        let mut available_secrets = BTreeSet::new();
        for name in secret_names {
            if self.fleet.has_secret(&name).await {
                available_secrets.insert(name);
            }
        }

        let history_samples = self.store.load_history_samples(500).await?;
        let mut speed_seeds = BTreeMap::new();
        let mut eligible_ref = BTreeSet::new();
        for m in &fleet {
            let cfg = configs
                .get(&m.machine)
                .cloned()
                .unwrap_or_else(|| MachineConfig::default_for(&m.machine, m.cpu_cores, now_ms));
            speed_seeds.insert(m.machine.clone(), cfg.speed_seed);
            if cfg.enabled && m.online {
                eligible_ref.insert(m.machine.clone());
            }
        }
        let pref_ref = self.store.get_meta("pace_reference_machine").await?;
        let ref_scale = self
            .store
            .get_meta("pace_reference_scale")
            .await?
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(1.0);
        let estimator = Estimator::build(
            &history_samples,
            &speed_seeds,
            pref_ref.as_deref(),
            ref_scale,
            &eligible_ref,
        );

        let mut planner_attempts = running_attempts;
        let seen_attempt_jobs: BTreeSet<String> =
            planner_attempts.iter().map(|a| a.job_id.clone()).collect();
        for (job_id, att) in &latest_attempts {
            if !seen_attempt_jobs.contains(job_id) {
                planner_attempts.push(att.clone());
            }
        }

        let snap = QueueSnapshot {
            fleet,
            configs,
            paused_lanes,
            running_attempts: planner_attempts,
            jobs,
            available_secrets,
            estimator,
        };
        let plan = plan_queue(&snap, now_ms);
        Ok((snap, plan, lanes_cfg, latest_attempts))
    }

    #[expect(
        clippy::too_many_lines,
        reason = "assembles unified dashboard state response"
    )]
    fn assemble_state_response(
        now_ms: i64,
        snap: &QueueSnapshot,
        plan: &QueuePlan,
        lanes_cfg: &BTreeMap<String, LaneConfig>,
        latest_attempts: &BTreeMap<String, AttemptRecord>,
    ) -> JobqStateResponse {
        let mut alerts = Vec::new();

        // 1. Machine tiles.
        let mut machine_names: BTreeSet<String> = BTreeSet::new();
        for m in &snap.fleet {
            machine_names.insert(m.machine.clone());
        }
        for m in snap.configs.keys() {
            machine_names.insert(m.clone());
        }
        let fleet_by_name: BTreeMap<&str, &opensecond_plugin_sdk::FleetMachineInfo> =
            snap.fleet.iter().map(|m| (m.machine.as_str(), m)).collect();

        let mut machines = Vec::with_capacity(machine_names.len());
        for name in machine_names {
            let info = fleet_by_name.get(name.as_str()).copied();
            let cfg = snap.configs.get(&name).cloned().unwrap_or_else(|| {
                MachineConfig::default_for(&name, info.and_then(|i| i.cpu_cores), now_ms)
            });
            let pm = plan.machines.get(&name).cloned().unwrap_or_default();
            let pace = snap.estimator.pace_of(&name);

            let online = info.is_some_and(|i| i.online);
            if cfg.enabled && !online {
                alerts.push(format!("{name} offline"));
            }
            if pm.draining_for_job_id.is_some() {
                alerts.push(format!("{name} draining"));
            }
            if info.is_some_and(|i| i.memory_pressure_blocked) {
                alerts.push(format!("{name} short of memory"));
            }

            let mut capabilities = Vec::new();
            let mut capability_details = BTreeMap::new();
            if let Some(i) = info {
                for (cap_name, probe) in &i.capabilities {
                    let denied = cfg.never_caps.contains(cap_name);
                    if probe.ok && !denied {
                        capabilities.push(cap_name.clone());
                    }
                    if !probe.ok && probe.lost_since_ms.is_some() && !denied {
                        alerts.push(format!("{name}: {cap_name} lost"));
                    }
                    capability_details.insert(cap_name.clone(), CapabilityDetailDto::from(probe));
                }
            }

            machines.push(MachineTileDto {
                machine: name.clone(),
                place: info.map_or_else(|| name.clone(), |i| i.place.clone()),
                enabled: cfg.enabled,
                online,
                last_seen_ms: info.and_then(|i| i.last_seen_ms),
                os: info.and_then(|i| i.os.clone()),
                arch: info.and_then(|i| i.arch.clone()),
                core_budget: cfg.core_budget,
                cores_held: pm.cores_held,
                threads_busy: info.and_then(|i| i.load1),
                load_max: cfg.load_max,
                browsers_used: pm.browsers_used,
                browser_max: cfg.browser_max,
                gpu_pages_used: pm.gpu_pages_used,
                gpu_pages_max: cfg.gpu_pages,
                draining_for_job_id: pm.draining_for_job_id,
                drain_bound_ms: pm.drain_bound_ms,
                memory_pressure_blocked: info.is_some_and(|i| i.memory_pressure_blocked),
                memory_pressure_until_ms: info.and_then(|i| i.memory_pressure_until_ms),
                memory_pressure_reason: info.and_then(|i| i.memory_pressure_reason.clone()),
                pace: pace.overall,
                pace_source: pace.source,
                likely_next: pm.likely_next,
                capabilities,
                capability_details,
                never_caps: cfg.never_caps.into_iter().collect(),
                disk_free_bytes: info.and_then(|i| i.disk_free_bytes),
                ram_available_bytes: info.and_then(|i| i.ram_available_bytes),
                ram_total_bytes: info.and_then(|i| i.ram_total_bytes),
            });
        }

        // 2. Running rows (with over-time and learned hung-job flagging).
        let mut running_rows = Vec::new();
        let mut over_time = 0usize;
        let mut likely_hung = 0usize;
        let mut lane_running: BTreeMap<String, usize> = BTreeMap::new();
        let mut lane_waiting: BTreeMap<String, usize> = BTreeMap::new();

        for att in snap
            .running_attempts
            .iter()
            .filter(|a| a.state == JobState::Running)
        {
            let Some(job) = snap.jobs.get(&att.job_id) else {
                continue;
            };
            let shape = classify_command(&job.command);
            let planned_end_ms = att.started_at_ms.saturating_add(att.est_p90_ms);
            if now_ms > planned_end_ms {
                over_time += 1;
            }
            let hung_window = snap
                .estimator
                .hung_window_ms(&att.exact_family, &att.fallback_family);
            let no_cpu_since_ms = att
                .idle_since_ms
                .filter(|&since| now_ms.saturating_sub(since) >= hung_window);
            if no_cpu_since_ms.is_some() {
                likely_hung += 1;
            }
            *lane_running.entry(job.lane.clone()).or_insert(0) += 1;

            running_rows.push(JobRowDto {
                id: job.id.clone(),
                title: shape.short_title,
                command: job.command.clone(),
                lane: job.lane.clone(),
                priority: job.priority,
                kind: job.kind,
                state: JobState::Running,
                cores_ask: job.cores_ask,
                cores_reserved: att.reserved_cores,
                cores_source: att.cores_source.clone(),
                minutes_ask: job.minutes_ask,
                est_p90_ms: att.est_p90_ms,
                time_source: att.time_source.clone(),
                machine: Some(att.machine.clone()),
                planned_start_ms: Some(att.started_at_ms),
                planned_end_ms: Some(planned_end_ms),
                started_at_ms: Some(att.started_at_ms),
                ended_at_ms: None,
                created_at_ms: job.created_at_ms,
                exit_code: None,
                outcome_reason: None,
                needs: job.needs.clone(),
                prefers: job.prefers.clone(),
                gpu_granted: att.gpu_granted,
                gpu_pages: job.gpu_pages,
                exclusive: job.exclusive,
                pin_machine: job.pin_machine.clone(),
                after_job_id: job.after_job_id.clone(),
                after_end_job_id: job.after_end_job_id.clone(),
                same_machine_as: job.same_machine_as.clone(),
                cpu_cores: Some(att.cpu_cores),
                peak_cores: Some(att.peak_cores),
                no_cpu_since_ms,
                artifact_ready: att.artifact_ready,
                why_not_now: None,
                why_not_elsewhere: Vec::new(),
            });
        }

        // 3. Waiting rows in planner turn order.
        let mut waiting_rows = Vec::with_capacity(plan.waiting.len());
        for pw in &plan.waiting {
            let Some(job) = snap.jobs.get(&pw.job_id) else {
                continue;
            };
            let shape = classify_command(&job.command);
            *lane_waiting.entry(job.lane.clone()).or_insert(0) += 1;
            waiting_rows.push(JobRowDto {
                id: job.id.clone(),
                title: shape.short_title,
                command: job.command.clone(),
                lane: job.lane.clone(),
                priority: job.priority,
                kind: job.kind,
                state: JobState::Queued,
                cores_ask: job.cores_ask,
                cores_reserved: pw.reserved_cores,
                cores_source: pw.cores_source.clone(),
                minutes_ask: job.minutes_ask,
                est_p90_ms: pw.est_p90_ms,
                time_source: pw.time_source.clone(),
                machine: pw.machine.clone(),
                planned_start_ms: pw.start_ms,
                planned_end_ms: pw.end_ms,
                started_at_ms: None,
                ended_at_ms: None,
                created_at_ms: job.created_at_ms,
                exit_code: None,
                outcome_reason: job.outcome_reason.clone(),
                needs: job.needs.clone(),
                prefers: job.prefers.clone(),
                gpu_granted: pw.gpu_granted,
                gpu_pages: job.gpu_pages,
                exclusive: job.exclusive,
                pin_machine: job.pin_machine.clone(),
                after_job_id: job.after_job_id.clone(),
                after_end_job_id: job.after_end_job_id.clone(),
                same_machine_as: job.same_machine_as.clone(),
                cpu_cores: None,
                peak_cores: None,
                no_cpu_since_ms: None,
                artifact_ready: false,
                why_not_now: pw.why_not_now.clone(),
                why_not_elsewhere: pw.why_not_elsewhere.clone(),
            });
        }

        // 4. Recent history rows (newest first).
        let mut history_jobs: Vec<&JobRecord> = snap
            .jobs
            .values()
            .filter(|j| j.state.is_terminal())
            .collect();
        history_jobs.sort_by_key(|a| std::cmp::Reverse(a.updated_at_ms));
        let mut history_rows = Vec::with_capacity(history_jobs.len());
        for job in history_jobs {
            let shape = classify_command(&job.command);
            let att = latest_attempts.get(&job.id);
            history_rows.push(JobRowDto {
                id: job.id.clone(),
                title: shape.short_title,
                command: job.command.clone(),
                lane: job.lane.clone(),
                priority: job.priority,
                kind: job.kind,
                state: job.state,
                cores_ask: job.cores_ask,
                cores_reserved: att.map_or(job.cores_ask, |a| a.reserved_cores),
                cores_source: att.map_or_else(|| "estimate".to_owned(), |a| a.cores_source.clone()),
                minutes_ask: job.minutes_ask,
                est_p90_ms: att.map_or_else(
                    || i64::from(job.minutes_ask.max(1)) * 60_000,
                    |a| a.est_p90_ms,
                ),
                time_source: att.map_or_else(|| "estimate".to_owned(), |a| a.time_source.clone()),
                machine: att.map(|a| a.machine.clone()),
                planned_start_ms: att.map(|a| a.started_at_ms),
                planned_end_ms: att.and_then(|a| a.ended_at_ms),
                started_at_ms: att.map(|a| a.started_at_ms),
                ended_at_ms: att.and_then(|a| a.ended_at_ms).or(Some(job.updated_at_ms)),
                created_at_ms: job.created_at_ms,
                exit_code: job.exit_code.or_else(|| att.and_then(|a| a.exit_code)),
                outcome_reason: job
                    .outcome_reason
                    .clone()
                    .or_else(|| att.and_then(|a| a.outcome_reason.clone())),
                needs: job.needs.clone(),
                prefers: job.prefers.clone(),
                gpu_granted: att.is_some_and(|a| a.gpu_granted),
                gpu_pages: job.gpu_pages,
                exclusive: job.exclusive,
                pin_machine: job.pin_machine.clone(),
                after_job_id: job.after_job_id.clone(),
                after_end_job_id: job.after_end_job_id.clone(),
                same_machine_as: job.same_machine_as.clone(),
                cpu_cores: att.map(|a| a.cpu_cores),
                peak_cores: att.map(|a| a.peak_cores),
                no_cpu_since_ms: None,
                artifact_ready: att.is_some_and(|a| a.artifact_ready),
                why_not_now: None,
                why_not_elsewhere: Vec::new(),
            });
        }

        // 5. Lanes summary.
        let mut all_lanes: BTreeSet<String> = lanes_cfg.keys().cloned().collect();
        for l in lane_running.keys().chain(lane_waiting.keys()) {
            all_lanes.insert(l.clone());
        }
        let mut lanes = Vec::with_capacity(all_lanes.len());
        for lane in all_lanes {
            let paused = lanes_cfg.get(&lane).is_some_and(|c| c.paused);
            if paused {
                alerts.push(format!("{lane} paused"));
            }
            lanes.push(LaneSummaryDto {
                running: lane_running.get(&lane).copied().unwrap_or(0),
                waiting: lane_waiting.get(&lane).copied().unwrap_or(0),
                paused,
                lane,
            });
        }

        JobqStateResponse {
            generated_at_ms: now_ms,
            summary: QueueSummaryDto {
                running: running_rows.len(),
                waiting: waiting_rows.len(),
                over_time,
                likely_hung,
                alerts,
                pace_reference: snap.estimator.reference_machine().map(str::to_owned),
            },
            machines,
            running: running_rows,
            waiting: waiting_rows,
            lanes,
            history: history_rows,
        }
    }
}

const fn map_batch_state(s: FleetBatchRunState) -> JobState {
    match s {
        FleetBatchRunState::Running => JobState::Running,
        FleetBatchRunState::Done => JobState::Done,
        FleetBatchRunState::Failed => JobState::Failed,
        FleetBatchRunState::Cancelled => JobState::Cancelled,
        FleetBatchRunState::Lost => JobState::Lost,
    }
}
