//! Domain and HTTP/MCP wire models for `opensecond-plugin-jobq`.

use std::collections::{BTreeMap, BTreeSet};

use garde::Validate;
use opensecond_plugin_sdk::{FleetBatchSource, FleetCapabilityProbe};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Priority tier governing turn order across fairness lanes.
#[derive(
    Clone,
    Copy,
    Debug,
    Default,
    PartialEq,
    Eq,
    PartialOrd,
    Ord,
    Hash,
    Serialize,
    Deserialize,
    ToSchema,
)]
#[serde(rename_all = "lowercase")]
pub enum JobPriority {
    /// Highest urgency (landing gates, hotfixes).
    Top = 0,
    /// High priority (interactive agent verification).
    High = 1,
    /// Default priority.
    #[default]
    Normal = 2,
    /// Background maintenance / sweeps.
    Background = 3,
}

impl JobPriority {
    /// Canonical lowercase wire string.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Top => "top",
            Self::High => "high",
            Self::Normal => "normal",
            Self::Background => "background",
        }
    }

    /// Parses a priority string (defaulting to [`Self::Normal`] on unknown inputs).
    #[must_use]
    pub fn from_str_lossy(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "top" => Self::Top,
            "high" => Self::High,
            "background" | "low" => Self::Background,
            _ => Self::Normal,
        }
    }

    /// Returns `true` for `top` or `high` priority (never slows down for a preferred GPU).
    #[must_use]
    pub const fn is_urgent(self) -> bool {
        matches!(self, Self::Top | Self::High)
    }
}

/// Coarse job category used for display and default sizing hints.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum JobKind {
    /// Fast lint/typecheck.
    Check,
    /// Unit test suite.
    #[default]
    Unit,
    /// Integration/E2E spec.
    Spec,
    /// Compilation/packaging build.
    Build,
    /// Performance benchmark / measurement.
    Measure,
    /// Merge / landing gate.
    Gate,
    /// iOS/Android mobile build or test.
    Mobile,
    /// Custom command.
    Custom,
}

impl JobKind {
    /// Canonical lowercase wire string.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Check => "check",
            Self::Unit => "unit",
            Self::Spec => "spec",
            Self::Build => "build",
            Self::Measure => "measure",
            Self::Gate => "gate",
            Self::Mobile => "mobile",
            Self::Custom => "custom",
        }
    }

    /// Parses a job kind string (defaulting to [`Self::Unit`]).
    #[must_use]
    pub fn from_str_lossy(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "check" => Self::Check,
            "spec" => Self::Spec,
            "build" => Self::Build,
            "measure" => Self::Measure,
            "gate" => Self::Gate,
            "mobile" => Self::Mobile,
            "custom" => Self::Custom,
            _ => Self::Unit,
        }
    }
}

/// Lifecycle state of a queued job.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum JobState {
    /// Waiting in the queue for placement.
    #[default]
    Queued,
    /// Currently executing on a paired machine.
    Running,
    /// Completed with exit code 0.
    Done,
    /// Completed with non-zero exit code.
    Failed,
    /// Cancelled before completion.
    Cancelled,
    /// Stranded / lost without recovery (pinned or unretryable).
    Lost,
}

impl JobState {
    /// Canonical lowercase wire string.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Queued => "queued",
            Self::Running => "running",
            Self::Done => "done",
            Self::Failed => "failed",
            Self::Cancelled => "cancelled",
            Self::Lost => "lost",
        }
    }

    /// Parses a state string.
    #[must_use]
    pub fn from_str_lossy(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "running" => Self::Running,
            "done" => Self::Done,
            "failed" => Self::Failed,
            "cancelled" => Self::Cancelled,
            "lost" => Self::Lost,
            _ => Self::Queued,
        }
    }

    /// Returns `true` when the job will no longer run.
    #[must_use]
    pub const fn is_terminal(self) -> bool {
        matches!(
            self,
            Self::Done | Self::Failed | Self::Cancelled | Self::Lost
        )
    }
}

/// Optional explicit step specification attached to a job submission.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StepSpec {
    /// Short step identifier (e.g. `"cargo-check"`, `"playwright-e2e"`).
    pub key: String,
    /// Command executed for this step.
    pub command: String,
}

