//! CRUD operations over `plugin_tasks_workers`, `plugin_tasks_streams`, and
//! `plugin_tasks_chrome_tasks`.

use opensecond_plugin_sdk::{PluginError, SqlParam, SqlRow};
use serde::{Deserialize, Serialize};

use super::{TasksStore, row_i64, row_opt_f64, row_opt_i32, row_opt_i64, row_opt_str, row_str};

const WORKER_COLS: &str = "\
    id, task, run, key, tool_use, source, kind, name, part, state, last, tokens, tools, \
    account, machine, started, ended";

const STREAM_COLS: &str = "file, offset, task, doing, tokens";

const CHROME_TASK_COLS: &str = "task, device, at, thread_id";

/// Row representation of `plugin_tasks_workers`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct WorkerRow {
    /// Autoincrement worker identifier.
    pub id: i64,
    /// Owning task number.
    pub task: i64,
    /// Runner execution identifier.
    pub run: String,
    /// Unique worker key within `(task, run)`.
    pub key: String,
    /// Optional active tool-use identifier.
    pub tool_use: Option<String>,
    /// Optional worker source label.
    pub source: Option<String>,
    /// Optional worker kind.
    pub kind: Option<String>,
    /// Optional human-readable name.
    pub name: Option<String>,
    /// Optional fractional progress indicator.
    pub part: Option<f64>,
    /// Lifecycle state (`running`, `done`, `failed`, etc.).
    pub state: String,
    /// Optional latest status message.
    pub last: Option<String>,
    /// Optional cumulative token count.
    pub tokens: Option<i64>,
    /// Optional cumulative tool call count.
    pub tools: Option<i32>,
    /// Optional account identifier.
    pub account: Option<String>,
    /// Optional machine identifier.
    pub machine: Option<String>,
    /// Optional start timestamp (ms).
    pub started: Option<i64>,
    /// Optional end timestamp (ms).
    pub ended: Option<i64>,
}

/// Input payload for [`TasksStore::upsert_worker`].
#[derive(Clone, Debug, Default, PartialEq)]
pub struct NewWorker {
    /// Owning task number.
    pub task: i64,
    /// Runner execution identifier.
    pub run: String,
    /// Worker key within `(task, run)`.
    pub key: String,
    /// Optional active tool-use identifier.
    pub tool_use: Option<String>,
    /// Optional source label.
    pub source: Option<String>,
    /// Optional worker kind.
    pub kind: Option<String>,
    /// Optional human-readable name.
    pub name: Option<String>,
    /// Optional fractional progress.
    pub part: Option<f64>,
    /// Lifecycle state.
    pub state: String,
    /// Optional latest status text.
    pub last: Option<String>,
    /// Optional token count.
    pub tokens: Option<i64>,
    /// Optional tool call count.
    pub tools: Option<i32>,
    /// Optional account identifier.
    pub account: Option<String>,
    /// Optional machine identifier.
    pub machine: Option<String>,
    /// Optional start timestamp (ms).
    pub started: Option<i64>,
    /// Optional end timestamp (ms).
    pub ended: Option<i64>,
}

/// Row representation of `plugin_tasks_streams`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct StreamRow {
    /// Primary key: stream transcript file path or key.
    pub file: String,
    /// Current byte offset read in the stream file.
    pub offset: i64,
    /// Optional linked task number.
    pub task: Option<i64>,
    /// Optional current activity summary.
    pub doing: Option<String>,
    /// Optional token count reported by the stream.
    pub tokens: Option<f64>,
}

/// Row representation of `plugin_tasks_chrome_tasks`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChromeTaskRow {
    /// Primary key: task number.
    pub task: i64,
    /// Target Chrome extension device identifier.
    pub device: i64,
    /// Timestamp (ms) when bound or last updated.
    pub at: i64,
    /// Optional associated thread room identifier.
    pub thread_id: Option<i64>,
}

