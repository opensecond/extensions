//! CRUD operations over `plugin_tasks_work_assignments`, `plugin_tasks_work_evidence`,
//! `plugin_tasks_work_checks`, `plugin_tasks_work_relations`, and `plugin_tasks_work_events`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{TasksStore, row_bool, row_i64, row_opt_i64, row_opt_str, row_str};

const ASSIGNMENT_COLS: &str = "\
    id, thread_id, principal_kind, agent_id, role, assigned_by, assigned_at_ms";

const EVIDENCE_COLS: &str = "\
    id, thread_id, kind, external_uri, external_id, commit_sha, state, trust_level, \
    source_plugin, payload_json, observed_at_ms, updated_at_ms";

const CHECK_COLS: &str = "\
    id, thread_id, kind, label, target_ref, required, status, satisfied_by_evidence_id, \
    satisfied_by_actor_kind, satisfied_by_actor_id, satisfied_at_ms, waive_reason, \
    created_at_ms, updated_at_ms";

const RELATION_COLS: &str = "\
    id, from_thread_id, to_thread_id, kind, note, created_by, created_at_ms";

const EVENT_COLS: &str = "\
    id, thread_id, kind, from_status, to_status, actor_kind, actor_id, reason, \
    evidence_id, payload_json, idempotency_key, at_ms";

/// Row representation of `plugin_tasks_work_assignments`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkAssignmentRow {
    /// Autoincrement assignment identifier.
    pub id: i64,
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Assigned principal kind (`agent`, `user`, etc.).
    pub principal_kind: String,
    /// Optional agent identifier when `principal_kind` is `"agent"`.
    pub agent_id: Option<String>,
    /// Assignment role (`owner`, `executor`, `reviewer`, etc.).
    pub role: String,
    /// Optional actor who created the assignment.
    pub assigned_by: Option<String>,
    /// Timestamp (ms) when assigned.
    pub assigned_at_ms: i64,
}

/// Input payload for [`TasksStore::upsert_assignment`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewWorkAssignment {
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Assigned principal kind.
    pub principal_kind: String,
    /// Optional agent identifier.
    pub agent_id: Option<String>,
    /// Assignment role.
    pub role: String,
    /// Optional assigner identifier.
    pub assigned_by: Option<String>,
    /// Assignment timestamp (ms).
    pub assigned_at_ms: i64,
}

/// Row representation of `plugin_tasks_work_evidence`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkEvidenceRow {
    /// Autoincrement evidence identifier.
    pub id: i64,
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Evidence kind (`pr`, `commit`, `check_run`, `deploy`, etc.).
    pub kind: String,
    /// External URI uniquely identifying the evidence within `thread_id`.
    pub external_uri: String,
    /// Optional provider-native external identifier.
    pub external_id: Option<String>,
    /// Optional associated Git commit SHA.
    pub commit_sha: Option<String>,
    /// Observed state (`open`, `merged`, `passed`, `failed`, etc.).
    pub state: String,
    /// Trust level (`verified`, `self_reported`, etc.).
    pub trust_level: String,
    /// Source plugin identifier.
    pub source_plugin: String,
    /// Serialized `JSON` payload.
    pub payload_json: String,
    /// Initial observation timestamp (ms).
    pub observed_at_ms: i64,
    /// Last update timestamp (ms).
    pub updated_at_ms: i64,
}

/// Input payload for [`TasksStore::upsert_evidence`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewWorkEvidence {
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Evidence kind.
    pub kind: String,
    /// External URI.
    pub external_uri: String,
    /// Optional external identifier.
    pub external_id: Option<String>,
    /// Optional Git commit SHA.
    pub commit_sha: Option<String>,
    /// Observed state.
    pub state: String,
    /// Trust level.
    pub trust_level: String,
    /// Source plugin identifier.
    pub source_plugin: String,
    /// Serialized `JSON` payload (defaults to `"{}"`).
    pub payload_json: String,
    /// Observation timestamp (ms).
    pub observed_at_ms: i64,
    /// Last update timestamp (ms).
    pub updated_at_ms: i64,
}