/// Persisted job record owned by `plugin_jobq_jobs`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobRecord {
    /// Stable job identifier.
    pub id: String,
    /// Owning Space identifier (`0` for workspace default).
    pub space_id: i64,
    /// Fairness lane name (person, project, or agent).
    pub lane: String,
    /// Priority tier.
    pub priority: JobPriority,
    /// Job category.
    pub kind: JobKind,
    /// Execution checkout mode.
    pub source: FleetBatchSource,
    /// Shell command to execute.
    pub command: String,
    /// Optional explicit structured steps.
    pub steps: Vec<StepSpec>,
    /// Hard required capabilities (e.g. `"browser"`, `"gpu"`, `"os:macos"`, `"vault:deploy-key"`).
    pub needs: Vec<String>,
    /// Soft preferred capabilities (e.g. `"gpu"`).
    pub prefers: Vec<String>,
    /// Non-secret environment variables.
    pub env: BTreeMap<String, String>,
    /// Vault secret references (resolved just-in-time by server host).
    pub secret_refs: Vec<String>,
    /// Requested peak cores (acts as ceiling).
    pub cores_ask: u16,
    /// Initial estimated duration in minutes.
    pub minutes_ask: u16,
    /// Optional hard timeout in minutes.
    pub max_minutes: Option<u16>,
    /// Requested GPU pages (required when `needs` or `prefers` contains `"gpu"`).
    pub gpu_pages: Option<u16>,
    /// Whether this job requires the entire machine exclusively.
    pub exclusive: bool,
    /// Optional explicit machine pin (probes / diagnostics).
    pub pin_machine: Option<String>,
    /// Wait for predecessor to exit 0 (cancelled if predecessor fails/cancels).
    pub after_job_id: Option<String>,
    /// Wait for predecessor to reach any terminal state (re-linked on `replace_key`).
    pub after_end_job_id: Option<String>,
    /// Must run on the same machine as the referenced job.
    pub same_machine_as: Option<String>,
    /// Deduplication key: submitting a new job with this key cancels an older queued job of the
    /// same key and adopts its `after_end` followers.
    pub replace_key: Option<String>,
    /// Artifact globs to preserve on completion.
    pub keep_globs: Vec<String>,
    /// Current lifecycle state.
    pub state: JobState,
    /// Pinned drain bound (Unix ms) once this exclusive job began draining a machine.
    pub drain_bound_ms: Option<i64>,
    /// Concise terminal reason.
    pub outcome_reason: Option<String>,
    /// Terminal exit code.
    pub exit_code: Option<i32>,
    /// Submission timestamp (ms).
    pub created_at_ms: i64,
    /// Last update timestamp (ms).
    pub updated_at_ms: i64,
    /// Submitter label.
    pub created_by: String,
}

/// Persisted execution attempt record owned by `plugin_jobq_attempts`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttemptRecord {
    /// Attempt identifier (`<job_id>-<attempt_no>`).
    pub id: String,
    /// Parent job identifier.
    pub job_id: String,
    /// 1-based attempt number.
    pub attempt_no: u32,
    /// Target machine name.
    pub machine: String,
    /// Runner-side batch run identifier.
    pub runner_run_id: String,
    /// Current state (`running|done|failed|cancelled|lost`).
    pub state: JobState,
    /// Exit code once terminal.
    pub exit_code: Option<i32>,
    /// Concise failure/cancel/lost reason.
    pub outcome_reason: Option<String>,
    /// Cores reserved for this attempt.
    pub reserved_cores: u16,
    /// Source of `reserved_cores` (`history`, `estimate`, `overbook`, `exclusive`).
    pub cores_source: String,
    /// Expected median/mean duration (ms).
    pub est_ms: i64,
    /// Expected p90 duration (ms).
    pub est_p90_ms: i64,
    /// Source of duration estimate.
    pub time_source: String,
    /// Whether GPU pages were granted.
    pub gpu_granted: bool,
    /// Number of GPU pages held.
    pub gpu_pages_held: u16,
    /// Whether started under overbook rule (peak cores excluded from sizing history).
    pub overbooked: bool,
    /// Peak observed CPU cores.
    pub peak_cores: f64,
    /// Latest observed CPU cores.
    pub cpu_cores: f64,
    /// Timestamp (ms) since continuous near-idle behavior began.
    pub idle_since_ms: Option<i64>,
    /// Longest continuous near-idle stretch (ms).
    pub max_idle_ms: i64,
    /// Start timestamp (ms).
    pub started_at_ms: i64,
    /// Terminal timestamp (ms).
    pub ended_at_ms: Option<i64>,
    /// Last acked runner log byte offset.
    pub log_offset: u64,
    /// Whether an artifact tarball was collected.
    pub artifact_ready: bool,
    /// Exact command-family key.
    pub exact_family: String,
    /// Loosened fallback command-family key.
    pub fallback_family: String,
    /// Normalized primary tool name (`cargo`, `playwright`, `vitest`, `shell`, ...).
    pub tool_name: String,
    /// Measured fixed startup overhead (ms), if available.
    pub startup_ms: Option<i64>,
}

