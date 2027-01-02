//! Write-through persistence adapter bridging `opensecond_proactive::ProactiveStore` onto
//! `PluginStoreHandle`'s `plugin_proactive_*` SQLite tables with zero `rusqlite` dependency.

use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam};
use opensecond_proactive::{
    BriefingItem, BriefingRecord, DarkPolicy, FeedbackRecord, FocusState, InMemoryProactiveStore,
    ProactiveStore, RoutineRecord, SourceStats, TimelineEntry, WatchRecord,
};
use serde::{Deserialize, Serialize};

/// Canonical list of all 13 legacy proactive plugin tables archived losslessly into
/// `plugin_proactive_legacy_archive` on upgrade.
pub const LEGACY_PROACTIVE_TABLES: &[&str] = &[
    "plugin_wake_receipts",
    "plugin_focus_candidate_meta",
    "plugin_focus_events",
    "plugin_focus_signals",
    "plugin_focus_snapshots",
    "plugin_perceive_decisions",
    "plugin_perceive_snapshots",
    "plugin_routines_kv",
    "plugin_routines_runs",
    "plugin_briefings_preps",
    "plugin_briefings_runs",
    "plugin_briefings_signals",
    "plugin_dark_policy_revisions",
];

#[derive(Debug, Default, Serialize, Deserialize)]
struct ProactiveStateSnapshot {
    proactive_enabled: bool,
    focus_states: Vec<FocusState>,
    dark_policies: Vec<DarkPolicy>,
    watches: Vec<WatchRecord>,
    routines: Vec<RoutineRecord>,
    briefings: Vec<BriefingRecord>,
    pending_briefing_items: Vec<BriefingItem>,
    timeline: Vec<TimelineEntry>,
    feedback: Vec<FeedbackRecord>,
    source_stats: Vec<SourceStats>,
}

/// Thread-safe synchronous cache implementing [`ProactiveStore`] with async SQLite persistence
/// through [`PluginStoreHandle`].
#[derive(Debug, Default)]
pub struct PluginProactiveStore {
    inner: Arc<InMemoryProactiveStore>,
}

impl PluginProactiveStore {
    /// Creates an empty store with `proactive_enabled = true`.
    #[must_use]
    pub fn new() -> Self {
        Self {
            inner: Arc::new(InMemoryProactiveStore::new()),
        }
    }

    /// Returns the inner [`ProactiveStore`] handle for `ProactiveKernel` and `ProactiveMcpServer`.
    #[must_use]
    pub fn as_proactive_store(&self) -> Arc<dyn ProactiveStore> {
        Arc::clone(&self.inner) as Arc<dyn ProactiveStore>
    }

    /// Hydrates the in-memory cache from `plugin_proactive_kv` on plugin startup.
    ///
    /// # Errors
    /// Returns [`PluginError`] if querying `plugin_proactive_kv` fails.
    pub async fn hydrate(&self, handle: &PluginStoreHandle) -> Result<(), PluginError> {
        let rows = handle
            .query(
                "SELECT payload_json FROM plugin_proactive_kv WHERE kind = 'snapshot' AND item_key = 'state'",
                Vec::new(),
            )
            .await?;

        let Some(first) = rows.first() else {
            return Ok(());
        };
        let Some(raw) = first.get("payload_json").and_then(|v| v.as_str()) else {
            return Ok(());
        };
        let snap: ProactiveStateSnapshot = match serde_json::from_str(raw) {
            Ok(s) => s,
            Err(err) => {
                tracing::warn!(%err, "failed to decode persisted proactive snapshot; starting fresh");
                return Ok(());
            }
        };

        let now = now_unix_secs();
        drop(
            self.inner
                .set_proactive_enabled(snap.proactive_enabled, now),
        );
        for f in snap.focus_states {
            drop(self.inner.set_focus_state(&f));
        }
        for d in snap.dark_policies {
            drop(self.inner.set_dark_policy(&d));
        }
        for w in snap.watches {
            drop(self.inner.upsert_watch(&w));
        }
        for r in snap.routines {
            drop(self.inner.upsert_routine(&r));
        }
        for item in snap.pending_briefing_items {
            drop(self.inner.append_briefing_item(&item));
        }
        for b in snap.briefings {
            drop(self.inner.save_briefing(&b, &[]));
        }
        for t in snap.timeline {
            drop(self.inner.record_timeline(&t));
        }
        for fb in snap.feedback {
            drop(self.inner.record_feedback(&fb));
        }
        for st in snap.source_stats {
            drop(self.inner.upsert_source_stats(&st));
        }
        Ok(())
    }

    /// Persists the current state snapshot into `plugin_proactive_kv` and `plugin_proactive_meta`.
    ///
    /// # Errors
    /// Returns [`PluginError`] on serialization or SQLite error.
    pub async fn persist(&self, handle: &PluginStoreHandle) -> Result<(), PluginError> {
        let now = now_unix_secs();
        let enabled = self.inner.is_proactive_enabled().unwrap_or(true);
        let snap = ProactiveStateSnapshot {
            proactive_enabled: enabled,
            focus_states: vec![
                self.inner.get_focus_state("*").unwrap_or_default(),
                self.inner.get_focus_state("personal").unwrap_or_default(),
            ],
            dark_policies: vec![
                self.inner.get_dark_policy("*").unwrap_or_default(),
                self.inner.get_dark_policy("personal").unwrap_or_default(),
            ],
            watches: self.inner.list_watches(None).unwrap_or_default(),
            routines: self.inner.list_routines(None).unwrap_or_default(),
            briefings: self.inner.list_briefings(None, 50).unwrap_or_default(),
            pending_briefing_items: self
                .inner
                .list_pending_briefing_items("personal")
                .unwrap_or_default(),
            timeline: self.inner.list_timeline(None, 200).unwrap_or_default(),
            feedback: self.inner.list_feedback(None, 200).unwrap_or_default(),
            source_stats: self.inner.list_source_stats(None).unwrap_or_default(),
        };
        let payload = serde_json::to_string(&snap)
            .map_err(|err| PluginError::Storage(format!("serialize proactive snapshot: {err}")))?;

        let _ = handle
            .execute(
                "INSERT INTO plugin_proactive_meta (key, value, updated_at) VALUES ('proactive_enabled', ?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                vec![
                    SqlParam::Text(if enabled { "1" } else { "0" }.to_owned()),
                    SqlParam::Integer(now),
                ],
            )
            .await?;

        let _ = handle
            .execute(
                "INSERT INTO plugin_proactive_kv (kind, item_key, payload_json, updated_at)
                 VALUES ('snapshot', 'state', ?1, ?2)
                 ON CONFLICT(kind, item_key) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at",
                vec![SqlParam::Text(payload), SqlParam::Integer(now)],
            )
            .await?;
        Ok(())
    }

    /// Returns the number of rows archived from legacy proactive tables in `plugin_proactive_legacy_archive`.
    ///
    /// # Errors
    /// Returns [`PluginError`] on query failure.
    pub async fn legacy_archive_count(
        &self,
        handle: &PluginStoreHandle,
    ) -> Result<i64, PluginError> {
        let rows = handle
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_proactive_legacy_archive",
                Vec::new(),
            )
            .await?;
        Ok(rows
            .first()
            .and_then(|r| r.get("cnt"))
            .and_then(serde_json::Value::as_i64)
            .unwrap_or(0))
    }
}

pub(crate) fn now_unix_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(0))
}
