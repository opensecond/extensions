//! MCP tools contributed by `opensecond-plugin-jobq` into `ToolRegistry` (accessible to both
//! OpenSecond agents and external clients like T3 Code, Claude Code, and Codex via `opensecond mcp`).

use std::time::Duration;

use futures_util::future::BoxFuture;
use garde::Validate;
use opensecond_plugin_sdk::{
    PluginError, PluginTool, PluginToolContext, PluginToolOutput, PluginToolRegistrar, ToolScope,
};
use serde::Deserialize;
use serde_json::json;
use utoipa::ToSchema;

use crate::JobqPluginState;
use crate::model::{JobKind, JobPriority, JobSubmitRequest};

const JOBQ_TOOL_SCOPES: &[ToolScope] = &[ToolScope::Room, ToolScope::Worker];

/// Registers all `jobq_*` MCP tools.
///
/// # Errors
///
/// Returns [`PluginError`] on registration failure.
pub(crate) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    state: &JobqPluginState,
) -> Result<(), PluginError> {
    registry.register(JOBQ_TOOL_SCOPES, JobqSubmitTool(state.clone()))?;
    registry.register(JOBQ_TOOL_SCOPES, JobqStatusTool(state.clone()))?;
    registry.register(JOBQ_TOOL_SCOPES, JobqLogTool(state.clone()))?;
    registry.register(JOBQ_TOOL_SCOPES, JobqCancelTool(state.clone()))?;
    registry.register(JOBQ_TOOL_SCOPES, JobqWaitTool(state.clone()))?;
    registry.register(JOBQ_TOOL_SCOPES, JobqMachinesTool(state.clone()))?;
    registry.register(JOBQ_TOOL_SCOPES, JobqLanesTool(state.clone()))?;
    Ok(())
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct SubmitArgs {
    #[garde(length(min = 1, max = 32768))]
    command: String,
    #[garde(range(min = 1, max = 64))]
    cores: u16,
    #[garde(range(min = 1, max = 1440))]
    minutes: u16,
    #[garde(skip)]
    #[serde(default)]
    lane: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    priority: Option<JobPriority>,
    #[garde(skip)]
    #[serde(default)]
    kind: Option<JobKind>,
    #[garde(skip)]
    #[serde(default)]
    mode: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    repo: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    commit_sha: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    workspace_path: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    needs: Vec<String>,
    #[garde(skip)]
    #[serde(default)]
    prefers: Vec<String>,
    #[garde(skip)]
    #[serde(default)]
    gpu_pages: Option<u16>,
    #[garde(skip)]
    #[serde(default)]
    max_minutes: Option<u16>,
    #[garde(skip)]
    #[serde(default)]
    exclusive: bool,
    #[garde(skip)]
    #[serde(default)]
    after_job_id: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    after_end_job_id: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    same_machine_as: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    replace_key: Option<String>,
    #[garde(skip)]
    #[serde(default)]
    keep_globs: Vec<String>,
}

#[derive(Clone, Debug)]
struct JobqSubmitTool(JobqPluginState);

impl PluginTool for JobqSubmitTool {
    type Args = SubmitArgs;

    fn name(&self) -> &'static str {
        "jobq_submit"
    }

    fn description(&self) -> &'static str {
        "Submit a build, test, Playwright, mobile, or GPU command to the shared multi-machine job queue so the paired machine that finishes earliest runs it."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            let row = svc
                .submit(JobSubmitRequest {
                    lane: args.lane,
                    priority: args.priority,
                    kind: args.kind,
                    mode: args.mode,
                    repo: args.repo,
                    commit_sha: args.commit_sha,
                    ref_hint: None,
                    workspace_path: args.workspace_path,
                    patch_base64: None,
                    command: args.command,
                    steps: Vec::new(),
                    needs: args.needs,
                    prefers: args.prefers,
                    env: std::collections::BTreeMap::new(),
                    secret_refs: Vec::new(),
                    cores: args.cores,
                    minutes: args.minutes,
                    max_minutes: args.max_minutes,
                    gpu_pages: args.gpu_pages,
                    exclusive: args.exclusive,
                    pin_machine: None,
                    after_job_id: args.after_job_id,
                    after_end_job_id: args.after_end_job_id,
                    same_machine_as: args.same_machine_as,
                    replace_key: args.replace_key,
                    keep_globs: args.keep_globs,
                    space_id: None,
                    created_by: Some("mcp".to_owned()),
                })
                .await
                .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
            PluginToolOutput::json(&row)
        })
    }
}

#[derive(Debug, Default, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct StatusArgs {
    /// Optional specific job id; omit to return the full fleet & queue overview.
    #[garde(skip)]
    #[serde(default)]
    job_id: Option<String>,
}

#[derive(Clone, Debug)]
struct JobqStatusTool(JobqPluginState);

impl PluginTool for JobqStatusTool {
    type Args = StatusArgs;

    fn name(&self) -> &'static str {
        "jobq_status"
    }

    fn description(&self) -> &'static str {
        "Inspect one job (including why it is waiting on each machine) or the full fleet queue summary."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            if let Some(id) = args.job_id {
                let row = svc
                    .get_job_row(&id)
                    .await
                    .map_err(|e| PluginError::ToolFailed(e.to_string()))?
                    .ok_or_else(|| PluginError::ToolFailed(format!("unknown job: {id}")))?;
                PluginToolOutput::json(&row)
            } else {
                let state = svc
                    .state(true)
                    .await
                    .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
                PluginToolOutput::json(&state)
            }
        })
    }
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct LogArgs {
    #[garde(length(min = 1))]
    job_id: String,
    /// Optional tail character limit (defaults to 16000).
    #[garde(skip)]
    #[serde(default)]
    tail_chars: Option<usize>,
}

