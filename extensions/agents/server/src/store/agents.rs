//! CRUD operations over `plugin_agents_configured` and `plugin_agents_spend`, plus aggregate
//! summary snapshots for `opensecond-plugin-agents`.

use jiff::Timestamp;
use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{
    AgentsStore, opt_i64_param, opt_text_param, row_bool, row_i32, row_i64, row_opt_i64,
    row_opt_str, row_str, row_u64,
};

const CONFIGURED_AGENT_COLS: &str = "\
    id, name, role, avatar, accent, persona, principal, dm_room_id, project_id, \
    spend_cap_cents, spend_currency, enabled, worker_shell, created_at, updated_at, \
    session_scope, home_space, principal_kind, reports_to, budget_limit_cents, \
    budget_spent_cents, visibility_mode, escalation_policy, escalation_note, \
    max_concurrent_threads, notification_mode";

/// Full 26-column row representation of `plugin_agents_configured`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConfiguredAgentRow {
    /// Primary key: agent slug identifier (e.g. `"main"`).
    pub id: String,
    /// Display name shown in clients.
    pub name: String,
    /// Optional concise role subtitle (e.g. `"Architect"`).
    pub role: Option<String>,
    /// Optional custom avatar slug or emoji.
    pub avatar: Option<String>,
    /// Optional accent color token or hex string.
    pub accent: Option<String>,
    /// Optional system prompt persona (`None` for `"main"`).
    pub persona: Option<String>,
    /// Principal display name this agent serves.
    pub principal: String,
    /// Optional 1:1 private DM room identifier (`UNIQUE` when non-null).
    pub dm_room_id: Option<i64>,
    /// Optional linked project identifier.
    pub project_id: Option<i64>,
    /// Optional monthly payment spend cap in cents.
    pub spend_cap_cents: Option<i64>,
    /// Optional currency code for [`Self::spend_cap_cents`].
    pub spend_currency: Option<String>,
    /// Whether this agent accepts turns and routes approvals.
    pub enabled: bool,
    /// Whether this agent's workers may execute shell commands.
    pub worker_shell: bool,
    /// Creation timestamp (epoch ms).
    pub created_at: i64,
    /// Last modification timestamp (epoch ms).
    pub updated_at: i64,
    /// Session scope (`"per_channel"` or `"per_agent"`).
    pub session_scope: String,
    /// Owning Space identifier (`1` for the Personal Space).
    pub home_space: i64,
    /// Principal classification (`"internal_specialist"` or `"external_principal"`).
    pub principal_kind: String,
    /// Optional supervisor agent identifier (`None` reports directly to the owner).
    pub reports_to: Option<String>,
    /// Optional execution budget limit in USD cents (`None` = uncapped).
    pub budget_limit_cents: Option<i64>,
    /// Accumulated own execution spend in USD cents.
    pub budget_spent_cents: i64,
    /// UI placement mode (`"auto"`, `"home_direct"`, or `"team_drawer"`).
    pub visibility_mode: String,
    /// Escalation routing policy (`"one_hop"`, `"direct_owner"`, or `"manager_only"`).
    pub escalation_policy: String,
    /// Optional concise escalation note while awaiting owner intervention.
    pub escalation_note: Option<String>,
    /// Maximum bounded threads simultaneously `running` for this agent (`1..=32`).
    pub max_concurrent_threads: i32,
    /// Default notification preference (`"all"`, `"important"`, or `"muted"`).
    pub notification_mode: String,
}

impl Default for ConfiguredAgentRow {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            role: None,
            avatar: None,
            accent: None,
            persona: None,
            principal: String::new(),
            dm_room_id: None,
            project_id: None,
            spend_cap_cents: None,
            spend_currency: None,
            enabled: true,
            worker_shell: false,
            created_at: 0,
            updated_at: 0,
            session_scope: "per_channel".to_owned(),
            home_space: 1,
            principal_kind: "internal_specialist".to_owned(),
            reports_to: None,
            budget_limit_cents: None,
            budget_spent_cents: 0,
            visibility_mode: "auto".to_owned(),
            escalation_policy: "one_hop".to_owned(),
            escalation_note: None,
            max_concurrent_threads: 4,
            notification_mode: "all".to_owned(),
        }
    }
}

