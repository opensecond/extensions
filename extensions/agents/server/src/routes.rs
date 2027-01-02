//! Typed `OpenApiRouter` HTTP endpoints for `opensecond-plugin-agents`.
//!
//! Mounts all 27 Agents, Inbound Bridge, Delegation, and Agent Permissions endpoints plus
//! `GET /api/plugins/agents/summary`, delegating every operation through [`AgentsHostPort`]
//! (with an optional `summary_override` callback when [`NoAgentsHost`] is active).

use std::fmt;
use std::sync::{Arc, OnceLock};

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode, Uri, header};
use axum::response::{IntoResponse, Response};
use opensecond_api::agent_permissions::{AgentPermissions, AgentPermissionsRequest};
use opensecond_api::agents::{
    AccountsRequest, AddAgentToGroupRequest, AgentChange, AgentDmRequest, AgentDmResponse,
    AgentInfoResponse, AgentInfoUpdateRequest, AgentPage, AgentPrincipalKind,
    AgentSupervisionActionRequest, AgentSupervisionActionResponse, AgentSupervisionChange,
    AgentsPage, AgentsQuery, ChannelsRequest, ExemptionsPage, ExemptionsRequest, HatchAgentRequest,
    HatchAgentResponse, InboundMessage, InboundNote, InboundReply, NewAgent, PoliciesRequest,
    ToolsRequest,
};
use opensecond_api::delegation::{
    CancelDelegationRequest, CancelDelegationResponse, DelegateThreadRequest,
    DelegateThreadResponse, DelegationGroupListResponse,
};
use opensecond_api::error::ErrorBody;
use opensecond_plugin_sdk::{KernelEventPublisher, PluginRouter};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::host::{
    AgentsHostError, AgentsHostPort, AgentsSummary, NoAgentsHost, SummaryOverrideFn,
};

/// Late-bound dependency container shared across all Agents plugin HTTP handlers.
#[derive(Clone, Default)]
pub struct AgentsRoutesContext {
    host: Arc<OnceLock<Arc<dyn AgentsHostPort>>>,
    summary_override: Arc<OnceLock<SummaryOverrideFn>>,
    events: Arc<OnceLock<KernelEventPublisher>>,
}

impl fmt::Debug for AgentsRoutesContext {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AgentsRoutesContext")
            .field("host_bound", &self.host.get().is_some())
            .field(
                "summary_override_bound",
                &self.summary_override.get().is_some(),
            )
            .field("events_bound", &self.events.get().is_some())
            .finish()
    }
}

impl AgentsRoutesContext {
    /// Creates an empty, unbound [`AgentsRoutesContext`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the [`AgentsHostPort`] backing all Agents HTTP endpoints.
    pub fn bind_host(&self, host: Arc<dyn AgentsHostPort>) {
        drop(self.host.set(host));
    }

    /// Binds a direct summary provider callback used by `GET /api/plugins/agents/summary` when no
    /// host is bound or when [`NoAgentsHost`] is active.
    pub fn bind_summary_override(&self, provider: SummaryOverrideFn) {
        drop(self.summary_override.set(provider));
    }

    /// Binds the [`KernelEventPublisher`] used to emit domain change events.
    pub fn bind_events(&self, events: KernelEventPublisher) {
        drop(self.events.set(events));
    }

    /// Returns the bound [`AgentsHostPort`], if set.
    #[must_use]
    pub fn host(&self) -> Option<&Arc<dyn AgentsHostPort>> {
        self.host.get()
    }

    /// Returns the bound [`KernelEventPublisher`], if set.
    #[must_use]
    pub fn events(&self) -> Option<&KernelEventPublisher> {
        self.events.get()
    }

    /// Emits a plugin event onto the bound [`KernelEventPublisher`], logging on error.
    pub fn emit_event(&self, topic: &str, payload: Value) {
        if let Some(publisher) = self.events.get()
            && let Err(err) = publisher.publish(topic, payload)
        {
            tracing::warn!(error = %err, topic, "failed to publish agents plugin event");
        }
    }

    fn require_host(&self) -> Result<&Arc<dyn AgentsHostPort>, Response> {
        self.host.get().ok_or_else(|| {
            tracing::warn!("agents plugin route called before host binding");
            host_error_response(&AgentsHostError::unavailable(
                "agents host port is not bound",
            ))
        })
    }

    fn summary_override(&self) -> Option<&SummaryOverrideFn> {
        self.summary_override.get()
    }
}

