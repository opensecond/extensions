//! Host port trait, error types, summary DTO, and no-op stub for `opensecond-plugin-agents`.
//!
//! Keeps HTTP routes and `MCP` tools completely decoupled from database handles or Core services
//! by delegating all operations through [`AgentsHostPort`].

use std::fmt;
use std::sync::Arc;

use axum::http::StatusCode;
use futures_util::future::BoxFuture;
use opensecond_api::agent_permissions::{AgentPermissions, AgentPermissionsRequest};
use opensecond_api::agents::{
    AccountsRequest, AddAgentToGroupRequest, AgentChange, AgentDmRequest, AgentDmResponse,
    AgentInfoResponse, AgentInfoUpdateRequest, AgentPage, AgentSupervisionActionRequest,
    AgentSupervisionActionResponse, AgentSupervisionChange, AgentsPage, AgentsQuery,
    ChannelsRequest, ExemptionsPage, ExemptionsRequest, HatchAgentRequest, HatchAgentResponse,
    InboundMessage, InboundNote, InboundReply, NewAgent, PoliciesRequest, ToolsRequest,
};
use opensecond_api::delegation::{
    CancelDelegationRequest, CancelDelegationResponse, DelegateThreadRequest,
    DelegateThreadResponse, DelegationGroupListResponse,
};
use opensecond_api::error::ErrorBody;
use opensecond_plugin_sdk::{PluginError, PluginToolContext, PluginToolOutput};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::ToSchema;

/// Async callback supplying [`AgentsSummary`] directly (for example from a plugin-private store)
/// when no external [`AgentsHostPort`] is bound or when [`NoAgentsHost`] is active.
pub type SummaryOverrideFn =
    Arc<dyn Fn() -> BoxFuture<'static, Result<AgentsSummary, AgentsHostError>> + Send + Sync>;

/// Aggregate Agents plugin metrics exposed by `GET /api/plugins/agents/summary`.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AgentsSummary {
    /// Total number of configured agents (including disabled agents).
    pub total_agents: u64,
    /// Number of currently enabled agents.
    pub enabled_agents: u64,
    /// Number of active delegation fan-out groups.
    pub active_delegation_groups: u64,
    /// Number of active room/scope agent memberships.
    pub scope_memberships: u64,
}

/// Typed error returned across the [`AgentsHostPort`] boundary.
#[derive(Clone, Debug, PartialEq, Eq, thiserror::Error)]
pub enum AgentsHostError {
    /// Requested agent, thread, room, or sub-resource was not found (`404`).
    #[error("{0}")]
    NotFound(String),
    /// Invalid request payload, query parameter, or domain rule violation (`400`).
    #[error("{message}")]
    BadRequest {
        /// Human-readable error message.
        message: String,
        /// Optional machine-readable error code.
        code: Option<String>,
    },
    /// Resource conflict, duplicate identifier, delegation cycle, or illegal transition (`409`).
    #[error("{message}")]
    Conflict {
        /// Human-readable conflict description.
        message: String,
        /// Optional machine-readable error code.
        code: Option<String>,
    },
    /// Missing or invalid inbound bridge bearer token (`401`).
    #[error("{0}")]
    Unauthorized(String),
    /// Action refused by principal boundary, compute policy, or owner-only guard (`403`).
    #[error("{message}")]
    Forbidden {
        /// Human-readable refusal description.
        message: String,
        /// Optional machine-readable error code.
        code: Option<String>,
    },
    /// Policy or semantic validation failure (`422`), such as external-principal in Personal
    /// Space or delegation fan-out/depth/budget limits.
    #[error("{message}")]
    Unprocessable {
        /// Human-readable explanation.
        message: String,
        /// Optional machine-readable error code.
        code: Option<String>,
    },
    /// Host adapter is unbound or temporarily unavailable (`503`).
    #[error("{0}")]
    Unavailable(String),
    /// Unexpected internal error (`500`).
    #[error("{0}")]
    Internal(String),
}

impl AgentsHostError {
    /// Creates a [`Self::NotFound`] error (`404`).
    #[must_use]
    pub fn not_found(message: impl Into<String>) -> Self {
        Self::NotFound(message.into())
    }