/// Row representation of `plugin_tasks_work_checks`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkCheckRow {
    /// Autoincrement check identifier.
    pub id: i64,
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Check kind (`ci`, `review`, `manual`, etc.).
    pub kind: String,
    /// Human-readable label.
    pub label: String,
    /// Optional target reference (e.g., workflow or command).
    pub target_ref: Option<String>,
    /// Whether this check is required for closure.
    pub required: bool,
    /// Check status (`pending`, `passed`, `failed`, `waived`).
    pub status: String,
    /// Optional evidence row identifier that satisfied this check.
    pub satisfied_by_evidence_id: Option<i64>,
    /// Optional actor kind that satisfied or waived this check.
    pub satisfied_by_actor_kind: Option<String>,
    /// Optional actor identifier that satisfied or waived this check.
    pub satisfied_by_actor_id: Option<String>,
    /// Optional satisfaction timestamp (ms).
    pub satisfied_at_ms: Option<i64>,
    /// Optional waiver justification.
    pub waive_reason: Option<String>,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
    /// Last update timestamp (ms).
    pub updated_at_ms: i64,
}

/// Input payload for [`TasksStore::add_check`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewWorkCheck {
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Check kind.
    pub kind: String,
    /// Human-readable label.
    pub label: String,
    /// Optional target reference.
    pub target_ref: Option<String>,
    /// Whether required (defaults to `true`).
    pub required: bool,
    /// Initial status (defaults to `"pending"`).
    pub status: String,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
    /// Last update timestamp (ms).
    pub updated_at_ms: i64,
}

impl Default for NewWorkCheck {
    fn default() -> Self {
        Self {
            thread_id: 0,
            kind: String::new(),
            label: String::new(),
            target_ref: None,
            required: true,
            status: "pending".to_owned(),
            created_at_ms: 0,
            updated_at_ms: 0,
        }
    }
}

/// Partial update payload for [`TasksStore::update_check`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct WorkCheckPatch {
    /// Updated label.
    pub label: Option<String>,
    /// Updated target reference.
    pub target_ref: Option<Option<String>>,
    /// Updated required flag.
    pub required: Option<bool>,
    /// Updated status.
    pub status: Option<String>,
    /// Updated satisfying evidence identifier.
    pub satisfied_by_evidence_id: Option<Option<i64>>,
    /// Updated satisfying actor kind.
    pub satisfied_by_actor_kind: Option<Option<String>>,
    /// Updated satisfying actor identifier.
    pub satisfied_by_actor_id: Option<Option<String>>,
    /// Updated satisfaction timestamp (ms).
    pub satisfied_at_ms: Option<Option<i64>>,
    /// Updated waiver reason.
    pub waive_reason: Option<Option<String>>,
    /// Modification timestamp (ms).
    pub updated_at_ms: i64,
}

/// Row representation of `plugin_tasks_work_relations`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkRelationRow {
    /// Autoincrement relation identifier.
    pub id: i64,
    /// Source thread room identifier.
    pub from_thread_id: i64,
    /// Target thread room identifier.
    pub to_thread_id: i64,
    /// Relation kind (`blocks`, `duplicates`, `relates_to`, etc.).
    pub kind: String,
    /// Optional explanatory note.
    pub note: Option<String>,
    /// Actor who created the relation.
    pub created_by: String,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
}

/// Input payload for [`TasksStore::add_relation`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewWorkRelation {
    /// Source thread room identifier.
    pub from_thread_id: i64,
    /// Target thread room identifier.
    pub to_thread_id: i64,
    /// Relation kind.
    pub kind: String,
    /// Optional explanatory note.
    pub note: Option<String>,
    /// Actor who created the relation.
    pub created_by: String,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
}

/// Row representation of `plugin_tasks_work_events`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkEventRow {
    /// Autoincrement event identifier.
    pub id: i64,
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Event kind (`transition`, `check_updated`, `evidence_added`, etc.).
    pub kind: String,
    /// Optional previous work status.
    pub from_status: Option<String>,
    /// Optional new work status.
    pub to_status: Option<String>,
    /// Actor kind (`agent`, `user`, `system`, etc.).
    pub actor_kind: String,
    /// Optional actor identifier.
    pub actor_id: Option<String>,
    /// Optional human-readable reason.
    pub reason: Option<String>,
    /// Optional linked evidence identifier.
    pub evidence_id: Option<i64>,
    /// Serialized `JSON` payload.
    pub payload_json: String,
    /// Optional unique idempotency key for deduplication.
    pub idempotency_key: Option<String>,
    /// Event timestamp (ms).
    pub at_ms: i64,
}