impl TasksStore {
    /// Inserts or updates a worker row keyed by `(task, run, key)`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if querying or mutating `plugin_tasks_workers` fails.
    pub async fn upsert_worker(&self, input: &NewWorker) -> Result<WorkerRow, PluginError> {
        let existing = self
            .handle
            .query(
                "SELECT id FROM plugin_tasks_workers WHERE task = ? AND run = ? AND key = ?",
                vec![
                    SqlParam::Integer(input.task),
                    SqlParam::Text(input.run.clone()),
                    SqlParam::Text(input.key.clone()),
                ],
            )
            .await?;

        if let Some(row) = existing.first() {
            let id = row_i64(row, "id")?;
            let sql = format!(
                "UPDATE plugin_tasks_workers \
                 SET tool_use = ?, source = ?, kind = ?, name = ?, part = ?, state = ?, last = ?, \
                     tokens = ?, tools = ?, account = ?, machine = ?, started = ?, ended = ? \
                 WHERE id = ? RETURNING {WORKER_COLS}"
            );
            let rows = self
                .handle
                .query(
                    &sql,
                    vec![
                        SqlParam::from(input.tool_use.clone()),
                        SqlParam::from(input.source.clone()),
                        SqlParam::from(input.kind.clone()),
                        SqlParam::from(input.name.clone()),
                        SqlParam::from(input.part),
                        SqlParam::Text(input.state.clone()),
                        SqlParam::from(input.last.clone()),
                        SqlParam::from(input.tokens),
                        SqlParam::from(input.tools),
                        SqlParam::from(input.account.clone()),
                        SqlParam::from(input.machine.clone()),
                        SqlParam::from(input.started),
                        SqlParam::from(input.ended),
                        SqlParam::Integer(id),
                    ],
                )
                .await?;
            let Some(updated) = rows.first() else {
                return Err(PluginError::Storage(
                    "update plugin_tasks_workers returned no row".to_owned(),
                ));
            };
            return decode_worker(updated);
        }

        let sql = format!(
            "INSERT INTO plugin_tasks_workers \
             (task, run, key, tool_use, source, kind, name, part, state, last, tokens, tools, \
              account, machine, started, ended) \
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING {WORKER_COLS}"
        );
        let rows = self
            .handle
            .query(
                &sql,
                vec![
                    SqlParam::Integer(input.task),
                    SqlParam::Text(input.run.clone()),
                    SqlParam::Text(input.key.clone()),
                    SqlParam::from(input.tool_use.clone()),
                    SqlParam::from(input.source.clone()),
                    SqlParam::from(input.kind.clone()),
                    SqlParam::from(input.name.clone()),
                    SqlParam::from(input.part),
                    SqlParam::Text(input.state.clone()),
                    SqlParam::from(input.last.clone()),
                    SqlParam::from(input.tokens),
                    SqlParam::from(input.tools),
                    SqlParam::from(input.account.clone()),
                    SqlParam::from(input.machine.clone()),
                    SqlParam::from(input.started),
                    SqlParam::from(input.ended),
                ],
            )
            .await?;
        let Some(inserted) = rows.first() else {
            return Err(PluginError::Storage(
                "insert into plugin_tasks_workers returned no row".to_owned(),
            ));
        };
        decode_worker(inserted)
    }

