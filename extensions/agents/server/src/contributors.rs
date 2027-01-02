//! Kernel socket implementations contributed by `opensecond-plugin-agents`:
//! - [`AgentsStateContributor`] (`StateContributor`)
//! - [`AgentsTurnSpeakerResolver`] (`TurnSpeakerResolver`)
//! - [`AgentsPolicyHook`] (`AgentPolicyHook`)
//! - [`AgentsMessageBlockDecorator`] (`MessageBlockDecorator`)

use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_api::chat::ChatMessage;
use opensecond_core::agents::AgentId;
use opensecond_plugin_sdk::{
    AgentPolicyCheckInput, AgentPolicyDecision, AgentPolicyHook, AttributedSpeakerPlan,
    MessageBlockDecorator, PluginError, SpeakerResolution, SpeakerRoutingInput, StateContributor,
    TurnSpeakerResolver,
};
use serde_json::{Value, json};

use crate::AGENTS_PLUGIN_ID;
use crate::store::{AgentsStore, AgentsSummarySnapshot, ConfiguredAgentRow, ScopeAgentRow};

/// Publishes the Agents plugin's live state slice (`summary`, `agents`) into aggregated kernel
/// state snapshots.
#[derive(Clone, Debug, Default)]
pub struct AgentsStateContributor {
    store: Arc<OnceLock<AgentsStore>>,
}

impl AgentsStateContributor {
    /// Creates an unbound [`AgentsStateContributor`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Creates an [`AgentsStateContributor`] pre-bound to `store`.
    #[must_use]
    pub fn with_store(store: AgentsStore) -> Self {
        let contributor = Self::new();
        contributor.bind_store(store);
        contributor
    }

    /// Binds the backing [`AgentsStore`].
    pub fn bind_store(&self, store: AgentsStore) {
        drop(self.store.set(store));
    }
}

impl StateContributor for AgentsStateContributor {
    fn plugin_id(&self) -> &'static str {
        AGENTS_PLUGIN_ID
    }

    fn state_slice(&self) -> BoxFuture<'_, Value> {
        Box::pin(async move {
            let Some(store) = self.store.get() else {
                return empty_state_slice();
            };

            let summary = match store.summary().await {
                Ok(snapshot) => snapshot,
                Err(err) => {
                    tracing::warn!(%err, "failed to load agents summary for state slice");
                    AgentsSummarySnapshot::default()
                }
            };
            let agents = match store.list_agents().await {
                Ok(rows) => rows,
                Err(err) => {
                    tracing::warn!(%err, "failed to load configured agents for state slice");
                    Vec::new()
                }
            };

            let agent_entries: Vec<Value> = agents
                .into_iter()
                .map(|row| {
                    json!({
                        "id": row.id,
                        "name": row.name,
                        "role": row.role,
                        "avatar": row.avatar,
                        "accent": row.accent,
                        "enabled": row.enabled,
                        "dmRoomId": row.dm_room_id,
                        "homeSpace": row.home_space,
                        "reportsTo": row.reports_to,
                        "visibilityMode": row.visibility_mode,
                        "escalationPolicy": row.escalation_policy,
                    })
                })
                .collect();

            json!({
                "summary": {
                    "totalAgents": summary.total_agents,
                    "enabledAgents": summary.enabled_agents,
                    "activeDelegationGroups": summary.active_delegation_groups,
                    "scopeMemberships": summary.scope_memberships,
                },
                "agents": agent_entries,
            })
        })
    }
}

fn empty_state_slice() -> Value {
    json!({
        "summary": {
            "totalAgents": 0,
            "enabledAgents": 0,
            "activeDelegationGroups": 0,
            "scopeMemberships": 0,
        },
        "agents": [],
    })
}

/// Multi-speaker turn routing socket backed by [`AgentsStore`].
///
/// Resolves explicit `@handle` / `@name` mentions against the room's roster and configured agents,
/// falling back to the room's active speaker or [`SpeakerResolution::DefaultAssistant`].
#[derive(Clone, Debug, Default)]
pub struct AgentsTurnSpeakerResolver {
    store: Arc<OnceLock<AgentsStore>>,
}

impl AgentsTurnSpeakerResolver {
    /// Creates an unbound [`AgentsTurnSpeakerResolver`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Creates an [`AgentsTurnSpeakerResolver`] pre-bound to `store`.
    #[must_use]
    pub fn with_store(store: AgentsStore) -> Self {
        let resolver = Self::new();
        resolver.bind_store(store);
        resolver
    }

