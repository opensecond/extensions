//! Registers all 7 `proactive_*` MCP tools backed by `opensecond_proactive::ProactiveMcpServer`.

use futures_util::future::BoxFuture;
use garde::Validate;
use opensecond_plugin_sdk::{
    PluginError, PluginTool, PluginToolContext, PluginToolOutput, PluginToolRegistrar, ToolScope,
};
use opensecond_proactive::McpOutcome;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use utoipa::ToSchema;

use crate::ProactivePluginState;

const PROACTIVE_SCOPES: &[ToolScope] = &[ToolScope::Room, ToolScope::Agent];

const TOOL_SPECS: &[(&str, &str)] = &[
    (
        "proactive_status",
        "Inspect global proactive kill-switch state, active focus/dark windows, watches, routines, and queue depth.",
    ),
    (
        "proactive_watch",
        "List, create, or delete event watches routing signals to OpenSecond or T3 Code.",
    ),
    (
        "proactive_routine",
        "List, create, pause, resume, or delete durable cron/interval routines and briefings.",
    ),
    (
        "proactive_focus",
        "Configure focus mode, snooze duration, quiet hours, interrupt budget, or dark/off-record mode.",
    ),
    (
        "proactive_briefing",
        "List composed briefings and pending digest items, or trigger an on-demand briefing.",
    ),
    (
        "proactive_timeline",
        "Inspect auditable proactive decisions: what woke, what was suppressed, and why.",
    ),
    (
        "proactive_feedback",
        "Record closed-loop feedback (`helpful|acted|snoozed|noisy|wrong`) for a dispatch_id.",
    ),
];

/// Flexible JSON argument payload forwarded cleanly to `opensecond_proactive::ProactiveMcpServer`.
#[derive(Clone, Debug, Default, Deserialize, Serialize, ToSchema, Validate)]
struct ProactiveToolArgs {
    /// Logical Space scope (default: `"personal"`).
    #[garde(length(max = 128))]
    space: Option<String>,
    /// Operation verb (`list`, `create`, `upsert`, `pause`, `resume`, `delete`, `compose`).
    #[garde(length(max = 32))]
    action: Option<String>,
    /// Record identifier for watch/routine mutations.
    #[garde(length(max = 128))]
    id: Option<String>,
    /// Human-readable watch or routine name.
    #[garde(length(max = 200))]
    name: Option<String>,
    /// Prompt executed when a routine fires.
    #[garde(length(max = 4000))]
    prompt: Option<String>,
    /// Source pattern glob (e.g. `"github:*"`).
    #[garde(length(max = 128))]
    source_pattern: Option<String>,
    /// Substring query filter.
    #[garde(length(max = 256))]
    query_filter: Option<String>,
    /// 5-field cron expression (`min hour dom month dow`).
    #[garde(length(max = 64))]
    cron: Option<String>,
    /// Interval duration in seconds (`>= 60`).
    #[garde(skip)]
    every_secs: Option<u64>,
    /// Target harness (`t3code`, `opensecond`, `notifier`, `claude`, `codex`, `cursor`).
    #[garde(length(max = 64))]
    harness: Option<String>,
    /// Project or room destination inside the harness.
    #[garde(length(max = 128))]
    destination: Option<String>,
    /// Enable/disable focus mode.
    #[garde(skip)]
    focus_mode: Option<bool>,
    /// Active focus label.
    #[garde(length(max = 200))]
    active_label: Option<String>,
    /// Snooze duration in minutes.
    #[garde(skip)]
    snooze_mins: Option<i64>,
    /// Enable/disable dark mode.
    #[garde(skip)]
    dark_mode: Option<bool>,
    /// Duration in minutes for dark mode.
    #[garde(skip)]
    duration_mins: Option<i64>,
    /// Suppress digest batching during dark mode.
    #[garde(skip)]
    suppress_digests: Option<bool>,
    /// Target dispatch ID for `proactive_feedback`.
    #[garde(length(max = 128))]
    dispatch_id: Option<String>,
    /// Feedback outcome (`helpful|acted|snoozed|noisy|wrong`).
    #[garde(length(max = 32))]
    outcome: Option<String>,
    /// Optional rationale or feedback reason.
    #[garde(length(max = 500))]
    reason: Option<String>,
    /// Briefing window label.
    #[garde(length(max = 64))]
    window: Option<String>,
    /// Result limit.
    #[garde(skip)]
    limit: Option<u64>,
}

pub(crate) fn register(
    registry: &mut PluginToolRegistrar<'_>,
    state: &ProactivePluginState,
) -> Result<(), PluginError> {
    for (name, description) in TOOL_SPECS {
        registry.register(
            PROACTIVE_SCOPES,
            ProactiveBridgeTool {
                name,
                description,
                state: state.clone(),
            },
        )?;
    }
    Ok(())
}

#[derive(Clone, Debug)]
struct ProactiveBridgeTool {
    name: &'static str,
    description: &'static str,
    state: ProactivePluginState,
}

impl PluginTool for ProactiveBridgeTool {
    type Args = ProactiveToolArgs;

    fn name(&self) -> &'static str {
        self.name
    }

    fn description(&self) -> &'static str {
        self.description
    }

    fn call<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        args: Self::Args,
    ) -> BoxFuture<'a, Result<PluginToolOutput, PluginError>> {
        Box::pin(async move {
            let args_val = serde_json::to_value(args)
                .map_err(|err| PluginError::ToolFailed(err.to_string()))?;
            let outcome = self.state.mcp().handle_value(&json!({
                "jsonrpc": "2.0",
                "id": 1,
                "method": "tools/call",
                "params": {
                    "name": self.name,
                    "arguments": args_val
                }
            }));
            self.state.persist_best_effort().await;
            match outcome {
                McpOutcome::Response(resp) => {
                    let is_err = resp
                        .pointer("/result/isError")
                        .and_then(Value::as_bool)
                        .unwrap_or(false);
                    let text = resp
                        .pointer("/result/content/0/text")
                        .and_then(Value::as_str)
                        .map_or_else(|| resp.to_string(), str::to_owned);
                    if is_err {
                        Ok(PluginToolOutput::error(text))
                    } else {
                        Ok(PluginToolOutput::text(text))
                    }
                }
                McpOutcome::NoResponse | McpOutcome::Shutdown(_) => {
                    Ok(PluginToolOutput::text("{}"))
                }
            }
        })
    }
}