/// Persisted per-machine scheduler configuration (`plugin_jobq_machine_config`).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MachineConfig {
    /// Machine identifier.
    pub machine: String,
    /// Whether this machine is switched ON for queue placement (new machines start OFF).
    pub enabled: bool,
    /// Core budget jobs may hold concurrently.
    pub core_budget: u16,
    /// Optional real-load ceiling (`threads busy` limit).
    pub load_max: Option<f64>,
    /// Concurrent browser job limit (`browser` / `webkit`).
    pub browser_max: u16,
    /// Concurrent GPU browser/compute pages (`0` disables GPU allocation).
    pub gpu_pages: u16,
    /// Optional overbook wait threshold in seconds (`None` disables overbooking).
    pub overbook_after_secs: Option<u64>,
    /// Extra cores available under overbook when machine is `< 50%` busy.
    pub overbook_extra_cores: u16,
    /// Capabilities explicitly denied on this machine even if probed `ok`.
    pub never_caps: BTreeSet<String>,
    /// Seed relative speed multiplier before learned pace has 3 shared keys (`1.0` = neutral).
    pub speed_seed: f64,
    /// Last config update timestamp (ms).
    pub updated_at_ms: i64,
}

impl MachineConfig {
    /// Default configuration for a newly discovered machine (starts switched OFF).
    #[must_use]
    pub fn default_for(machine: &str, cpu_cores: Option<u32>, now_ms: i64) -> Self {
        let cores = cpu_cores.unwrap_or(4);
        let budget = u16::try_from(cores.clamp(1, 64)).unwrap_or(4);
        Self {
            machine: machine.to_owned(),
            enabled: false,
            core_budget: budget,
            load_max: Some((f64::from(cores) * 1.25).ceil()),
            browser_max: 2,
            gpu_pages: 0,
            overbook_after_secs: None,
            overbook_extra_cores: 0,
            never_caps: BTreeSet::new(),
            speed_seed: 1.0,
            updated_at_ms: now_ms,
        }
    }
}

/// Persisted lane pause state.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LaneConfig {
    /// Fairness lane name.
    pub lane: String,
    /// Whether waiting jobs in this lane are paused.
    pub paused: bool,
    /// Last update timestamp (ms).
    pub updated_at_ms: i64,
}

/// Single-source diagnostic explaining why a machine did not start a waiting job right now.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MachineBlocker {
    /// Machine identifier (or `"queue"` for global/lane blockers).
    pub machine: String,
    /// Short machine-readable code (`machine_off`, `machine_offline`, `memory_pressure`,
    /// `missing_capability`, `cores_busy`, `load_high`, `browser_slots_full`, `gpu_pages_busy`,
    /// `draining_for_exclusive`, `waiting_predecessor`, `lane_paused`, `preferred_other`,
    /// `behind_turn_order`, `behind_plan_window`, `pinned_elsewhere`).
    pub code: String,
    /// Plain-language explanation shown directly in UI, CLI, and MCP answers.
    pub reason: String,
    /// Earliest Unix timestamp (ms) when this blocker is expected to clear, if known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clears_at_ms: Option<i64>,
    /// Cores this job would hold on `machine`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cores_here: Option<u16>,
}