/// Live aggregate counts across `plugin_agents_*` tables.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentsSummarySnapshot {
    /// Total rows in `plugin_agents_configured`.
    pub total_agents: u64,
    /// Rows in `plugin_agents_configured` with `enabled = 1`.
    pub enabled_agents: u64,
    /// Rows in `plugin_agents_delegation_groups` with `closed_at IS NULL`.
    pub active_delegation_groups: u64,
    /// Total rows in `plugin_agents_scope_roster`.
    pub scope_memberships: u64,
}

/// Partial update payload for [`AgentsStore::update_supervision`].
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SupervisionPatch {
    /// Optional update to `reports_to` (`Some(None)` clears the supervisor).
    pub reports_to: Option<Option<String>>,
    /// Optional update to `budget_limit_cents` (`Some(None)` removes the cap).
    pub budget_limit_cents: Option<Option<i64>>,
    /// Optional update to `visibility_mode` (`"auto"`, `"home_direct"`, `"team_drawer"`).
    pub visibility_mode: Option<String>,
    /// Optional update to `escalation_policy` (`"one_hop"`, `"direct_owner"`, `"manager_only"`).
    pub escalation_policy: Option<String>,
    /// Optional update to `escalation_note` (`Some(None)` clears the note).
    pub escalation_note: Option<Option<String>>,
    /// Optional update to `max_concurrent_threads` (`1..=32`).
    pub max_concurrent_threads: Option<i32>,
}

/// Row representation of `plugin_agents_spend`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentSpendRow {
    /// Autoincrement spend entry identifier.
    pub id: i64,
    /// Agent identifier that incurred the spend.
    pub agent_id: String,
    /// Unique approval request identifier under which payment was made.
    pub request_id: i64,
    /// Payment amount in cents.
    pub amount_cents: i64,
    /// Billing month key (`YYYY-MM`).
    pub month: String,
    /// Timestamp when the payment was recorded (epoch ms).
    pub at: i64,
}

fn decode_configured_agent(row: &SqlRow) -> Result<ConfiguredAgentRow, PluginError> {
    Ok(ConfiguredAgentRow {
        id: row_str(row, "id")?,
        name: row_str(row, "name")?,
        role: row_opt_str(row, "role")?,
        avatar: row_opt_str(row, "avatar")?,
        accent: row_opt_str(row, "accent")?,
        persona: row_opt_str(row, "persona")?,
        principal: row_str(row, "principal")?,
        dm_room_id: row_opt_i64(row, "dm_room_id")?,
        project_id: row_opt_i64(row, "project_id")?,
        spend_cap_cents: row_opt_i64(row, "spend_cap_cents")?,
        spend_currency: row_opt_str(row, "spend_currency")?,
        enabled: row_bool(row, "enabled")?,
        worker_shell: row_bool(row, "worker_shell")?,
        created_at: row_i64(row, "created_at")?,
        updated_at: row_i64(row, "updated_at")?,
        session_scope: row_str(row, "session_scope")?,
        home_space: row_i64(row, "home_space")?,
        principal_kind: row_str(row, "principal_kind")?,
        reports_to: row_opt_str(row, "reports_to")?,
        budget_limit_cents: row_opt_i64(row, "budget_limit_cents")?,
        budget_spent_cents: row_i64(row, "budget_spent_cents")?,
        visibility_mode: row_str(row, "visibility_mode")?,
        escalation_policy: row_str(row, "escalation_policy")?,
        escalation_note: row_opt_str(row, "escalation_note")?,
        max_concurrent_threads: row_i32(row, "max_concurrent_threads")?,
        notification_mode: row_str(row, "notification_mode")?,
    })
}

fn validate_agent_row(row: &ConfiguredAgentRow) -> Result<(), PluginError> {
    if row.id.trim().is_empty() {
        return Err(PluginError::Storage("agent id cannot be empty".to_owned()));
    }
    if row.reports_to.as_deref() == Some(row.id.as_str()) {
        return Err(PluginError::Storage(format!(
            "agent '{}' cannot report to itself",
            row.id
        )));
    }
    if !(1..=32).contains(&row.max_concurrent_threads) {
        return Err(PluginError::Storage(format!(
            "max_concurrent_threads {} must be between 1 and 32",
            row.max_concurrent_threads
        )));
    }
    if row.budget_spent_cents < 0 {
        return Err(PluginError::Storage(format!(
            "budget_spent_cents {} cannot be negative",
            row.budget_spent_cents
        )));
    }
    if let Some(limit) = row.budget_limit_cents
        && limit < 0
    {
        return Err(PluginError::Storage(format!(
            "budget_limit_cents {limit} cannot be negative"
        )));
    }
    if let Some(cap) = row.spend_cap_cents
        && cap < 0
    {
        return Err(PluginError::Storage(format!(
            "spend_cap_cents {cap} cannot be negative"
        )));
    }
    Ok(())
}