/// Input payload for [`TasksStore::append_event`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewWorkEvent {
    /// Owning work thread room identifier.
    pub thread_id: i64,
    /// Event kind.
    pub kind: String,
    /// Optional previous status.
    pub from_status: Option<String>,
    /// Optional next status.
    pub to_status: Option<String>,
    /// Actor kind.
    pub actor_kind: String,
    /// Optional actor identifier.
    pub actor_id: Option<String>,
    /// Optional reason.
    pub reason: Option<String>,
    /// Optional linked evidence identifier.
    pub evidence_id: Option<i64>,
    /// Serialized `JSON` payload (empty string defaults to `"{}"`).
    pub payload_json: String,
    /// Optional idempotency key.
    pub idempotency_key: Option<String>,
    /// Event timestamp (ms).
    pub at_ms: i64,
}

impl TasksStore {
    /// Inserts or updates a work assignment keyed by `(thread_id, role, principal_kind, agent_id)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or mutating `plugin_tasks_work_assignments`
    /// fails.
    pub async fn upsert_assignment(
        &self,
        input: &NewWorkAssignment,
    ) -> Result<WorkAssignmentRow, PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT id FROM plugin_tasks_work_assignments \
                 WHERE thread_id = ? AND role = ? AND principal_kind = ? AND agent_id IS ?",
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Text(input.role.clone()),
                    SqlParam::Text(input.principal_kind.clone()),
                    SqlParam::from(input.agent_id.clone()),
                ],
            )
            .await?;

        if let Some(row) = existing.first() {
            let id = row_i64(row, "id")?;
            let sql = format!(
                "UPDATE plugin_tasks_work_assignments \
                 SET assigned_by = ?, assigned_at_ms = ? \
                 WHERE id = ? RETURNING {ASSIGNMENT_COLS}"
            );
            let rows = self
                .handle
                .query(
                    &sql,
                    vec![
                        SqlParam::from(input.assigned_by.clone()),
                        SqlParam::Integer(input.assigned_at_ms),
                        SqlParam::Integer(id),
                    ],
                )
                .await?;
            let Some(updated) = rows.first() else {
                return Err(PluginError::Storage(
                    "update plugin_tasks_work_assignments returned no row".to_owned(),
                ));
            };
            return decode_assignment(updated);
        }

        let sql = format!(
            "INSERT INTO plugin_tasks_work_assignments \
             (thread_id, principal_kind, agent_id, role, assigned_by, assigned_at_ms) \
             VALUES (?, ?, ?, ?, ?, ?) RETURNING {ASSIGNMENT_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Text(input.principal_kind.clone()),
                    SqlParam::from(input.agent_id.clone()),
                    SqlParam::Text(input.role.clone()),
                    SqlParam::from(input.assigned_by.clone()),
                    SqlParam::Integer(input.assigned_at_ms),
                ],
            )
            .await?;
        let Some(inserted) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_work_assignments returned no row".to_owned(),
            ));
        };
        decode_assignment(inserted)
    }

    /// Removes a work assignment matching `(thread_id, role, principal_kind, agent_id)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn remove_assignment(
        &self,
        thread_id: i64,
        role: &str,
        principal_kind: &str,
        agent_id: Option<&str>,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_work_assignments \
                 WHERE thread_id = ? AND role = ? AND principal_kind = ? AND agent_id IS ?",
                vec![
                    SqlParam::Integer(thread_id),
                    SqlParam::Text(role.to_owned()),
                    SqlParam::Text(principal_kind.to_owned()),
                    SqlParam::from(agent_id.map(ToOwned::to_owned)),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Lists all work assignments for `thread_id`, ordered by `assigned_at_ms ASC, id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_assignments(
        &self,
        thread_id: i64,
    ) -> Result<Vec<WorkAssignmentRow>, PluginError> {
        let sql = format!(
            "SELECT {ASSIGNMENT_COLS} FROM plugin_tasks_work_assignments \
             WHERE thread_id = ? ORDER BY assigned_at_ms ASC, id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(thread_id)])
            .await?;
        rows.iter().map(decode_assignment).collect()
    }

    /// Inserts or updates a work evidence record keyed by `(thread_id, external_uri)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or mutating `plugin_tasks_work_evidence` fails.
    pub async fn upsert_evidence(
        &self,
        input: &NewWorkEvidence,
    ) -> Result<WorkEvidenceRow, PluginError> {
        let payload = if input.payload_json.is_empty() {
            "{}".to_owned()
        } else {
            input.payload_json.clone()
        };

        let existing = self
            .handle
            .query(
                "SELECT id FROM plugin_tasks_work_evidence \
                 WHERE thread_id = ? AND external_uri = ?",
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Text(input.external_uri.clone()),
                ],
            )
            .await?;

        if let Some(row) = existing.first() {
            let id = row_i64(row, "id")?;
            let sql = format!(
                "UPDATE plugin_tasks_work_evidence \
                 SET kind = ?, external_id = ?, commit_sha = ?, state = ?, trust_level = ?, \
                     source_plugin = ?, payload_json = ?, updated_at_ms = ? \
                 WHERE id = ? RETURNING {EVIDENCE_COLS}"
            );
            let rows = self
                .handle
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(input.kind.clone()),
                        SqlParam::from(input.external_id.clone()),
                        SqlParam::from(input.commit_sha.clone()),
                        SqlParam::Text(input.state.clone()),
                        SqlParam::Text(input.trust_level.clone()),
                        SqlParam::Text(input.source_plugin.clone()),
                        SqlParam::Text(payload),
                        SqlParam::Integer(input.updated_at_ms),
                        SqlParam::Integer(id),
                    ],
                )
                .await?;
            let Some(updated) = rows.first() else {
                return Err(PluginError::Storage(
                    "update plugin_tasks_work_evidence returned no row".to_owned(),
                ));
            };
            return decode_evidence(updated);
        }

        let sql = format!(
            "INSERT INTO plugin_tasks_work_evidence \
             (thread_id, kind, external_uri, external_id, commit_sha, state, trust_level, \
              source_plugin, payload_json, observed_at_ms, updated_at_ms) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING {EVIDENCE_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Text(input.kind.clone()),
                    SqlParam::Text(input.external_uri.clone()),
                    SqlParam::from(input.external_id.clone()),
                    SqlParam::from(input.commit_sha.clone()),
                    SqlParam::Text(input.state.clone()),
                    SqlParam::Text(input.trust_level.clone()),
                    SqlParam::Text(input.source_plugin.clone()),
                    SqlParam::Text(payload),
                    SqlParam::Integer(input.observed_at_ms),
                    SqlParam::Integer(input.updated_at_ms),
                ],
            )
            .await?;
        let Some(inserted) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_work_evidence returned no row".to_owned(),
            ));
        };
        decode_evidence(inserted)
    }

    /// Lists all evidence rows for `thread_id`, ordered by `updated_at_ms DESC, id DESC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_evidence(&self, thread_id: i64) -> Result<Vec<WorkEvidenceRow>, PluginError> {
        let sql = format!(
            "SELECT {EVIDENCE_COLS} FROM plugin_tasks_work_evidence \
             WHERE thread_id = ? ORDER BY updated_at_ms DESC, id DESC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(thread_id)])
            .await?;
        rows.iter().map(decode_evidence).collect()
    }

    /// Adds a check row to `plugin_tasks_work_checks` and returns the created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn add_check(&self, input: &NewWorkCheck) -> Result<WorkCheckRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_work_checks \
             (thread_id, kind, label, target_ref, required, status, created_at_ms, updated_at_ms) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING {CHECK_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Text(input.kind.clone()),
                    SqlParam::Text(input.label.clone()),
                    SqlParam::from(input.target_ref.clone()),
                    SqlParam::from(input.required),
                    SqlParam::Text(input.status.clone()),
                    SqlParam::Integer(input.created_at_ms),
                    SqlParam::Integer(input.updated_at_ms),
                ],
            )
            .await?;
        let Some(inserted) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_work_checks returned no row".to_owned(),
            ));
        };
        decode_check(inserted)
    }

    /// Applies `patch` to the work check identified by `id`, returning the updated row if present.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn update_check(
        &self,
        id: i64,
        patch: &WorkCheckPatch,
    ) -> Result<Option<WorkCheckRow>, PluginError> {
        let mut sets: Vec<&'static str> = vec!["updated_at_ms = ?"];
        let mut params: Vec<SqlParam> = vec![SqlParam::Integer(patch.updated_at_ms)];

        if let Some(label) = &patch.label {
            sets.push("label = ?");
            params.push(SqlParam::Text(label.clone()));
        }
        if let Some(target_ref) = &patch.target_ref {
            sets.push("target_ref = ?");
            params.push(SqlParam::from(target_ref.clone()));
        }
        if let Some(required) = patch.required {
            sets.push("required = ?");
            params.push(SqlParam::from(required));
        }
        if let Some(status) = &patch.status {
            sets.push("status = ?");
            params.push(SqlParam::Text(status.clone()));
        }
        if let Some(ev_id) = patch.satisfied_by_evidence_id {
            sets.push("satisfied_by_evidence_id = ?");
            params.push(SqlParam::from(ev_id));
        }
        if let Some(actor_kind) = &patch.satisfied_by_actor_kind {
            sets.push("satisfied_by_actor_kind = ?");
            params.push(SqlParam::from(actor_kind.clone()));
        }
        if let Some(actor_id) = &patch.satisfied_by_actor_id {
            sets.push("satisfied_by_actor_id = ?");
            params.push(SqlParam::from(actor_id.clone()));
        }
        if let Some(satisfied_at) = patch.satisfied_at_ms {
            sets.push("satisfied_at_ms = ?");
            params.push(SqlParam::from(satisfied_at));
        }
        if let Some(reason) = &patch.waive_reason {
            sets.push("waive_reason = ?");
            params.push(SqlParam::from(reason.clone()));
        }

        let sql = format!(
            "UPDATE plugin_tasks_work_checks SET {} WHERE id = ? RETURNING {CHECK_COLS}",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(id));
        let rows = self.handle.query(&sql, params).await?;
        rows.first().map(decode_check).transpose()
    }

    /// Deletes a work check by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_check(&self, id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_work_checks WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Lists all checks for `thread_id`, ordered by `id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_checks(&self, thread_id: i64) -> Result<Vec<WorkCheckRow>, PluginError> {
        let sql = format!(
            "SELECT {CHECK_COLS} FROM plugin_tasks_work_checks \
             WHERE thread_id = ? ORDER BY id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(thread_id)])
            .await?;
        rows.iter().map(decode_check).collect()
    }

    /// Inserts (or updates the note of an existing) relation between two threads.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or mutating `plugin_tasks_work_relations`
    /// fails.
    pub async fn add_relation(
        &self,
        input: &NewWorkRelation,
    ) -> Result<WorkRelationRow, PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT id FROM plugin_tasks_work_relations \
                 WHERE from_thread_id = ? AND to_thread_id = ? AND kind = ?",
                vec![
                    SqlParam::Integer(input.from_thread_id),
                    SqlParam::Integer(input.to_thread_id),
                    SqlParam::Text(input.kind.clone()),
                ],
            )
            .await?;

        if let Some(row) = existing.first() {
            let id = row_i64(row, "id")?;
            let sql = format!(
                "UPDATE plugin_tasks_work_relations SET note = ? WHERE id = ? RETURNING {RELATION_COLS}"
            );
            let rows = self
                .handle
                .query(
                    &sql,
                    vec![SqlParam::from(input.note.clone()), SqlParam::Integer(id)],
                )
                .await?;
            let Some(updated) = rows.first() else {
                return Err(PluginError::Storage(
                    "update plugin_tasks_work_relations returned no row".to_owned(),
                ));
            };
            return decode_relation(updated);
        }

        let sql = format!(
            "INSERT INTO plugin_tasks_work_relations \
             (from_thread_id, to_thread_id, kind, note, created_by, created_at_ms) \
             VALUES (?, ?, ?, ?, ?, ?) RETURNING {RELATION_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.from_thread_id),
                    SqlParam::Integer(input.to_thread_id),
                    SqlParam::Text(input.kind.clone()),
                    SqlParam::from(input.note.clone()),
                    SqlParam::Text(input.created_by.clone()),
                    SqlParam::Integer(input.created_at_ms),
                ],
            )
            .await?;
        let Some(inserted) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_work_relations returned no row".to_owned(),
            ));
        };
        decode_relation(inserted)
    }

    /// Removes a relation identified by `(from_thread_id, to_thread_id, kind)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn remove_relation(
        &self,
        from_thread_id: i64,
        to_thread_id: i64,
        kind: &str,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_work_relations \
                 WHERE from_thread_id = ? AND to_thread_id = ? AND kind = ?",
                vec![
                    SqlParam::Integer(from_thread_id),
                    SqlParam::Integer(to_thread_id),
                    SqlParam::Text(kind.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Lists all relations where `thread_id` is either `from_thread_id` or `to_thread_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_relations(
        &self,
        thread_id: i64,
    ) -> Result<Vec<WorkRelationRow>, PluginError> {
        let sql = format!(
            "SELECT {RELATION_COLS} FROM plugin_tasks_work_relations \
             WHERE from_thread_id = ? OR to_thread_id = ? \
             ORDER BY created_at_ms ASC, id ASC"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![SqlParam::Integer(thread_id), SqlParam::Integer(thread_id)],
            )
            .await?;
        rows.iter().map(decode_relation).collect()
    }

    /// Appends an event to `plugin_tasks_work_events`, returning the existing row unchanged if
    /// `input.idempotency_key` has already been recorded.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the lookup, insert, or decode fails.
    pub async fn append_event(&self, input: &NewWorkEvent) -> Result<WorkEventRow, PluginError> {
        if let Some(key) = &input.idempotency_key {
            let check_sql = format!(
                "SELECT {EVENT_COLS} FROM plugin_tasks_work_events WHERE idempotency_key = ?"
            );
            let existing = self
                .handle
                .query(&check_sql, vec![SqlParam::Text(key.clone())])
                .await?;
            if let Some(row) = existing.first() {
                return decode_event(row);
            }
        }

        let payload = if input.payload_json.is_empty() {
            "{}".to_owned()
        } else {
            input.payload_json.clone()
        };

        let sql = format!(
            "INSERT INTO plugin_tasks_work_events \
             (thread_id, kind, from_status, to_status, actor_kind, actor_id, reason, \
              evidence_id, payload_json, idempotency_key, at_ms) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING {EVENT_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.thread_id),
                    SqlParam::Text(input.kind.clone()),
                    SqlParam::from(input.from_status.clone()),
                    SqlParam::from(input.to_status.clone()),
                    SqlParam::Text(input.actor_kind.clone()),
                    SqlParam::from(input.actor_id.clone()),
                    SqlParam::from(input.reason.clone()),
                    SqlParam::from(input.evidence_id),
                    SqlParam::Text(payload),
                    SqlParam::from(input.idempotency_key.clone()),
                    SqlParam::Integer(input.at_ms),
                ],
            )
            .await?;
        let Some(inserted) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_work_events returned no row".to_owned(),
            ));
        };
        decode_event(inserted)
    }

    /// Lists events for `thread_id`, newest first (`at_ms DESC, id DESC`), with an optional row
    /// `limit`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_events(
        &self,
        thread_id: i64,
        limit: Option<u64>,
    ) -> Result<Vec<WorkEventRow>, PluginError> {
        let mut params = vec![SqlParam::Integer(thread_id)];
        let sql = if let Some(max) = limit {
            let capped = i64::try_from(max).unwrap_or(i64::MAX);
            params.push(SqlParam::Integer(capped));
            format!(
                "SELECT {EVENT_COLS} FROM plugin_tasks_work_events \
                 WHERE thread_id = ? ORDER BY at_ms DESC, id DESC LIMIT ?"
            )
        } else {
            format!(
                "SELECT {EVENT_COLS} FROM plugin_tasks_work_events \
                 WHERE thread_id = ? ORDER BY at_ms DESC, id DESC"
            )
        };
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_event).collect()
    }

    /// Updates `work_status`, `closure_kind`, and `updated` on `plugin_tasks_thread_work`.
    ///
    /// When `work_status == "done"`, also populates `first_done_at` if it is not yet set.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update fails.
    pub async fn set_work_status(
        &self,
        room_id: i64,
        work_status: &str,
        closure_kind: Option<&str>,
        updated_ms: i64,
    ) -> Result<bool, PluginError> {
        let affected = if work_status == "done" {
            self.handle
                .execute(
                    "UPDATE plugin_tasks_thread_work \
                     SET work_status = ?, closure_kind = ?, updated = ?, \
                         first_done_at = COALESCE(first_done_at, ?) \
                     WHERE room_id = ?",
                    vec![
                        SqlParam::Text(work_status.to_owned()),
                        SqlParam::from(closure_kind.map(ToOwned::to_owned)),
                        SqlParam::Integer(updated_ms),
                        SqlParam::Integer(updated_ms),
                        SqlParam::Integer(room_id),
                    ],
                )
                .await?
        } else {
            self.handle
                .execute(
                    "UPDATE plugin_tasks_thread_work \
                     SET work_status = ?, closure_kind = ?, updated = ? \
                     WHERE room_id = ?",
                    vec![
                        SqlParam::Text(work_status.to_owned()),
                        SqlParam::from(closure_kind.map(ToOwned::to_owned)),
                        SqlParam::Integer(updated_ms),
                        SqlParam::Integer(room_id),
                    ],
                )
                .await?
        };
        Ok(affected > 0)
    }
}

fn decode_assignment(row: &SqlRow) -> Result<WorkAssignmentRow, PluginError> {
    Ok(WorkAssignmentRow {
        id: row_i64(row, "id")?,
        thread_id: row_i64(row, "thread_id")?,
        principal_kind: row_str(row, "principal_kind")?,
        agent_id: row_opt_str(row, "agent_id")?,
        role: row_str(row, "role")?,
        assigned_by: row_opt_str(row, "assigned_by")?,
        assigned_at_ms: row_i64(row, "assigned_at_ms")?,
    })
}

fn decode_evidence(row: &SqlRow) -> Result<WorkEvidenceRow, PluginError> {
    Ok(WorkEvidenceRow {
        id: row_i64(row, "id")?,
        thread_id: row_i64(row, "thread_id")?,
        kind: row_str(row, "kind")?,
        external_uri: row_str(row, "external_uri")?,
        external_id: row_opt_str(row, "external_id")?,
        commit_sha: row_opt_str(row, "commit_sha")?,
        state: row_str(row, "state")?,
        trust_level: row_str(row, "trust_level")?,
        source_plugin: row_str(row, "source_plugin")?,
        payload_json: row_str(row, "payload_json")?,
        observed_at_ms: row_i64(row, "observed_at_ms")?,
        updated_at_ms: row_i64(row, "updated_at_ms")?,
    })
}

fn decode_check(row: &SqlRow) -> Result<WorkCheckRow, PluginError> {
    Ok(WorkCheckRow {
        id: row_i64(row, "id")?,
        thread_id: row_i64(row, "thread_id")?,
        kind: row_str(row, "kind")?,
        label: row_str(row, "label")?,
        target_ref: row_opt_str(row, "target_ref")?,
        required: row_bool(row, "required")?,
        status: row_str(row, "status")?,
        satisfied_by_evidence_id: row_opt_i64(row, "satisfied_by_evidence_id")?,
        satisfied_by_actor_kind: row_opt_str(row, "satisfied_by_actor_kind")?,
        satisfied_by_actor_id: row_opt_str(row, "satisfied_by_actor_id")?,
        satisfied_at_ms: row_opt_i64(row, "satisfied_at_ms")?,
        waive_reason: row_opt_str(row, "waive_reason")?,
        created_at_ms: row_i64(row, "created_at_ms")?,
        updated_at_ms: row_i64(row, "updated_at_ms")?,
    })
}

fn decode_relation(row: &SqlRow) -> Result<WorkRelationRow, PluginError> {
    Ok(WorkRelationRow {
        id: row_i64(row, "id")?,
        from_thread_id: row_i64(row, "from_thread_id")?,
        to_thread_id: row_i64(row, "to_thread_id")?,
        kind: row_str(row, "kind")?,
        note: row_opt_str(row, "note")?,
        created_by: row_str(row, "created_by")?,
        created_at_ms: row_i64(row, "created_at_ms")?,
    })
}

fn decode_event(row: &SqlRow) -> Result<WorkEventRow, PluginError> {
    Ok(WorkEventRow {
        id: row_i64(row, "id")?,
        thread_id: row_i64(row, "thread_id")?,
        kind: row_str(row, "kind")?,
        from_status: row_opt_str(row, "from_status")?,
        to_status: row_opt_str(row, "to_status")?,
        actor_kind: row_str(row, "actor_kind")?,
        actor_id: row_opt_str(row, "actor_id")?,
        reason: row_opt_str(row, "reason")?,
        evidence_id: row_opt_i64(row, "evidence_id")?,
        payload_json: row_str(row, "payload_json")?,
        idempotency_key: row_opt_str(row, "idempotency_key")?,
        at_ms: row_i64(row, "at_ms")?,
    })
}