/// Submission request body for `POST /api/plugins/jobq/jobs`.
#[derive(Clone, Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JobSubmitRequest {
    /// Fairness lane (defaults to `"default"`).
    #[garde(length(max = 64))]
    #[serde(default)]
    pub lane: Option<String>,
    /// Priority tier (`top`, `high`, `normal`, `background`).
    #[garde(skip)]
    #[serde(default)]
    pub priority: Option<JobPriority>,
    /// Job category (`check`, `unit`, `spec`, `build`, `measure`, `gate`, `mobile`, `custom`).
    #[garde(skip)]
    #[serde(default)]
    pub kind: Option<JobKind>,
    /// Checkout mode: `"clean_commit"` or `"workspace_snapshot"` (defaults to `"workspace_snapshot"`).
    #[garde(skip)]
    #[serde(default)]
    pub mode: Option<String>,
    /// Repository slug or URL (for `clean_commit`).
    #[garde(skip)]
    #[serde(default)]
    pub repo: Option<String>,
    /// Exact commit SHA (for `clean_commit`).
    #[garde(skip)]
    #[serde(default)]
    pub commit_sha: Option<String>,
    /// Optional ref hint (for `clean_commit`).
    #[garde(skip)]
    #[serde(default)]
    pub ref_hint: Option<String>,
    /// Local workspace path on the target runner (for `workspace_snapshot`).
    #[garde(skip)]
    #[serde(default)]
    pub workspace_path: Option<String>,
    /// Optional base64-encoded git patch (for `workspace_snapshot`).
    #[garde(skip)]
    #[serde(default)]
    pub patch_base64: Option<String>,
    /// Shell command to run.
    #[garde(length(min = 1, max = 32768))]
    pub command: String,
    /// Optional structured steps.
    #[garde(skip)]
    #[serde(default)]
    pub steps: Vec<StepSpec>,
    /// Hard required capabilities.
    #[garde(skip)]
    #[serde(default)]
    pub needs: Vec<String>,
    /// Soft preferred capabilities.
    #[garde(skip)]
    #[serde(default)]
    pub prefers: Vec<String>,
    /// Non-secret environment variables.
    #[garde(skip)]
    #[serde(default)]
    pub env: BTreeMap<String, String>,
    /// Vault secret references (e.g. `["vault:deploy-token"]`).
    #[garde(skip)]
    #[serde(default)]
    pub secret_refs: Vec<String>,
    /// Required cores ask (ceiling; 1..=64).
    #[garde(range(min = 1, max = 64))]
    pub cores: u16,
    /// Initial estimated minutes (1..=1440).
    #[garde(range(min = 1, max = 1440))]
    pub minutes: u16,
    /// Optional hard timeout in minutes (required if `exclusive == true`).
    #[garde(skip)]
    #[serde(default)]
    pub max_minutes: Option<u16>,
    /// Required when `needs` or `prefers` includes `"gpu"`.
    #[garde(skip)]
    #[serde(default)]
    pub gpu_pages: Option<u16>,
    /// Exclusive whole-machine reservation.
    #[garde(skip)]
    #[serde(default)]
    pub exclusive: bool,
    /// Optional machine pin.
    #[garde(skip)]
    #[serde(default)]
    pub pin_machine: Option<String>,
    /// Start only after predecessor succeeds.
    #[garde(skip)]
    #[serde(default)]
    pub after_job_id: Option<String>,
    /// Start after predecessor reaches any terminal state.
    #[garde(skip)]
    #[serde(default)]
    pub after_end_job_id: Option<String>,
    /// Pin to the same machine as referenced job.
    #[garde(skip)]
    #[serde(default)]
    pub same_machine_as: Option<String>,
    /// Deduplication key cancelling an older queued job with the same key.
    #[garde(skip)]
    #[serde(default)]
    pub replace_key: Option<String>,
    /// Artifact paths/globs to keep.
    #[garde(skip)]
    #[serde(default)]
    pub keep_globs: Vec<String>,
    /// Optional owning space id.
    #[garde(skip)]
    #[serde(default)]
    pub space_id: Option<i64>,
    /// Optional submitter label.
    #[garde(skip)]
    #[serde(default)]
    pub created_by: Option<String>,
}

/// Patch payload for `PATCH /api/plugins/jobq/machines/{name}`.
#[derive(Clone, Debug, Default, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MachineConfigPatch {
    /// Switch machine ON or OFF for queue placement.
    pub enabled: Option<bool>,
    /// Core budget.
    pub core_budget: Option<u16>,
    /// Real load limit (pass `Some(0.0)` to clear).
    pub load_max: Option<f64>,
    /// Browser slot limit.
    pub browser_max: Option<u16>,
    /// GPU page capacity.
    pub gpu_pages: Option<u16>,
    /// Overbook wait threshold in seconds (`Some(0)` disables).
    pub overbook_after_secs: Option<u64>,
    /// Overbook extra cores.
    pub overbook_extra_cores: Option<u16>,
    /// Explicit capability deny-list.
    pub never_caps: Option<Vec<String>>,
    /// Seed speed multiplier.
    pub speed_seed: Option<f64>,
}

