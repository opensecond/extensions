//! Microkernel lifecycle hooks for `opensecond-plugin-agents`.
//!
//! Cleans up plugin-private agent rosters, cursors, DM room references, and Space assignments
//! when Core rooms or Spaces are deleted.

use std::sync::{Arc, OnceLock};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    HookRegistrar, KernelEventPublisher, PluginError, RoomDeletedEvent, RoomDeletedHook,
    SpaceDeletedEvent, SpaceDeletedHook, timestamp_to_api,
};
use serde_json::{Value, json};

use crate::store::AgentsStore;

/// Event topic emitted after room-scoped agent roster and cursor data is cleaned up.
pub const TOPIC_ROOM_DELETED: &str = "agents.room_deleted";

/// Event topic emitted after Space-scoped agent bindings are reset on Space deletion.
pub const TOPIC_SPACE_DELETED: &str = "agents.space_deleted";

/// Lifecycle hook handler for `opensecond-plugin-agents`.
#[derive(Clone, Debug, Default)]
pub struct AgentsHooks {
    store: Arc<OnceLock<AgentsStore>>,
    events: Arc<OnceLock<KernelEventPublisher>>,
}

impl AgentsHooks {
    /// Creates an unbound [`AgentsHooks`] instance.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Binds the backing [`AgentsStore`].
    pub fn bind_store(&self, store: AgentsStore) {
        drop(self.store.set(store));
    }

    /// Binds the [`KernelEventPublisher`] used to publish `agents.*` lifecycle events.
    pub fn bind_events(&self, events: KernelEventPublisher) {
        drop(self.events.set(events));
    }

    fn emit_event(&self, topic: &str, payload: Value) {
        if let Some(publisher) = self.events.get()
            && let Err(err) = publisher.publish(topic, payload)
        {
            tracing::warn!(topic, %err, "failed to publish agents plugin event");
        }
    }
}

/// Registers [`AgentsHooks`] on `hooks`.
///
/// # Errors
///
/// [`PluginError`] when hook registration fails.
pub fn register(
    hooks: &mut HookRegistrar<'_>,
    handler: Arc<AgentsHooks>,
) -> Result<(), PluginError> {
    hooks.on_room_deleted(Arc::clone(&handler) as Arc<dyn RoomDeletedHook>)?;
    hooks.on_space_deleted(handler as Arc<dyn SpaceDeletedHook>)?;
    Ok(())
}

impl RoomDeletedHook for AgentsHooks {
    fn on_room_deleted<'a>(
        &'a self,
        event: &'a RoomDeletedEvent,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            let room_id = event.room_id.get();
            if let Some(store) = self.store.get() {
                store.clear_scope(room_id).await?;
            }
            self.emit_event(
                TOPIC_ROOM_DELETED,
                json!({
                    "roomId": room_id,
                    "spaceId": event.space_id.map(opensecond_core::SpaceId::get),
                    "occurredAt": timestamp_to_api(event.occurred_at).as_str(),
                }),
            );
            Ok(())
        })
    }
}

impl SpaceDeletedHook for AgentsHooks {
    fn on_space_deleted<'a>(
        &'a self,
        event: &'a SpaceDeletedEvent,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        Box::pin(async move {
            let space_id = event.space_id.get();
            if let Some(store) = self.store.get() {
                let _reset = store.reset_space_agents(space_id).await?;
            }
            self.emit_event(
                TOPIC_SPACE_DELETED,
                json!({
                    "spaceId": space_id,
                    "occurredAt": timestamp_to_api(event.occurred_at).as_str(),
                }),
            );
            Ok(())
        })
    }
}