    /// Creates a [`Self::BadRequest`] error (`400`) without an error code.
    #[must_use]
    pub fn bad_request(message: impl Into<String>) -> Self {
        Self::BadRequest {
            message: message.into(),
            code: None,
        }
    }

    /// Creates a [`Self::BadRequest`] error (`400`) with a machine-readable `code`.
    #[must_use]
    pub fn bad_request_code(message: impl Into<String>, code: impl Into<String>) -> Self {
        Self::BadRequest {
            message: message.into(),
            code: Some(code.into()),
        }
    }

    /// Creates a [`Self::Conflict`] error (`409`) without an error code.
    #[must_use]
    pub fn conflict(message: impl Into<String>) -> Self {
        Self::Conflict {
            message: message.into(),
            code: None,
        }
    }

    /// Creates a [`Self::Conflict`] error (`409`) with a machine-readable `code`.
    #[must_use]
    pub fn conflict_code(message: impl Into<String>, code: impl Into<String>) -> Self {
        Self::Conflict {
            message: message.into(),
            code: Some(code.into()),
        }
    }

    /// Creates an [`Self::Unauthorized`] error (`401`).
    #[must_use]
    pub fn unauthorized(message: impl Into<String>) -> Self {
        Self::Unauthorized(message.into())
    }

    /// Creates a [`Self::Forbidden`] error (`403`) without an error code.
    #[must_use]
    pub fn forbidden(message: impl Into<String>) -> Self {
        Self::Forbidden {
            message: message.into(),
            code: None,
        }
    }

    /// Creates a [`Self::Forbidden`] error (`403`) with a machine-readable `code`.
    #[must_use]
    pub fn forbidden_code(message: impl Into<String>, code: impl Into<String>) -> Self {
        Self::Forbidden {
            message: message.into(),
            code: Some(code.into()),
        }
    }

    /// Creates an [`Self::Unprocessable`] error (`422`) without an error code.
    #[must_use]
    pub fn unprocessable(message: impl Into<String>) -> Self {
        Self::Unprocessable {
            message: message.into(),
            code: None,
        }
    }

    /// Creates an [`Self::Unprocessable`] error (`422`) with a machine-readable `code`.
    #[must_use]
    pub fn unprocessable_code(message: impl Into<String>, code: impl Into<String>) -> Self {
        Self::Unprocessable {
            message: message.into(),
            code: Some(code.into()),
        }
    }

    /// Creates an [`Self::Unavailable`] error (`503`).
    #[must_use]
    pub fn unavailable(message: impl Into<String>) -> Self {
        Self::Unavailable(message.into())
    }

    /// Creates an [`Self::Internal`] error (`500`).
    #[must_use]
    pub fn internal(message: impl Into<String>) -> Self {
        Self::Internal(message.into())
    }

