//! CRUD operations over `plugin_tasks_projects`, `plugin_tasks_areas`, `plugin_tasks_goals`,
//! `plugin_tasks_goal_links`, and `plugin_tasks_saved_views`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{TasksStore, row_bool, row_f64, row_i32, row_i64, row_opt_i64, row_opt_str, row_str};

const PROJECT_COLS: &str = "\
    id, name, goal, priority, kind, deadline, hard, status, paused_until, created, updated";

const AREA_COLS: &str = "id, pid, name, status, goal, about, created, updated";

const GOAL_COLS: &str = "\
    id, space_id, room_id, title, description, status, target_at_ms, progress, meta_json, \
    created_at_ms, updated_at_ms, achieved_at_ms";

const GOAL_LINK_COLS: &str = "goal_id, target_kind, target_id, thread_id, created_at_ms";

const SAVED_VIEW_COLS: &str = "id, name, filter, sort, pinned, position, created, updated";

/// Row representation of `plugin_tasks_projects`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProjectRow {
    /// Autoincrement project identifier.
    pub id: i64,
    /// Project name.
    pub name: String,
    /// Optional linked goal identifier.
    pub goal: Option<i64>,
    /// Numeric priority.
    pub priority: i32,
    /// Project kind (`deliverable`, `ongoing`, etc.).
    pub kind: String,
    /// Optional deadline string.
    pub deadline: Option<String>,
    /// Whether the deadline is hard.
    pub hard: bool,
    /// Project status (`active`, `paused`, `done`, `archived`).
    pub status: String,
    /// Optional date string until which the project is paused.
    pub paused_until: Option<String>,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

/// Input payload for [`TasksStore::create_project`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewProject {
    /// Project name.
    pub name: String,
    /// Optional linked goal identifier.
    pub goal: Option<i64>,
    /// Numeric priority.
    pub priority: i32,
    /// Project kind (defaults to `"deliverable"`).
    pub kind: String,
    /// Optional deadline string.
    pub deadline: Option<String>,
    /// Whether the deadline is hard.
    pub hard: bool,
    /// Initial status (defaults to `"active"`).
    pub status: String,
    /// Optional pause-until date string.
    pub paused_until: Option<String>,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

impl Default for NewProject {
    fn default() -> Self {
        Self {
            name: String::new(),
            goal: None,
            priority: 0,
            kind: "deliverable".to_owned(),
            deadline: None,
            hard: false,
            status: "active".to_owned(),
            paused_until: None,
            created: 0,
            updated: 0,
        }
    }
}

/// Partial update payload for [`TasksStore::update_project`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ProjectPatch {
    /// Updated name.
    pub name: Option<String>,
    /// Updated linked goal identifier.
    pub goal: Option<Option<i64>>,
    /// Updated priority.
    pub priority: Option<i32>,
    /// Updated kind.
    pub kind: Option<String>,
    /// Updated deadline.
    pub deadline: Option<Option<String>>,
    /// Updated hard-deadline flag.
    pub hard: Option<bool>,
    /// Updated status.
    pub status: Option<String>,
    /// Updated paused-until string.
    pub paused_until: Option<Option<String>>,
    /// Modification timestamp (ms).
    pub updated: i64,
}

/// Row representation of `plugin_tasks_areas`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AreaRow {
    /// Autoincrement area identifier.
    pub id: i64,
    /// Owning project identifier.
    pub pid: i64,
    /// Area name.
    pub name: String,
    /// Area status (`active`, `archived`, etc.).
    pub status: String,
    /// Optional area goal statement.
    pub goal: Option<String>,
    /// Optional area description.
    pub about: Option<String>,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

/// Input payload for [`TasksStore::create_area`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewArea {
    /// Owning project identifier.
    pub pid: i64,
    /// Area name.
    pub name: String,
    /// Initial status (defaults to `"active"`).
    pub status: String,
    /// Optional area goal statement.
    pub goal: Option<String>,
    /// Optional area description.
    pub about: Option<String>,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

impl Default for NewArea {
    fn default() -> Self {
        Self {
            pid: 0,
            name: String::new(),
            status: "active".to_owned(),
            goal: None,
            about: None,
            created: 0,
            updated: 0,
        }
    }
}