/// Builds the full Agents plugin [`PluginRouter`] mounting all 27 Agents / Delegation / Inbound /
/// Permissions endpoints plus `GET /api/plugins/agents/summary`.
#[must_use]
pub fn full_router(ctx: AgentsRoutesContext) -> PluginRouter {
    PluginRouter::new().merge(openapi_router(ctx))
}

/// Builds the underlying stateless [`OpenApiRouter`] for `opensecond-plugin-agents`.
#[must_use]
pub fn openapi_router(ctx: AgentsRoutesContext) -> OpenApiRouter<()> {
    OpenApiRouter::new()
        .routes(routes!(list_agents, create_agent))
        .routes(routes!(hatch_agent))
        .routes(routes!(get_agent_dm, ensure_agent_dm))
        .routes(routes!(get_agent, update_agent, delete_agent))
        .routes(routes!(replace_channels))
        .routes(routes!(replace_tools))
        .routes(routes!(replace_accounts))
        .routes(routes!(replace_policies))
        .routes(routes!(list_exemptions, replace_exemptions))
        .routes(routes!(update_supervision))
        .routes(routes!(supervision_action))
        .routes(routes!(get_agent_info, update_agent_info))
        .routes(routes!(add_agent_to_group))
        .routes(routes!(inbound_message))
        .routes(routes!(inbound_note))
        .routes(routes!(slack_action))
        .routes(routes!(delegate_thread))
        .routes(routes!(list_delegations))
        .routes(routes!(cancel_delegation))
        .routes(routes!(get_agent_permissions, update_agent_permissions))
        .routes(routes!(get_summary))
        .with_state(ctx)
}

fn bearer(headers: &HeaderMap) -> Option<&str> {
    let value = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    let (scheme, token) = value.split_once(' ')?;
    scheme
        .eq_ignore_ascii_case("bearer")
        .then(|| token.trim())
        .filter(|token| !token.is_empty())
}

fn host_error_response(error: &AgentsHostError) -> Response {
    let status = error.http_status();
    if status.is_server_error() {
        tracing::error!(%error, status = status.as_u16(), "agents plugin route failed");
    }
    (status, Json(error.to_error_body())).into_response()
}

fn respond_json<T: Serialize>(result: Result<T, AgentsHostError>) -> Response {
    match result {
        Ok(value) => Json(value).into_response(),
        Err(error) => host_error_response(&error),
    }
}

fn parse_json_body<T: DeserializeOwned>(raw: Result<Bytes, BytesRejection>) -> Result<T, Response> {
    let bytes = raw.map_err(|rejection| {
        let status = if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
            StatusCode::PAYLOAD_TOO_LARGE
        } else {
            StatusCode::BAD_REQUEST
        };
        let message = if status == StatusCode::PAYLOAD_TOO_LARGE {
            "The request is too large.".to_owned()
        } else {
            "The request body could not be read.".to_owned()
        };
        (status, Json(ErrorBody::new(message))).into_response()
    })?;
    serde_json::from_slice(&bytes).map_err(|err| {
        (
            StatusCode::BAD_REQUEST,
            Json(ErrorBody::new(format!("invalid JSON body: {err}"))),
        )
            .into_response()
    })
}

fn parse_optional_json_body<T: DeserializeOwned + Default>(
    raw: Result<Bytes, BytesRejection>,
) -> Result<T, Response> {
    let bytes = raw.map_err(|rejection| {
        let status = if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
            StatusCode::PAYLOAD_TOO_LARGE
        } else {
            StatusCode::BAD_REQUEST
        };
        let message = if status == StatusCode::PAYLOAD_TOO_LARGE {
            "The request is too large.".to_owned()
        } else {
            "The request body could not be read.".to_owned()
        };
        (status, Json(ErrorBody::new(message))).into_response()
    })?;
    if bytes.iter().all(u8::is_ascii_whitespace) {
        return Ok(T::default());
    }
    serde_json::from_slice(&bytes).map_err(|err| {
        (
            StatusCode::BAD_REQUEST,
            Json(ErrorBody::new(format!("invalid JSON body: {err}"))),
        )
            .into_response()
    })
}

