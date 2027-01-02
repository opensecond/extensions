//! Isolated SQLite storage layer (`plugin_jobq_*`) over [`PluginStoreHandle`].

use std::collections::{BTreeMap, BTreeSet};

use base64::Engine as _;
use opensecond_plugin_sdk::{FleetBatchSource, PluginError, PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

use crate::estimator::HistorySample;
use crate::model::{
    AttemptRecord, JobKind, JobPriority, JobRecord, JobState, LaneConfig, MachineConfig, StepSpec,
};

/// Maximum retained masked log text per attempt in SQLite (4 MiB; runner holds up to 40 MiB).
const MAX_STORED_LOG_BYTES: usize = 4 * 1024 * 1024;

/// Scoped repository over `plugin_jobq_*` tables.
#[derive(Clone, Debug)]
pub struct JobqStore {
    handle: PluginStoreHandle,
}

impl JobqStore {
    /// Wraps a `jobq`-scoped [`PluginStoreHandle`].
    #[must_use]
    pub const fn new(handle: PluginStoreHandle) -> Self {
        Self { handle }
    }

    /// Inserts a newly submitted job, handling `replace_key` deduplication (cancelling any older
    /// queued job with the same `replace_key` and re-linking its `after_end_job_id` followers).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on storage failures.
    #[expect(
        clippy::too_many_lines,
        reason = "handles replace_key dedup and 35-column job insert"
    )]
    pub async fn insert_job(&self, job: &JobRecord) -> Result<Vec<String>, PluginError> {
        let mut replaced_ids = Vec::new();
        if let Some(ref key) = job.replace_key
            && !key.trim().is_empty()
        {
            let old_rows = self
                .handle
                .query(
                    "SELECT id FROM plugin_jobq_jobs WHERE replace_key = ?1 AND state = 'queued'",
                    vec![SqlParam::from(key.as_str())],
                )
                .await?;
            for row in old_rows {
                if let Some(old_id) = col_str(&row, "id") {
                    self.handle
                        .execute(
                            "UPDATE plugin_jobq_jobs SET state = 'cancelled', outcome_reason = ?1, updated_at_ms = ?2 WHERE id = ?3",
                            vec![
                                SqlParam::from(format!("replaced by {}", job.id)),
                                SqlParam::from(job.created_at_ms),
                                SqlParam::from(old_id.as_str()),
                            ],
                        )
                        .await?;
                    // Re-link any `after_end` followers to the newer job!
                    self.handle
                        .execute(
                            "UPDATE plugin_jobq_jobs SET after_end_job_id = ?1, updated_at_ms = ?2 WHERE after_end_job_id = ?3 AND state = 'queued'",
                            vec![
                                SqlParam::from(job.id.as_str()),
                                SqlParam::from(job.created_at_ms),
                                SqlParam::from(old_id.as_str()),
                            ],
                        )
                        .await?;
                    replaced_ids.push(old_id);
                }
            }
        }

        let (source_mode, repo, commit_sha, ref_hint, workspace_path, patch_base64) =
            match &job.source {
                FleetBatchSource::CleanCommit {
                    repo,
                    commit_sha,
                    ref_hint,
                } => (
                    "clean_commit",
                    Some(repo.as_str()),
                    Some(commit_sha.as_str()),
                    ref_hint.as_deref(),
                    None,
                    None,
                ),
                FleetBatchSource::WorkspaceSnapshot {
                    workspace_path,
                    patch_base64,
                } => (
                    "workspace_snapshot",
                    None,
                    None,
                    None,
                    Some(workspace_path.as_str()),
                    patch_base64.as_deref(),
                ),
            };

        let steps_json = serde_json::to_string(&job.steps).unwrap_or_else(|_| "[]".to_owned());
        let needs_json = serde_json::to_string(&job.needs).unwrap_or_else(|_| "[]".to_owned());
        let prefers_json = serde_json::to_string(&job.prefers).unwrap_or_else(|_| "[]".to_owned());
        let env_json = serde_json::to_string(&job.env).unwrap_or_else(|_| "{}".to_owned());
        let secret_refs_json =
            serde_json::to_string(&job.secret_refs).unwrap_or_else(|_| "[]".to_owned());
        let keep_globs_json =
            serde_json::to_string(&job.keep_globs).unwrap_or_else(|_| "[]".to_owned());

        self.handle
            .execute(
                "INSERT INTO plugin_jobq_jobs (
                    id, space_id, lane, priority, kind, source_mode,
                    repo, commit_sha, ref_hint, workspace_path, patch_base64,
                    command, steps_json, needs_json, prefers_json, env_json, secret_refs_json,
                    cores_ask, minutes_ask, max_minutes, gpu_pages, exclusive, pin_machine,
                    after_job_id, after_end_job_id, same_machine_as, replace_key, keep_globs_json,
                    state, drain_bound_ms, outcome_reason, exit_code, created_at_ms, updated_at_ms, created_by
                ) VALUES (
                    ?1, ?2, ?3, ?4, ?5, ?6,
                    ?7, ?8, ?9, ?10, ?11,
                    ?12, ?13, ?14, ?15, ?16, ?17,
                    ?18, ?19, ?20, ?21, ?22, ?23,
                    ?24, ?25, ?26, ?27, ?28,
                    ?29, ?30, ?31, ?32, ?33, ?34, ?35
                )",
                vec![
                    SqlParam::from(job.id.as_str()),
                    SqlParam::from(job.space_id),
                    SqlParam::from(job.lane.as_str()),
                    SqlParam::from(job.priority.as_str()),
                    SqlParam::from(job.kind.as_str()),
                    SqlParam::from(source_mode),
                    SqlParam::from(repo),
                    SqlParam::from(commit_sha),
                    SqlParam::from(ref_hint),
                    SqlParam::from(workspace_path),
                    SqlParam::from(patch_base64),
                    SqlParam::from(job.command.as_str()),
                    SqlParam::from(steps_json),
                    SqlParam::from(needs_json),
                    SqlParam::from(prefers_json),
                    SqlParam::from(env_json),
                    SqlParam::from(secret_refs_json),
                    SqlParam::from(i64::from(job.cores_ask)),
                    SqlParam::from(i64::from(job.minutes_ask)),
                    SqlParam::from(job.max_minutes.map(i64::from)),
                    SqlParam::from(job.gpu_pages.map(i64::from)),
                    SqlParam::from(job.exclusive),
                    SqlParam::from(job.pin_machine.as_deref()),
                    SqlParam::from(job.after_job_id.as_deref()),
                    SqlParam::from(job.after_end_job_id.as_deref()),
                    SqlParam::from(job.same_machine_as.as_deref()),
                    SqlParam::from(job.replace_key.as_deref()),
                    SqlParam::from(keep_globs_json),
                    SqlParam::from(job.state.as_str()),
                    SqlParam::from(job.drain_bound_ms),
                    SqlParam::from(job.outcome_reason.as_deref()),
                    SqlParam::from(job.exit_code),
                    SqlParam::from(job.created_at_ms),
                    SqlParam::from(job.updated_at_ms),
                    SqlParam::from(job.created_by.as_str()),
                ],
            )
            .await?;

        // Ensure lane row exists.
        self.ensure_lane(&job.lane, job.created_at_ms).await?;
        Ok(replaced_ids)
    }

    /// Loads one job by id.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn get_job(&self, id: &str) -> Result<Option<JobRecord>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT * FROM plugin_jobq_jobs WHERE id = ?1",
                vec![SqlParam::from(id)],
            )
            .await?;
        Ok(rows.first().and_then(decode_job))
    }

    /// Lists all active (`queued` / `running`) jobs plus recent terminal jobs (`limit`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn list_active_and_recent_jobs(
        &self,
        history_limit: i64,
    ) -> Result<Vec<JobRecord>, PluginError> {
        let active_rows = self
            .handle
            .query(
                "SELECT * FROM plugin_jobq_jobs WHERE state IN ('queued', 'running') ORDER BY created_at_ms ASC",
                Vec::new(),
            )
            .await?;
        let history_rows = self
            .handle
            .query(
                "SELECT * FROM plugin_jobq_jobs WHERE state NOT IN ('queued', 'running') ORDER BY updated_at_ms DESC LIMIT ?1",
                vec![SqlParam::from(history_limit)],
            )
            .await?;

        let mut out = Vec::with_capacity(active_rows.len() + history_rows.len());
        for row in active_rows.into_iter().chain(history_rows) {
            if let Some(j) = decode_job(&row) {
                out.push(j);
            }
        }
        Ok(out)
    }

    /// Updates a job's state, outcome, exit code, and timestamp.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on update failure.
    pub async fn update_job_state(
        &self,
        id: &str,
        state: JobState,
        exit_code: Option<i32>,
        outcome_reason: Option<&str>,
        now_ms: i64,
    ) -> Result<(), PluginError> {
        self.handle
            .execute(
                "UPDATE plugin_jobq_jobs SET state = ?1, exit_code = ?2, outcome_reason = ?3, updated_at_ms = ?4 WHERE id = ?5",
                vec![
                    SqlParam::from(state.as_str()),
                    SqlParam::from(exit_code),
                    SqlParam::from(outcome_reason),
                    SqlParam::from(now_ms),
                    SqlParam::from(id),
                ],
            )
            .await?;

        // If terminal and not Done, auto-cancel queued `after_job_id` dependents!
        if state.is_terminal() && state != JobState::Done {
            self.handle
                .execute(
                    "UPDATE plugin_jobq_jobs SET state = 'cancelled', outcome_reason = ?1, updated_at_ms = ?2 WHERE after_job_id = ?3 AND state = 'queued'",
                    vec![
                        SqlParam::from(format!("predecessor {id} ended {}", state.as_str())),
                        SqlParam::from(now_ms),
                        SqlParam::from(id),
                    ],
                )
                .await?;
        }
        Ok(())
    }

    /// Updates a job's priority tier.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on update failure.
    pub async fn update_job_priority(
        &self,
        id: &str,
        priority: JobPriority,
        now_ms: i64,
    ) -> Result<(), PluginError> {
        self.handle
            .execute(
                "UPDATE plugin_jobq_jobs SET priority = ?1, updated_at_ms = ?2 WHERE id = ?3",
                vec![
                    SqlParam::from(priority.as_str()),
                    SqlParam::from(now_ms),
                    SqlParam::from(id),
                ],
            )
            .await?;
        Ok(())
    }

    /// Persists an exclusive job's pinned drain bound (never pushed later once latched).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on update failure.
    pub async fn latch_drain_bound(&self, id: &str, bound_ms: i64) -> Result<(), PluginError> {
        self.handle
            .execute(
                "UPDATE plugin_jobq_jobs SET drain_bound_ms = CASE WHEN drain_bound_ms IS NULL OR ?1 < drain_bound_ms THEN ?1 ELSE drain_bound_ms END WHERE id = ?2",
                vec![SqlParam::from(bound_ms), SqlParam::from(id)],
            )
            .await?;
        Ok(())
    }

    /// Inserts a newly started attempt and transitions its job to `running`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on write failure.
    pub async fn insert_attempt(&self, att: &AttemptRecord) -> Result<(), PluginError> {
        self.handle
            .execute(
                "INSERT INTO plugin_jobq_attempts (
                    id, job_id, attempt_no, machine, runner_run_id, state,
                    exit_code, outcome_reason, reserved_cores, cores_source,
                    est_ms, est_p90_ms, time_source, gpu_granted, gpu_pages_held,
                    overbooked, peak_cores, cpu_cores, idle_since_ms, max_idle_ms,
                    started_at_ms, ended_at_ms, log_offset, log_text, artifact_ready,
                    artifact_base64, exact_family, fallback_family, tool_name, startup_ms
                ) VALUES (
                    ?1, ?2, ?3, ?4, ?5, ?6,
                    ?7, ?8, ?9, ?10,
                    ?11, ?12, ?13, ?14, ?15,
                    ?16, ?17, ?18, ?19, ?20,
                    ?21, ?22, ?23, '', ?24,
                    NULL, ?25, ?26, ?27, ?28
                )",
                vec![
                    SqlParam::from(att.id.as_str()),
                    SqlParam::from(att.job_id.as_str()),
                    SqlParam::from(i64::from(att.attempt_no)),
                    SqlParam::from(att.machine.as_str()),
                    SqlParam::from(att.runner_run_id.as_str()),
                    SqlParam::from(att.state.as_str()),
                    SqlParam::from(att.exit_code),
                    SqlParam::from(att.outcome_reason.as_deref()),
                    SqlParam::from(i64::from(att.reserved_cores)),
                    SqlParam::from(att.cores_source.as_str()),
                    SqlParam::from(att.est_ms),
                    SqlParam::from(att.est_p90_ms),
                    SqlParam::from(att.time_source.as_str()),
                    SqlParam::from(att.gpu_granted),
                    SqlParam::from(i64::from(att.gpu_pages_held)),
                    SqlParam::from(att.overbooked),
                    SqlParam::from(att.peak_cores),
                    SqlParam::from(att.cpu_cores),
                    SqlParam::from(att.idle_since_ms),
                    SqlParam::from(att.max_idle_ms),
                    SqlParam::from(att.started_at_ms),
                    SqlParam::from(att.ended_at_ms),
                    SqlParam::from(i64::try_from(att.log_offset).unwrap_or(0)),
                    SqlParam::from(att.artifact_ready),
                    SqlParam::from(att.exact_family.as_str()),
                    SqlParam::from(att.fallback_family.as_str()),
                    SqlParam::from(att.tool_name.as_str()),
                    SqlParam::from(att.startup_ms),
                ],
            )
            .await?;

        self.update_job_state(
            &att.job_id,
            JobState::Running,
            None,
            None,
            att.started_at_ms,
        )
        .await?;
        Ok(())
    }

    /// Returns the next 1-based attempt number for `job_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn next_attempt_no(&self, job_id: &str) -> Result<u32, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT MAX(attempt_no) AS max_no FROM plugin_jobq_attempts WHERE job_id = ?1",
                vec![SqlParam::from(job_id)],
            )
            .await?;
        let max_no = rows.first().and_then(|r| col_i64(r, "max_no")).unwrap_or(0);
        Ok(u32::try_from(max_no.saturating_add(1).max(1)).unwrap_or(1))
    }

    /// Lists all currently running attempts.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn list_running_attempts(&self) -> Result<Vec<AttemptRecord>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT id, job_id, attempt_no, machine, runner_run_id, state, exit_code, outcome_reason, reserved_cores, cores_source, est_ms, est_p90_ms, time_source, gpu_granted, gpu_pages_held, overbooked, peak_cores, cpu_cores, idle_since_ms, max_idle_ms, started_at_ms, ended_at_ms, log_offset, artifact_ready, exact_family, fallback_family, tool_name, startup_ms FROM plugin_jobq_attempts WHERE state = 'running' ORDER BY started_at_ms ASC",
                Vec::new(),
            )
            .await?;
        Ok(rows.iter().filter_map(decode_attempt).collect())
    }

    /// Returns the latest attempt for each job id in `job_ids`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn latest_attempts_by_job(
        &self,
        limit: i64,
    ) -> Result<BTreeMap<String, AttemptRecord>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT id, job_id, attempt_no, machine, runner_run_id, state, exit_code, outcome_reason, reserved_cores, cores_source, est_ms, est_p90_ms, time_source, gpu_granted, gpu_pages_held, overbooked, peak_cores, cpu_cores, idle_since_ms, max_idle_ms, started_at_ms, ended_at_ms, log_offset, artifact_ready, exact_family, fallback_family, tool_name, startup_ms FROM plugin_jobq_attempts ORDER BY started_at_ms DESC LIMIT ?1",
                vec![SqlParam::from(limit)],
            )
            .await?;
        let mut map = BTreeMap::new();
        for row in &rows {
            if let Some(att) = decode_attempt(row) {
                map.entry(att.job_id.clone()).or_insert(att);
            }
        }
        Ok(map)
    }

    /// Updates live progress & appended masked log text for an attempt.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on update failure.
    #[expect(
        clippy::too_many_arguments,
        reason = "single SQL update for attempt progress"
    )]
    pub async fn update_attempt_progress(
        &self,
        attempt_id: &str,
        state: JobState,
        exit_code: Option<i32>,
        outcome_reason: Option<&str>,
        cpu_cores: f64,
        peak_cores: f64,
        idle_since_ms: Option<i64>,
        max_idle_ms: i64,
        ended_at_ms: Option<i64>,
        new_log_offset: u64,
        appended_log: &str,
        artifact_ready: bool,
        artifact_base64: Option<&str>,
    ) -> Result<(), PluginError> {
        if !appended_log.is_empty() {
            let existing = self.read_attempt_log_raw(attempt_id).await?;
            let mut combined = existing;
            combined.push_str(appended_log);
            if combined.len() > MAX_STORED_LOG_BYTES {
                let keep_from = combined.len().saturating_sub(MAX_STORED_LOG_BYTES);
                let mut boundary = keep_from;
                while boundary < combined.len() && !combined.is_char_boundary(boundary) {
                    boundary += 1;
                }
                combined = format!("[log truncated to last 4 MiB]\n{}", &combined[boundary..]);
            }
            self.handle
                .execute(
                    "UPDATE plugin_jobq_attempts SET log_text = ?1, log_offset = ?2 WHERE id = ?3",
                    vec![
                        SqlParam::from(combined),
                        SqlParam::from(i64::try_from(new_log_offset).unwrap_or(0)),
                        SqlParam::from(attempt_id),
                    ],
                )
                .await?;
        }

        if let Some(art) = artifact_base64 {
            self.handle
                .execute(
                    "UPDATE plugin_jobq_attempts SET artifact_ready = 1, artifact_base64 = ?1 WHERE id = ?2",
                    vec![SqlParam::from(art), SqlParam::from(attempt_id)],
                )
                .await?;
        }

        self.handle
            .execute(
                "UPDATE plugin_jobq_attempts SET state = ?1, exit_code = ?2, outcome_reason = ?3, cpu_cores = ?4, peak_cores = ?5, idle_since_ms = ?6, max_idle_ms = ?7, ended_at_ms = ?8, artifact_ready = CASE WHEN ?9 = 1 THEN 1 ELSE artifact_ready END WHERE id = ?10",
                vec![
                    SqlParam::from(state.as_str()),
                    SqlParam::from(exit_code),
                    SqlParam::from(outcome_reason),
                    SqlParam::from(cpu_cores),
                    SqlParam::from(peak_cores),
                    SqlParam::from(idle_since_ms),
                    SqlParam::from(max_idle_ms),
                    SqlParam::from(ended_at_ms),
                    SqlParam::from(artifact_ready),
                    SqlParam::from(attempt_id),
                ],
            )
            .await?;
        Ok(())
    }

    /// Reads the stored masked log for a job's latest attempt.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn read_job_log(
        &self,
        job_id: &str,
    ) -> Result<Option<(String, String)>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT id, log_text FROM plugin_jobq_attempts WHERE job_id = ?1 ORDER BY attempt_no DESC LIMIT 1",
                vec![SqlParam::from(job_id)],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Ok(None);
        };
        let att_id = col_str(row, "id").unwrap_or_default();
        let text = col_str(row, "log_text").unwrap_or_default();
        Ok(Some((att_id, text)))
    }

    /// Reads the stored artifact tarball (base64-decoded) for a job's latest attempt.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn read_job_artifact(&self, job_id: &str) -> Result<Option<Vec<u8>>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT artifact_base64 FROM plugin_jobq_attempts WHERE job_id = ?1 AND artifact_ready = 1 ORDER BY attempt_no DESC LIMIT 1",
                vec![SqlParam::from(job_id)],
            )
            .await?;
        let Some(encoded) = rows.first().and_then(|r| col_str(r, "artifact_base64")) else {
            return Ok(None);
        };
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(encoded.trim())
            .map_err(|e| PluginError::Internal(format!("decode artifact base64: {e}")))?;
        Ok(Some(bytes))
    }

    /// Loads recent completed attempts as [`HistorySample`]s for the estimator.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn load_history_samples(
        &self,
        limit: i64,
    ) -> Result<Vec<HistorySample>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT machine, exact_family, fallback_family, tool_name, reserved_cores, peak_cores, overbooked, started_at_ms, ended_at_ms, startup_ms, max_idle_ms, state FROM plugin_jobq_attempts WHERE state IN ('done', 'failed') AND ended_at_ms IS NOT NULL ORDER BY ended_at_ms DESC LIMIT ?1",
                vec![SqlParam::from(limit)],
            )
            .await?;
        let mut out = Vec::with_capacity(rows.len());
        for row in &rows {
            let started = col_i64(row, "started_at_ms").unwrap_or(0);
            let ended = col_i64(row, "ended_at_ms").unwrap_or(started);
            let duration_ms = ended.saturating_sub(started).max(1_000);
            out.push(HistorySample {
                machine: col_str(row, "machine").unwrap_or_default(),
                exact_family: col_str(row, "exact_family").unwrap_or_default(),
                fallback_family: col_str(row, "fallback_family").unwrap_or_default(),
                tool_name: col_str(row, "tool_name").unwrap_or_else(|| "shell".to_owned()),
                reserved_cores: u16::try_from(col_i64(row, "reserved_cores").unwrap_or(1).max(1))
                    .unwrap_or(1),
                peak_cores: col_f64(row, "peak_cores").unwrap_or(0.0),
                overbooked: col_i64(row, "overbooked").unwrap_or(0) != 0,
                duration_ms,
                startup_ms: col_i64(row, "startup_ms"),
                max_idle_ms: col_i64(row, "max_idle_ms").unwrap_or(0),
                ended_at_ms: ended,
                passed: col_str(row, "state").as_deref() == Some("done"),
            });
        }
        Ok(out)
    }

    /// Loads all persisted machine configurations.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn load_machine_configs(
        &self,
    ) -> Result<BTreeMap<String, MachineConfig>, PluginError> {
        let rows = self
            .handle
            .query("SELECT * FROM plugin_jobq_machine_config", Vec::new())
            .await?;
        let mut map = BTreeMap::new();
        for row in &rows {
            if let Some(cfg) = decode_machine_config(row) {
                map.insert(cfg.machine.clone(), cfg);
            }
        }
        Ok(map)
    }

    /// Inserts or updates a machine's scheduler configuration (without using `ON CONFLICT`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on write failure.
    pub async fn upsert_machine_config(&self, cfg: &MachineConfig) -> Result<(), PluginError> {
        let never_vec: Vec<&String> = cfg.never_caps.iter().collect();
        let never_json = serde_json::to_string(&never_vec).unwrap_or_else(|_| "[]".to_owned());
        let existing = self
            .handle
            .query(
                "SELECT machine FROM plugin_jobq_machine_config WHERE machine = ?1",
                vec![SqlParam::from(cfg.machine.as_str())],
            )
            .await?;
        if existing.is_empty() {
            self.handle
                .execute(
                    "INSERT INTO plugin_jobq_machine_config (
                        machine, enabled, core_budget, load_max, browser_max, gpu_pages,
                        overbook_after_secs, overbook_extra_cores, never_caps_json, speed_seed, updated_at_ms
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                    vec![
                        SqlParam::from(cfg.machine.as_str()),
                        SqlParam::from(cfg.enabled),
                        SqlParam::from(i64::from(cfg.core_budget)),
                        SqlParam::from(cfg.load_max),
                        SqlParam::from(i64::from(cfg.browser_max)),
                        SqlParam::from(i64::from(cfg.gpu_pages)),
                        SqlParam::from(cfg.overbook_after_secs.and_then(|s| i64::try_from(s).ok())),
                        SqlParam::from(i64::from(cfg.overbook_extra_cores)),
                        SqlParam::from(never_json),
                        SqlParam::from(cfg.speed_seed),
                        SqlParam::from(cfg.updated_at_ms),
                    ],
                )
                .await?;
        } else {
            self.handle
                .execute(
                    "UPDATE plugin_jobq_machine_config SET
                        enabled = ?2, core_budget = ?3, load_max = ?4, browser_max = ?5, gpu_pages = ?6,
                        overbook_after_secs = ?7, overbook_extra_cores = ?8, never_caps_json = ?9, speed_seed = ?10, updated_at_ms = ?11
                    WHERE machine = ?1",
                    vec![
                        SqlParam::from(cfg.machine.as_str()),
                        SqlParam::from(cfg.enabled),
                        SqlParam::from(i64::from(cfg.core_budget)),
                        SqlParam::from(cfg.load_max),
                        SqlParam::from(i64::from(cfg.browser_max)),
                        SqlParam::from(i64::from(cfg.gpu_pages)),
                        SqlParam::from(cfg.overbook_after_secs.and_then(|s| i64::try_from(s).ok())),
                        SqlParam::from(i64::from(cfg.overbook_extra_cores)),
                        SqlParam::from(never_json),
                        SqlParam::from(cfg.speed_seed),
                        SqlParam::from(cfg.updated_at_ms),
                    ],
                )
                .await?;
        }
        Ok(())
    }

    /// Loads all persisted lanes.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn load_lanes(&self) -> Result<BTreeMap<String, LaneConfig>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT lane, paused, updated_at_ms FROM plugin_jobq_lanes",
                Vec::new(),
            )
            .await?;
        let mut map = BTreeMap::new();
        for row in &rows {
            if let Some(lane) = col_str(row, "lane") {
                map.insert(
                    lane.clone(),
                    LaneConfig {
                        lane,
                        paused: col_i64(row, "paused").unwrap_or(0) != 0,
                        updated_at_ms: col_i64(row, "updated_at_ms").unwrap_or(0),
                    },
                );
            }
        }
        Ok(map)
    }

    /// Sets or creates a lane's pause state.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on write failure.
    pub async fn set_lane_paused(
        &self,
        lane: &str,
        paused: bool,
        now_ms: i64,
    ) -> Result<(), PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT lane FROM plugin_jobq_lanes WHERE lane = ?1",
                vec![SqlParam::from(lane)],
            )
            .await?;
        if existing.is_empty() {
            self.handle
                .execute(
                    "INSERT INTO plugin_jobq_lanes (lane, paused, updated_at_ms) VALUES (?1, ?2, ?3)",
                    vec![
                        SqlParam::from(lane),
                        SqlParam::from(paused),
                        SqlParam::from(now_ms),
                    ],
                )
                .await?;
        } else {
            self.handle
                .execute(
                    "UPDATE plugin_jobq_lanes SET paused = ?2, updated_at_ms = ?3 WHERE lane = ?1",
                    vec![
                        SqlParam::from(lane),
                        SqlParam::from(paused),
                        SqlParam::from(now_ms),
                    ],
                )
                .await?;
        }
        Ok(())
    }

    /// Reads a key from `plugin_jobq_meta`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on query failure.
    pub async fn get_meta(&self, key: &str) -> Result<Option<String>, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT value FROM plugin_jobq_meta WHERE key = ?1",
                vec![SqlParam::from(key)],
            )
            .await?;
        Ok(rows.first().and_then(|r| col_str(r, "value")))
    }

    /// Writes a key to `plugin_jobq_meta`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError`] on write failure.
    pub async fn set_meta(&self, key: &str, value: &str) -> Result<(), PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT key FROM plugin_jobq_meta WHERE key = ?1",
                vec![SqlParam::from(key)],
            )
            .await?;
        if existing.is_empty() {
            self.handle
                .execute(
                    "INSERT INTO plugin_jobq_meta (key, value) VALUES (?1, ?2)",
                    vec![SqlParam::from(key), SqlParam::from(value)],
                )
                .await?;
        } else {
            self.handle
                .execute(
                    "UPDATE plugin_jobq_meta SET value = ?2 WHERE key = ?1",
                    vec![SqlParam::from(key), SqlParam::from(value)],
                )
                .await?;
        }
        Ok(())
    }

    async fn ensure_lane(&self, lane: &str, now_ms: i64) -> Result<(), PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT lane FROM plugin_jobq_lanes WHERE lane = ?1",
                vec![SqlParam::from(lane)],
            )
            .await?;
        if existing.is_empty() {
            self.handle
                .execute(
                    "INSERT INTO plugin_jobq_lanes (lane, paused, updated_at_ms) VALUES (?1, 0, ?2)",
                    vec![SqlParam::from(lane), SqlParam::from(now_ms)],
                )
                .await?;
        }
        Ok(())
    }

    async fn read_attempt_log_raw(&self, attempt_id: &str) -> Result<String, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT log_text FROM plugin_jobq_attempts WHERE id = ?1",
                vec![SqlParam::from(attempt_id)],
            )
            .await?;
        Ok(rows
            .first()
            .and_then(|r| col_str(r, "log_text"))
            .unwrap_or_default())
    }
}