impl AgentsStore {
    /// Lists every configured agent, with `"main"` first followed by ascending `name` and `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_agents(&self) -> Result<Vec<ConfiguredAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {CONFIGURED_AGENT_COLS} FROM plugin_agents_configured \
             ORDER BY CASE WHEN id = 'main' THEN 0 ELSE 1 END ASC, name ASC, id ASC"
        );
        let rows = self.handle.query(&sql, Vec::new()).await?;
        rows.iter().map(decode_configured_agent).collect()
    }

    /// Lists every configured agent belonging to `space_id`, with `"main"` first followed by
    /// ascending `name` and `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_agents_in_space(
        &self,
        space_id: i64,
    ) -> Result<Vec<ConfiguredAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {CONFIGURED_AGENT_COLS} FROM plugin_agents_configured \
             WHERE home_space = ? \
             ORDER BY CASE WHEN id = 'main' THEN 0 ELSE 1 END ASC, name ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(space_id)])
            .await?;
        rows.iter().map(decode_configured_agent).collect()
    }

    /// Fetches a single configured agent by `id`, or `None` if absent.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn get_agent(&self, id: &str) -> Result<Option<ConfiguredAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {CONFIGURED_AGENT_COLS} FROM plugin_agents_configured WHERE id = ? LIMIT 1"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(id.to_owned())])
            .await?;
        rows.first().map(decode_configured_agent).transpose()
    }

    /// Fetches the configured agent owning `dm_room_id = room_id`, or `None` if absent.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn get_by_dm_room(
        &self,
        room_id: i64,
    ) -> Result<Option<ConfiguredAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {CONFIGURED_AGENT_COLS} FROM plugin_agents_configured \
             WHERE dm_room_id = ? LIMIT 1"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(room_id)])
            .await?;
        rows.first().map(decode_configured_agent).transpose()
    }

    /// Inserts or updates a configured agent row without using `ON CONFLICT`.
    ///
    /// When updating an existing row, `created_at` is preserved from the stored row while all
    /// mutable columns are overwritten from `row`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if validation fails or `SQLite` rejects the write (for
    /// example on a duplicate `dm_room_id`).
    pub async fn upsert_agent(&self, row: &ConfiguredAgentRow) -> Result<(), PluginError> {
        validate_agent_row(row)?;

        let update_sql = "UPDATE plugin_agents_configured SET \
             name = ?, role = ?, avatar = ?, accent = ?, persona = ?, principal = ?, \
             dm_room_id = ?, project_id = ?, spend_cap_cents = ?, spend_currency = ?, \
             enabled = ?, worker_shell = ?, updated_at = ?, session_scope = ?, \
             home_space = ?, principal_kind = ?, reports_to = ?, budget_limit_cents = ?, \
             budget_spent_cents = ?, visibility_mode = ?, escalation_policy = ?, \
             escalation_note = ?, max_concurrent_threads = ?, notification_mode = ? \
             WHERE id = ?";
        let update_params = vec![
            SqlParam::Text(row.name.clone()),
            opt_text_param(row.role.as_deref()),
            opt_text_param(row.avatar.as_deref()),
            opt_text_param(row.accent.as_deref()),
            opt_text_param(row.persona.as_deref()),
            SqlParam::Text(row.principal.clone()),
            opt_i64_param(row.dm_room_id),
            opt_i64_param(row.project_id),
            opt_i64_param(row.spend_cap_cents),
            opt_text_param(row.spend_currency.as_deref()),
            SqlParam::Integer(i64::from(row.enabled)),
            SqlParam::Integer(i64::from(row.worker_shell)),
            SqlParam::Integer(row.updated_at),
            SqlParam::Text(row.session_scope.clone()),
            SqlParam::Integer(row.home_space),
            SqlParam::Text(row.principal_kind.clone()),
            opt_text_param(row.reports_to.as_deref()),
            opt_i64_param(row.budget_limit_cents),
            SqlParam::Integer(row.budget_spent_cents),
            SqlParam::Text(row.visibility_mode.clone()),
            SqlParam::Text(row.escalation_policy.clone()),
            opt_text_param(row.escalation_note.as_deref()),
            SqlParam::Integer(i64::from(row.max_concurrent_threads)),
            SqlParam::Text(row.notification_mode.clone()),
            SqlParam::Text(row.id.clone()),
        ];

        let updated = self.handle.execute(update_sql, update_params).await?;
        if updated > 0 {
            return Ok(());
        }

        let insert_sql = format!(
            "INSERT INTO plugin_agents_configured ({CONFIGURED_AGENT_COLS}) VALUES (\
             ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        let insert_params = vec![
            SqlParam::Text(row.id.clone()),
            SqlParam::Text(row.name.clone()),
            opt_text_param(row.role.as_deref()),
            opt_text_param(row.avatar.as_deref()),
            opt_text_param(row.accent.as_deref()),
            opt_text_param(row.persona.as_deref()),
            SqlParam::Text(row.principal.clone()),
            opt_i64_param(row.dm_room_id),
            opt_i64_param(row.project_id),
            opt_i64_param(row.spend_cap_cents),
            opt_text_param(row.spend_currency.as_deref()),
            SqlParam::Integer(i64::from(row.enabled)),
            SqlParam::Integer(i64::from(row.worker_shell)),
            SqlParam::Integer(row.created_at),
            SqlParam::Integer(row.updated_at),
            SqlParam::Text(row.session_scope.clone()),
            SqlParam::Integer(row.home_space),
            SqlParam::Text(row.principal_kind.clone()),
            opt_text_param(row.reports_to.as_deref()),
            opt_i64_param(row.budget_limit_cents),
            SqlParam::Integer(row.budget_spent_cents),
            SqlParam::Text(row.visibility_mode.clone()),
            SqlParam::Text(row.escalation_policy.clone()),
            opt_text_param(row.escalation_note.as_deref()),
            SqlParam::Integer(i64::from(row.max_concurrent_threads)),
            SqlParam::Text(row.notification_mode.clone()),
        ];

        self.handle.execute(&insert_sql, insert_params).await?;
        Ok(())
    }

    /// Deletes the agent `id` and cleans its dependent rows across `plugin_agents_channels`,
    /// `plugin_agents_tools`, `plugin_agents_accounts`, `plugin_agents_threads`,
    /// `plugin_agents_cursors`, `plugin_agents_spend`, and `plugin_agents_scope_roster`.
    ///
    /// Returns `Ok(true)` if the agent existed and was removed, or `Ok(false)` if no such agent
    /// existed.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] when `id == "main"`, when direct reports still reference
    /// `id` via `reports_to`, or when any `SQLite` statement fails.
    pub async fn delete_agent(&self, id: &str) -> Result<bool, PluginError> {
        if id == "main" {
            return Err(PluginError::Storage(
                "cannot delete default agent 'main'".to_owned(),
            ));
        }

        let report_rows = self
            .handle
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_agents_configured WHERE reports_to = ?",
                vec![SqlParam::Text(id.to_owned())],
            )
            .await?;
        let direct_reports = match report_rows.first() {
            Some(row) => row_u64(row, "cnt")?,
            None => 0,
        };
        if direct_reports > 0 {
            return Err(PluginError::Storage(format!(
                "agent '{id}' still has {direct_reports} direct report(s); reassign them first"
            )));
        }

        if self.get_agent(id).await?.is_none() {
            return Ok(false);
        }

        let agent_param = || vec![SqlParam::Text(id.to_owned())];
        for sql in [
            "DELETE FROM plugin_agents_channels WHERE agent_id = ?",
            "DELETE FROM plugin_agents_tools WHERE agent_id = ?",
            "DELETE FROM plugin_agents_accounts WHERE agent_id = ?",
            "DELETE FROM plugin_agents_threads WHERE agent_id = ?",
            "DELETE FROM plugin_agents_cursors WHERE agent = ?",
            "DELETE FROM plugin_agents_spend WHERE agent_id = ?",
            "DELETE FROM plugin_agents_scope_roster WHERE agent = ?",
        ] {
            self.handle.execute(sql, agent_param()).await?;
        }

        let deleted = self
            .handle
            .execute(
                "DELETE FROM plugin_agents_configured WHERE id = ?",
                agent_param(),
            )
            .await?;
        Ok(deleted > 0)
    }

    /// Updates an agent's `dm_room_id` using the current wall-clock timestamp.
    ///
    /// Returns `Ok(true)` if the agent row existed and was updated.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if updating fails (including unique `dm_room_id` conflicts).
    pub async fn set_dm_room(&self, id: &str, room_id: Option<i64>) -> Result<bool, PluginError> {
        let now_ms = Timestamp::now().as_millisecond();
        self.set_dm_room_at(id, room_id, now_ms).await
    }

    /// Updates an agent's `dm_room_id` with an explicit `updated_at` timestamp (epoch ms).
    ///
    /// Returns `Ok(true)` if the agent row existed and was updated.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if updating fails.
    pub async fn set_dm_room_at(
        &self,
        id: &str,
        room_id: Option<i64>,
        updated_at: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_configured SET dm_room_id = ?, updated_at = ? WHERE id = ?",
                vec![
                    opt_i64_param(room_id),
                    SqlParam::Integer(updated_at),
                    SqlParam::Text(id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Lists all configured agents whose `reports_to` equals `manager_id`, ordered by ascending
    /// `name` and `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn list_direct_reports(
        &self,
        manager_id: &str,
    ) -> Result<Vec<ConfiguredAgentRow>, PluginError> {
        let sql = format!(
            "SELECT {CONFIGURED_AGENT_COLS} FROM plugin_agents_configured \
             WHERE reports_to = ? ORDER BY name ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(manager_id.to_owned())])
            .await?;
        rows.iter().map(decode_configured_agent).collect()
    }

    /// Applies a partial [`SupervisionPatch`] to agent `id`.
    ///
    /// Returns `Ok(true)` if the agent existed and was updated.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the patch violates supervision invariants (such as
    /// self-reporting, assigning a supervisor to `"main"`, negative budget limit, or out-of-range
    /// `max_concurrent_threads`) or if `SQLite` rejects the update.
    pub async fn update_supervision(
        &self,
        id: &str,
        patch: &SupervisionPatch,
        updated_at: i64,
    ) -> Result<bool, PluginError> {
        if let Some(Some(manager)) = &patch.reports_to {
            if manager == id {
                return Err(PluginError::Storage(format!(
                    "agent '{id}' cannot report to itself"
                )));
            }
            if id == "main" {
                return Err(PluginError::Storage(
                    "default agent 'main' cannot have a supervisor".to_owned(),
                ));
            }
        }
        if let Some(Some(limit)) = patch.budget_limit_cents
            && limit < 0
        {
            return Err(PluginError::Storage(format!(
                "budget_limit_cents {limit} cannot be negative"
            )));
        }
        if let Some(max_threads) = patch.max_concurrent_threads
            && !(1..=32).contains(&max_threads)
        {
            return Err(PluginError::Storage(format!(
                "max_concurrent_threads {max_threads} must be between 1 and 32"
            )));
        }

        let mut clauses: Vec<&'static str> = Vec::with_capacity(7);
        let mut params: Vec<SqlParam> = Vec::with_capacity(8);

        if let Some(reports_to) = &patch.reports_to {
            clauses.push("reports_to = ?");
            params.push(opt_text_param(reports_to.as_deref()));
        }
        if let Some(budget_limit_cents) = patch.budget_limit_cents {
            clauses.push("budget_limit_cents = ?");
            params.push(opt_i64_param(budget_limit_cents));
        }
        if let Some(visibility_mode) = &patch.visibility_mode {
            clauses.push("visibility_mode = ?");
            params.push(SqlParam::Text(visibility_mode.clone()));
        }
        if let Some(escalation_policy) = &patch.escalation_policy {
            clauses.push("escalation_policy = ?");
            params.push(SqlParam::Text(escalation_policy.clone()));
        }
        if let Some(escalation_note) = &patch.escalation_note {
            clauses.push("escalation_note = ?");
            params.push(opt_text_param(escalation_note.as_deref()));
        }
        if let Some(max_concurrent_threads) = patch.max_concurrent_threads {
            clauses.push("max_concurrent_threads = ?");
            params.push(SqlParam::Integer(i64::from(max_concurrent_threads)));
        }

        clauses.push("updated_at = ?");
        params.push(SqlParam::Integer(updated_at));
        params.push(SqlParam::Text(id.to_owned()));

        let sql = format!(
            "UPDATE plugin_agents_configured SET {} WHERE id = ?",
            clauses.join(", ")
        );
        let affected = self.handle.execute(&sql, params).await?;
        Ok(affected > 0)
    }

    /// Updates an agent's persisted `session_scope` (`"per_channel"` or `"per_agent"`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if updating fails.
    pub async fn set_session_scope(
        &self,
        id: &str,
        session_scope: &str,
        updated_at: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_configured SET session_scope = ?, updated_at = ? WHERE id = ?",
                vec![
                    SqlParam::Text(session_scope.to_owned()),
                    SqlParam::Integer(updated_at),
                    SqlParam::Text(id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Updates an agent's `avatar` and `accent` appearance fields.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if updating fails.
    pub async fn set_appearance(
        &self,
        id: &str,
        avatar: Option<&str>,
        accent: Option<&str>,
        updated_at: i64,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "UPDATE plugin_agents_configured SET avatar = ?, accent = ?, updated_at = ? WHERE id = ?",
                vec![
                    opt_text_param(avatar),
                    opt_text_param(accent),
                    SqlParam::Integer(updated_at),
                    SqlParam::Text(id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Records a payment spend entry in `plugin_agents_spend`, idempotently keyed by `request_id`.
    ///
    /// Returns `Ok(true)` if a new spend row was inserted, or `Ok(false)` if `request_id` was
    /// already recorded.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if `amount_cents` is negative or the insert fails.
    pub async fn record_spend(
        &self,
        agent_id: &str,
        request_id: i64,
        amount_cents: i64,
        month: &str,
        at: i64,
    ) -> Result<bool, PluginError> {
        if amount_cents < 0 {
            return Err(PluginError::Storage(format!(
                "spend amount_cents {amount_cents} cannot be negative"
            )));
        }
        let inserted = self
            .handle
            .execute(
                "INSERT OR IGNORE INTO plugin_agents_spend \
                 (agent_id, request_id, amount_cents, month, at) \
                 VALUES (?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(agent_id.to_owned()),
                    SqlParam::Integer(request_id),
                    SqlParam::Integer(amount_cents),
                    SqlParam::Text(month.to_owned()),
                    SqlParam::Integer(at),
                ],
            )
            .await?;
        Ok(inserted > 0)
    }

    /// Sums recorded spend in cents for `agent_id` in billing `month` (`YYYY-MM`).
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or decoding fails.
    pub async fn monthly_spend_cents(
        &self,
        agent_id: &str,
        month: &str,
    ) -> Result<i64, PluginError> {
        let rows = self
            .handle
            .query(
                "SELECT COALESCE(SUM(amount_cents), 0) AS total \
                 FROM plugin_agents_spend WHERE agent_id = ? AND month = ?",
                vec![
                    SqlParam::Text(agent_id.to_owned()),
                    SqlParam::Text(month.to_owned()),
                ],
            )
            .await?;
        match rows.first() {
            Some(row) => row_i64(row, "total"),
            None => Ok(0),
        }
    }

    /// Computes live aggregate counts across configured agents, active delegation groups, and
    /// scope roster memberships.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if any summary query or row decode fails.
    pub async fn summary(&self) -> Result<AgentsSummarySnapshot, PluginError> {
        let agent_rows = self
            .handle
            .query(
                "SELECT COUNT(*) AS total_agents, \
                 COALESCE(SUM(CASE WHEN enabled <> 0 THEN 1 ELSE 0 END), 0) AS enabled_agents \
                 FROM plugin_agents_configured",
                Vec::new(),
            )
            .await?;
        let (total_agents, enabled_agents) = match agent_rows.first() {
            Some(row) => (
                row_u64(row, "total_agents")?,
                row_u64(row, "enabled_agents")?,
            ),
            None => (0, 0),
        };

        let group_rows = self
            .handle
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_agents_delegation_groups \
                 WHERE closed_at IS NULL",
                Vec::new(),
            )
            .await?;
        let active_delegation_groups = match group_rows.first() {
            Some(row) => row_u64(row, "cnt")?,
            None => 0,
        };

        let roster_rows = self
            .handle
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_agents_scope_roster",
                Vec::new(),
            )
            .await?;
        let scope_memberships = match roster_rows.first() {
            Some(row) => row_u64(row, "cnt")?,
            None => 0,
        };

        Ok(AgentsSummarySnapshot {
            total_agents,
            enabled_agents,
            active_delegation_groups,
            scope_memberships,
        })
    }
}