/// Patch payload for `PATCH /api/plugins/jobq/lanes/{lane}`.
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LanePatch {
    /// Whether this lane is paused.
    pub paused: bool,
}

/// Priority update payload for `POST /api/plugins/jobq/jobs/{id}/priority`.
#[derive(Clone, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PriorityPatch {
    /// New priority tier.
    pub priority: JobPriority,
}

/// Live machine tile exposed by `GET /api/plugins/jobq/state`.
#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MachineTileDto {
    /// Machine identifier.
    pub machine: String,
    /// Display name.
    pub place: String,
    /// Switched ON for jobq placement.
    pub enabled: bool,
    /// Runner currently reachable / fresh heartbeat.
    pub online: bool,
    /// Latest heartbeat timestamp (ms).
    pub last_seen_ms: Option<i64>,
    /// OS tag.
    pub os: Option<String>,
    /// Architecture tag.
    pub arch: Option<String>,
    /// Core budget.
    pub core_budget: u16,
    /// Cores currently held by running jobs (after 5-minute rule).
    pub cores_held: u16,
    /// Real load (`load1` threads busy).
    pub threads_busy: Option<f64>,
    /// Configured real-load cap.
    pub load_max: Option<f64>,
    /// Browser slots currently used.
    pub browsers_used: u16,
    /// Browser slot capacity.
    pub browser_max: u16,
    /// GPU pages currently held.
    pub gpu_pages_used: u16,
    /// GPU page capacity.
    pub gpu_pages_max: u16,
    /// Whether draining for an exclusive job (and its job id + bound).
    pub draining_for_job_id: Option<String>,
    /// Exclusive drain bound (ms).
    pub drain_bound_ms: Option<i64>,
    /// Memory-pressure cooldown gate active.
    pub memory_pressure_blocked: bool,
    /// Earliest time (ms) memory pressure clears.
    pub memory_pressure_until_ms: Option<i64>,
    /// Memory pressure reason.
    pub memory_pressure_reason: Option<String>,
    /// Learned relative pace (`< 1.0` faster than reference, `> 1.0` slower).
    pub pace: f64,
    /// Human-readable pace provenance (`"learned (8 keys)"`, `"seed"`, `"reference"`).
    pub pace_source: String,
    /// Count of waiting jobs likely to land on this machine next.
    pub likely_next: usize,
    /// Active capabilities (probed `ok` minus `never_caps`).
    pub capabilities: Vec<String>,
    /// Detailed capability probes (for `+N not here` & amber drift badges).
    pub capability_details: BTreeMap<String, CapabilityDetailDto>,
    /// Denied capability tags.
    pub never_caps: Vec<String>,
    /// Free disk bytes, if known.
    pub disk_free_bytes: Option<u64>,
    /// Available RAM bytes, if known.
    pub ram_available_bytes: Option<u64>,
    /// Total RAM bytes, if known.
    pub ram_total_bytes: Option<u64>,
}

/// Wire view of one capability probe on a machine tile.
#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityDetailDto {
    /// Currently available.
    pub ok: bool,
    /// Diagnostic reason.
    pub why: String,
    /// Last checked timestamp (ms).
    pub checked_at_ms: u64,
    /// Drift timestamp (ms) when a previously healthy capability became unavailable.
    pub lost_since_ms: Option<u64>,
}

impl From<&FleetCapabilityProbe> for CapabilityDetailDto {
    fn from(p: &FleetCapabilityProbe) -> Self {
        Self {
            ok: p.ok,
            why: p.why.clone(),
            checked_at_ms: p.checked_at_ms,
            lost_since_ms: p.lost_since_ms,
        }
    }
}

