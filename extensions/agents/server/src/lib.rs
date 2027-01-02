//! Built-in Bots & Teammates microkernel plugin (`opensecond-plugin-agents`).
//!
//! Owns custom bots, multi-agent room rosters, turn-speaker routing, parallel delegation fan-out
//! groups, supervision/budget controls, HTTP routes (`/api/agents*`, `/api/threads/{id}/delegate*`,
//! `/api/agent/permissions`, `/api/plugins/agents/summary`), and the 9 agent/delegation MCP tools
//! strictly outside OpenSecond Core:
//! - 9 plugin-private `PluginStore` tables (`plugin_agents_*`) via `migrations/`
//! - Storage repositories (`store`), host bridge (`host`), HTTP `OpenApiRouter` routes (`routes`),
//!   MCP tools (`tools`), lifecycle hooks (`hooks`), and kernel socket contributors
//!   (`contributors`).

pub mod contributors;
pub mod hooks;
pub mod host;
pub mod routes;
pub mod service;
pub mod store;
pub mod tools;

use std::any::Any;
use std::borrow::Cow;
use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    AgentPolicyHook, Capability, HookKind, HookRegistrar, MessageBlockDecorator, MigrationMeta,
    OpenSecondPlugin, PluginContext, PluginError, PluginHealth, PluginManifest, PluginMigration,
    PluginRouter, PluginSlotKind, PluginToolRegistrar, StateContributor, TurnSpeakerResolver,
    UiSlotDecl,
};

pub use crate::contributors::{
    AgentsMessageBlockDecorator, AgentsPolicyHook, AgentsStateContributor,
    AgentsTurnSpeakerResolver,
};
pub use crate::hooks::{AgentsHooks, TOPIC_ROOM_DELETED, TOPIC_SPACE_DELETED};
pub use crate::host::{
    AgentsHostError, AgentsHostPort, AgentsSummary, NoAgentsHost, SummaryOverrideFn,
};
pub use crate::routes::AgentsRoutesContext;
pub use crate::service::AgentsPluginService;
pub use crate::store::{
    AgentAccountRow, AgentChannelRow, AgentCursorRow, AgentSpendRow, AgentThreadRow, AgentToolRow,
    AgentsStore, AgentsSummarySnapshot, ConfiguredAgentRow, DelegationGroupRow, ScopeAgentRow,
    SupervisionPatch,
};
pub use crate::tools::AgentsToolsContext;

/// Canonical plugin identifier for Bots & Teammates (`plugin_agents_*` tables, `/api/agents*`).
pub const AGENTS_PLUGIN_ID: &str = "agents";

const AGENTS_CAPABILITIES: &[Capability] = &[
    Capability::ReadRooms,
    Capability::RegisterRoutes,
    Capability::RegisterTools,
    Capability::PluginStorage,
    Capability::EmitEvents,
];

const AGENTS_HOOKS: &[HookKind] = &[HookKind::OnRoomDeleted, HookKind::OnSpaceDeleted];

const AGENTS_MIGRATIONS: &[MigrationMeta] = &[MigrationMeta {
    version: 1,
    name: Cow::Borrowed("agents_storage"),
}];

const AGENTS_UI_SLOTS: &[UiSlotDecl] = &[
    UiSlotDecl {
        slot: PluginSlotKind::SidebarSection,
        slot_id: Cow::Borrowed("agents-teammates-sidebar"),
        title: Cow::Borrowed("Teammates"),
        description: Some(Cow::Borrowed(
            "Custom bots, teammates, multi-agent channels, and delegation.",
        )),
        route: Some(Cow::Borrowed("/api/plugins/agents/summary")),
        priority: 30,
    },
    UiSlotDecl {
        slot: PluginSlotKind::SettingsPanel,
        slot_id: Cow::Borrowed("agents-settings"),
        title: Cow::Borrowed("Bots & Teammates"),
        description: Some(Cow::Borrowed(
            "Custom bot rosters, permissions, supervision, and spending limits.",
        )),
        route: Some(Cow::Borrowed("/api/agents")),
        priority: 35,
    },
];