fn hex_nibble(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                if let (Some(hi), Some(lo)) = (hex_nibble(bytes[i + 1]), hex_nibble(bytes[i + 2])) {
                    out.push((hi << 4) | lo);
                    i += 3;
                } else {
                    out.push(b'%');
                    i += 1;
                }
            }
            other => {
                out.push(other);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn parse_query_bool(name: &str, value: &str) -> Result<bool, String> {
    match value {
        "true" | "1" => Ok(true),
        "false" | "0" => Ok(false),
        other => Err(format!("invalid boolean for `{name}`: `{other}`")),
    }
}

fn parse_agents_query(raw: Option<&str>) -> Result<AgentsQuery, String> {
    let mut query = AgentsQuery::default();
    let Some(raw) = raw else {
        return Ok(query);
    };
    for pair in raw.split('&').filter(|pair| !pair.is_empty()) {
        let (key, value) = match pair.split_once('=') {
            Some((k, v)) => (percent_decode(k), percent_decode(v)),
            None => (percent_decode(pair), String::new()),
        };
        match key.as_str() {
            "space" => {
                let id = value
                    .parse::<i64>()
                    .map_err(|_| format!("invalid integer for `space`: `{value}`"))?;
                query.space = Some(id);
            }
            "principalKind" => {
                let kind = match value.as_str() {
                    "internal_specialist" => AgentPrincipalKind::InternalSpecialist,
                    "external_principal" => AgentPrincipalKind::ExternalPrincipal,
                    other => {
                        return Err(format!("invalid value for `principalKind`: `{other}`"));
                    }
                };
                query.principal_kind = Some(kind);
            }
            "includeGuests" => {
                query.include_guests = parse_query_bool("includeGuests", &value)?;
            }
            "includeDisabled" => {
                query.include_disabled = Some(parse_query_bool("includeDisabled", &value)?);
            }
            _ => {}
        }
    }
    Ok(query)
}

fn parse_thread_path(path: Result<Path<String>, PathRejection>) -> Result<String, Response> {
    match path {
        Ok(Path(id_ref)) => Ok(id_ref),
        Err(_) => Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorBody::with_code("invalid thread id", "invalid_ref")),
        )
            .into_response()),
    }
}

/// Every agent, or agents scoped to a Space (`?space=`), filtered by principal kind and guest
/// invitations, with how many of each agent's requests wait on an answer.
#[utoipa::path(
    get,
    path = "/api/agents",
    tag = "agents",
    security(("bearer" = [])),
    params(AgentsQuery),
    responses(
        (status = 200, description = "Matching agents", body = AgentsPage),
        (status = 400, description = "Invalid query parameters or non-positive Space id", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
    )
)]
async fn list_agents(State(ctx): State<AgentsRoutesContext>, uri: Uri) -> Response {
    let query = match parse_agents_query(uri.query()) {
        Ok(query) => query,
        Err(message) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(ErrorBody::with_code(message, "invalid_query")),
            )
                .into_response();
        }
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.list_agents(query).await)
}

/// Makes an agent, in the room it names or in a new room of its own.
#[utoipa::path(
    post,
    path = "/api/agents",
    tag = "agents",
    security(("bearer" = [])),
    request_body = NewAgent,
    responses(
        (status = 200, description = "The agent, with its (empty) lists", body = AgentPage),
        (status = 400, description = "Not an agent: a field breaks a rule, Main as its room, or a space, room, policy or project that isn't there", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 403, description = "Requested initial compute Brain target is denied for homeSpace (`space_compute_denied`)", body = ErrorBody),
        (status = 409, description = "The id is taken, or the room is another agent's", body = ErrorBody),
        (status = 422, description = "An external-principal Agent cannot belong to the Personal Space (`external_principal_personal_space_forbidden`)", body = ErrorBody),
    )
)]
async fn create_agent(
    State(ctx): State<AgentsRoutesContext>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: NewAgent = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.create_agent(body).await)
}

/// Zero-form bot creation from a single natural-language prompt. Creates the agent with its own
/// private DM room, persists avatar/accent appearance, and optionally posts an inline
/// `bot_hatched` card into `roomId`.
#[utoipa::path(
    post,
    path = "/api/agents/hatch",
    tag = "agents",
    security(("bearer" = [])),
    request_body = HatchAgentRequest,
    responses(
        (status = 201, description = "The newly hatched bot and confirmation card", body = HatchAgentResponse),
        (status = 400, description = "Blank/invalid prompt or invalid spaceId", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "Target roomId not found", body = ErrorBody),
    )
)]
async fn hatch_agent(
    State(ctx): State<AgentsRoutesContext>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: HatchAgentRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    match host.hatch_agent(body).await {
        Ok(reply) => (StatusCode::CREATED, Json(reply)).into_response(),
        Err(error) => host_error_response(&error),
    }
}

