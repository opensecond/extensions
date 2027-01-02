//! Service facade delegating Agents plugin operations through [`AgentsHostPort`].

use std::fmt;
use std::sync::Arc;

use crate::host::{AgentsHostError, AgentsHostPort, AgentsSummary, NoAgentsHost};

/// Cloneable service wrapping a host-provided [`AgentsHostPort`].
#[derive(Clone)]
pub struct AgentsPluginService {
    host: Arc<dyn AgentsHostPort>,
}

impl fmt::Debug for AgentsPluginService {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AgentsPluginService")
            .finish_non_exhaustive()
    }
}

impl Default for AgentsPluginService {
    fn default() -> Self {
        Self::new(Arc::new(NoAgentsHost))
    }
}

impl AgentsPluginService {
    /// Creates a new [`AgentsPluginService`] backed by `host`.
    #[must_use]
    pub fn new(host: Arc<dyn AgentsHostPort>) -> Self {
        Self { host }
    }

    /// Returns the underlying [`AgentsHostPort`] handle.
    #[must_use]
    pub fn host(&self) -> Arc<dyn AgentsHostPort> {
        Arc::clone(&self.host)
    }

    /// Returns aggregate counts for configured agents, active delegation groups, and rosters.
    ///
    /// # Errors
    ///
    /// [`AgentsHostError`] if the bound host fails to load summary counts.
    pub async fn summary(&self) -> Result<AgentsSummary, AgentsHostError> {
        self.host.summary().await
    }
}