/// Static microkernel manifest declared by [`AgentsPlugin`].
///
/// Note: Fresh minimal installs disable `agents` via `PluginDefaultPolicy::MinimalFreshInstall`
/// (which enables only the 4 essential baseline plugins), while upgrades preserve it enabled.
pub const AGENTS_MANIFEST: PluginManifest = PluginManifest {
    id: Cow::Borrowed(AGENTS_PLUGIN_ID),
    name: Cow::Borrowed("Bots & Teammates"),
    version: Cow::Borrowed(env!("CARGO_PKG_VERSION")),
    description: Cow::Borrowed(
        "Custom bots, teammates, @mention speaker routing, multi-agent rooms, parallel delegation, \
         and supervision.",
    ),
    capabilities: Cow::Borrowed(AGENTS_CAPABILITIES),
    hooks: Cow::Borrowed(AGENTS_HOOKS),
    migrations: Cow::Borrowed(AGENTS_MIGRATIONS),
    ui_slots: Cow::Borrowed(AGENTS_UI_SLOTS),
    settings_schema: None,
    default_enabled: true,
};

#[derive(Clone, Debug, Default)]
struct AgentsPluginState {
    service: Arc<OnceLock<AgentsPluginService>>,
    store: Arc<OnceLock<AgentsStore>>,
}

impl AgentsPluginState {
    fn bind_service(&self, service: AgentsPluginService) {
        drop(self.service.set(service));
    }

    fn bind_store(&self, store: AgentsStore) {
        drop(self.store.set(store));
    }

    fn service_ref(&self) -> Option<&AgentsPluginService> {
        self.service.get()
    }

    fn store_ref(&self) -> Option<&AgentsStore> {
        self.store.get()
    }

    fn health(&self) -> PluginHealth {
        if self.store.get().is_some() || self.service.get().is_some() {
            PluginHealth::healthy()
        } else {
            PluginHealth::degraded("agents plugin not initialized")
        }
    }
}

/// Built-in Bots & Teammates microkernel plugin.
#[derive(Clone, Debug, Default)]
pub struct AgentsPlugin {
    state: AgentsPluginState,
    routes_ctx: AgentsRoutesContext,
    tools_ctx: AgentsToolsContext,
    hooks: Arc<AgentsHooks>,
    state_contributor: AgentsStateContributor,
    turn_speaker_resolver: AgentsTurnSpeakerResolver,
    policy_hook: AgentsPolicyHook,
    message_decorator: AgentsMessageBlockDecorator,
}

impl AgentsPlugin {
    /// Creates an unbound [`AgentsPlugin`] instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds a host-adapted [`AgentsHostPort`] used by routes, tools, and service delegation.
    pub fn bind_host(&self, host: Arc<dyn AgentsHostPort>) {
        let service = AgentsPluginService::new(Arc::clone(&host));
        self.state.bind_service(service);
        self.routes_ctx.bind_host(Arc::clone(&host));
        self.tools_ctx.bind_host(host);
    }

    /// Binds an [`AgentsPluginService`] facade directly.
    pub fn bind_service(&self, service: AgentsPluginService) {
        let host = service.host();
        self.state.bind_service(service);
        self.routes_ctx.bind_host(Arc::clone(&host));
        self.tools_ctx.bind_host(host);
    }

    /// Returns the bound [`AgentsPluginService`], if available.
    #[must_use]
    pub fn service(&self) -> Option<&AgentsPluginService> {
        self.state.service_ref()
    }

    /// Returns the bound [`AgentsStore`], if initialized.
    #[must_use]
    pub fn store(&self) -> Option<&AgentsStore> {
        self.state.store_ref()
    }

    /// Returns the plugin's [`StateContributor`] for kernel `PluginStateRegistry` registration.
    #[must_use]
    pub fn state_contributor(&self) -> Arc<dyn StateContributor> {
        Arc::new(self.state_contributor.clone())
    }

    /// Returns the plugin's [`TurnSpeakerResolver`] for kernel `PluginStateRegistry` registration.
    #[must_use]
    pub fn turn_speaker_resolver(&self) -> Arc<dyn TurnSpeakerResolver> {
        Arc::new(self.turn_speaker_resolver.clone())
    }

    /// Returns the plugin's [`AgentPolicyHook`] for kernel `PluginStateRegistry` registration.
    #[must_use]
    pub fn policy_hook(&self) -> Arc<dyn AgentPolicyHook> {
        Arc::new(self.policy_hook.clone())
    }

    /// Returns the plugin's [`MessageBlockDecorator`] for kernel `PluginStateRegistry`
    /// registration.
    #[must_use]
    pub fn message_block_decorator(&self) -> Arc<dyn MessageBlockDecorator> {
        Arc::new(self.message_decorator.clone())
    }
}

impl OpenSecondPlugin for AgentsPlugin {
    fn manifest(&self) -> &PluginManifest {
        &AGENTS_MANIFEST
    }

    fn migrations(&self) -> Vec<PluginMigration> {
        vec![PluginMigration::named(
            1,
            "agents_storage",
            store::MIGRATION_0001_SQL,
        )]
    }