#[derive(Clone, Debug)]
struct JobqLogTool(JobqPluginState);

impl PluginTool for JobqLogTool {
    type Args = LogArgs;

    fn name(&self) -> &'static str {
        "jobq_log"
    }

    fn description(&self) -> &'static str {
        "Read the secret-redacted output log of a running or finished queued job."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            let text = svc
                .read_log(&args.job_id)
                .await
                .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
            let limit = args.tail_chars.unwrap_or(16_000).clamp(256, 200_000);
            let total = text.chars().count();
            let snippet = if total > limit {
                text.chars().skip(total - limit).collect::<String>()
            } else {
                text
            };
            PluginToolOutput::json(&json!({
                "jobId": args.job_id,
                "truncated": total > limit,
                "log": snippet,
            }))
        })
    }
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct CancelArgs {
    #[garde(length(min = 1))]
    job_id: String,
}

#[derive(Clone, Debug)]
struct JobqCancelTool(JobqPluginState);

impl PluginTool for JobqCancelTool {
    type Args = CancelArgs;

    fn name(&self) -> &'static str {
        "jobq_cancel"
    }

    fn description(&self) -> &'static str {
        "Cancel a queued or running job in the distributed job queue."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            let row = svc
                .cancel(&args.job_id)
                .await
                .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
            PluginToolOutput::json(&row)
        })
    }
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct WaitArgs {
    #[garde(length(min = 1))]
    job_id: String,
    /// Maximum seconds to wait before returning current state (defaults to 60, max 300).
    #[garde(skip)]
    #[serde(default)]
    timeout_seconds: Option<u64>,
}

#[derive(Clone, Debug)]
struct JobqWaitTool(JobqPluginState);

impl PluginTool for JobqWaitTool {
    type Args = WaitArgs;

    fn name(&self) -> &'static str {
        "jobq_wait"
    }

    fn description(&self) -> &'static str {
        "Wait for a queued or running job to finish (up to timeoutSeconds) and return its status and redacted log tail."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            let max_wait = Duration::from_secs(args.timeout_seconds.unwrap_or(60).clamp(1, 300));
            let deadline = tokio::time::Instant::now() + max_wait;
            let mut rx = svc.subscribe_sse();
            loop {
                let row = svc
                    .get_job_row(&args.job_id)
                    .await
                    .map_err(|e| PluginError::ToolFailed(e.to_string()))?
                    .ok_or_else(|| {
                        PluginError::ToolFailed(format!("unknown job: {}", args.job_id))
                    })?;
                let done = row.state.is_terminal();
                if done || tokio::time::Instant::now() >= deadline {
                    let log = svc.read_log(&args.job_id).await.unwrap_or_default();
                    let total = log.chars().count();
                    let tail = if total > 8_000 {
                        log.chars().skip(total - 8_000).collect::<String>()
                    } else {
                        log
                    };
                    return PluginToolOutput::json(&json!({
                        "completed": done,
                        "job": row,
                        "logTail": tail,
                    }));
                }
                let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
                let step = remaining.min(Duration::from_millis(500));
                tokio::time::timeout(step, rx.recv()).await.ok();
            }
        })
    }
}

#[derive(Debug, Default, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct MachinesArgs {}

#[derive(Clone, Debug)]
struct JobqMachinesTool(JobqPluginState);

impl PluginTool for JobqMachinesTool {
    type Args = MachinesArgs;

    fn name(&self) -> &'static str {
        "jobq_machines"
    }

    fn description(&self) -> &'static str {
        "List paired machines in the job queue with their core budgets, auto-probed capabilities, learned pace, and live load."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        _args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            let state = svc
                .state(true)
                .await
                .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
            PluginToolOutput::json(&json!({
                "paceReference": state.summary.pace_reference,
                "machines": state.machines,
            }))
        })
    }
}

#[derive(Debug, Default, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
struct LanesArgs {
    /// Optional lane name to pause or resume.
    #[garde(skip)]
    #[serde(default)]
    lane: Option<String>,
    /// Pause state to apply when `lane` is supplied.
    #[garde(skip)]
    #[serde(default)]
    paused: Option<bool>,
}

#[derive(Clone, Debug)]
struct JobqLanesTool(JobqPluginState);

impl PluginTool for JobqLanesTool {
    type Args = LanesArgs;

    fn name(&self) -> &'static str {
        "jobq_lanes"
    }

    fn description(&self) -> &'static str {
        "Inspect fairness lanes or pause/resume a lane in the distributed job queue."
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let svc = self
                .0
                .service()
                .ok_or_else(|| PluginError::ToolFailed("jobq plugin not initialized".to_owned()))?;
            if let (Some(lane), Some(paused)) = (args.lane, args.paused) {
                let updated = svc
                    .patch_lane(&lane, paused)
                    .await
                    .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
                return PluginToolOutput::json(&updated);
            }
            let state = svc
                .state(false)
                .await
                .map_err(|e| PluginError::ToolFailed(e.to_string()))?;
            PluginToolOutput::json(&json!({ "lanes": state.lanes }))
        })
    }
}