/// Partial update payload for [`TasksStore::update_area`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AreaPatch {
    /// Updated owning project identifier.
    pub pid: Option<i64>,
    /// Updated area name.
    pub name: Option<String>,
    /// Updated status.
    pub status: Option<String>,
    /// Updated goal text.
    pub goal: Option<Option<String>>,
    /// Updated description.
    pub about: Option<Option<String>>,
    /// Modification timestamp (ms).
    pub updated: i64,
}

/// Row representation of `plugin_tasks_goals`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GoalRow {
    /// Autoincrement goal identifier.
    pub id: i64,
    /// Optional Space identifier.
    pub space_id: Option<i64>,
    /// Optional linked room identifier.
    pub room_id: Option<i64>,
    /// Goal title.
    pub title: String,
    /// Goal description.
    pub description: String,
    /// Goal status (`active`, `achieved`, `paused`, `archived`).
    pub status: String,
    /// Optional target timestamp (ms).
    pub target_at_ms: Option<i64>,
    /// Fractional progress in `[0.0, 1.0]`.
    pub progress: f64,
    /// Serialized `JSON` metadata.
    pub meta_json: String,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
    /// Last modification timestamp (ms).
    pub updated_at_ms: i64,
    /// Optional achievement timestamp (ms).
    pub achieved_at_ms: Option<i64>,
}

/// Input payload for [`TasksStore::create_goal`].
#[derive(Clone, Debug, PartialEq)]
pub struct NewGoal {
    /// Optional Space identifier.
    pub space_id: Option<i64>,
    /// Optional linked room identifier.
    pub room_id: Option<i64>,
    /// Goal title.
    pub title: String,
    /// Goal description.
    pub description: String,
    /// Initial status (defaults to `"active"`).
    pub status: String,
    /// Optional target timestamp (ms).
    pub target_at_ms: Option<i64>,
    /// Initial progress fraction.
    pub progress: f64,
    /// Serialized `JSON` metadata (empty string defaults to `"{}"`).
    pub meta_json: String,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
    /// Last modification timestamp (ms).
    pub updated_at_ms: i64,
    /// Optional achievement timestamp (ms).
    pub achieved_at_ms: Option<i64>,
}

impl Default for NewGoal {
    fn default() -> Self {
        Self {
            space_id: None,
            room_id: None,
            title: String::new(),
            description: String::new(),
            status: "active".to_owned(),
            target_at_ms: None,
            progress: 0.0,
            meta_json: "{}".to_owned(),
            created_at_ms: 0,
            updated_at_ms: 0,
            achieved_at_ms: None,
        }
    }
}

/// Partial update payload for [`TasksStore::update_goal`].
#[derive(Clone, Debug, Default, PartialEq)]
pub struct GoalPatch {
    /// Updated Space identifier.
    pub space_id: Option<Option<i64>>,
    /// Updated linked room identifier.
    pub room_id: Option<Option<i64>>,
    /// Updated title.
    pub title: Option<String>,
    /// Updated description.
    pub description: Option<String>,
    /// Updated status.
    pub status: Option<String>,
    /// Updated target timestamp (ms).
    pub target_at_ms: Option<Option<i64>>,
    /// Updated progress fraction.
    pub progress: Option<f64>,
    /// Updated `JSON` metadata.
    pub meta_json: Option<String>,
    /// Updated achievement timestamp (ms).
    pub achieved_at_ms: Option<Option<i64>>,
    /// Modification timestamp (ms).
    pub updated_at_ms: i64,
}

/// Row representation of `plugin_tasks_goal_links`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GoalLinkRow {
    /// Linked goal identifier.
    pub goal_id: i64,
    /// Target kind (`thread`, `project`, `area`, `url`, etc.).
    pub target_kind: String,
    /// Target identifier within `target_kind`.
    pub target_id: String,
    /// Optional associated thread room identifier.
    pub thread_id: Option<i64>,
    /// Creation timestamp (ms).
    pub created_at_ms: i64,
}

/// Row representation of `plugin_tasks_saved_views`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedViewRow {
    /// Autoincrement saved view identifier.
    pub id: i64,
    /// Display name.
    pub name: String,
    /// Filter expression or serialized `JSON` filter.
    pub filter: String,
    /// Optional sort expression.
    pub sort: Option<String>,
    /// Whether pinned in navigation.
    pub pinned: bool,
    /// Ordering position.
    pub position: i32,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