/// Reads an Agent's private `direct` DM room id without creating one.
#[utoipa::path(
    get,
    path = "/api/agents/{id}/dm",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id (`main`: the default agent)")),
    responses(
        (status = 200, description = "The agent's DM room info (`dmRoomId: null` if headless)", body = AgentDmResponse),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn get_agent_dm(State(ctx): State<AgentsRoutesContext>, Path(id): Path<String>) -> Response {
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.get_agent_dm(&id).await)
}

/// Lazily creates (if missing) an Agent's top-level private `direct` DM room, optionally posts a
/// message, and optionally spins out a bounded Thread assigned to that Agent.
#[utoipa::path(
    post,
    path = "/api/agents/{id}/dm",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id (`main`: the default agent)")),
    request_body = AgentDmRequest,
    responses(
        (status = 200, description = "The DM room (and optional spun-out Thread)", body = AgentDmResponse),
        (status = 400, description = "Invalid message or spin-out thread request", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn ensure_agent_dm(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AgentDmRequest = match parse_optional_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.ensure_agent_dm(&id, body).await)
}

/// An agent with its channels, tools, accounts and policies.
#[utoipa::path(
    get,
    path = "/api/agents/{id}",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id (`main`: the default agent)")),
    responses(
        (status = 200, description = "The agent and its lists", body = AgentPage),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn get_agent(State(ctx): State<AgentsRoutesContext>, Path(id): Path<String>) -> Response {
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.get_agent(&id).await)
}

/// Changes an agent: its name, persona, principal, project, cap, or whether it is enabled.
/// The default agent keeps its name, persona and principal.
#[utoipa::path(
    patch,
    path = "/api/agents/{id}",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = AgentChange,
    responses(
        (status = 200, description = "The agent as it is now", body = AgentPage),
        (status = 400, description = "A change the rules refuse", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
        (status = 422, description = "An external-principal Agent cannot belong to the Personal Space (`external_principal_personal_space_forbidden`)", body = ErrorBody),
    )
)]
async fn update_agent(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AgentChange = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.update_agent(&id, body).await)
}

/// Deletes an agent, what is configured around it and its empty room. The default agent is
/// never deleted, and an agent with approval history, tasks or a conversation in its room is
/// disabled instead (nothing of it becomes the owner's).
#[utoipa::path(
    delete,
    path = "/api/agents/{id}",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    responses(
        (status = 200, description = "The agents left", body = AgentsPage),
        (status = 400, description = "The default agent", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
        (status = 409, description = "The agent has approval history, tasks or a conversation: disable it instead", body = ErrorBody),
    )
)]
async fn delete_agent(State(ctx): State<AgentsRoutesContext>, Path(id): Path<String>) -> Response {
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.delete_agent(&id).await)
}