    /// Maps this host error to its canonical HTTP [`StatusCode`].
    #[must_use]
    pub const fn http_status(&self) -> StatusCode {
        match self {
            Self::NotFound(_) => StatusCode::NOT_FOUND,
            Self::BadRequest { .. } => StatusCode::BAD_REQUEST,
            Self::Conflict { .. } => StatusCode::CONFLICT,
            Self::Unauthorized(_) => StatusCode::UNAUTHORIZED,
            Self::Forbidden { .. } => StatusCode::FORBIDDEN,
            Self::Unprocessable { .. } => StatusCode::UNPROCESSABLE_ENTITY,
            Self::Unavailable(_) => StatusCode::SERVICE_UNAVAILABLE,
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    /// Returns the optional machine-readable error code attached to this error.
    #[must_use]
    pub fn code(&self) -> Option<&str> {
        match self {
            Self::BadRequest { code, .. }
            | Self::Conflict { code, .. }
            | Self::Forbidden { code, .. }
            | Self::Unprocessable { code, .. } => code.as_deref(),
            Self::NotFound(_)
            | Self::Unauthorized(_)
            | Self::Unavailable(_)
            | Self::Internal(_) => None,
        }
    }

    /// Converts this host error into an API [`ErrorBody`], sanitizing internal errors so private
    /// details are never leaked over HTTP.
    #[must_use]
    pub fn to_error_body(&self) -> ErrorBody {
        if matches!(self, Self::Internal(_)) {
            return ErrorBody::new("Something went wrong on the server.");
        }
        match self.code() {
            Some(code) => ErrorBody::with_code(self.to_string(), code),
            None => ErrorBody::new(self.to_string()),
        }
    }

    /// Converts this host error into a [`PluginError`] suitable for `MCP` tool handlers.
    #[must_use]
    pub fn into_plugin_error(self) -> PluginError {
        match self {
            Self::BadRequest { message, code } => {
                let text = format_coded(message, code.as_deref());
                PluginError::ToolInvalid(text)
            }
            Self::Conflict { message, code }
            | Self::Forbidden { message, code }
            | Self::Unprocessable { message, code } => {
                let text = format_coded(message, code.as_deref());
                PluginError::ToolRefused(text)
            }
            Self::NotFound(message) | Self::Unauthorized(message) | Self::Unavailable(message) => {
                PluginError::ToolRefused(message)
            }
            Self::Internal(message) => PluginError::ToolFailed(message),
        }
    }
}

fn format_coded(message: String, code: Option<&str>) -> String {
    match code {
        Some(code) if !code.is_empty() => format!("{code}: {message}"),
        _ => message,
    }
}

/// Host port implemented by the kernel adapter to serve every Agents HTTP route, delegation
/// endpoint, permission endpoint, inbound bridge webhook, and `MCP` tool without exposing Core
/// database or service internals to `opensecond-plugin-agents`.
pub trait AgentsHostPort: Send + Sync + fmt::Debug + 'static {
    /// Returns `true` for the built-in [`NoAgentsHost`] stub so routes can fall back to local
    /// plugin-store callbacks (such as `summary_override`) when no real host is bound.
    fn is_noop(&self) -> bool {
        false
    }

    /// Lists agents matching `query` (`GET /api/agents`).
    fn list_agents(&self, query: AgentsQuery)
    -> BoxFuture<'_, Result<AgentsPage, AgentsHostError>>;

    /// Creates a new agent (`POST /api/agents`).
    fn create_agent(&self, req: NewAgent) -> BoxFuture<'_, Result<AgentPage, AgentsHostError>>;

    /// Hatches a new bot from a single natural-language prompt (`POST /api/agents/hatch`).
    fn hatch_agent(
        &self,
        req: HatchAgentRequest,
    ) -> BoxFuture<'_, Result<HatchAgentResponse, AgentsHostError>>;

    /// Reads an agent's private DM room metadata without creating one (`GET /api/agents/{id}/dm`).
    fn get_agent_dm<'a>(
        &'a self,
        id: &'a str,
    ) -> BoxFuture<'a, Result<AgentDmResponse, AgentsHostError>>;