/// Unified running/waiting/history job row exposed by `GET /api/plugins/jobq/state`.
#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JobRowDto {
    /// Job identifier.
    pub id: String,
    /// Concise human-readable title derived from the main step.
    pub title: String,
    /// Raw shell command.
    pub command: String,
    /// Fairness lane.
    pub lane: String,
    /// Priority tier.
    pub priority: JobPriority,
    /// Job category.
    pub kind: JobKind,
    /// Current state.
    pub state: JobState,
    /// Requested cores.
    pub cores_ask: u16,
    /// Reserved or planned cores.
    pub cores_reserved: u16,
    /// Source of core sizing.
    pub cores_source: String,
    /// Requested minutes.
    pub minutes_ask: u16,
    /// Expected p90 duration (ms).
    pub est_p90_ms: i64,
    /// Source of duration estimate.
    pub time_source: String,
    /// Machine currently running, last ran on, or planned to run on.
    pub machine: Option<String>,
    /// Planned start timestamp (ms) for waiting jobs.
    pub planned_start_ms: Option<i64>,
    /// Planned end timestamp (ms) for waiting/running jobs.
    pub planned_end_ms: Option<i64>,
    /// Actual start timestamp (ms).
    pub started_at_ms: Option<i64>,
    /// Actual end timestamp (ms).
    pub ended_at_ms: Option<i64>,
    /// Submission timestamp (ms).
    pub created_at_ms: i64,
    /// Terminal exit code.
    pub exit_code: Option<i32>,
    /// Terminal or diagnostic reason.
    pub outcome_reason: Option<String>,
    /// Hard required capabilities.
    pub needs: Vec<String>,
    /// Soft preferred capabilities.
    pub prefers: Vec<String>,
    /// Whether GPU was granted (running/done) or planned (waiting).
    pub gpu_granted: bool,
    /// Requested GPU pages.
    pub gpu_pages: Option<u16>,
    /// Whether exclusive.
    pub exclusive: bool,
    /// Explicit machine pin.
    pub pin_machine: Option<String>,
    /// Chain links.
    pub after_job_id: Option<String>,
    /// Chain `afterEnd` link.
    pub after_end_job_id: Option<String>,
    /// Chain `sameMachine` link.
    pub same_machine_as: Option<String>,
    /// Latest CPU cores (running).
    pub cpu_cores: Option<f64>,
    /// Peak observed CPU cores.
    pub peak_cores: Option<f64>,
    /// Timestamp (ms) when hung-job ("no CPU") warning latched.
    pub no_cpu_since_ms: Option<i64>,
    /// Whether an artifact tarball can be downloaded.
    pub artifact_ready: bool,
    /// Primary plain-language reason why a waiting job is not starting now.
    pub why_not_now: Option<String>,
    /// Full per-machine blocker breakdown (`"why not elsewhere"`).
    pub why_not_elsewhere: Vec<MachineBlocker>,
}

/// Summary counts and alerts at the top of the dashboard.
#[derive(Clone, Debug, Default, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct QueueSummaryDto {
    /// Currently running jobs.
    pub running: usize,
    /// Currently waiting jobs.
    pub waiting: usize,
    /// Running jobs past their p90 estimate.
    pub over_time: usize,
    /// Running jobs flagged as likely hung (`no_cpu_since_ms.is_some()`).
    pub likely_hung: usize,
    /// Active fleet/lane alert badges.
    pub alerts: Vec<String>,
    /// Current pace reference machine.
    pub pace_reference: Option<String>,
}

/// Lane chip status exposed in `GET /api/plugins/jobq/state`.
#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LaneSummaryDto {
    /// Lane identifier.
    pub lane: String,
    /// Whether paused.
    pub paused: bool,
    /// Currently running jobs in this lane.
    pub running: usize,
    /// Currently waiting jobs in this lane.
    pub waiting: usize,
}

/// Full live queue snapshot returned by `GET /api/plugins/jobq/state`.
#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JobqStateResponse {
    /// Server timestamp (ms) when this snapshot was produced.
    pub generated_at_ms: i64,
    /// Top-line summary counters & alerts.
    pub summary: QueueSummaryDto,
    /// Configured / discovered machine tiles.
    pub machines: Vec<MachineTileDto>,
    /// Currently running jobs.
    pub running: Vec<JobRowDto>,
    /// Currently waiting jobs in planned turn order.
    pub waiting: Vec<JobRowDto>,
    /// Fairness lanes with running/waiting counts and pause state.
    pub lanes: Vec<LaneSummaryDto>,
    /// Recent terminal jobs (up to 50, newest first).
    pub history: Vec<JobRowDto>,
}