    fn init<'a>(&'a self, ctx: &'a PluginContext) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            if let Ok(handle) = ctx.plugin_store() {
                let store = AgentsStore::new(handle.clone());
                self.state.bind_store(store.clone());
                self.hooks.bind_store(store.clone());
                self.state_contributor.bind_store(store.clone());
                self.turn_speaker_resolver.bind_store(store.clone());
                self.policy_hook.bind_store(store.clone());
                self.message_decorator.bind_store(store.clone());

                let summary_store = store;
                let summary_fn: SummaryOverrideFn = Arc::new(move || {
                    let s = summary_store.clone();
                    Box::pin(async move {
                        let snap = s
                            .summary()
                            .await
                            .map_err(|err| AgentsHostError::internal(err.to_string()))?;
                        Ok(AgentsSummary {
                            total_agents: snap.total_agents,
                            enabled_agents: snap.enabled_agents,
                            active_delegation_groups: snap.active_delegation_groups,
                            scope_memberships: snap.scope_memberships,
                        })
                    })
                });
                self.routes_ctx.bind_summary_override(summary_fn);
            }
            if let Ok(events) = ctx.event_publisher() {
                self.routes_ctx.bind_events(events.clone());
                self.tools_ctx.bind_events(events.clone());
                self.hooks.bind_events(events.clone());
            }
            Ok(())
        })
    }

    fn register_tools(&self, registry: &mut PluginToolRegistrar<'_>) -> Result<(), PluginError> {
        tools::register(registry, &self.tools_ctx)
    }

    fn register_routes(&self, router: PluginRouter) -> PluginRouter {
        router.merge(routes::openapi_router(self.routes_ctx.clone()))
    }

    fn route_prefix(&self) -> Option<&'static str> {
        None
    }

    fn register_hooks(&self, hooks: &mut HookRegistrar<'_>) -> Result<(), PluginError> {
        hooks::register(hooks, Arc::clone(&self.hooks))
    }

    fn health(&self) -> BoxFuture<'_, PluginHealth> {
        Box::pin(async move { self.state.health() })
    }

    fn as_any(&self) -> Option<&dyn Any> {
        Some(self)
    }
}

#[cfg(test)]
mod tests {
    use jiff::Timestamp;
    use opensecond_core::{MessageId, RoomId, SpaceId};
    use opensecond_plugin_sdk::{
        AgentPolicyCheckInput, AgentPolicyDecision, AgentPolicyHook, OpenSecondPlugin,
        RoomDeletedEvent, RoomDeletedHook, SpaceDeletedEvent, SpaceDeletedHook, SpeakerResolution,
        SpeakerRoutingInput, StateContributor, TurnSpeakerResolver,
    };

    use super::*;

    async fn setup_store() -> Result<AgentsStore, PluginError> {
        store::tests::open_test_store().await
    }

    fn sample_agent(id: &str, name: &str) -> ConfiguredAgentRow {
        ConfiguredAgentRow {
            id: id.to_owned(),
            name: name.to_owned(),
            principal: "Owner".to_owned(),
            enabled: true,
            created_at: 1_700_000_000_000,
            updated_at: 1_700_000_000_000,
            session_scope: "per_channel".to_owned(),
            home_space: 1,
            principal_kind: "internal_specialist".to_owned(),
            visibility_mode: "auto".to_owned(),
            escalation_policy: "one_hop".to_owned(),
            max_concurrent_threads: 4,
            notification_mode: "all".to_owned(),
            ..ConfiguredAgentRow::default()
        }
    }

    #[test]
    fn manifest_declares_id_and_migration() {
        let plugin = AgentsPlugin::new();
        assert_eq!(plugin.manifest().id, "agents");
        assert_eq!(plugin.migrations().len(), 1);
        assert_eq!(plugin.route_prefix(), None);
    }