/// Input payload for [`TasksStore::create_saved_view`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewSavedView {
    /// Display name.
    pub name: String,
    /// Filter expression.
    pub filter: String,
    /// Optional sort expression.
    pub sort: Option<String>,
    /// Whether pinned.
    pub pinned: bool,
    /// Ordering position.
    pub position: i32,
    /// Creation timestamp (ms).
    pub created: i64,
    /// Last modification timestamp (ms).
    pub updated: i64,
}

/// Partial update payload for [`TasksStore::update_saved_view`].
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SavedViewPatch {
    /// Updated name.
    pub name: Option<String>,
    /// Updated filter expression.
    pub filter: Option<String>,
    /// Updated sort expression.
    pub sort: Option<Option<String>>,
    /// Updated pinned flag.
    pub pinned: Option<bool>,
    /// Updated position.
    pub position: Option<i32>,
    /// Modification timestamp (ms).
    pub updated: i64,
}

impl TasksStore {
    /// Inserts a new project into `plugin_tasks_projects` and returns the created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn create_project(&self, input: &NewProject) -> Result<ProjectRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_projects \
             (name, goal, priority, kind, deadline, hard, status, paused_until, created, updated) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING {PROJECT_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Text(input.name.clone()),
                    SqlParam::from(input.goal),
                    SqlParam::from(input.priority),
                    SqlParam::Text(input.kind.clone()),
                    SqlParam::from(input.deadline.clone()),
                    SqlParam::from(input.hard),
                    SqlParam::Text(input.status.clone()),
                    SqlParam::from(input.paused_until.clone()),
                    SqlParam::Integer(input.created),
                    SqlParam::Integer(input.updated),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_projects returned no row".to_owned(),
            ));
        };
        decode_project(row)
    }

    /// Fetches a project by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_project(&self, id: i64) -> Result<Option<ProjectRow>, PluginError> {
        let sql = format!("SELECT {PROJECT_COLS} FROM plugin_tasks_projects WHERE id = ?");
        let rows = self.handle.query(&sql, vec![SqlParam::Integer(id)]).await?;
        rows.first().map(decode_project).transpose()
    }

    /// Lists projects, optionally filtered by `status`, ordered by `updated DESC, id DESC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_projects(
        &self,
        status: Option<&str>,
    ) -> Result<Vec<ProjectRow>, PluginError> {
        let (sql, params) = if let Some(st) = status {
            (
                format!(
                    "SELECT {PROJECT_COLS} FROM plugin_tasks_projects \
                     WHERE status = ? ORDER BY updated DESC, id DESC"
                ),
                vec![SqlParam::Text(st.to_owned())],
            )
        } else {
            (
                format!(
                    "SELECT {PROJECT_COLS} FROM plugin_tasks_projects \
                     ORDER BY updated DESC, id DESC"
                ),
                Vec::new(),
            )
        };
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_project).collect()
    }

    /// Updates a project by `id` with `patch`, returning the updated row if present.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn update_project(
        &self,
        id: i64,
        patch: &ProjectPatch,
    ) -> Result<Option<ProjectRow>, PluginError> {
        let mut sets: Vec<&'static str> = vec!["updated = ?"];
        let mut params: Vec<SqlParam> = vec![SqlParam::Integer(patch.updated)];

        if let Some(name) = &patch.name {
            sets.push("name = ?");
            params.push(SqlParam::Text(name.clone()));
        }
        if let Some(goal) = patch.goal {
            sets.push("goal = ?");
            params.push(SqlParam::from(goal));
        }
        if let Some(priority) = patch.priority {
            sets.push("priority = ?");
            params.push(SqlParam::from(priority));
        }
        if let Some(kind) = &patch.kind {
            sets.push("kind = ?");
            params.push(SqlParam::Text(kind.clone()));
        }
        if let Some(deadline) = &patch.deadline {
            sets.push("deadline = ?");
            params.push(SqlParam::from(deadline.clone()));
        }
        if let Some(hard) = patch.hard {
            sets.push("hard = ?");
            params.push(SqlParam::from(hard));
        }
        if let Some(status) = &patch.status {
            sets.push("status = ?");
            params.push(SqlParam::Text(status.clone()));
        }
        if let Some(paused_until) = &patch.paused_until {
            sets.push("paused_until = ?");
            params.push(SqlParam::from(paused_until.clone()));
        }

        let sql = format!(
            "UPDATE plugin_tasks_projects SET {} WHERE id = ? RETURNING {PROJECT_COLS}",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(id));
        let rows = self.handle.query(&sql, params).await?;
        rows.first().map(decode_project).transpose()
    }

    /// Deletes a project by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_project(&self, id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_projects WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Inserts a new area into `plugin_tasks_areas` and returns the created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn create_area(&self, input: &NewArea) -> Result<AreaRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_areas (pid, name, status, goal, about, created, updated) \
             VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING {AREA_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.pid),
                    SqlParam::Text(input.name.clone()),
                    SqlParam::Text(input.status.clone()),
                    SqlParam::from(input.goal.clone()),
                    SqlParam::from(input.about.clone()),
                    SqlParam::Integer(input.created),
                    SqlParam::Integer(input.updated),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_areas returned no row".to_owned(),
            ));
        };
        decode_area(row)
    }

    /// Fetches an area by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_area(&self, id: i64) -> Result<Option<AreaRow>, PluginError> {
        let sql = format!("SELECT {AREA_COLS} FROM plugin_tasks_areas WHERE id = ?");
        let rows = self.handle.query(&sql, vec![SqlParam::Integer(id)]).await?;
        rows.first().map(decode_area).transpose()
    }

    /// Lists areas, optionally filtered by `pid` and/or `status`, ordered by `id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_areas(
        &self,
        pid: Option<i64>,
        status: Option<&str>,
    ) -> Result<Vec<AreaRow>, PluginError> {
        let mut clauses: Vec<&'static str> = Vec::new();
        let mut params: Vec<SqlParam> = Vec::new();
        if let Some(project_id) = pid {
            clauses.push("pid = ?");
            params.push(SqlParam::Integer(project_id));
        }
        if let Some(st) = status {
            clauses.push("status = ?");
            params.push(SqlParam::Text(st.to_owned()));
        }
        let mut sql = format!("SELECT {AREA_COLS} FROM plugin_tasks_areas");
        if !clauses.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&clauses.join(" AND "));
        }
        sql.push_str(" ORDER BY id ASC");
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_area).collect()
    }

    /// Updates an area by `id` with `patch`, returning the updated row if present.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn update_area(
        &self,
        id: i64,
        patch: &AreaPatch,
    ) -> Result<Option<AreaRow>, PluginError> {
        let mut sets: Vec<&'static str> = vec!["updated = ?"];
        let mut params: Vec<SqlParam> = vec![SqlParam::Integer(patch.updated)];

        if let Some(pid) = patch.pid {
            sets.push("pid = ?");
            params.push(SqlParam::Integer(pid));
        }
        if let Some(name) = &patch.name {
            sets.push("name = ?");
            params.push(SqlParam::Text(name.clone()));
        }
        if let Some(status) = &patch.status {
            sets.push("status = ?");
            params.push(SqlParam::Text(status.clone()));
        }
        if let Some(goal) = &patch.goal {
            sets.push("goal = ?");
            params.push(SqlParam::from(goal.clone()));
        }
        if let Some(about) = &patch.about {
            sets.push("about = ?");
            params.push(SqlParam::from(about.clone()));
        }

        let sql = format!(
            "UPDATE plugin_tasks_areas SET {} WHERE id = ? RETURNING {AREA_COLS}",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(id));
        let rows = self.handle.query(&sql, params).await?;
        rows.first().map(decode_area).transpose()
    }

    /// Deletes an area by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_area(&self, id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_areas WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Inserts a new goal into `plugin_tasks_goals` and returns the created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn create_goal(&self, input: &NewGoal) -> Result<GoalRow, PluginError> {
        let meta = if input.meta_json.is_empty() {
            "{}".to_owned()
        } else {
            input.meta_json.clone()
        };
        let sql = format!(
            "INSERT INTO plugin_tasks_goals \
             (space_id, room_id, title, description, status, target_at_ms, progress, meta_json, \
              created_at_ms, updated_at_ms, achieved_at_ms) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING {GOAL_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::from(input.space_id),
                    SqlParam::from(input.room_id),
                    SqlParam::Text(input.title.clone()),
                    SqlParam::Text(input.description.clone()),
                    SqlParam::Text(input.status.clone()),
                    SqlParam::from(input.target_at_ms),
                    SqlParam::Real(input.progress),
                    SqlParam::Text(meta),
                    SqlParam::Integer(input.created_at_ms),
                    SqlParam::Integer(input.updated_at_ms),
                    SqlParam::from(input.achieved_at_ms),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_goals returned no row".to_owned(),
            ));
        };
        decode_goal(row)
    }

    /// Fetches a goal by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_goal(&self, id: i64) -> Result<Option<GoalRow>, PluginError> {
        let sql = format!("SELECT {GOAL_COLS} FROM plugin_tasks_goals WHERE id = ?");
        let rows = self.handle.query(&sql, vec![SqlParam::Integer(id)]).await?;
        rows.first().map(decode_goal).transpose()
    }

    /// Lists goals, optionally filtered by `space_id` and/or `status`, ordered by
    /// `updated_at_ms DESC, id DESC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_goals(
        &self,
        space_id: Option<i64>,
        status: Option<&str>,
    ) -> Result<Vec<GoalRow>, PluginError> {
        let mut clauses: Vec<&'static str> = Vec::new();
        let mut params: Vec<SqlParam> = Vec::new();
        if let Some(sid) = space_id {
            clauses.push("space_id = ?");
            params.push(SqlParam::Integer(sid));
        }
        if let Some(st) = status {
            clauses.push("status = ?");
            params.push(SqlParam::Text(st.to_owned()));
        }
        let mut sql = format!("SELECT {GOAL_COLS} FROM plugin_tasks_goals");
        if !clauses.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&clauses.join(" AND "));
        }
        sql.push_str(" ORDER BY updated_at_ms DESC, id DESC");
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_goal).collect()
    }

    /// Updates a goal by `id` with `patch`, returning the updated row if present.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn update_goal(
        &self,
        id: i64,
        patch: &GoalPatch,
    ) -> Result<Option<GoalRow>, PluginError> {
        let mut sets: Vec<&'static str> = vec!["updated_at_ms = ?"];
        let mut params: Vec<SqlParam> = vec![SqlParam::Integer(patch.updated_at_ms)];

        if let Some(space_id) = patch.space_id {
            sets.push("space_id = ?");
            params.push(SqlParam::from(space_id));
        }
        if let Some(room_id) = patch.room_id {
            sets.push("room_id = ?");
            params.push(SqlParam::from(room_id));
        }
        if let Some(title) = &patch.title {
            sets.push("title = ?");
            params.push(SqlParam::Text(title.clone()));
        }
        if let Some(description) = &patch.description {
            sets.push("description = ?");
            params.push(SqlParam::Text(description.clone()));
        }
        if let Some(status) = &patch.status {
            sets.push("status = ?");
            params.push(SqlParam::Text(status.clone()));
        }
        if let Some(target_at_ms) = patch.target_at_ms {
            sets.push("target_at_ms = ?");
            params.push(SqlParam::from(target_at_ms));
        }
        if let Some(progress) = patch.progress {
            sets.push("progress = ?");
            params.push(SqlParam::Real(progress));
        }
        if let Some(meta_json) = &patch.meta_json {
            sets.push("meta_json = ?");
            params.push(SqlParam::Text(meta_json.clone()));
        }
        if let Some(achieved_at_ms) = patch.achieved_at_ms {
            sets.push("achieved_at_ms = ?");
            params.push(SqlParam::from(achieved_at_ms));
        }

        let sql = format!(
            "UPDATE plugin_tasks_goals SET {} WHERE id = ? RETURNING {GOAL_COLS}",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(id));
        let rows = self.handle.query(&sql, params).await?;
        rows.first().map(decode_goal).transpose()
    }

    /// Deletes a goal by `id` along with any associated `plugin_tasks_goal_links`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if deleting links or the goal fails.
    pub async fn delete_goal(&self, id: i64) -> Result<bool, PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_tasks_goal_links WHERE goal_id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_goals WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Upserts a row in `plugin_tasks_goal_links` keyed by `(goal_id, target_kind, target_id)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the upsert fails.
    pub async fn link_goal(&self, link: &GoalLinkRow) -> Result<(), PluginError> {
        self.handle
            .execute(
                "INSERT OR REPLACE INTO plugin_tasks_goal_links \
                 (goal_id, target_kind, target_id, thread_id, created_at_ms) \
                 VALUES (?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Integer(link.goal_id),
                    SqlParam::Text(link.target_kind.clone()),
                    SqlParam::Text(link.target_id.clone()),
                    SqlParam::from(link.thread_id),
                    SqlParam::Integer(link.created_at_ms),
                ],
            )
            .await?;
        Ok(())
    }

    /// Removes a goal link identified by `(goal_id, target_kind, target_id)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn unlink_goal(
        &self,
        goal_id: i64,
        target_kind: &str,
        target_id: &str,
    ) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_goal_links \
                 WHERE goal_id = ? AND target_kind = ? AND target_id = ?",
                vec![
                    SqlParam::Integer(goal_id),
                    SqlParam::Text(target_kind.to_owned()),
                    SqlParam::Text(target_id.to_owned()),
                ],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Lists all links attached to `goal_id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_goal_links(&self, goal_id: i64) -> Result<Vec<GoalLinkRow>, PluginError> {
        let sql = format!(
            "SELECT {GOAL_LINK_COLS} FROM plugin_tasks_goal_links \
             WHERE goal_id = ? ORDER BY target_kind ASC, target_id ASC"
        );
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(goal_id)])
            .await?;
        rows.iter().map(decode_goal_link).collect()
    }

    /// Replaces all links for `goal_id` with `links` and returns the resulting list.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if deleting old links or inserting new links fails.
    pub async fn replace_goal_links(
        &self,
        goal_id: i64,
        links: &[GoalLinkRow],
    ) -> Result<Vec<GoalLinkRow>, PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_tasks_goal_links WHERE goal_id = ?",
                vec![SqlParam::Integer(goal_id)],
            )
            .await?;
        for link in links {
            let normalized = GoalLinkRow {
                goal_id,
                target_kind: link.target_kind.clone(),
                target_id: link.target_id.clone(),
                thread_id: link.thread_id,
                created_at_ms: link.created_at_ms,
            };
            self.link_goal(&normalized).await?;
        }
        self.list_goal_links(goal_id).await
    }

    /// Inserts a saved view into `plugin_tasks_saved_views` and returns the created row.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the insert or decode fails.
    pub async fn create_saved_view(
        &self,
        input: &NewSavedView,
    ) -> Result<SavedViewRow, PluginError> {
        let sql = format!(
            "INSERT INTO plugin_tasks_saved_views \
             (name, filter, sort, pinned, position, created, updated) \
             VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING {SAVED_VIEW_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Text(input.name.clone()),
                    SqlParam::Text(input.filter.clone()),
                    SqlParam::from(input.sort.clone()),
                    SqlParam::from(input.pinned),
                    SqlParam::from(input.position),
                    SqlParam::Integer(input.created),
                    SqlParam::Integer(input.updated),
                ],
            )
            .await?;
        let Some(row) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_saved_views returned no row".to_owned(),
            ));
        };
        decode_saved_view(row)
    }

    /// Fetches a saved view by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_saved_view(&self, id: i64) -> Result<Option<SavedViewRow>, PluginError> {
        let sql = format!("SELECT {SAVED_VIEW_COLS} FROM plugin_tasks_saved_views WHERE id = ?");
        let rows = self.handle.query(&sql, vec![SqlParam::Integer(id)]).await?;
        rows.first().map(decode_saved_view).transpose()
    }

    /// Lists all saved views ordered by `pinned DESC, position ASC, id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_saved_views(&self) -> Result<Vec<SavedViewRow>, PluginError> {
        let sql = format!(
            "SELECT {SAVED_VIEW_COLS} FROM plugin_tasks_saved_views \
             ORDER BY pinned DESC, position ASC, id ASC"
        );
        let rows = self.handle.query(&sql, Vec::new()).await?;
        rows.iter().map(decode_saved_view).collect()
    }

    /// Updates a saved view by `id` with `patch`, returning the updated row if present.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the update or decode fails.
    pub async fn update_saved_view(
        &self,
        id: i64,
        patch: &SavedViewPatch,
    ) -> Result<Option<SavedViewRow>, PluginError> {
        let mut sets: Vec<&'static str> = vec!["updated = ?"];
        let mut params: Vec<SqlParam> = vec![SqlParam::Integer(patch.updated)];

        if let Some(name) = &patch.name {
            sets.push("name = ?");
            params.push(SqlParam::Text(name.clone()));
        }
        if let Some(filter) = &patch.filter {
            sets.push("filter = ?");
            params.push(SqlParam::Text(filter.clone()));
        }
        if let Some(sort) = &patch.sort {
            sets.push("sort = ?");
            params.push(SqlParam::from(sort.clone()));
        }
        if let Some(pinned) = patch.pinned {
            sets.push("pinned = ?");
            params.push(SqlParam::from(pinned));
        }
        if let Some(position) = patch.position {
            sets.push("position = ?");
            params.push(SqlParam::from(position));
        }

        let sql = format!(
            "UPDATE plugin_tasks_saved_views SET {} WHERE id = ? RETURNING {SAVED_VIEW_COLS}",
            sets.join(", ")
        );
        params.push(SqlParam::Integer(id));
        let rows = self.handle.query(&sql, params).await?;
        rows.first().map(decode_saved_view).transpose()
    }

    /// Deletes a saved view by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_saved_view(&self, id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_saved_views WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }
}