/// Replaces an agent's channels, in one transaction.
#[utoipa::path(
    put,
    path = "/api/agents/{id}/channels",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = ChannelsRequest,
    responses(
        (status = 200, description = "The agent as it is now", body = AgentPage),
        (status = 400, description = "A list the rules refuse", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn replace_channels(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: ChannelsRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.replace_channels(&id, body).await)
}

/// Replaces an agent's tools, in one transaction. A tool that acts as the owner is refused for
/// any agent but the default, whose tools are never narrowed.
#[utoipa::path(
    put,
    path = "/api/agents/{id}/tools",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = ToolsRequest,
    responses(
        (status = 200, description = "The agent as it is now", body = AgentPage),
        (status = 400, description = "A list the rules refuse", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn replace_tools(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: ToolsRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.replace_tools(&id, body).await)
}

/// Replaces an agent's accounts, in one transaction.
#[utoipa::path(
    put,
    path = "/api/agents/{id}/accounts",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = AccountsRequest,
    responses(
        (status = 200, description = "The agent as it is now", body = AgentPage),
        (status = 400, description = "A list the rules refuse", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn replace_accounts(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AccountsRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.replace_accounts(&id, body).await)
}

/// Replaces an agent's policies, in one transaction. A fixed-core kind (payment, credential,
/// secret, account security, as the owner) given to anyone but the owner is refused.
#[utoipa::path(
    put,
    path = "/api/agents/{id}/policies",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = PoliciesRequest,
    responses(
        (status = 200, description = "The agent as it is now", body = AgentPage),
        (status = 400, description = "A list the fixed core or the rules refuse", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn replace_policies(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: PoliciesRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.replace_policies(&id, body).await)
}

/// An agent's exemptions: the kinds of its steps that need no approval for targets matching a
/// pattern.
#[utoipa::path(
    get,
    path = "/api/agents/{id}/exemptions",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    responses(
        (status = 200, description = "The agent's exemptions", body = ExemptionsPage),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn list_exemptions(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
) -> Response {
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.list_exemptions(&id).await)
}

/// Replaces an agent's exemptions, in one transaction. A fixed-core kind (payment,
/// credential, secret, account security, as the owner), the default agent and a pattern that
/// is only `*` are refused.
#[utoipa::path(
    put,
    path = "/api/agents/{id}/exemptions",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = ExemptionsRequest,
    responses(
        (status = 200, description = "The agent's exemptions as they are now", body = ExemptionsPage),
        (status = 400, description = "A list the fixed core or the rules refuse", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn replace_exemptions(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: ExemptionsRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.replace_exemptions(&id, body).await)
}

/// Updates an agent's supervision hierarchy, budget, visibility mode, escalation policy, and
/// enabled state. Cycles, self-reports, unknown supervisors, and depth overflow return 400.
#[utoipa::path(
    patch,
    path = "/api/agents/{id}/supervision",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = AgentSupervisionChange,
    responses(
        (status = 200, description = "The agent as it is now", body = AgentPage),
        (status = 400, description = "A cycle, self-report, unknown supervisor, depth overflow, or rule violation", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn update_supervision(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AgentSupervisionChange = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.update_supervision(&id, body).await)
}

/// Runs a supervision action (`pause`, `resume`, `escalate`, `takeover`, `resolve`) on an agent.
#[utoipa::path(
    post,
    path = "/api/agents/{id}/supervision/action",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = AgentSupervisionActionRequest,
    responses(
        (status = 200, description = "The updated agent and optional escalation routing", body = AgentSupervisionActionResponse),
        (status = 400, description = "Action refused by supervision rules (e.g. pausing `main`)", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn supervision_action(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AgentSupervisionActionRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.supervision_action(&id, body).await)
}

/// Complete Agent Info payload: live availability, counts, role/instructions, apps/tools,
/// approvals/limits, notifications, model/compute, monthly budget limit, and groups in common.
#[utoipa::path(
    get,
    path = "/api/agents/{id}/info",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    responses(
        (status = 200, description = "Agent Info payload", body = AgentInfoResponse),
        (status = 400, description = "Invalid agent id", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent", body = ErrorBody),
    )
)]
async fn get_agent_info(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
) -> Response {
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.get_agent_info(&id).await)
}

/// Updates Agent Info fields including role, instructions, notifications, model/compute override,
/// monthly limit, active toggle, policies, and operational limits. Mutating `monthlyLimitCents`,
/// `spendCap`, or `modelCompute` requires verified owner authorization (`SignedIn`).
#[utoipa::path(
    patch,
    path = "/api/agents/{id}/info",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = AgentInfoUpdateRequest,
    responses(
        (status = 200, description = "Updated Agent Info payload", body = AgentInfoResponse),
        (status = 400, description = "Empty patch, invalid field, disabling main, or malformed body", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 403, description = "Selected model/compute target is not authorized for the agent's Space", body = ErrorBody),
        (status = 404, description = "No such agent or compute policy", body = ErrorBody),
    )
)]
async fn update_agent_info(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AgentInfoUpdateRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.update_agent_info(&id, body).await)
}

/// Adds an agent to a group channel from Agent Info and returns the refreshed Agent Info payload.
#[utoipa::path(
    post,
    path = "/api/agents/{id}/groups",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = AddAgentToGroupRequest,
    responses(
        (status = 200, description = "Updated Agent Info payload", body = AgentInfoResponse),
        (status = 400, description = "Direct DM, disabled/existing member, or malformed body", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 404, description = "No such agent or room", body = ErrorBody),
    )
)]
async fn add_agent_to_group(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AddAgentToGroupRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.add_agent_to_group(&id, body).await)
}

/// A message from one of the agent's channels, as its bridge passes it on. A direct message,
/// a mention, or a reply in a thread the agent is in becomes a turn in its room; anything
/// else is taken and left (`turn: false`, with why).
#[utoipa::path(
    post,
    path = "/api/agents/{id}/inbound",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = InboundMessage,
    responses(
        (status = 200, description = "Taken: a turn in the agent's room, or left with why", body = InboundReply),
        (status = 400, description = "Not a message", body = ErrorBody),
        (
            status = 401,
            description = "Not the agent's inbound token (`agent-<id>-inbound`), or no such \
                secret saved",
            body = ErrorBody
        ),
        (status = 403, description = "Not one of the agent's channels", body = ErrorBody),
        (status = 404, description = "No such configured agent (the default agent takes no bridge)", body = ErrorBody),
    )
)]
async fn inbound_message(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    headers: HeaderMap,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: InboundMessage = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.inbound_message(&id, bearer(&headers), body).await)
}