    #[tokio::test]
    async fn turn_speaker_resolver_routes_mentions_and_dm_rooms() -> Result<(), PluginError> {
        let store = setup_store().await?;
        let mut scout = sample_agent("scout", "Scout");
        scout.dm_room_id = Some(42);
        scout.persona = Some("Research specialist".to_owned());
        store.upsert_agent(&scout).await?;

        let resolver = AgentsTurnSpeakerResolver::with_store(store.clone());

        // DM room routes directly to Scout without needing @mention.
        let dm_res = resolver
            .resolve_turn(SpeakerRoutingInput {
                room_id: RoomId::new(42),
                message_id: MessageId::new(1),
                text: "Hello there".to_owned(),
                author_is_user: true,
                author_agent_id: None,
                active_speaker_agent_id: None,
            })
            .await?;
        assert!(matches!(
            dm_res,
            SpeakerResolution::Delegated {
                own_answers: false,
                ref speakers,
            } if speakers.len() == 1 && speakers[0].agent_id == "scout"
        ));

        // Mention in another room routes to Scout as a guest.
        let mention_res = resolver
            .resolve_turn(SpeakerRoutingInput {
                room_id: RoomId::MAIN,
                message_id: MessageId::new(2),
                text: "Hey @scout check this".to_owned(),
                author_is_user: true,
                author_agent_id: None,
                active_speaker_agent_id: None,
            })
            .await?;
        assert!(matches!(
            mention_res,
            SpeakerResolution::Delegated {
                own_answers: false,
                ref speakers,
            } if speakers.len() == 1 && speakers[0].agent_id == "scout" && speakers[0].is_guest
        ));

        // Plain message in MAIN with no mentions falls back to DefaultAssistant.
        let plain_res = resolver
            .resolve_turn(SpeakerRoutingInput {
                room_id: RoomId::MAIN,
                message_id: MessageId::new(3),
                text: "Summarize today".to_owned(),
                author_is_user: true,
                author_agent_id: None,
                active_speaker_agent_id: None,
            })
            .await?;
        assert_eq!(plain_res, SpeakerResolution::DefaultAssistant);
        Ok(())
    }

    #[tokio::test]
    async fn policy_hook_enforces_disabled_and_budget_limit() -> Result<(), PluginError> {
        let store = setup_store().await?;
        let mut disabled = sample_agent("paused", "Paused");
        disabled.enabled = false;
        store.upsert_agent(&disabled).await?;

        let mut capped = sample_agent("capped", "Capped");
        capped.budget_limit_cents = Some(500);
        capped.budget_spent_cents = 500;
        store.upsert_agent(&capped).await?;

        let hook = AgentsPolicyHook::with_store(store);

        let deny = hook
            .evaluate(AgentPolicyCheckInput {
                agent_id: "paused".to_owned(),
                room_id: None,
                space_id: None,
                action: "tool.run".to_owned(),
                target: None,
            })
            .await?;
        assert!(matches!(deny, AgentPolicyDecision::Deny { .. }));

        let approve = hook
            .evaluate(AgentPolicyCheckInput {
                agent_id: "capped".to_owned(),
                room_id: None,
                space_id: None,
                action: "tool.run".to_owned(),
                target: None,
            })
            .await?;
        assert!(matches!(
            approve,
            AgentPolicyDecision::RequireApproval { .. }
        ));

        let main_ok = hook
            .evaluate(AgentPolicyCheckInput {
                agent_id: "main".to_owned(),
                room_id: None,
                space_id: None,
                action: "tool.run".to_owned(),
                target: None,
            })
            .await?;
        assert_eq!(main_ok, AgentPolicyDecision::Allow);
        Ok(())
    }

    #[tokio::test]
    async fn state_contributor_and_lifecycle_hooks_update_store() -> Result<(), PluginError> {
        let store = setup_store().await?;
        let mut bot = sample_agent("builder", "Builder");
        bot.home_space = 7;
        bot.dm_room_id = Some(99);
        store.upsert_agent(&bot).await?;
        store
            .upsert_scope_agent(&ScopeAgentRow {
                scope_id: 99,
                agent: "builder".to_owned(),
                mode: "active".to_owned(),
                lane_policy: "per_channel".to_owned(),
                role: "member".to_owned(),
                added_by: None,
                added_at: 1_700_000_000_000,
                share_past_messages: true,
                history_cutoff_message_id: None,
            })
            .await?;

        let contributor = AgentsStateContributor::with_store(store.clone());
        let slice = contributor.state_slice().await;
        assert_eq!(slice["summary"]["totalAgents"], 1);
        assert_eq!(slice["summary"]["scopeMemberships"], 1);

        let hooks = AgentsHooks::new();
        hooks.bind_store(store.clone());
        let now = Timestamp::from_millisecond(1_700_000_000_000).unwrap_or(Timestamp::UNIX_EPOCH);
        hooks
            .on_room_deleted(&RoomDeletedEvent {
                room_id: RoomId::new(99),
                space_id: Some(SpaceId::new(7)),
                occurred_at: now,
            })
            .await?;
        assert_eq!(store.list_scope_roster(99).await?, Vec::new());

        hooks
            .on_space_deleted(&SpaceDeletedEvent {
                space_id: SpaceId::new(7),
                occurred_at: now,
            })
            .await?;
        assert_eq!(
            store.get_agent("builder").await?.map(|a| a.home_space),
            Some(1)
        );
        Ok(())
    }
}