    /// Lazily ensures an agent's private DM room, optionally posts a message, and optionally spins
    /// out a bounded Thread (`POST /api/agents/{id}/dm`).
    fn ensure_agent_dm<'a>(
        &'a self,
        id: &'a str,
        req: AgentDmRequest,
    ) -> BoxFuture<'a, Result<AgentDmResponse, AgentsHostError>>;

    /// Returns one agent with its channels, tools, accounts, and policies (`GET /api/agents/{id}`).
    fn get_agent<'a>(&'a self, id: &'a str) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Partially updates an agent (`PATCH /api/agents/{id}`).
    fn update_agent<'a>(
        &'a self,
        id: &'a str,
        change: AgentChange,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Deletes an agent and returns the remaining agents list (`DELETE /api/agents/{id}`).
    fn delete_agent<'a>(
        &'a self,
        id: &'a str,
    ) -> BoxFuture<'a, Result<AgentsPage, AgentsHostError>>;

    /// Atomically replaces an agent's channels (`PUT /api/agents/{id}/channels`).
    fn replace_channels<'a>(
        &'a self,
        id: &'a str,
        req: ChannelsRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Atomically replaces an agent's tools (`PUT /api/agents/{id}/tools`).
    fn replace_tools<'a>(
        &'a self,
        id: &'a str,
        req: ToolsRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Atomically replaces an agent's accounts (`PUT /api/agents/{id}/accounts`).
    fn replace_accounts<'a>(
        &'a self,
        id: &'a str,
        req: AccountsRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Atomically replaces an agent's approval policies (`PUT /api/agents/{id}/policies`).
    fn replace_policies<'a>(
        &'a self,
        id: &'a str,
        req: PoliciesRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Lists an agent's approval exemptions (`GET /api/agents/{id}/exemptions`).
    fn list_exemptions<'a>(
        &'a self,
        id: &'a str,
    ) -> BoxFuture<'a, Result<ExemptionsPage, AgentsHostError>>;

    /// Atomically replaces an agent's approval exemptions (`PUT /api/agents/{id}/exemptions`).
    fn replace_exemptions<'a>(
        &'a self,
        id: &'a str,
        req: ExemptionsRequest,
    ) -> BoxFuture<'a, Result<ExemptionsPage, AgentsHostError>>;

    /// Updates an agent's supervision hierarchy, budget, visibility, and escalation policy
    /// (`PATCH /api/agents/{id}/supervision`).
    fn update_supervision<'a>(
        &'a self,
        id: &'a str,
        change: AgentSupervisionChange,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>>;

    /// Executes a supervision action (`pause`, `resume`, `escalate`, `takeover`, `resolve`) on an
    /// agent (`POST /api/agents/{id}/supervision/action`).
    fn supervision_action<'a>(
        &'a self,
        id: &'a str,
        req: AgentSupervisionActionRequest,
    ) -> BoxFuture<'a, Result<AgentSupervisionActionResponse, AgentsHostError>>;

    /// Returns the complete Agent Info view (`GET /api/agents/{id}/info`).
    fn get_agent_info<'a>(
        &'a self,
        id: &'a str,
    ) -> BoxFuture<'a, Result<AgentInfoResponse, AgentsHostError>>;

    /// Updates Agent Info controls (`PATCH /api/agents/{id}/info`).
    fn update_agent_info<'a>(
        &'a self,
        id: &'a str,
        req: AgentInfoUpdateRequest,
    ) -> BoxFuture<'a, Result<AgentInfoResponse, AgentsHostError>>;

    /// Adds an agent to a group channel and returns the refreshed Agent Info payload
    /// (`POST /api/agents/{id}/groups`).
    fn add_agent_to_group<'a>(
        &'a self,
        id: &'a str,
        req: AddAgentToGroupRequest,
    ) -> BoxFuture<'a, Result<AgentInfoResponse, AgentsHostError>>;

    /// Delivers a bridged inbound channel message authenticated by the agent's inbound bearer
    /// token (`POST /api/agents/{id}/inbound`).
    fn inbound_message<'a>(
        &'a self,
        id: &'a str,
        bearer: Option<&'a str>,
        msg: InboundMessage,
    ) -> BoxFuture<'a, Result<InboundReply, AgentsHostError>>;

    /// Delivers a bridged inbound connection note authenticated by the agent's inbound bearer
    /// token (`POST /api/agents/{id}/notes`).
    fn inbound_note<'a>(
        &'a self,
        id: &'a str,
        bearer: Option<&'a str>,
        note: InboundNote,
    ) -> BoxFuture<'a, Result<InboundReply, AgentsHostError>>;

    /// Processes a bridged Slack Socket Mode `block_actions` approval click authenticated by the
    /// agent's inbound bearer token (`POST /api/agents/{id}/slack-actions`).
    fn slack_action<'a>(
        &'a self,
        id: &'a str,
        bearer: Option<&'a str>,
        payload: Value,
    ) -> BoxFuture<'a, Result<(), AgentsHostError>>;

    /// Fans out delegated child bounded Threads under `thread_ref` (`POST /api/threads/{id}/delegate`).
    fn delegate_thread<'a>(
        &'a self,
        thread_ref: &'a str,
        req: DelegateThreadRequest,
    ) -> BoxFuture<'a, Result<DelegateThreadResponse, AgentsHostError>>;

    /// Lists delegation groups under `thread_ref` (`GET /api/threads/{id}/delegations`).
    fn list_delegations<'a>(
        &'a self,
        thread_ref: &'a str,
    ) -> BoxFuture<'a, Result<DelegationGroupListResponse, AgentsHostError>>;

    /// Cancels delegated work (`single` or `cascade`) under `thread_ref`
    /// (`POST /api/threads/{id}/delegation/cancel`).
    fn cancel_delegation<'a>(
        &'a self,
        thread_ref: &'a str,
        req: CancelDelegationRequest,
    ) -> BoxFuture<'a, Result<CancelDelegationResponse, AgentsHostError>>;

    /// Reads the persisted agent tool permission mode and effective CLI flags
    /// (`GET /api/agent/permissions`).
    fn get_agent_permissions(&self) -> BoxFuture<'_, Result<AgentPermissions, AgentsHostError>>;

    /// Updates the persisted agent tool permission mode (`PUT /api/agent/permissions`).
    fn update_agent_permissions(
        &self,
        req: AgentPermissionsRequest,
    ) -> BoxFuture<'_, Result<AgentPermissions, AgentsHostError>>;

    /// Dispatches one validated plugin `MCP` tool invocation (`agents`, `agent_reply`,
    /// `agent_thread`, `agent_send`, `agent_dm`, `facts`, `fact_set`, `fact_drop`,
    /// `thread_delegate`) with its calling [`PluginToolContext`] and JSON arguments.
    fn mcp_call_tool<'a>(
        &'a self,
        ctx: &'a PluginToolContext,
        tool_name: &'a str,
        args: Value,
    ) -> BoxFuture<'a, Result<PluginToolOutput, AgentsHostError>>;

    /// Returns aggregate summary metrics (`GET /api/plugins/agents/summary`).
    fn summary(&self) -> BoxFuture<'_, Result<AgentsSummary, AgentsHostError>>;
}