/// A note from the agent's bridge about the bridge itself (its connection was down and is
/// back, a button on one of the agent's messages was tapped): a turn in the agent's room,
/// framed as the bridge's, never as anyone's words in a channel and never an approval.
#[utoipa::path(
    post,
    path = "/api/agents/{id}/notes",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body = InboundNote,
    responses(
        (status = 200, description = "Taken: a turn in the agent's room, or left with why", body = InboundReply),
        (status = 400, description = "Not a note", body = ErrorBody),
        (
            status = 401,
            description = "Not the agent's inbound token (`agent-<id>-inbound`), or no such \
                secret saved",
            body = ErrorBody
        ),
        (status = 404, description = "No such configured agent (the default agent takes no bridge)", body = ErrorBody),
    )
)]
async fn inbound_note(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    headers: HeaderMap,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: InboundNote = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.inbound_note(&id, bearer(&headers), body).await)
}

/// A click on one of the agent's approval buttons in Slack, passed on by its bridge: for a
/// Slack app on Socket Mode, whose clicks reach only its connection and carry no signature to
/// check. The body is Slack's `block_actions` payload as the connection received it.
#[utoipa::path(
    post,
    path = "/api/agents/{id}/slack-actions",
    tag = "agents",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "The agent's id")),
    request_body(
        content = Object,
        description = "Slack's `block_actions` payload, as a Socket Mode envelope's `payload` holds it"
    ),
    responses(
        (status = 200, description = "Decided"),
        (status = 400, description = "Not an approval's button", body = ErrorBody),
        (
            status = 401,
            description = "Not the agent's inbound token (`agent-<id>-inbound`), or no such \
                secret saved",
            body = ErrorBody
        ),
        (status = 403, description = "The click is not the approver's, or not on the request's own message", body = ErrorBody),
        (status = 404, description = "No such request of this agent's, or no such configured agent", body = ErrorBody),
        (status = 409, description = "The hash is not the request's, or it was decided already", body = ErrorBody),
    )
)]
async fn slack_action(
    State(ctx): State<AgentsRoutesContext>,
    Path(id): Path<String>,
    headers: HeaderMap,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let payload: Value = match parse_json_body(raw) {
        Ok(payload) => payload,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    match host.slack_action(&id, bearer(&headers), payload).await {
        Ok(()) => StatusCode::OK.into_response(),
        Err(error) => host_error_response(&error),
    }
}

/// Fans out delegated child Threads under a bounded parent Thread (human-owner HTTP call,
/// permitting `allowReentry: true`).
#[utoipa::path(
    post,
    path = "/api/threads/{id}/delegate",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical parent thread id, handle, or legacy task ref")),
    request_body = DelegateThreadRequest,
    responses(
        (status = 200, description = "Delegated child Threads created atomically", body = DelegateThreadResponse),
        (status = 400, description = "Invalid thread ref, empty batch, or invalid dependsOn index", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 403, description = "Target agent disabled, principal boundary denied, or roster containment denied", body = ErrorBody),
        (status = 404, description = "Parent thread or target agent not found", body = ErrorBody),
        (status = 409, description = "Delegation cycle or illegal parent transition", body = ErrorBody),
        (status = 422, description = "Fan-out, depth, direct-children, subtree, or budget limit exceeded", body = ErrorBody),
    )
)]
async fn delegate_thread(
    State(ctx): State<AgentsRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let id_ref = match parse_thread_path(path) {
        Ok(id_ref) => id_ref,
        Err(resp) => return resp,
    };
    let body: DelegateThreadRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.delegate_thread(&id_ref, body).await)
}

/// Lists all delegation groups created under a bounded parent Thread.
#[utoipa::path(
    get,
    path = "/api/threads/{id}/delegations",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical parent thread id, handle, or legacy task ref")),
    responses(
        (status = 200, description = "Delegation groups for this thread", body = DelegationGroupListResponse),
        (status = 400, description = "Invalid thread id", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "Thread not found", body = ErrorBody),
    )
)]
async fn list_delegations(
    State(ctx): State<AgentsRoutesContext>,
    path: Result<Path<String>, PathRejection>,
) -> Response {
    let id_ref = match parse_thread_path(path) {
        Ok(id_ref) => id_ref,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.list_delegations(&id_ref).await)
}