fn col_str(row: &SqlRow, key: &str) -> Option<String> {
    row.get(key).and_then(Value::as_str).map(str::to_owned)
}

fn col_i64(row: &SqlRow, key: &str) -> Option<i64> {
    row.get(key).and_then(Value::as_i64)
}

fn col_f64(row: &SqlRow, key: &str) -> Option<f64> {
    row.get(key).and_then(Value::as_f64)
}

fn decode_job(row: &SqlRow) -> Option<JobRecord> {
    let id = col_str(row, "id")?;
    let source_mode =
        col_str(row, "source_mode").unwrap_or_else(|| "workspace_snapshot".to_owned());
    let source = if source_mode == "clean_commit" {
        FleetBatchSource::CleanCommit {
            repo: col_str(row, "repo").unwrap_or_default(),
            commit_sha: col_str(row, "commit_sha").unwrap_or_default(),
            ref_hint: col_str(row, "ref_hint"),
        }
    } else {
        FleetBatchSource::WorkspaceSnapshot {
            workspace_path: col_str(row, "workspace_path").unwrap_or_default(),
            patch_base64: col_str(row, "patch_base64"),
        }
    };

    let steps: Vec<StepSpec> = col_str(row, "steps_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let needs: Vec<String> = col_str(row, "needs_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let prefers: Vec<String> = col_str(row, "prefers_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let env: BTreeMap<String, String> = col_str(row, "env_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let secret_refs: Vec<String> = col_str(row, "secret_refs_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let keep_globs: Vec<String> = col_str(row, "keep_globs_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    Some(JobRecord {
        id,
        space_id: col_i64(row, "space_id").unwrap_or(0),
        lane: col_str(row, "lane").unwrap_or_else(|| "default".to_owned()),
        priority: JobPriority::from_str_lossy(&col_str(row, "priority").unwrap_or_default()),
        kind: JobKind::from_str_lossy(&col_str(row, "kind").unwrap_or_default()),
        source,
        command: col_str(row, "command").unwrap_or_default(),
        steps,
        needs,
        prefers,
        env,
        secret_refs,
        cores_ask: u16::try_from(col_i64(row, "cores_ask").unwrap_or(1).max(1)).unwrap_or(1),
        minutes_ask: u16::try_from(col_i64(row, "minutes_ask").unwrap_or(5).max(1)).unwrap_or(5),
        max_minutes: col_i64(row, "max_minutes").and_then(|v| u16::try_from(v).ok()),
        gpu_pages: col_i64(row, "gpu_pages").and_then(|v| u16::try_from(v).ok()),
        exclusive: col_i64(row, "exclusive").unwrap_or(0) != 0,
        pin_machine: col_str(row, "pin_machine"),
        after_job_id: col_str(row, "after_job_id"),
        after_end_job_id: col_str(row, "after_end_job_id"),
        same_machine_as: col_str(row, "same_machine_as"),
        replace_key: col_str(row, "replace_key"),
        keep_globs,
        state: JobState::from_str_lossy(&col_str(row, "state").unwrap_or_default()),
        drain_bound_ms: col_i64(row, "drain_bound_ms"),
        outcome_reason: col_str(row, "outcome_reason"),
        exit_code: col_i64(row, "exit_code").and_then(|v| i32::try_from(v).ok()),
        created_at_ms: col_i64(row, "created_at_ms").unwrap_or(0),
        updated_at_ms: col_i64(row, "updated_at_ms").unwrap_or(0),
        created_by: col_str(row, "created_by").unwrap_or_else(|| "owner".to_owned()),
    })
}

fn decode_attempt(row: &SqlRow) -> Option<AttemptRecord> {
    Some(AttemptRecord {
        id: col_str(row, "id")?,
        job_id: col_str(row, "job_id")?,
        attempt_no: u32::try_from(col_i64(row, "attempt_no").unwrap_or(1).max(1)).unwrap_or(1),
        machine: col_str(row, "machine")?,
        runner_run_id: col_str(row, "runner_run_id").unwrap_or_default(),
        state: JobState::from_str_lossy(&col_str(row, "state").unwrap_or_default()),
        exit_code: col_i64(row, "exit_code").and_then(|v| i32::try_from(v).ok()),
        outcome_reason: col_str(row, "outcome_reason"),
        reserved_cores: u16::try_from(col_i64(row, "reserved_cores").unwrap_or(1).max(1))
            .unwrap_or(1),
        cores_source: col_str(row, "cores_source").unwrap_or_else(|| "estimate".to_owned()),
        est_ms: col_i64(row, "est_ms").unwrap_or(60_000),
        est_p90_ms: col_i64(row, "est_p90_ms").unwrap_or(60_000),
        time_source: col_str(row, "time_source").unwrap_or_else(|| "estimate".to_owned()),
        gpu_granted: col_i64(row, "gpu_granted").unwrap_or(0) != 0,
        gpu_pages_held: u16::try_from(col_i64(row, "gpu_pages_held").unwrap_or(0).max(0))
            .unwrap_or(0),
        overbooked: col_i64(row, "overbooked").unwrap_or(0) != 0,
        peak_cores: col_f64(row, "peak_cores").unwrap_or(0.0),
        cpu_cores: col_f64(row, "cpu_cores").unwrap_or(0.0),
        idle_since_ms: col_i64(row, "idle_since_ms"),
        max_idle_ms: col_i64(row, "max_idle_ms").unwrap_or(0),
        started_at_ms: col_i64(row, "started_at_ms").unwrap_or(0),
        ended_at_ms: col_i64(row, "ended_at_ms"),
        log_offset: u64::try_from(col_i64(row, "log_offset").unwrap_or(0).max(0)).unwrap_or(0),
        artifact_ready: col_i64(row, "artifact_ready").unwrap_or(0) != 0,
        exact_family: col_str(row, "exact_family").unwrap_or_default(),
        fallback_family: col_str(row, "fallback_family").unwrap_or_default(),
        tool_name: col_str(row, "tool_name").unwrap_or_else(|| "shell".to_owned()),
        startup_ms: col_i64(row, "startup_ms"),
    })
}

fn decode_machine_config(row: &SqlRow) -> Option<MachineConfig> {
    let machine = col_str(row, "machine")?;
    let never_vec: Vec<String> = col_str(row, "never_caps_json")
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let never_caps: BTreeSet<String> = never_vec.into_iter().collect();
    Some(MachineConfig {
        machine,
        enabled: col_i64(row, "enabled").unwrap_or(0) != 0,
        core_budget: u16::try_from(col_i64(row, "core_budget").unwrap_or(4).max(1)).unwrap_or(4),
        load_max: col_f64(row, "load_max"),
        browser_max: u16::try_from(col_i64(row, "browser_max").unwrap_or(2).max(0)).unwrap_or(2),
        gpu_pages: u16::try_from(col_i64(row, "gpu_pages").unwrap_or(0).max(0)).unwrap_or(0),
        overbook_after_secs: col_i64(row, "overbook_after_secs")
            .and_then(|v| u64::try_from(v).ok()),
        overbook_extra_cores: u16::try_from(
            col_i64(row, "overbook_extra_cores").unwrap_or(0).max(0),
        )
        .unwrap_or(0),
        never_caps,
        speed_seed: col_f64(row, "speed_seed").unwrap_or(1.0),
        updated_at_ms: col_i64(row, "updated_at_ms").unwrap_or(0),
    })
}