/// Default no-op [`AgentsHostPort`] used for standalone plugin tests and unbound startup.
///
/// Returns [`AgentsSummary::default()`] for [`AgentsHostPort::summary`] and
/// [`AgentsHostError::Unavailable`] for all other operations.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoAgentsHost;

fn host_unavailable() -> AgentsHostError {
    AgentsHostError::unavailable("agents host port is not bound")
}

impl AgentsHostPort for NoAgentsHost {
    fn is_noop(&self) -> bool {
        true
    }

    fn list_agents(
        &self,
        _query: AgentsQuery,
    ) -> BoxFuture<'_, Result<AgentsPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn create_agent(&self, _req: NewAgent) -> BoxFuture<'_, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn hatch_agent(
        &self,
        _req: HatchAgentRequest,
    ) -> BoxFuture<'_, Result<HatchAgentResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn get_agent_dm<'a>(
        &'a self,
        _id: &'a str,
    ) -> BoxFuture<'a, Result<AgentDmResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn ensure_agent_dm<'a>(
        &'a self,
        _id: &'a str,
        _req: AgentDmRequest,
    ) -> BoxFuture<'a, Result<AgentDmResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn get_agent<'a>(&'a self, _id: &'a str) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn update_agent<'a>(
        &'a self,
        _id: &'a str,
        _change: AgentChange,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn delete_agent<'a>(
        &'a self,
        _id: &'a str,
    ) -> BoxFuture<'a, Result<AgentsPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn replace_channels<'a>(
        &'a self,
        _id: &'a str,
        _req: ChannelsRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn replace_tools<'a>(
        &'a self,
        _id: &'a str,
        _req: ToolsRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn replace_accounts<'a>(
        &'a self,
        _id: &'a str,
        _req: AccountsRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn replace_policies<'a>(
        &'a self,
        _id: &'a str,
        _req: PoliciesRequest,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn list_exemptions<'a>(
        &'a self,
        _id: &'a str,
    ) -> BoxFuture<'a, Result<ExemptionsPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn replace_exemptions<'a>(
        &'a self,
        _id: &'a str,
        _req: ExemptionsRequest,
    ) -> BoxFuture<'a, Result<ExemptionsPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn update_supervision<'a>(
        &'a self,
        _id: &'a str,
        _change: AgentSupervisionChange,
    ) -> BoxFuture<'a, Result<AgentPage, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn supervision_action<'a>(
        &'a self,
        _id: &'a str,
        _req: AgentSupervisionActionRequest,
    ) -> BoxFuture<'a, Result<AgentSupervisionActionResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn get_agent_info<'a>(
        &'a self,
        _id: &'a str,
    ) -> BoxFuture<'a, Result<AgentInfoResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn update_agent_info<'a>(
        &'a self,
        _id: &'a str,
        _req: AgentInfoUpdateRequest,
    ) -> BoxFuture<'a, Result<AgentInfoResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn add_agent_to_group<'a>(
        &'a self,
        _id: &'a str,
        _req: AddAgentToGroupRequest,
    ) -> BoxFuture<'a, Result<AgentInfoResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn inbound_message<'a>(
        &'a self,
        _id: &'a str,
        _bearer: Option<&'a str>,
        _msg: InboundMessage,
    ) -> BoxFuture<'a, Result<InboundReply, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn inbound_note<'a>(
        &'a self,
        _id: &'a str,
        _bearer: Option<&'a str>,
        _note: InboundNote,
    ) -> BoxFuture<'a, Result<InboundReply, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn slack_action<'a>(
        &'a self,
        _id: &'a str,
        _bearer: Option<&'a str>,
        _payload: Value,
    ) -> BoxFuture<'a, Result<(), AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn delegate_thread<'a>(
        &'a self,
        _thread_ref: &'a str,
        _req: DelegateThreadRequest,
    ) -> BoxFuture<'a, Result<DelegateThreadResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn list_delegations<'a>(
        &'a self,
        _thread_ref: &'a str,
    ) -> BoxFuture<'a, Result<DelegationGroupListResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn cancel_delegation<'a>(
        &'a self,
        _thread_ref: &'a str,
        _req: CancelDelegationRequest,
    ) -> BoxFuture<'a, Result<CancelDelegationResponse, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn get_agent_permissions(&self) -> BoxFuture<'_, Result<AgentPermissions, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn update_agent_permissions(
        &self,
        _req: AgentPermissionsRequest,
    ) -> BoxFuture<'_, Result<AgentPermissions, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn mcp_call_tool<'a>(
        &'a self,
        _ctx: &'a PluginToolContext,
        _tool_name: &'a str,
        _args: Value,
    ) -> BoxFuture<'a, Result<PluginToolOutput, AgentsHostError>> {
        Box::pin(async { Err(host_unavailable()) })
    }

    fn summary(&self) -> BoxFuture<'_, Result<AgentsSummary, AgentsHostError>> {
        Box::pin(async { Ok(AgentsSummary::default()) })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn host_error_maps_status_codes_and_error_bodies() {
        assert_eq!(
            AgentsHostError::not_found("missing").http_status(),
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            AgentsHostError::bad_request_code("bad", "invalid_query").http_status(),
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            AgentsHostError::conflict_code("cycle", "delegation_cycle").http_status(),
            StatusCode::CONFLICT
        );
        assert_eq!(
            AgentsHostError::unauthorized("token").http_status(),
            StatusCode::UNAUTHORIZED
        );
        assert_eq!(
            AgentsHostError::forbidden_code("denied", "human_owner_required").http_status(),
            StatusCode::FORBIDDEN
        );
        assert_eq!(
            AgentsHostError::unprocessable_code("limit", "fan_out_exceeded").http_status(),
            StatusCode::UNPROCESSABLE_ENTITY
        );
        assert_eq!(
            AgentsHostError::unavailable("offline").http_status(),
            StatusCode::SERVICE_UNAVAILABLE
        );
        let internal = AgentsHostError::internal("secret sql error");
        assert_eq!(internal.http_status(), StatusCode::INTERNAL_SERVER_ERROR);
        assert_eq!(
            internal.to_error_body().error,
            "Something went wrong on the server."
        );
    }

    #[tokio::test]
    async fn no_agents_host_returns_default_summary_and_unavailable_mutations()
    -> Result<(), Box<dyn std::error::Error>> {
        let host = NoAgentsHost;
        assert!(host.is_noop());
        assert_eq!(host.summary().await?, AgentsSummary::default());
        let err = host.get_agent("main").await;
        assert!(matches!(err, Err(AgentsHostError::Unavailable(_))));
        Ok(())
    }
}