fn decode_project(row: &SqlRow) -> Result<ProjectRow, PluginError> {
    Ok(ProjectRow {
        id: row_i64(row, "id")?,
        name: row_str(row, "name")?,
        goal: row_opt_i64(row, "goal")?,
        priority: row_i32(row, "priority")?,
        kind: row_str(row, "kind")?,
        deadline: row_opt_str(row, "deadline")?,
        hard: row_bool(row, "hard")?,
        status: row_str(row, "status")?,
        paused_until: row_opt_str(row, "paused_until")?,
        created: row_i64(row, "created")?,
        updated: row_i64(row, "updated")?,
    })
}

fn decode_area(row: &SqlRow) -> Result<AreaRow, PluginError> {
    Ok(AreaRow {
        id: row_i64(row, "id")?,
        pid: row_i64(row, "pid")?,
        name: row_str(row, "name")?,
        status: row_str(row, "status")?,
        goal: row_opt_str(row, "goal")?,
        about: row_opt_str(row, "about")?,
        created: row_i64(row, "created")?,
        updated: row_i64(row, "updated")?,
    })
}

fn decode_goal(row: &SqlRow) -> Result<GoalRow, PluginError> {
    Ok(GoalRow {
        id: row_i64(row, "id")?,
        space_id: row_opt_i64(row, "space_id")?,
        room_id: row_opt_i64(row, "room_id")?,
        title: row_str(row, "title")?,
        description: row_str(row, "description")?,
        status: row_str(row, "status")?,
        target_at_ms: row_opt_i64(row, "target_at_ms")?,
        progress: row_f64(row, "progress")?,
        meta_json: row_str(row, "meta_json")?,
        created_at_ms: row_i64(row, "created_at_ms")?,
        updated_at_ms: row_i64(row, "updated_at_ms")?,
        achieved_at_ms: row_opt_i64(row, "achieved_at_ms")?,
    })
}

fn decode_goal_link(row: &SqlRow) -> Result<GoalLinkRow, PluginError> {
    Ok(GoalLinkRow {
        goal_id: row_i64(row, "goal_id")?,
        target_kind: row_str(row, "target_kind")?,
        target_id: row_str(row, "target_id")?,
        thread_id: row_opt_i64(row, "thread_id")?,
        created_at_ms: row_i64(row, "created_at_ms")?,
    })
}

fn decode_saved_view(row: &SqlRow) -> Result<SavedViewRow, PluginError> {
    Ok(SavedViewRow {
        id: row_i64(row, "id")?,
        name: row_str(row, "name")?,
        filter: row_str(row, "filter")?,
        sort: row_opt_str(row, "sort")?,
        pinned: row_bool(row, "pinned")?,
        position: row_i32(row, "position")?,
        created: row_i64(row, "created")?,
        updated: row_i64(row, "updated")?,
    })
}