/// Cancels delegated work (`single` or reverse-topological `cascade`), bumping fences,
/// withdrawing open approvals on old fences, refunding holds, and invoking `LeaseRevoker`s.
#[utoipa::path(
    post,
    path = "/api/threads/{id}/delegation/cancel",
    tag = "threads",
    security(("bearer" = [])),
    params(("id" = String, Path, description = "Canonical target thread id, handle, or legacy task ref")),
    request_body = CancelDelegationRequest,
    responses(
        (status = 200, description = "Delegated work canceled atomically", body = CancelDelegationResponse),
        (status = 400, description = "Invalid thread id or request payload", body = ErrorBody),
        (status = 401, description = "No signed-in device", body = ErrorBody),
        (status = 404, description = "Thread not found", body = ErrorBody),
    )
)]
async fn cancel_delegation(
    State(ctx): State<AgentsRoutesContext>,
    path: Result<Path<String>, PathRejection>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let id_ref = match parse_thread_path(path) {
        Ok(id_ref) => id_ref,
        Err(resp) => return resp,
    };
    let body: CancelDelegationRequest = match parse_optional_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.cancel_delegation(&id_ref, body).await)
}

/// The persisted agent permission mode and effective Claude CLI flags.
#[utoipa::path(
    get,
    path = "/api/agent/permissions",
    tag = "agent",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "Current agent permission mode and effective flags", body = AgentPermissions),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
    )
)]
async fn get_agent_permissions(State(ctx): State<AgentsRoutesContext>) -> Response {
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    respond_json(host.get_agent_permissions().await)
}

/// Updates the persisted agent permission mode (`full`, `web_and_tools`, or `strict`) and
/// returns the resulting configuration.
#[utoipa::path(
    put,
    path = "/api/agent/permissions",
    tag = "agent",
    security(("bearer" = [])),
    request_body = AgentPermissionsRequest,
    responses(
        (status = 200, description = "Updated agent permission mode", body = AgentPermissions),
        (status = 400, description = "Unsupported permission mode or invalid body", body = ErrorBody),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
    )
)]
async fn update_agent_permissions(
    State(ctx): State<AgentsRoutesContext>,
    raw: Result<Bytes, BytesRejection>,
) -> Response {
    let body: AgentPermissionsRequest = match parse_json_body(raw) {
        Ok(body) => body,
        Err(resp) => return resp,
    };
    let host = match ctx.require_host() {
        Ok(host) => host,
        Err(resp) => return resp,
    };
    match host.update_agent_permissions(body).await {
        Ok(updated) => Json(updated).into_response(),
        Err(AgentsHostError::BadRequest { message, code }) => {
            let mut err_body = match code {
                Some(code) => ErrorBody::with_code(message, code),
                None => ErrorBody::new(message),
            };
            err_body.ok = Some(false);
            (StatusCode::BAD_REQUEST, Json(err_body)).into_response()
        }
        Err(error) => host_error_response(&error),
    }
}

