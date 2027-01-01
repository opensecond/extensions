//! In-memory `SQLite` [`PluginStorageBackend`] for unit-testing [`TasksStore`] against the real
//! `0001` and `0002` plugin migrations.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, PoisonError};

use futures_util::future::BoxFuture;
use opensecond_plugin_sdk::{
    PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
};
use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
use serde_json::Value;

use super::TasksStore;

const MIGRATION_0001: &str = include_str!("../../migrations/0001_plugin_tasks_tables.sql");
const MIGRATION_0002: &str = include_str!("../../migrations/0002_plugin_tasks_full_schema.sql");

/// Real in-memory `SQLite` [`PluginStorageBackend`] scoped to `plugin_tasks_*`.
#[derive(Debug)]
pub(crate) struct SqlitePluginStorage {
    conn: DatabaseConnection,
    plugin_id: String,
    table_prefix: String,
    settings: Mutex<BTreeMap<String, Value>>,
}

impl SqlitePluginStorage {
    /// Connects a fresh single-connection in-memory `SQLite` database and applies both `0001` and
    /// `0002` migrations.
    pub(crate) async fn open_tasks() -> Result<Self, PluginError> {
        let mut opts = ConnectOptions::new("sqlite::memory:");
        opts.max_connections(1);
        let conn = Database::connect(opts)
            .await
            .map_err(|err| PluginError::Storage(err.to_string()))?;

        let backend = Self {
            conn,
            plugin_id: "tasks".to_owned(),
            table_prefix: "plugin_tasks_".to_owned(),
            settings: Mutex::new(BTreeMap::new()),
        };
        backend.apply_script(MIGRATION_0001).await?;
        backend.apply_script(MIGRATION_0002).await?;
        Ok(backend)
    }

    async fn apply_script(&self, script: &str) -> Result<(), PluginError> {
        for raw in script.split(';') {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            validate_tasks_sql(trimmed)?;
            let stmt = Statement::from_string(self.conn.get_database_backend(), trimmed.to_owned());
            self.conn
                .execute_raw(stmt)
                .await
                .map_err(|err| PluginError::Migration(err.to_string()))?;
        }
        Ok(())
    }
}

/// Creates a fresh [`TasksStore`] backed by an in-memory `SQLite` database with all tasks
/// migrations applied.
pub(crate) async fn test_store() -> Result<TasksStore, PluginError> {
    let backend = Arc::new(SqlitePluginStorage::open_tasks().await?);
    Ok(TasksStore::new(PluginStoreHandle::new(backend)))
}

fn map_param(param: SqlParam) -> sea_orm::Value {
    match param {
        SqlParam::Null => sea_orm::Value::BigInt(None),
        SqlParam::Integer(v) => sea_orm::Value::BigInt(Some(v)),
        SqlParam::Real(v) => sea_orm::Value::Double(Some(v)),
        SqlParam::Text(v) => sea_orm::Value::String(Some(v)),
        SqlParam::Blob(v) => sea_orm::Value::Bytes(Some(v)),
    }
}

fn decode_row(row: &sea_orm::QueryResult) -> Result<SqlRow, PluginError> {
    let Some(sqlite_row) = row.try_as_sqlite_row() else {
        return Err(PluginError::Storage("expected SQLite row".to_owned()));
    };
    let mut map = BTreeMap::new();
    for (idx, col) in sqlite_row.columns().iter().enumerate() {
        let raw = sqlite_row
            .try_get_raw(idx)
            .map_err(|err| PluginError::Storage(err.to_string()))?;
        let val = if raw.is_null() {
            Value::Null
        } else {
            match raw.type_info().name() {
                "INTEGER" | "BOOLEAN" => {
                    let v: i64 = sqlite_row
                        .try_get(idx)
                        .map_err(|err| PluginError::Storage(err.to_string()))?;
                    Value::from(v)
                }
                "REAL" => {
                    let v: f64 = sqlite_row
                        .try_get(idx)
                        .map_err(|err| PluginError::Storage(err.to_string()))?;
                    serde_json::Number::from_f64(v).map_or(Value::Null, Value::Number)
                }
                "BLOB" => {
                    let bytes: Vec<u8> = sqlite_row
                        .try_get(idx)
                        .map_err(|err| PluginError::Storage(err.to_string()))?;
                    Value::from(bytes)
                }
                _ => {
                    let s: String = sqlite_row
                        .try_get(idx)
                        .map_err(|err| PluginError::Storage(err.to_string()))?;
                    Value::String(s)
                }
            }
        };
        map.insert(col.name().to_owned(), val);
    }
    Ok(map)
}

/// Guards tests against forbidden SQL constructs or touching non-`plugin_tasks_*` tables.
fn validate_tasks_sql(sql: &str) -> Result<(), PluginError> {
    let upper = sql.to_ascii_uppercase();
    for forbidden in ["ON CONFLICT", "PRAGMA", "ATTACH", "DETACH", "REFERENCES"] {
        if upper.contains(forbidden) {
            return Err(PluginError::Storage(format!(
                "forbidden SQL construct '{forbidden}' in: {sql}"
            )));
        }
    }

    let tokens: Vec<&str> = sql
        .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
        .filter(|t| !t.is_empty())
        .collect();

    let mut i = 0;
    while i < tokens.len() {
        let word = tokens[i].to_ascii_uppercase();
        let target = match word.as_str() {
            "FROM" | "JOIN" | "INTO" => tokens.get(i + 1).copied(),
            "UPDATE" if i == 0 => tokens.get(i + 1).copied(),
            _ => None,
        };
        if let Some(table) = target
            && !table.starts_with("plugin_tasks_")
        {
            return Err(PluginError::Storage(format!(
                "table '{table}' missing required 'plugin_tasks_' prefix in: {sql}"
            )));
        }
        i += 1;
    }

    Ok(())
}

impl PluginStorageBackend for SqlitePluginStorage {
    fn plugin_id(&self) -> &str {
        &self.plugin_id
    }

    fn table_prefix(&self) -> &str {
        &self.table_prefix
    }

    fn execute<'a>(
        &'a self,
        sql: &'a str,
        params: Vec<SqlParam>,
    ) -> BoxFuture<'a, Result<u64, PluginError>> {
        Box::pin(async move {
            validate_tasks_sql(sql)?;
            let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
            let stmt = Statement::from_sql_and_values(
                self.conn.get_database_backend(),
                sql.to_owned(),
                values,
            );
            let result = self
                .conn
                .execute_raw(stmt)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            Ok(result.rows_affected())
        })
    }

    fn query<'a>(
        &'a self,
        sql: &'a str,
        params: Vec<SqlParam>,
    ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
        Box::pin(async move {
            validate_tasks_sql(sql)?;
            let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
            let stmt = Statement::from_sql_and_values(
                self.conn.get_database_backend(),
                sql.to_owned(),
                values,
            );
            let rows = self
                .conn
                .query_all_raw(stmt)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            rows.iter().map(decode_row).collect()
        })
    }

    fn get_setting<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, PluginError>> {
        let key = key.to_owned();
        Box::pin(async move {
            Ok(self
                .settings
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .get(&key)
                .cloned())
        })
    }

    fn set_setting<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), PluginError>> {
        let key = key.to_owned();
        Box::pin(async move {
            self.settings
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .insert(key, value);
            Ok(())
        })
    }

    fn delete_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
        let key = key.to_owned();
        Box::pin(async move {
            self.settings
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .remove(&key);
            Ok(())
        })
    }
}