    /// Binds the backing [`AgentsStore`].
    pub fn bind_store(&self, store: AgentsStore) {
        drop(self.store.set(store));
    }
}

impl TurnSpeakerResolver for AgentsTurnSpeakerResolver {
    fn resolve_turn(
        &self,
        input: SpeakerRoutingInput,
    ) -> BoxFuture<'_, Result<SpeakerResolution, PluginError>> {
        Box::pin(async move {
            let Some(store) = self.store.get() else {
                return Ok(SpeakerResolution::DefaultAssistant);
            };

            let room_id = input.room_id.get();

            // 1. Direct message room bound to a specific custom agent always routes to that agent.
            if let Some(dm_agent) = store.get_by_dm_room(room_id).await?
                && dm_agent.enabled
                && dm_agent.id != AgentId::MAIN.as_str()
            {
                let plan = build_speaker_plan(store, &dm_agent, false, 0).await?;
                return Ok(SpeakerResolution::Delegated {
                    own_answers: false,
                    speakers: vec![plan],
                });
            }

            // 2. Check explicit @mentions against enabled agents.
            let roster = store.list_scope_roster(room_id).await?;
            let agents = store.list_agents().await?;
            let mentioned = find_mentioned_agents(&input.text, &agents);

            if !mentioned.is_empty() {
                let mut own_answers = false;
                let mut speakers = Vec::new();
                for agent in mentioned {
                    if !agent.enabled {
                        continue;
                    }
                    if input.author_agent_id.as_deref() == Some(agent.id.as_str()) {
                        continue;
                    }
                    if agent.id == AgentId::MAIN.as_str() {
                        own_answers = true;
                        continue;
                    }
                    let is_guest = is_guest_in_roster(&roster, &agent.id);
                    let hop_depth = u8::from(!input.author_is_user);
                    let plan = build_speaker_plan(store, agent, is_guest, hop_depth).await?;
                    speakers.push(plan);
                }
                if own_answers || !speakers.is_empty() {
                    return Ok(SpeakerResolution::Delegated {
                        own_answers,
                        speakers,
                    });
                }
            }

            // 3. Sticky active speaker in the room when the human owner posts without mentions.
            if input.author_is_user
                && let Some(active_id) = input.active_speaker_agent_id.as_deref()
                && active_id != AgentId::MAIN.as_str()
                && let Some(agent) = agents
                    .iter()
                    .find(|candidate| candidate.id == active_id && candidate.enabled)
            {
                let is_guest = is_guest_in_roster(&roster, &agent.id);
                let plan = build_speaker_plan(store, agent, is_guest, 0).await?;
                return Ok(SpeakerResolution::Delegated {
                    own_answers: false,
                    speakers: vec![plan],
                });
            }

            // 4. Roster members configured with `mode == "active"` in this room.
            if input.author_is_user {
                let mut speakers = Vec::new();
                for entry in &roster {
                    if entry.mode != "active" || entry.agent == AgentId::MAIN.as_str() {
                        continue;
                    }
                    if let Some(agent) = agents
                        .iter()
                        .find(|candidate| candidate.id == entry.agent && candidate.enabled)
                    {
                        let is_guest = entry.role != "member";
                        let plan = build_speaker_plan(store, agent, is_guest, 0).await?;
                        speakers.push(plan);
                    }
                }
                if !speakers.is_empty() {
                    return Ok(SpeakerResolution::Delegated {
                        own_answers: true,
                        speakers,
                    });
                }
            }

            Ok(SpeakerResolution::DefaultAssistant)
        })
    }
}

async fn build_speaker_plan(
    store: &AgentsStore,
    agent: &ConfiguredAgentRow,
    is_guest: bool,
    hop_depth: u8,
) -> Result<AttributedSpeakerPlan, PluginError> {
    let tools = store.list_tools(&agent.id).await?;
    let tool_allowlist = if tools.is_empty() {
        None
    } else {
        Some(tools.into_iter().map(|tool| tool.name).collect())
    };
    Ok(AttributedSpeakerPlan {
        agent_id: agent.id.clone(),
        prompt_overlay: agent.persona.clone(),
        model_override: None,
        tool_allowlist,
        is_guest,
        hop_depth,
    })
}