/// Returns aggregate workspace counts for configured agents, active delegation groups, and scope
/// memberships.
#[utoipa::path(
    get,
    path = "/api/plugins/agents/summary",
    tag = "agents",
    security(("bearer" = [])),
    responses(
        (status = 200, description = "Aggregate Agents plugin summary counts", body = AgentsSummary),
        (status = 401, description = "No signed-in device (in either auth mode)", body = ErrorBody),
        (status = 500, description = "Failed to compute Agents summary", body = ErrorBody),
    )
)]
async fn get_summary(State(ctx): State<AgentsRoutesContext>) -> Response {
    if let Some(host) = ctx.host()
        && !host.is_noop()
    {
        return respond_json(host.summary().await);
    }
    if let Some(override_fn) = ctx.summary_override() {
        return respond_json(override_fn().await);
    }
    if let Some(host) = ctx.host() {
        return respond_json(host.summary().await);
    }
    respond_json(NoAgentsHost.summary().await)
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode};
    use http_body_util::BodyExt as _;
    use tower::ServiceExt as _;

    use super::*;

    type TestResult = Result<(), Box<dyn std::error::Error>>;

    #[test]
    fn full_router_openapi_declares_all_28_operations() {
        let ctx = AgentsRoutesContext::new();
        let doc = full_router(ctx).into_inner().into_openapi();

        let expected: &[(&str, &[&str])] = &[
            ("/api/agents", &["get", "post"]),
            ("/api/agents/hatch", &["post"]),
            ("/api/agents/{id}/dm", &["get", "post"]),
            ("/api/agents/{id}", &["get", "patch", "delete"]),
            ("/api/agents/{id}/channels", &["put"]),
            ("/api/agents/{id}/tools", &["put"]),
            ("/api/agents/{id}/accounts", &["put"]),
            ("/api/agents/{id}/policies", &["put"]),
            ("/api/agents/{id}/exemptions", &["get", "put"]),
            ("/api/agents/{id}/supervision", &["patch"]),
            ("/api/agents/{id}/supervision/action", &["post"]),
            ("/api/agents/{id}/info", &["get", "patch"]),
            ("/api/agents/{id}/groups", &["post"]),
            ("/api/agents/{id}/inbound", &["post"]),
            ("/api/agents/{id}/notes", &["post"]),
            ("/api/agents/{id}/slack-actions", &["post"]),
            ("/api/threads/{id}/delegate", &["post"]),
            ("/api/threads/{id}/delegations", &["get"]),
            ("/api/threads/{id}/delegation/cancel", &["post"]),
            ("/api/agent/permissions", &["get", "put"]),
            ("/api/plugins/agents/summary", &["get"]),
        ];

        assert_eq!(doc.paths.paths.len(), expected.len());
        let mut op_count = 0usize;
        for (path, methods) in expected {
            let item = doc.paths.paths.get(*path);
            assert!(item.is_some(), "missing OpenAPI path {path}");
            if let Some(item) = item {
                for method in *methods {
                    let present = match *method {
                        "get" => item.get.is_some(),
                        "post" => item.post.is_some(),
                        "put" => item.put.is_some(),
                        "patch" => item.patch.is_some(),
                        "delete" => item.delete.is_some(),
                        _ => false,
                    };
                    assert!(present, "missing {method} on {path}");
                    op_count += 1;
                }
            }
        }
        assert_eq!(op_count, 28);
    }

    #[tokio::test]
    async fn summary_uses_override_when_noop_host_or_unbound() -> TestResult {
        let ctx = AgentsRoutesContext::new();
        ctx.bind_host(Arc::new(NoAgentsHost));
        ctx.bind_summary_override(Arc::new(|| {
            Box::pin(async {
                Ok(AgentsSummary {
                    total_agents: 5,
                    enabled_agents: 4,
                    active_delegation_groups: 2,
                    scope_memberships: 9,
                })
            })
        }));

        let (router, _) = full_router(ctx).into_inner().split_for_parts();
        let req = Request::builder()
            .method(Method::GET)
            .uri("/api/plugins/agents/summary")
            .body(Body::empty())?;
        let resp = router.oneshot(req).await?;
        assert_eq!(resp.status(), StatusCode::OK);
        let bytes = resp.into_body().collect().await?.to_bytes();
        let summary: AgentsSummary = serde_json::from_slice(&bytes)?;
        assert_eq!(summary.total_agents, 5);
        assert_eq!(summary.enabled_agents, 4);
        assert_eq!(summary.active_delegation_groups, 2);
        assert_eq!(summary.scope_memberships, 9);
        Ok(())
    }

    #[tokio::test]
    async fn unbound_host_returns_503_on_agent_routes() -> TestResult {
        let ctx = AgentsRoutesContext::new();
        let (router, _) = full_router(ctx).into_inner().split_for_parts();
        let req = Request::builder()
            .method(Method::GET)
            .uri("/api/agents")
            .body(Body::empty())?;
        let resp = router.oneshot(req).await?;
        assert_eq!(resp.status(), StatusCode::SERVICE_UNAVAILABLE);
        Ok(())
    }

    #[test]
    fn parse_agents_query_parses_all_fields_and_rejects_bad_values() -> TestResult {
        let parsed = parse_agents_query(Some(
            "space=3&principalKind=external_principal&includeGuests=true&includeDisabled=false",
        ))?;
        assert_eq!(parsed.space, Some(3));
        assert_eq!(
            parsed.principal_kind,
            Some(AgentPrincipalKind::ExternalPrincipal)
        );
        assert!(parsed.include_guests);
        assert_eq!(parsed.include_disabled, Some(false));

        assert!(parse_agents_query(Some("space=abc")).is_err());
        assert!(parse_agents_query(Some("principalKind=unknown")).is_err());
        assert!(parse_agents_query(Some("includeGuests=maybe")).is_err());
        Ok(())
    }
}