    /// Lists worker rows, optionally filtered by `task` and/or `state`, ordered by `id ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_workers(
        &self,
        task: Option<i64>,
        state: Option<&str>,
    ) -> Result<Vec<WorkerRow>, PluginError> {
        let mut clauses: Vec<&'static str> = Vec::new();
        let mut params: Vec<SqlParam> = Vec::new();
        if let Some(tid) = task {
            clauses.push("task = ?");
            params.push(SqlParam::Integer(tid));
        }
        if let Some(st) = state {
            clauses.push("state = ?");
            params.push(SqlParam::Text(st.to_owned()));
        }
        let mut sql = format!("SELECT {WORKER_COLS} FROM plugin_tasks_workers");
        if !clauses.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&clauses.join(" AND "));
        }
        sql.push_str(" ORDER BY id ASC");
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_worker).collect()
    }

    /// Deletes a worker row by `id`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_worker(&self, id: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_workers WHERE id = ?",
                vec![SqlParam::Integer(id)],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Deletes all worker rows belonging to `task`, returning the number of deleted rows.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_workers_for_task(&self, task: i64) -> Result<u64, PluginError> {
        self.handle
            .execute(
                "DELETE FROM plugin_tasks_workers WHERE task = ?",
                vec![SqlParam::Integer(task)],
            )
            .await
    }

    /// Upserts a row in `plugin_tasks_streams` keyed by `file`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the upsert fails.
    pub async fn upsert_stream(&self, stream: &StreamRow) -> Result<(), PluginError> {
        self.handle
            .execute(
                "INSERT OR REPLACE INTO plugin_tasks_streams \
                 (file, offset, task, doing, tokens) VALUES (?, ?, ?, ?, ?)",
                vec![
                    SqlParam::Text(stream.file.clone()),
                    SqlParam::Integer(stream.offset),
                    SqlParam::from(stream.task),
                    SqlParam::from(stream.doing.clone()),
                    SqlParam::from(stream.tokens),
                ],
            )
            .await?;
        Ok(())
    }

    /// Fetches a stream cursor row by `file`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_stream(&self, file: &str) -> Result<Option<StreamRow>, PluginError> {
        let sql = format!("SELECT {STREAM_COLS} FROM plugin_tasks_streams WHERE file = ?");
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Text(file.to_owned())])
            .await?;
        rows.first().map(decode_stream).transpose()
    }

    /// Lists stream cursor rows, optionally filtered by `task`, ordered by `file ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_streams(&self, task: Option<i64>) -> Result<Vec<StreamRow>, PluginError> {
        let (sql, params) = if let Some(tid) = task {
            (
                format!(
                    "SELECT {STREAM_COLS} FROM plugin_tasks_streams \
                     WHERE task = ? ORDER BY file ASC"
                ),
                vec![SqlParam::Integer(tid)],
            )
        } else {
            (
                format!("SELECT {STREAM_COLS} FROM plugin_tasks_streams ORDER BY file ASC"),
                Vec::new(),
            )
        };
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_stream).collect()
    }

    /// Deletes a stream cursor row by `file`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_stream(&self, file: &str) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_streams WHERE file = ?",
                vec![SqlParam::Text(file.to_owned())],
            )
            .await?;
        Ok(affected > 0)
    }

    /// Upserts a row in `plugin_tasks_chrome_tasks` keyed by `task`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the upsert fails.
    pub async fn upsert_chrome_task(&self, row: &ChromeTaskRow) -> Result<(), PluginError> {
        self.handle
            .execute(
                "INSERT OR REPLACE INTO plugin_tasks_chrome_tasks \
                 (task, device, at, thread_id) VALUES (?, ?, ?, ?)",
                vec![
                    SqlParam::Integer(row.task),
                    SqlParam::Integer(row.device),
                    SqlParam::Integer(row.at),
                    SqlParam::from(row.thread_id),
                ],
            )
            .await?;
        Ok(())
    }

    /// Fetches a Chrome task binding by `task`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn get_chrome_task(&self, task: i64) -> Result<Option<ChromeTaskRow>, PluginError> {
        let sql =
            format!("SELECT {CHROME_TASK_COLS} FROM plugin_tasks_chrome_tasks WHERE task = ?");
        let rows = self
            .handle
            .query(&sql, vec![SqlParam::Integer(task)])
            .await?;
        rows.first().map(decode_chrome_task).transpose()
    }

    /// Lists Chrome task bindings, optionally filtered by `device`, ordered by `at DESC, task ASC`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the query or decode fails.
    pub async fn list_chrome_tasks(
        &self,
        device: Option<i64>,
    ) -> Result<Vec<ChromeTaskRow>, PluginError> {
        let (sql, params) = if let Some(dev) = device {
            (
                format!(
                    "SELECT {CHROME_TASK_COLS} FROM plugin_tasks_chrome_tasks \
                     WHERE device = ? ORDER BY at DESC, task ASC"
                ),
                vec![SqlParam::Integer(dev)],
            )
        } else {
            (
                format!(
                    "SELECT {CHROME_TASK_COLS} FROM plugin_tasks_chrome_tasks \
                     ORDER BY at DESC, task ASC"
                ),
                Vec::new(),
            )
        };
        let rows = self.handle.query(&sql, params).await?;
        rows.iter().map(decode_chrome_task).collect()
    }

    /// Deletes a Chrome task binding by `task`.
    ///
    /// # Errors
    ///
    /// Returns [`PluginError::Storage`] if the delete fails.
    pub async fn delete_chrome_task(&self, task: i64) -> Result<bool, PluginError> {
        let affected = self
            .handle
            .execute(
                "DELETE FROM plugin_tasks_chrome_tasks WHERE task = ?",
                vec![SqlParam::Integer(task)],
            )
            .await?;
        Ok(affected > 0)
    }
}

fn decode_worker(row: &SqlRow) -> Result<WorkerRow, PluginError> {
    Ok(WorkerRow {
        id: row_i64(row, "id")?,
        task: row_i64(row, "task")?,
        run: row_str(row, "run")?,
        key: row_str(row, "key")?,
        tool_use: row_opt_str(row, "tool_use")?,
        source: row_opt_str(row, "source")?,
        kind: row_opt_str(row, "kind")?,
        name: row_opt_str(row, "name")?,
        part: row_opt_f64(row, "part")?,
        state: row_str(row, "state")?,
        last: row_opt_str(row, "last")?,
        tokens: row_opt_i64(row, "tokens")?,
        tools: row_opt_i32(row, "tools")?,
        account: row_opt_str(row, "account")?,
        machine: row_opt_str(row, "machine")?,
        started: row_opt_i64(row, "started")?,
        ended: row_opt_i64(row, "ended")?,
    })
}

fn decode_stream(row: &SqlRow) -> Result<StreamRow, PluginError> {
    Ok(StreamRow {
        file: row_str(row, "file")?,
        offset: row_i64(row, "offset")?,
        task: row_opt_i64(row, "task")?,
        doing: row_opt_str(row, "doing")?,
        tokens: row_opt_f64(row, "tokens")?,
    })
}

fn decode_chrome_task(row: &SqlRow) -> Result<ChromeTaskRow, PluginError> {
    Ok(ChromeTaskRow {
        task: row_i64(row, "task")?,
        device: row_i64(row, "device")?,
        at: row_i64(row, "at")?,
        thread_id: row_opt_i64(row, "thread_id")?,
    })
}