fn is_guest_in_roster(roster: &[ScopeAgentRow], agent_id: &str) -> bool {
    roster
        .iter()
        .find(|entry| entry.agent == agent_id)
        .is_none_or(|entry| entry.role != "member")
}

fn find_mentioned_agents<'a>(
    text: &str,
    agents: &'a [ConfiguredAgentRow],
) -> Vec<&'a ConfiguredAgentRow> {
    let mut tokens: Vec<String> = Vec::new();
    let bytes = text.as_bytes();
    let mut idx = 0;
    while idx < bytes.len() {
        if bytes[idx] == b'@'
            && (idx == 0 || !bytes[idx - 1].is_ascii_alphanumeric())
            && let Some(rest) = text.get(idx + 1..)
        {
            let token: String = rest
                .chars()
                .take_while(|ch| ch.is_ascii_alphanumeric() || *ch == '-' || *ch == '_')
                .collect();
            if !token.is_empty() {
                let lowered = token.to_ascii_lowercase();
                if !tokens.contains(&lowered) {
                    tokens.push(lowered);
                }
            }
        }
        idx += 1;
    }

    let mut matched = Vec::new();
    for token in &tokens {
        if let Some(agent) = agents.iter().find(|candidate| {
            candidate.id.eq_ignore_ascii_case(token)
                || candidate
                    .name
                    .split_whitespace()
                    .next()
                    .is_some_and(|first| first.eq_ignore_ascii_case(token))
        }) && !matched
            .iter()
            .any(|existing: &&ConfiguredAgentRow| existing.id == agent.id)
        {
            matched.push(agent);
        }
    }
    matched
}

/// Per-agent policy evaluation hook backed by [`AgentsStore`].
///
/// Denies actions for disabled custom agents and requires owner approval when a custom agent has
/// reached its configured execution budget limit.
#[derive(Clone, Debug, Default)]
pub struct AgentsPolicyHook {
    store: Arc<OnceLock<AgentsStore>>,
}

impl AgentsPolicyHook {
    /// Creates an unbound [`AgentsPolicyHook`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Creates an [`AgentsPolicyHook`] pre-bound to `store`.
    #[must_use]
    pub fn with_store(store: AgentsStore) -> Self {
        let hook = Self::new();
        hook.bind_store(store);
        hook
    }

    /// Binds the backing [`AgentsStore`].
    pub fn bind_store(&self, store: AgentsStore) {
        drop(self.store.set(store));
    }
}

impl AgentPolicyHook for AgentsPolicyHook {
    fn evaluate(
        &self,
        input: AgentPolicyCheckInput,
    ) -> BoxFuture<'_, Result<AgentPolicyDecision, PluginError>> {
        Box::pin(async move {
            if input.agent_id == AgentId::MAIN.as_str() {
                return Ok(AgentPolicyDecision::Allow);
            }
            let Some(store) = self.store.get() else {
                return Ok(AgentPolicyDecision::Allow);
            };
            let Some(agent) = store.get_agent(&input.agent_id).await? else {
                return Ok(AgentPolicyDecision::Allow);
            };
            if !agent.enabled {
                return Ok(AgentPolicyDecision::Deny {
                    reason: format!("agent `{}` is disabled", agent.id),
                });
            }
            if let Some(limit) = agent.budget_limit_cents
                && agent.budget_spent_cents >= limit
            {
                return Ok(AgentPolicyDecision::RequireApproval {
                    reason: format!(
                        "agent `{}` reached its execution budget limit ({} / {} cents)",
                        agent.id, agent.budget_spent_cents, limit
                    ),
                });
            }
            Ok(AgentPolicyDecision::Allow)
        })
    }
}

/// Post-load message block decorator for `opensecond-plugin-agents`.
#[derive(Clone, Debug, Default)]
pub struct AgentsMessageBlockDecorator {
    store: Arc<OnceLock<AgentsStore>>,
}

impl AgentsMessageBlockDecorator {
    /// Creates an unbound [`AgentsMessageBlockDecorator`].
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the backing [`AgentsStore`].
    pub fn bind_store(&self, store: AgentsStore) {
        drop(self.store.set(store));
    }
}

impl MessageBlockDecorator for AgentsMessageBlockDecorator {
    fn plugin_id(&self) -> &'static str {
        AGENTS_PLUGIN_ID
    }

    fn decorate<'a>(
        &'a self,
        _lines: &'a mut [ChatMessage],
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move { Ok(()) })
    }
}
