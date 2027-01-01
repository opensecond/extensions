//! Self-contained [`PluginStoreHandle`]-backed persistence implementations for the Messaging
//! plugin (`plugin_messaging_*` SQLite tables and plugin-scoped settings).
//!
//! Provides drop-in plugin-owned implementations of [`SlackStorage`], [`MailStorage`],
//! [`VoiceNoteStorage`], [`WhatsAppStorage`], and [`MessagingSettingsStorage`] with full
//! behavioral parity against the legacy Core messaging stores.

use std::sync::Arc;

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::RoomId;
use opensecond_core::messaging::mail::{MailConversation, MailMessage};
use opensecond_core::messaging::slack::{SlackConversation, SlackMessage};
use opensecond_core::messaging::voice::{SeenNote, VoiceNote, VoiceSource, VoiceStatus};
use opensecond_core::messaging::whatsapp::{ChatKind, ChatStatus, WaChat, WaMessage, WaSent};
use opensecond_plugin_sdk::{PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

use crate::host::{
    MailStorage, MessagingSettingsStorage, MessagingStorageError, NewWaSentRecord, SlackStorage,
    VoiceNoteOutcome, VoiceNoteStorage, WaChatChange, WhatsAppStorage,
};

/// Maximum conversations returned by [`MailStorage::conversations`].
const MAX_MAIL_CONVERSATIONS: i64 = 60;

const SLACK_COLS: &str = "id, workspace, who, body, at, from_me, sender, channel";
const MAIL_COLS: &str =
    "id, account, chat, who, sender, from_me, subject, body, at, got, loud, thread";
const VOICE_NOTE_COLS: &str = "id, source, ref, name, seconds, status, text, error, tries, \
                               next_at, chat, chat_name, sender, msg_at, msg, shown, at, done_at";
const WA_CHAT_COLS: &str =
    "jid, kind, name, status, via, task, room, topics, \"by\", added, updated";
const WA_MSG_COLS: &str = "chat, id, sender, who, text, at, from_me, asked, answered";
const WA_SENT_COLS: &str = "id, chat, name, at, text, msg, reply_to, room";

fn map_store_err(err: impl std::fmt::Display) -> MessagingStorageError {
    MessagingStorageError(err.to_string())
}

fn opt_text_param(value: Option<&str>) -> SqlParam {
    value.map_or(SqlParam::Null, |v| SqlParam::Text(v.to_owned()))
}

fn opt_i64_param(value: Option<i64>) -> SqlParam {
    value.map_or(SqlParam::Null, SqlParam::Integer)
}

fn opt_f64_param(value: Option<f64>) -> SqlParam {
    value.map_or(SqlParam::Null, SqlParam::Real)
}

fn clamp_limit(limit: u64) -> i64 {
    i64::try_from(limit).unwrap_or(i64::MAX)
}

fn decode_timestamp(ms: i64, table: &str, col: &str) -> Result<Timestamp, MessagingStorageError> {
    Timestamp::from_millisecond(ms).map_err(|_| {
        MessagingStorageError(format!("out-of-range Unix epoch ms {ms} in {table}.{col}"))
    })
}

fn req_i64(row: &SqlRow, table: &str, col: &str) -> Result<i64, MessagingStorageError> {
    row.get(col)
        .and_then(Value::as_i64)
        .ok_or_else(|| MessagingStorageError(format!("missing integer '{col}' in {table} row")))
}

fn opt_i64(row: &SqlRow, table: &str, col: &str) -> Result<Option<i64>, MessagingStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v.as_i64().map(Some).ok_or_else(|| {
            MessagingStorageError(format!("expected integer or null '{col}' in {table} row"))
        }),
    }
}

fn opt_f64(row: &SqlRow, table: &str, col: &str) -> Result<Option<f64>, MessagingStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v.as_f64().map(Some).ok_or_else(|| {
            MessagingStorageError(format!("expected real or null '{col}' in {table} row"))
        }),
    }
}

fn req_bool(row: &SqlRow, table: &str, col: &str) -> Result<bool, MessagingStorageError> {
    match row.get(col) {
        Some(Value::Bool(b)) => Ok(*b),
        Some(v) => v
            .as_i64()
            .map(|n| n != 0)
            .ok_or_else(|| MessagingStorageError(format!("expected boolean '{col}' in {table}"))),
        None => Err(MessagingStorageError(format!(
            "missing boolean '{col}' in {table} row"
        ))),
    }
}

fn req_string(row: &SqlRow, table: &str, col: &str) -> Result<String, MessagingStorageError> {
    row.get(col)
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .ok_or_else(|| MessagingStorageError(format!("missing text '{col}' in {table} row")))
}

fn opt_string(
    row: &SqlRow,
    table: &str,
    col: &str,
) -> Result<Option<String>, MessagingStorageError> {
    match row.get(col) {
        None | Some(Value::Null) => Ok(None),
        Some(v) => v.as_str().map(|s| Some(s.to_owned())).ok_or_else(|| {
            MessagingStorageError(format!("expected text or null '{col}' in {table} row"))
        }),
    }
}

fn like_pattern(words: &str) -> String {
    let mut out = String::with_capacity(words.len() + 2);
    out.push('%');
    for ch in words.chars() {
        match ch {
            '%' | '_' | '\\' => {
                out.push('\\');
                out.push(ch);
            }
            other => out.push(other),
        }
    }
    out.push('%');
    out
}

fn decode_count(rows: &[SqlRow]) -> u64 {
    rows.first()
        .and_then(|row| row.get("cnt"))
        .and_then(Value::as_i64)
        .and_then(|n| u64::try_from(n).ok())
        .unwrap_or(0)
}

// ---------------------------------------------------------------------------
// PluginMessagingSettings
// ---------------------------------------------------------------------------

/// Plugin-scoped [`MessagingSettingsStorage`] backed by [`PluginStoreHandle`] settings
/// (`get_setting`, `set_setting`, `delete_setting`) with per-instance async serialization so
/// read-modify-write [`MessagingSettingsStorage::update_json`] calls remain atomic.
#[derive(Clone, Debug)]
pub struct PluginMessagingSettings {
    store: PluginStoreHandle,
    update_lock: Arc<tokio::sync::Mutex<()>>,
}

impl PluginMessagingSettings {
    /// Wraps the plugin-scoped [`PluginStoreHandle`].
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self {
            store,
            update_lock: Arc::new(tokio::sync::Mutex::new(())),
        }
    }
}

impl MessagingSettingsStorage for PluginMessagingSettings {
    fn get_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, MessagingStorageError>> {
        Box::pin(async move {
            self.store
                .get_setting(key)
                .await
                .map(|opt| opt.filter(|v| !v.is_null()))
                .map_err(map_store_err)
        })
    }

    fn set_json<'a>(
        &'a self,
        key: &'a str,
        value: Value,
    ) -> BoxFuture<'a, Result<(), MessagingStorageError>> {
        Box::pin(async move {
            let _guard = self.update_lock.lock().await;
            self.store
                .set_setting(key, value)
                .await
                .map_err(map_store_err)
        })
    }

    fn remove_json<'a>(
        &'a self,
        key: &'a str,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let _guard = self.update_lock.lock().await;
            let existed = self
                .store
                .get_setting(key)
                .await
                .map_err(map_store_err)?
                .is_some();
            if existed {
                self.store
                    .delete_setting(key)
                    .await
                    .map_err(map_store_err)?;
            }
            Ok(existed)
        })
    }

    fn update_json<'a>(
        &'a self,
        key: &'a str,
        change: Box<dyn FnOnce(Option<Value>) -> Result<Value, MessagingStorageError> + Send + 'a>,
    ) -> BoxFuture<'a, Result<(), MessagingStorageError>> {
        Box::pin(async move {
            let _guard = self.update_lock.lock().await;
            let current = self
                .store
                .get_setting(key)
                .await
                .map_err(map_store_err)?
                .filter(|v| !v.is_null());
            let next = change(current)?;
            self.store
                .set_setting(key, next)
                .await
                .map_err(map_store_err)
        })
    }
}

// ---------------------------------------------------------------------------
// PluginSlackStorage
// ---------------------------------------------------------------------------

/// Plugin-owned [`SlackStorage`] backed by `plugin_messaging_slack` via [`PluginStoreHandle`].
#[derive(Clone, Debug)]
pub struct PluginSlackStorage {
    store: PluginStoreHandle,
}

impl PluginSlackStorage {
    /// Creates a plugin-owned Slack message store backed by `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

fn slack_params(message: &SlackMessage) -> Vec<SqlParam> {
    vec![
        SqlParam::Text(message.id.clone()),
        SqlParam::Text(message.workspace.clone()),
        SqlParam::Text(message.who.clone()),
        SqlParam::Text(message.body.clone()),
        SqlParam::Integer(message.at.as_millisecond()),
        SqlParam::Integer(i64::from(message.from_me)),
        opt_text_param(message.sender.as_deref()),
        opt_text_param(message.channel.as_deref()),
    ]
}

fn decode_slack_row(row: &SqlRow) -> Result<SlackMessage, MessagingStorageError> {
    let table = "plugin_messaging_slack";
    Ok(SlackMessage {
        id: req_string(row, table, "id")?,
        workspace: req_string(row, table, "workspace")?,
        who: req_string(row, table, "who")?,
        body: req_string(row, table, "body")?,
        at: decode_timestamp(req_i64(row, table, "at")?, table, "at")?,
        from_me: req_bool(row, table, "from_me")?,
        sender: opt_string(row, table, "sender")?,
        channel: opt_string(row, table, "channel")?,
    })
}

impl SlackStorage for PluginSlackStorage {
    fn keep<'a>(
        &'a self,
        message: &'a SlackMessage,
    ) -> BoxFuture<'a, Result<(), MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "INSERT OR IGNORE INTO plugin_messaging_slack ({SLACK_COLS}) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
            );
            let inserted = self
                .store
                .execute(&sql, slack_params(message))
                .await
                .map_err(map_store_err)?;
            if inserted == 0 {
                let _ = self
                    .store
                    .execute(
                        "UPDATE plugin_messaging_slack SET body = ?1 WHERE id = ?2",
                        vec![
                            SqlParam::Text(message.body.clone()),
                            SqlParam::Text(message.id.clone()),
                        ],
                    )
                    .await
                    .map_err(map_store_err)?;
            }
            Ok(())
        })
    }

    fn add<'a>(
        &'a self,
        message: &'a SlackMessage,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "INSERT OR IGNORE INTO plugin_messaging_slack ({SLACK_COLS}) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
            );
            let inserted = self
                .store
                .execute(&sql, slack_params(message))
                .await
                .map_err(map_store_err)?;
            Ok(inserted > 0)
        })
    }

    fn get<'a>(
        &'a self,
        id: &'a str,
    ) -> BoxFuture<'a, Result<Option<SlackMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let sql =
                format!("SELECT {SLACK_COLS} FROM plugin_messaging_slack WHERE id = ?1 LIMIT 1");
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Text(id.to_owned())])
                .await
                .map_err(map_store_err)?;
            rows.first().map(decode_slack_row).transpose()
        })
    }

    fn last_mine<'a>(
        &'a self,
        workspace: &'a str,
    ) -> BoxFuture<'a, Result<Option<Timestamp>, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT MAX(at) AS last FROM plugin_messaging_slack \
                     WHERE workspace = ?1 AND from_me = 1 AND channel IS NOT NULL",
                    vec![SqlParam::Text(workspace.to_owned())],
                )
                .await
                .map_err(map_store_err)?;
            rows.first()
                .and_then(|row| opt_i64(row, "plugin_messaging_slack", "last").transpose())
                .transpose()?
                .map(|ms| decode_timestamp(ms, "plugin_messaging_slack", "at"))
                .transpose()
        })
    }

    fn last_notification(&self) -> BoxFuture<'_, Result<Option<Timestamp>, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT MAX(at) AS last FROM plugin_messaging_slack WHERE channel IS NULL",
                    vec![],
                )
                .await
                .map_err(map_store_err)?;
            rows.first()
                .and_then(|row| opt_i64(row, "plugin_messaging_slack", "last").transpose())
                .transpose()?
                .map(|ms| decode_timestamp(ms, "plugin_messaging_slack", "at"))
                .transpose()
        })
    }

    fn channels<'a>(
        &'a self,
        workspace: &'a str,
        who: &'a str,
    ) -> BoxFuture<'a, Result<Vec<String>, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT DISTINCT channel FROM plugin_messaging_slack \
                     WHERE workspace = ?1 AND who = ?2 AND channel IS NOT NULL",
                    vec![
                        SqlParam::Text(workspace.to_owned()),
                        SqlParam::Text(who.to_owned()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            let mut out = Vec::with_capacity(rows.len());
            for row in &rows {
                if let Some(channel) = opt_string(row, "plugin_messaging_slack", "channel")? {
                    out.push(channel);
                }
            }
            Ok(out)
        })
    }

    fn conversations(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<SlackConversation>, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT workspace, who, COUNT(id) AS n, COALESCE(SUM(from_me), 0) AS mine, \
                     MAX(at) AS last \
                     FROM plugin_messaging_slack \
                     WHERE at > ?1 \
                     GROUP BY workspace, who \
                     ORDER BY last DESC",
                    vec![SqlParam::Integer(since.as_millisecond())],
                )
                .await
                .map_err(map_store_err)?;
            let table = "plugin_messaging_slack";
            rows.iter()
                .map(|row| {
                    let n = req_i64(row, table, "n")?;
                    let mine = opt_i64(row, table, "mine")?.unwrap_or(0);
                    let last = req_i64(row, table, "last")?;
                    Ok(SlackConversation {
                        workspace: req_string(row, table, "workspace")?,
                        who: req_string(row, table, "who")?,
                        messages: u64::try_from(n).unwrap_or(0),
                        mine: u64::try_from(mine).unwrap_or(0),
                        last_at: decode_timestamp(last, table, "at")?,
                    })
                })
                .collect()
        })
    }

    fn messages<'a>(
        &'a self,
        workspace: &'a str,
        who: &'a str,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<SlackMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {SLACK_COLS} FROM plugin_messaging_slack \
                 WHERE workspace = ?1 AND who = ?2 \
                 ORDER BY at DESC LIMIT ?3"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(workspace.to_owned()),
                        SqlParam::Text(who.to_owned()),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            let mut out = rows
                .iter()
                .map(decode_slack_row)
                .collect::<Result<Vec<_>, _>>()?;
            out.reverse();
            Ok(out)
        })
    }

    fn search<'a>(
        &'a self,
        words: &'a str,
        since: Timestamp,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<SlackMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let pattern = like_pattern(words);
            let sql = format!(
                "SELECT {SLACK_COLS} FROM plugin_messaging_slack \
                 WHERE at > ?1 \
                   AND (body LIKE ?2 ESCAPE '\\' OR who LIKE ?2 ESCAPE '\\' \
                        OR sender LIKE ?2 ESCAPE '\\') \
                 ORDER BY at DESC LIMIT ?3"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Integer(since.as_millisecond()),
                        SqlParam::Text(pattern),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            rows.iter().map(decode_slack_row).collect()
        })
    }

    fn replace_in_body<'a>(
        &'a self,
        id: &'a str,
        old: &'a str,
        new: &'a str,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT body FROM plugin_messaging_slack WHERE id = ?1 LIMIT 1",
                    vec![SqlParam::Text(id.to_owned())],
                )
                .await
                .map_err(map_store_err)?;
            let Some(row) = rows.first() else {
                return Ok(false);
            };
            let current = req_string(row, "plugin_messaging_slack", "body")?;
            let updated = current.replace(old, new);
            if updated != current {
                let _ = self
                    .store
                    .execute(
                        "UPDATE plugin_messaging_slack SET body = ?1 WHERE id = ?2",
                        vec![SqlParam::Text(updated), SqlParam::Text(id.to_owned())],
                    )
                    .await
                    .map_err(map_store_err)?;
            }
            Ok(true)
        })
    }
}

// ---------------------------------------------------------------------------
// PluginMailStorage
// ---------------------------------------------------------------------------

/// Plugin-owned [`MailStorage`] backed by `plugin_messaging_mail` via [`PluginStoreHandle`].
#[derive(Clone, Debug)]
pub struct PluginMailStorage {
    store: PluginStoreHandle,
}

impl PluginMailStorage {
    /// Creates a plugin-owned mail message store backed by `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    async fn grouped(
        &self,
        column: &str,
        since: Timestamp,
        limit: Option<i64>,
    ) -> Result<Vec<MailConversation>, MessagingStorageError> {
        let mut sql = format!(
            "SELECT chat, account, MAX(who) AS who, COUNT(id) AS n, \
             COALESCE(SUM(from_me), 0) AS mine, MAX(at) AS last \
             FROM plugin_messaging_mail \
             WHERE {column} > ?1 AND loud = 1 \
             GROUP BY chat, account"
        );
        let mut params = vec![SqlParam::Integer(since.as_millisecond())];
        if let Some(limit) = limit {
            sql.push_str(" ORDER BY last DESC LIMIT ?2");
            params.push(SqlParam::Integer(limit));
        }
        let rows = self
            .store
            .query(&sql, params)
            .await
            .map_err(map_store_err)?;
        let table = "plugin_messaging_mail";
        rows.iter()
            .map(|row| {
                let n = req_i64(row, table, "n")?;
                let mine = opt_i64(row, table, "mine")?.unwrap_or(0);
                let last = req_i64(row, table, "last")?;
                Ok(MailConversation {
                    chat: req_string(row, table, "chat")?,
                    account: req_string(row, table, "account")?,
                    who: req_string(row, table, "who")?,
                    messages: u64::try_from(n).unwrap_or(0),
                    mine: u64::try_from(mine).unwrap_or(0),
                    last_at: decode_timestamp(last, table, "at")?,
                })
            })
            .collect()
    }
}

fn decode_mail_row(row: &SqlRow) -> Result<MailMessage, MessagingStorageError> {
    let table = "plugin_messaging_mail";
    Ok(MailMessage {
        id: req_string(row, table, "id")?,
        account: req_string(row, table, "account")?,
        chat: req_string(row, table, "chat")?,
        who: req_string(row, table, "who")?,
        sender: req_string(row, table, "sender")?,
        from_me: req_bool(row, table, "from_me")?,
        subject: req_string(row, table, "subject")?,
        body: req_string(row, table, "body")?,
        at: decode_timestamp(req_i64(row, table, "at")?, table, "at")?,
        got: decode_timestamp(req_i64(row, table, "got")?, table, "got")?,
        loud: req_bool(row, table, "loud")?,
        thread: opt_string(row, table, "thread")?,
    })
}

impl MailStorage for PluginMailStorage {
    fn add<'a>(
        &'a self,
        message: &'a MailMessage,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "INSERT OR IGNORE INTO plugin_messaging_mail ({MAIL_COLS}) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)"
            );
            let inserted = self
                .store
                .execute(
                    &sql,
                    vec![
                        SqlParam::Text(message.id.clone()),
                        SqlParam::Text(message.account.clone()),
                        SqlParam::Text(message.chat.clone()),
                        SqlParam::Text(message.who.clone()),
                        SqlParam::Text(message.sender.clone()),
                        SqlParam::Integer(i64::from(message.from_me)),
                        SqlParam::Text(message.subject.clone()),
                        SqlParam::Text(message.body.clone()),
                        SqlParam::Integer(message.at.as_millisecond()),
                        SqlParam::Integer(message.got.as_millisecond()),
                        SqlParam::Integer(i64::from(message.loud)),
                        opt_text_param(message.thread.as_deref()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            Ok(inserted > 0)
        })
    }

    fn has<'a>(&'a self, id: &'a str) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT COUNT(*) AS cnt FROM plugin_messaging_mail WHERE id = ?1",
                    vec![SqlParam::Text(id.to_owned())],
                )
                .await
                .map_err(map_store_err)?;
            Ok(decode_count(&rows) > 0)
        })
    }

    fn count<'a>(&'a self, account: &'a str) -> BoxFuture<'a, Result<u64, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT COUNT(*) AS cnt FROM plugin_messaging_mail WHERE account = ?1",
                    vec![SqlParam::Text(account.to_owned())],
                )
                .await
                .map_err(map_store_err)?;
            Ok(decode_count(&rows))
        })
    }

    fn conversations(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<MailConversation>, MessagingStorageError>> {
        Box::pin(async move {
            self.grouped("at", since, Some(MAX_MAIL_CONVERSATIONS))
                .await
        })
    }

    fn changes(
        &self,
        since: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<MailConversation>, MessagingStorageError>> {
        Box::pin(async move { self.grouped("got", since, None).await })
    }

    fn messages<'a>(
        &'a self,
        chat: &'a str,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<MailMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {MAIL_COLS} FROM plugin_messaging_mail \
                 WHERE chat = ?1 ORDER BY at DESC LIMIT ?2"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(chat.to_owned()),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            let mut out = rows
                .iter()
                .map(decode_mail_row)
                .collect::<Result<Vec<_>, _>>()?;
            out.reverse();
            Ok(out)
        })
    }

    fn new_since<'a>(
        &'a self,
        chat: &'a str,
        since: Timestamp,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<MailMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {MAIL_COLS} FROM plugin_messaging_mail \
                 WHERE chat = ?1 AND got > ?2 ORDER BY at DESC LIMIT ?3"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(chat.to_owned()),
                        SqlParam::Integer(since.as_millisecond()),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            let mut out = rows
                .iter()
                .map(decode_mail_row)
                .collect::<Result<Vec<_>, _>>()?;
            out.reverse();
            Ok(out)
        })
    }

    fn search<'a>(
        &'a self,
        account: &'a str,
        words: &'a str,
        since: Timestamp,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<MailMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let pattern = like_pattern(words);
            let sql = format!(
                "SELECT {MAIL_COLS} FROM plugin_messaging_mail \
                 WHERE account = ?1 AND at > ?2 \
                   AND (body LIKE ?3 ESCAPE '\\' OR subject LIKE ?3 ESCAPE '\\' \
                        OR sender LIKE ?3 ESCAPE '\\' OR who LIKE ?3 ESCAPE '\\' \
                        OR chat LIKE ?3 ESCAPE '\\') \
                 ORDER BY at DESC LIMIT ?4"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(account.to_owned()),
                        SqlParam::Integer(since.as_millisecond()),
                        SqlParam::Text(pattern),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            rows.iter().map(decode_mail_row).collect()
        })
    }
}

// ---------------------------------------------------------------------------
// PluginVoiceNoteStorage
// ---------------------------------------------------------------------------

/// Plugin-owned [`VoiceNoteStorage`] backed by `plugin_messaging_voice_notes` via
/// [`PluginStoreHandle`].
#[derive(Clone, Debug)]
pub struct PluginVoiceNoteStorage {
    store: PluginStoreHandle,
}

impl PluginVoiceNoteStorage {
    /// Creates a plugin-owned voice-note store backed by `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

fn decode_voice_note_row(row: &SqlRow) -> Result<VoiceNote, MessagingStorageError> {
    let table = "plugin_messaging_voice_notes";
    let source_word = req_string(row, table, "source")?;
    let status_word = req_string(row, table, "status")?;
    let tries = u32::try_from(req_i64(row, table, "tries")?).unwrap_or(0);
    Ok(VoiceNote {
        id: req_string(row, table, "id")?,
        source: VoiceSource::from_word(&source_word).unwrap_or(VoiceSource::IMessage),
        reference: req_string(row, table, "ref")?,
        name: opt_string(row, table, "name")?,
        seconds: opt_f64(row, table, "seconds")?,
        status: VoiceStatus::from_word(&status_word),
        text: opt_string(row, table, "text")?,
        error: opt_string(row, table, "error")?,
        tries,
        next_at: opt_i64(row, table, "next_at")?
            .map(|ms| decode_timestamp(ms, table, "next_at"))
            .transpose()?,
        chat: opt_string(row, table, "chat")?,
        chat_name: opt_string(row, table, "chat_name")?,
        sender: opt_string(row, table, "sender")?,
        msg_at: opt_i64(row, table, "msg_at")?
            .map(|ms| decode_timestamp(ms, table, "msg_at"))
            .transpose()?,
        msg: opt_string(row, table, "msg")?,
        shown: opt_string(row, table, "shown")?,
        at: decode_timestamp(req_i64(row, table, "at")?, table, "at")?,
        done_at: opt_i64(row, table, "done_at")?
            .map(|ms| decode_timestamp(ms, table, "done_at"))
            .transpose()?,
    })
}

impl VoiceNoteStorage for PluginVoiceNoteStorage {
    fn seen<'a>(
        &'a self,
        seen: &'a SeenNote,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<VoiceNote, MessagingStorageError>> {
        Box::pin(async move {
            let insert_sql = format!(
                "INSERT OR IGNORE INTO plugin_messaging_voice_notes ({VOICE_NOTE_COLS}) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, NULL, 0, NULL, \
                         ?7, ?8, ?9, ?10, ?11, NULL, ?12, NULL)"
            );
            let inserted = self
                .store
                .execute(
                    &insert_sql,
                    vec![
                        SqlParam::Text(seen.id.clone()),
                        SqlParam::Text(seen.source.as_str().to_owned()),
                        SqlParam::Text(seen.reference.clone()),
                        opt_text_param(seen.name.as_deref()),
                        opt_f64_param(seen.seconds),
                        SqlParam::Text(VoiceStatus::New.as_str().to_owned()),
                        opt_text_param(seen.chat.as_deref()),
                        opt_text_param(seen.chat_name.as_deref()),
                        opt_text_param(seen.sender.as_deref()),
                        opt_i64_param(seen.msg_at.map(Timestamp::as_millisecond)),
                        opt_text_param(seen.msg.as_deref()),
                        SqlParam::Integer(now.as_millisecond()),
                    ],
                )
                .await
                .map_err(map_store_err)?;

            if inserted == 0 {
                let _ = self
                    .store
                    .execute(
                        "UPDATE plugin_messaging_voice_notes \
                         SET ref = ?1, \
                             chat = COALESCE(chat, ?2), \
                             chat_name = COALESCE(chat_name, ?3), \
                             sender = COALESCE(sender, ?4), \
                             msg_at = COALESCE(msg_at, ?5), \
                             msg = COALESCE(msg, ?6), \
                             seconds = COALESCE(seconds, ?7) \
                         WHERE id = ?8",
                        vec![
                            SqlParam::Text(seen.reference.clone()),
                            opt_text_param(seen.chat.as_deref()),
                            opt_text_param(seen.chat_name.as_deref()),
                            opt_text_param(seen.sender.as_deref()),
                            opt_i64_param(seen.msg_at.map(Timestamp::as_millisecond)),
                            opt_text_param(seen.msg.as_deref()),
                            opt_f64_param(seen.seconds),
                            SqlParam::Text(seen.id.clone()),
                        ],
                    )
                    .await
                    .map_err(map_store_err)?;
            }

            self.get(&seen.id).await?.ok_or_else(|| {
                MessagingStorageError(format!(
                    "voice note '{}' missing after upsert into plugin_messaging_voice_notes",
                    seen.id
                ))
            })
        })
    }

    fn get<'a>(
        &'a self,
        id: &'a str,
    ) -> BoxFuture<'a, Result<Option<VoiceNote>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {VOICE_NOTE_COLS} FROM plugin_messaging_voice_notes WHERE id = ?1 LIMIT 1"
            );
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Text(id.to_owned())])
                .await
                .map_err(map_store_err)?;
            rows.first().map(decode_voice_note_row).transpose()
        })
    }

    fn finish<'a>(
        &'a self,
        id: &'a str,
        outcome: &'a VoiceNoteOutcome,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<(), MessagingStorageError>> {
        Box::pin(async move {
            match outcome {
                VoiceNoteOutcome::Done { text, seconds } => {
                    let _ = self
                        .store
                        .execute(
                            "UPDATE plugin_messaging_voice_notes \
                             SET status = ?1, text = ?2, error = NULL, done_at = ?3, \
                                 seconds = COALESCE(?4, seconds) \
                             WHERE id = ?5",
                            vec![
                                SqlParam::Text(VoiceStatus::Done.as_str().to_owned()),
                                SqlParam::Text(text.clone()),
                                SqlParam::Integer(now.as_millisecond()),
                                opt_f64_param(*seconds),
                                SqlParam::Text(id.to_owned()),
                            ],
                        )
                        .await
                        .map_err(map_store_err)?;
                }
                VoiceNoteOutcome::Long { seconds } => {
                    let _ = self
                        .store
                        .execute(
                            "UPDATE plugin_messaging_voice_notes \
                             SET status = ?1, done_at = ?2, seconds = COALESCE(?3, seconds) \
                             WHERE id = ?4",
                            vec![
                                SqlParam::Text(VoiceStatus::Long.as_str().to_owned()),
                                SqlParam::Integer(now.as_millisecond()),
                                opt_f64_param(*seconds),
                                SqlParam::Text(id.to_owned()),
                            ],
                        )
                        .await
                        .map_err(map_store_err)?;
                }
                VoiceNoteOutcome::Failed {
                    error,
                    tries,
                    next_at,
                } => {
                    let status = if next_at.is_some() {
                        VoiceStatus::Failed
                    } else {
                        VoiceStatus::GaveUp
                    };
                    let _ = self
                        .store
                        .execute(
                            "UPDATE plugin_messaging_voice_notes \
                             SET status = ?1, tries = ?2, error = ?3, next_at = ?4 \
                             WHERE id = ?5",
                            vec![
                                SqlParam::Text(status.as_str().to_owned()),
                                SqlParam::Integer(i64::from(*tries)),
                                SqlParam::Text(error.clone()),
                                opt_i64_param(next_at.map(Timestamp::as_millisecond)),
                                SqlParam::Text(id.to_owned()),
                            ],
                        )
                        .await
                        .map_err(map_store_err)?;
                }
            }
            Ok(())
        })
    }

    fn set_shown<'a>(
        &'a self,
        id: &'a str,
        shown: &'a str,
    ) -> BoxFuture<'a, Result<(), MessagingStorageError>> {
        Box::pin(async move {
            let _ = self
                .store
                .execute(
                    "UPDATE plugin_messaging_voice_notes SET shown = ?1 WHERE id = ?2",
                    vec![
                        SqlParam::Text(shown.to_owned()),
                        SqlParam::Text(id.to_owned()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            Ok(())
        })
    }

    fn due(
        &self,
        now: Timestamp,
        stale: Timestamp,
    ) -> BoxFuture<'_, Result<Vec<String>, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT id FROM plugin_messaging_voice_notes \
                     WHERE (status = ?1 AND next_at <= ?2) \
                        OR (status = ?3 AND at < ?4)",
                    vec![
                        SqlParam::Text(VoiceStatus::Failed.as_str().to_owned()),
                        SqlParam::Integer(now.as_millisecond()),
                        SqlParam::Text(VoiceStatus::New.as_str().to_owned()),
                        SqlParam::Integer(stale.as_millisecond()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            rows.iter()
                .map(|row| req_string(row, "plugin_messaging_voice_notes", "id"))
                .collect()
        })
    }

    fn search<'a>(
        &'a self,
        words: &'a str,
        since: Timestamp,
        limit: usize,
    ) -> BoxFuture<'a, Result<Vec<VoiceNote>, MessagingStorageError>> {
        Box::pin(async move {
            let pattern = like_pattern(words);
            let sql = format!(
                "SELECT {VOICE_NOTE_COLS} FROM plugin_messaging_voice_notes \
                 WHERE status = ?1 \
                   AND source IN (?2, ?3) \
                   AND COALESCE(msg_at, at) > ?4 \
                   AND (text LIKE ?5 ESCAPE '\\' OR chat_name LIKE ?5 ESCAPE '\\' \
                        OR sender LIKE ?5 ESCAPE '\\') \
                 ORDER BY COALESCE(msg_at, at) DESC \
                 LIMIT ?6"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(VoiceStatus::Done.as_str().to_owned()),
                        SqlParam::Text(VoiceSource::WhatsApp.as_str().to_owned()),
                        SqlParam::Text(VoiceSource::IMessage.as_str().to_owned()),
                        SqlParam::Integer(since.as_millisecond()),
                        SqlParam::Text(pattern),
                        SqlParam::Integer(i64::try_from(limit).unwrap_or(i64::MAX)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            rows.iter().map(decode_voice_note_row).collect()
        })
    }

    fn done_after(
        &self,
        after: Option<Timestamp>,
        limit: u64,
    ) -> BoxFuture<'_, Result<Vec<VoiceNote>, MessagingStorageError>> {
        Box::pin(async move {
            let (sql, params) = if let Some(after) = after {
                (
                    format!(
                        "SELECT {VOICE_NOTE_COLS} FROM plugin_messaging_voice_notes \
                         WHERE status = ?1 AND done_at IS NOT NULL AND done_at > ?2 \
                         ORDER BY done_at ASC LIMIT ?3"
                    ),
                    vec![
                        SqlParam::Text(VoiceStatus::Done.as_str().to_owned()),
                        SqlParam::Integer(after.as_millisecond()),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
            } else {
                (
                    format!(
                        "SELECT {VOICE_NOTE_COLS} FROM plugin_messaging_voice_notes \
                         WHERE status = ?1 AND done_at IS NOT NULL \
                         ORDER BY done_at ASC LIMIT ?2"
                    ),
                    vec![
                        SqlParam::Text(VoiceStatus::Done.as_str().to_owned()),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
            };
            let rows = self
                .store
                .query(&sql, params)
                .await
                .map_err(map_store_err)?;
            rows.iter().map(decode_voice_note_row).collect()
        })
    }

    fn retry_slack(&self, now: Timestamp) -> BoxFuture<'_, Result<u64, MessagingStorageError>> {
        Box::pin(async move {
            self.store
                .execute(
                    "UPDATE plugin_messaging_voice_notes \
                     SET status = ?1, next_at = ?2, tries = 0 \
                     WHERE source = ?3 AND status IN (?4, ?5)",
                    vec![
                        SqlParam::Text(VoiceStatus::Failed.as_str().to_owned()),
                        SqlParam::Integer(now.as_millisecond()),
                        SqlParam::Text(VoiceSource::Slack.as_str().to_owned()),
                        SqlParam::Text(VoiceStatus::Failed.as_str().to_owned()),
                        SqlParam::Text(VoiceStatus::GaveUp.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(map_store_err)
        })
    }
}

// ---------------------------------------------------------------------------
// PluginWhatsAppStorage
// ---------------------------------------------------------------------------

/// Plugin-owned [`WhatsAppStorage`] backed by `plugin_messaging_wa_chats`,
/// `plugin_messaging_wa_msgs`, and `plugin_messaging_wa_sent` via [`PluginStoreHandle`].
#[derive(Clone, Debug)]
pub struct PluginWhatsAppStorage {
    store: PluginStoreHandle,
}

impl PluginWhatsAppStorage {
    /// Creates a plugin-owned WhatsApp store backed by `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }
}

fn decode_wa_chat_row(row: &SqlRow) -> Result<WaChat, MessagingStorageError> {
    let table = "plugin_messaging_wa_chats";
    let kind_word = req_string(row, table, "kind")?;
    let status_word = req_string(row, table, "status")?;
    Ok(WaChat {
        jid: req_string(row, table, "jid")?,
        kind: ChatKind::from_word(&kind_word),
        name: opt_string(row, table, "name")?,
        status: ChatStatus::from_word(&status_word),
        via: opt_string(row, table, "via")?,
        task: opt_i64(row, table, "task")?,
        room: opt_i64(row, table, "room")?.map(RoomId::new),
        topics: opt_string(row, table, "topics")?,
        by: opt_string(row, table, "by")?,
        added: decode_timestamp(req_i64(row, table, "added")?, table, "added")?,
        updated: decode_timestamp(req_i64(row, table, "updated")?, table, "updated")?,
    })
}

fn decode_wa_msg_row(row: &SqlRow) -> Result<WaMessage, MessagingStorageError> {
    let table = "plugin_messaging_wa_msgs";
    Ok(WaMessage {
        chat: req_string(row, table, "chat")?,
        id: req_string(row, table, "id")?,
        sender: opt_string(row, table, "sender")?,
        who: opt_string(row, table, "who")?,
        text: opt_string(row, table, "text")?,
        at: decode_timestamp(req_i64(row, table, "at")?, table, "at")?,
        from_me: req_bool(row, table, "from_me")?,
        asked: req_bool(row, table, "asked")?,
        answered: req_bool(row, table, "answered")?,
    })
}

fn decode_wa_sent_row(row: &SqlRow) -> Result<WaSent, MessagingStorageError> {
    let table = "plugin_messaging_wa_sent";
    Ok(WaSent {
        id: req_i64(row, table, "id")?,
        chat: req_string(row, table, "chat")?,
        name: opt_string(row, table, "name")?,
        at: decode_timestamp(req_i64(row, table, "at")?, table, "at")?,
        text: req_string(row, table, "text")?,
        msg: opt_string(row, table, "msg")?,
        reply_to: opt_string(row, table, "reply_to")?,
        room: opt_i64(row, table, "room")?.map(RoomId::new),
    })
}

impl WhatsAppStorage for PluginWhatsAppStorage {
    fn chat<'a>(
        &'a self,
        jid: &'a str,
    ) -> BoxFuture<'a, Result<Option<WaChat>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {WA_CHAT_COLS} FROM plugin_messaging_wa_chats WHERE jid = ?1 LIMIT 1"
            );
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Text(jid.to_owned())])
                .await
                .map_err(map_store_err)?;
            rows.first().map(decode_wa_chat_row).transpose()
        })
    }

    fn chat_via<'a>(
        &'a self,
        via: &'a str,
    ) -> BoxFuture<'a, Result<Option<WaChat>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {WA_CHAT_COLS} FROM plugin_messaging_wa_chats WHERE via = ?1 LIMIT 1"
            );
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Text(via.to_owned())])
                .await
                .map_err(map_store_err)?;
            rows.first().map(decode_wa_chat_row).transpose()
        })
    }

    fn chats_named<'a>(
        &'a self,
        name: &'a str,
    ) -> BoxFuture<'a, Result<Vec<WaChat>, MessagingStorageError>> {
        Box::pin(async move {
            let lower = name.to_lowercase();
            Ok(self
                .chats()
                .await?
                .into_iter()
                .filter(|chat| {
                    chat.name
                        .as_deref()
                        .is_some_and(|n| n.to_lowercase() == lower)
                })
                .collect())
        })
    }

    fn pending_on(
        &self,
        task: i64,
    ) -> BoxFuture<'_, Result<Option<WaChat>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {WA_CHAT_COLS} FROM plugin_messaging_wa_chats \
                 WHERE task = ?1 AND status = ?2 LIMIT 1"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Integer(task),
                        SqlParam::Text(ChatStatus::Pending.as_str().to_owned()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            rows.first().map(decode_wa_chat_row).transpose()
        })
    }

    fn chats(&self) -> BoxFuture<'_, Result<Vec<WaChat>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!("SELECT {WA_CHAT_COLS} FROM plugin_messaging_wa_chats");
            let rows = self
                .store
                .query(&sql, vec![])
                .await
                .map_err(map_store_err)?;
            let mut chats = rows
                .iter()
                .map(decode_wa_chat_row)
                .collect::<Result<Vec<_>, _>>()?;
            chats.sort_by(|a, b| {
                (b.status == ChatStatus::Allowed)
                    .cmp(&(a.status == ChatStatus::Allowed))
                    .then_with(|| a.name.cmp(&b.name))
            });
            Ok(chats)
        })
    }

    fn add_chat<'a>(
        &'a self,
        chat: &'a WaChat,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "INSERT OR IGNORE INTO plugin_messaging_wa_chats ({WA_CHAT_COLS}) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)"
            );
            let inserted = self
                .store
                .execute(
                    &sql,
                    vec![
                        SqlParam::Text(chat.jid.clone()),
                        SqlParam::Text(chat.kind.as_str().to_owned()),
                        opt_text_param(chat.name.as_deref()),
                        SqlParam::Text(chat.status.as_str().to_owned()),
                        opt_text_param(chat.via.as_deref()),
                        opt_i64_param(chat.task),
                        opt_i64_param(chat.room.map(RoomId::get)),
                        opt_text_param(chat.topics.as_deref()),
                        opt_text_param(chat.by.as_deref()),
                        SqlParam::Integer(chat.added.as_millisecond()),
                        SqlParam::Integer(chat.updated.as_millisecond()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            Ok(inserted > 0)
        })
    }

    fn change<'a>(
        &'a self,
        jid: &'a str,
        change: WaChatChange,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<(), MessagingStorageError>> {
        Box::pin(async move {
            let mut clauses = vec!["updated = ?1".to_owned()];
            let mut params = vec![SqlParam::Integer(now.as_millisecond())];

            if let Some(name) = change.name {
                params.push(SqlParam::Text(name));
                clauses.push(format!("name = ?{}", params.len()));
            }
            if let Some(status) = change.status {
                params.push(SqlParam::Text(status.as_str().to_owned()));
                clauses.push(format!("status = ?{}", params.len()));
            }
            if let Some(via) = change.via {
                params.push(SqlParam::Text(via));
                clauses.push(format!("via = ?{}", params.len()));
            }
            if let Some(task) = change.task {
                params.push(SqlParam::Integer(task));
                clauses.push(format!("task = ?{}", params.len()));
            }
            if let Some(room) = change.room {
                params.push(opt_i64_param(room.map(RoomId::get)));
                clauses.push(format!("room = ?{}", params.len()));
            }
            if let Some(topics) = change.topics {
                params.push(opt_text_param(topics.as_deref()));
                clauses.push(format!("topics = ?{}", params.len()));
            }
            params.push(SqlParam::Text(jid.to_owned()));
            let sql = format!(
                "UPDATE plugin_messaging_wa_chats SET {} WHERE jid = ?{}",
                clauses.join(", "),
                params.len()
            );
            let _ = self
                .store
                .execute(&sql, params)
                .await
                .map_err(map_store_err)?;
            Ok(())
        })
    }

    fn keep<'a>(
        &'a self,
        message: &'a WaMessage,
        keep: u64,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let insert_sql = format!(
                "INSERT OR IGNORE INTO plugin_messaging_wa_msgs ({WA_MSG_COLS}) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
            );
            let inserted = self
                .store
                .execute(
                    &insert_sql,
                    vec![
                        SqlParam::Text(message.chat.clone()),
                        SqlParam::Text(message.id.clone()),
                        opt_text_param(message.sender.as_deref()),
                        opt_text_param(message.who.as_deref()),
                        opt_text_param(message.text.as_deref()),
                        SqlParam::Integer(message.at.as_millisecond()),
                        SqlParam::Integer(i64::from(message.from_me)),
                        SqlParam::Integer(i64::from(message.asked)),
                        SqlParam::Integer(i64::from(message.answered)),
                    ],
                )
                .await
                .map_err(map_store_err)?;

            let _ = self
                .store
                .execute(
                    "DELETE FROM plugin_messaging_wa_msgs \
                     WHERE chat = ?1 \
                       AND id NOT IN ( \
                           SELECT id FROM plugin_messaging_wa_msgs \
                           WHERE chat = ?2 \
                           ORDER BY at DESC \
                           LIMIT ?3 \
                       )",
                    vec![
                        SqlParam::Text(message.chat.clone()),
                        SqlParam::Text(message.chat.clone()),
                        SqlParam::Integer(clamp_limit(keep)),
                    ],
                )
                .await
                .map_err(map_store_err)?;

            Ok(inserted > 0)
        })
    }

    fn asks_since(&self, since: Timestamp) -> BoxFuture<'_, Result<u64, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT COUNT(*) AS cnt FROM plugin_messaging_wa_msgs \
                     WHERE asked = 1 AND at > ?1",
                    vec![SqlParam::Integer(since.as_millisecond())],
                )
                .await
                .map_err(map_store_err)?;
            Ok(decode_count(&rows))
        })
    }

    fn messages<'a>(
        &'a self,
        chat: &'a str,
        limit: u64,
    ) -> BoxFuture<'a, Result<Vec<WaMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {WA_MSG_COLS} FROM plugin_messaging_wa_msgs \
                 WHERE chat = ?1 ORDER BY at DESC LIMIT ?2"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(chat.to_owned()),
                        SqlParam::Integer(clamp_limit(limit)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            let mut out = rows
                .iter()
                .map(decode_wa_msg_row)
                .collect::<Result<Vec<_>, _>>()?;
            out.reverse();
            Ok(out)
        })
    }

    fn open_asks<'a>(
        &'a self,
        chat: &'a str,
        since: Timestamp,
    ) -> BoxFuture<'a, Result<Vec<WaMessage>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {WA_MSG_COLS} FROM plugin_messaging_wa_msgs \
                 WHERE chat = ?1 AND asked = 1 AND answered = 0 AND at > ?2 \
                 ORDER BY at DESC"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(chat.to_owned()),
                        SqlParam::Integer(since.as_millisecond()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            rows.iter().map(decode_wa_msg_row).collect()
        })
    }

    fn is_answered<'a>(
        &'a self,
        chat: &'a str,
        id: &'a str,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT COUNT(*) AS cnt FROM plugin_messaging_wa_msgs \
                     WHERE chat = ?1 AND id = ?2 AND answered = 1",
                    vec![
                        SqlParam::Text(chat.to_owned()),
                        SqlParam::Text(id.to_owned()),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            Ok(decode_count(&rows) > 0)
        })
    }

    fn set_answered<'a>(
        &'a self,
        chat: &'a str,
        id: &'a str,
        answered: bool,
    ) -> BoxFuture<'a, Result<bool, MessagingStorageError>> {
        Box::pin(async move {
            let affected = self
                .store
                .execute(
                    "UPDATE plugin_messaging_wa_msgs \
                     SET answered = ?1 \
                     WHERE chat = ?2 AND id = ?3 AND answered = ?4",
                    vec![
                        SqlParam::Integer(i64::from(answered)),
                        SqlParam::Text(chat.to_owned()),
                        SqlParam::Text(id.to_owned()),
                        SqlParam::Integer(i64::from(!answered)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            Ok(affected > 0)
        })
    }

    fn log_sent<'a>(
        &'a self,
        sent: &'a NewWaSentRecord,
    ) -> BoxFuture<'a, Result<WaSent, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "INSERT INTO plugin_messaging_wa_sent \
                 (chat, name, at, text, msg, reply_to, room) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) \
                 RETURNING {WA_SENT_COLS}"
            );
            let rows = self
                .store
                .query(
                    &sql,
                    vec![
                        SqlParam::Text(sent.chat.clone()),
                        opt_text_param(sent.name.as_deref()),
                        SqlParam::Integer(sent.at.as_millisecond()),
                        SqlParam::Text(sent.text.clone()),
                        opt_text_param(sent.msg.as_deref()),
                        opt_text_param(sent.reply_to.as_deref()),
                        opt_i64_param(sent.room.map(RoomId::get)),
                    ],
                )
                .await
                .map_err(map_store_err)?;
            let row = rows.first().ok_or_else(|| {
                MessagingStorageError(
                    "INSERT INTO plugin_messaging_wa_sent returned no row".to_owned(),
                )
            })?;
            decode_wa_sent_row(row)
        })
    }

    fn sent_count(&self) -> BoxFuture<'_, Result<u64, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT COUNT(*) AS cnt FROM plugin_messaging_wa_sent",
                    vec![],
                )
                .await
                .map_err(map_store_err)?;
            Ok(decode_count(&rows))
        })
    }

    fn sent_since(&self, since: Timestamp) -> BoxFuture<'_, Result<u64, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT COUNT(*) AS cnt FROM plugin_messaging_wa_sent WHERE at > ?1",
                    vec![SqlParam::Integer(since.as_millisecond())],
                )
                .await
                .map_err(map_store_err)?;
            Ok(decode_count(&rows))
        })
    }

    fn last_sent_in<'a>(
        &'a self,
        chat: &'a str,
    ) -> BoxFuture<'a, Result<Option<Timestamp>, MessagingStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT MAX(at) AS last FROM plugin_messaging_wa_sent WHERE chat = ?1",
                    vec![SqlParam::Text(chat.to_owned())],
                )
                .await
                .map_err(map_store_err)?;
            rows.first()
                .and_then(|row| opt_i64(row, "plugin_messaging_wa_sent", "last").transpose())
                .transpose()?
                .map(|ms| decode_timestamp(ms, "plugin_messaging_wa_sent", "at"))
                .transpose()
        })
    }

    fn recent_sent(&self, limit: u64) -> BoxFuture<'_, Result<Vec<WaSent>, MessagingStorageError>> {
        Box::pin(async move {
            let sql = format!(
                "SELECT {WA_SENT_COLS} FROM plugin_messaging_wa_sent ORDER BY id DESC LIMIT ?1"
            );
            let rows = self
                .store
                .query(&sql, vec![SqlParam::Integer(clamp_limit(limit))])
                .await
                .map_err(map_store_err)?;
            rows.iter().map(decode_wa_sent_row).collect()
        })
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::{Arc, Mutex, PoisonError};

    use futures_util::future::BoxFuture;
    use jiff::{SignedDuration, Timestamp};
    use opensecond_core::RoomId;
    use opensecond_core::messaging::mail::MailMessage;
    use opensecond_core::messaging::slack::SlackMessage;
    use opensecond_core::messaging::voice::{SeenNote, VoiceSource, VoiceStatus};
    use opensecond_core::messaging::whatsapp::{ChatKind, ChatStatus, WaChat, WaMessage};
    use opensecond_plugin_sdk::{
        PluginError, PluginStorageBackend, PluginStoreHandle, SqlParam, SqlRow,
    };
    use sea_orm::sqlx::{Column as _, Row as _, TypeInfo as _, ValueRef as _};
    use sea_orm::{ConnectOptions, ConnectionTrait, Database, DatabaseConnection, Statement};
    use serde_json::{Value, json};

    use crate::host::{MessagingSettings, SettingKey};

    use super::*;

    const MIGRATION_0001: &str = include_str!("../migrations/0001_messaging_tables.sql");
    const MIGRATION_0002: &str = include_str!("../migrations/0002_messaging_storage.sql");

    fn at(minutes: i64) -> Timestamp {
        Timestamp::from_millisecond(1_760_000_000_000).unwrap() + SignedDuration::from_mins(minutes)
    }

    #[derive(Debug)]
    struct SqliteMessagingStorage {
        conn: DatabaseConnection,
        settings: Mutex<BTreeMap<String, Value>>,
    }

    impl SqliteMessagingStorage {
        async fn open() -> Result<Self, PluginError> {
            let mut opts = ConnectOptions::new("sqlite::memory:");
            opts.max_connections(1);
            let conn = Database::connect(opts)
                .await
                .map_err(|err| PluginError::Storage(err.to_string()))?;
            let storage = Self {
                conn,
                settings: Mutex::new(BTreeMap::new()),
            };
            storage.apply_script(MIGRATION_0001).await?;
            storage.apply_script(MIGRATION_0002).await?;
            Ok(storage)
        }

        async fn apply_script(&self, script: &str) -> Result<(), PluginError> {
            for raw in script.split(';') {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    continue;
                }
                validate_messaging_sql(trimmed)?;
                let stmt =
                    Statement::from_string(self.conn.get_database_backend(), trimmed.to_owned());
                self.conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Migration(err.to_string()))?;
            }
            Ok(())
        }
    }

    fn validate_messaging_sql(sql: &str) -> Result<(), PluginError> {
        let upper = sql.to_ascii_uppercase();
        for forbidden in [
            "ON CONFLICT",
            "PRAGMA",
            "ATTACH",
            "DETACH",
            "REFERENCES",
            "SQLITE_MASTER",
            "SQLITE_SCHEMA",
        ] {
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
                "TABLE" | "INDEX" => {
                    let mut pos = i + 1;
                    if tokens
                        .get(pos)
                        .is_some_and(|w| w.eq_ignore_ascii_case("IF"))
                    {
                        pos += 3;
                    }
                    tokens.get(pos).copied()
                }
                "ON" if tokens
                    .first()
                    .is_some_and(|w| w.eq_ignore_ascii_case("CREATE")) =>
                {
                    tokens.get(i + 1).copied()
                }
                _ => None,
            };
            if let Some(table) = target
                && !table.starts_with("plugin_messaging_")
            {
                return Err(PluginError::Storage(format!(
                    "identifier '{table}' missing required 'plugin_messaging_' prefix in: {sql}"
                )));
            }
            i += 1;
        }
        Ok(())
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

    impl PluginStorageBackend for SqliteMessagingStorage {
        fn plugin_id(&self) -> &str {
            crate::MESSAGING_PLUGIN_ID
        }

        #[expect(
            clippy::unnecessary_literal_bound,
            reason = "PluginStorageBackend trait signature ties return lifetime to &self"
        )]
        fn table_prefix(&self) -> &str {
            "plugin_messaging_"
        }

        fn execute<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<u64, PluginError>> {
            Box::pin(async move {
                validate_messaging_sql(sql)?;
                let values: Vec<sea_orm::Value> = params.into_iter().map(map_param).collect();
                let stmt = Statement::from_sql_and_values(
                    self.conn.get_database_backend(),
                    sql.to_owned(),
                    values,
                );
                let res = self
                    .conn
                    .execute_raw(stmt)
                    .await
                    .map_err(|err| PluginError::Storage(err.to_string()))?;
                Ok(res.rows_affected())
            })
        }

        fn query<'a>(
            &'a self,
            sql: &'a str,
            params: Vec<SqlParam>,
        ) -> BoxFuture<'a, Result<Vec<SqlRow>, PluginError>> {
            Box::pin(async move {
                validate_messaging_sql(sql)?;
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
            Box::pin(async move {
                Ok(self
                    .settings
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .get(key)
                    .cloned())
            })
        }

        fn set_setting<'a>(
            &'a self,
            key: &'a str,
            value: Value,
        ) -> BoxFuture<'a, Result<(), PluginError>> {
            Box::pin(async move {
                self.settings
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .insert(key.to_owned(), value);
                Ok(())
            })
        }

        fn delete_setting<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<(), PluginError>> {
            Box::pin(async move {
                self.settings
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .remove(key);
                Ok(())
            })
        }
    }

    async fn open_handle() -> PluginStoreHandle {
        let backend = Arc::new(SqliteMessagingStorage::open().await.unwrap());
        PluginStoreHandle::new(backend)
    }

    fn slack(id: &str, who: &str, minutes: i64, from_me: bool) -> SlackMessage {
        SlackMessage {
            id: id.to_owned(),
            workspace: "Acme".to_owned(),
            who: who.to_owned(),
            body: format!("message {id}"),
            at: at(minutes),
            from_me,
            sender: Some(if from_me { "Owner" } else { who }.to_owned()),
            channel: Some("D1".to_owned()),
        }
    }

    #[tokio::test]
    async fn slack_storage_crud_ordering_search_and_body_updates() {
        let store = PluginSlackStorage::new(open_handle().await);

        store.keep(&slack("a", "Ann", 1, false)).await.unwrap();
        store.keep(&slack("b", "Ann", 2, true)).await.unwrap();
        store
            .keep(&slack("c", "#releases", 3, false))
            .await
            .unwrap();

        // keep() on an existing id updates only body, preserving other fields.
        let mut edited = slack("a", "Other", 99, true);
        edited.body = "message a, edited 100%_ready".to_owned();
        store.keep(&edited).await.unwrap();
        let fetched_a = store.get("a").await.unwrap().unwrap();
        assert_eq!(fetched_a.body, "message a, edited 100%_ready");
        assert_eq!(fetched_a.who, "Ann");
        assert_eq!(fetched_a.at, at(1));
        assert!(!fetched_a.from_me);

        // add() deduplicates on id.
        let mut notification = slack("n1", "Bo", 4, false);
        notification.channel = None;
        assert!(store.add(&notification).await.unwrap());
        assert!(!store.add(&notification).await.unwrap());

        // messages() returns newest N, oldest first.
        let ann = store.messages("Acme", "Ann", 10).await.unwrap();
        assert_eq!(
            ann.iter().map(|m| m.body.as_str()).collect::<Vec<_>>(),
            ["message a, edited 100%_ready", "message b"]
        );
        assert_eq!(store.messages("Acme", "Ann", 1).await.unwrap()[0].id, "b");

        // last_mine, last_notification, channels.
        assert_eq!(store.last_mine("Acme").await.unwrap(), Some(at(2)));
        assert_eq!(store.last_mine("Other").await.unwrap(), None);
        assert_eq!(store.last_notification().await.unwrap(), Some(at(4)));
        assert_eq!(store.channels("Acme", "Ann").await.unwrap(), ["D1"]);
        assert_eq!(
            store.channels("Acme", "Bo").await.unwrap(),
            Vec::<String>::new()
        );

        // conversations() newest first, accurate counts and mine sum.
        let conversations = store.conversations(at(0)).await.unwrap();
        assert_eq!(conversations[0].who, "Bo");
        let ann_conv = conversations.iter().find(|c| c.who == "Ann").unwrap();
        assert_eq!(
            (ann_conv.messages, ann_conv.mine, ann_conv.last_at),
            (2, 1, at(2))
        );
        assert_eq!(store.conversations(at(3)).await.unwrap().len(), 1);

        // search() case-insensitive across body/who/sender and escapes LIKE wildcards.
        let found = store.search("RELEASES", at(0), 10).await.unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].id, "c");
        assert_eq!(store.search("message", at(2), 10).await.unwrap().len(), 2);
        let wildcard_hits = store.search("100%_", at(0), 10).await.unwrap();
        assert_eq!(wildcard_hits.len(), 1);
        assert_eq!(wildcard_hits[0].id, "a");

        // replace_in_body().
        assert!(store.replace_in_body("c", "message", "note").await.unwrap());
        assert_eq!(store.get("c").await.unwrap().unwrap().body, "note c");
        assert!(store.replace_in_body("c", "absent", "x").await.unwrap());
        assert!(!store.replace_in_body("nope", "a", "b").await.unwrap());
    }

    fn mail(id: &str, chat: &str, minutes: i64, got: i64, loud: bool) -> MailMessage {
        MailMessage {
            id: format!("home:{id}"),
            account: "home".to_owned(),
            chat: chat.to_owned(),
            who: "Ann".to_owned(),
            sender: "Ann <ann@example.com>".to_owned(),
            from_me: false,
            subject: format!("Subject {id}"),
            body: "Lunch on Friday?".to_owned(),
            at: at(minutes),
            got: at(got),
            loud,
            thread: Some("t1".to_owned()),
        }
    }

    #[tokio::test]
    async fn mail_storage_dedupe_grouping_search_and_conversation_cap() {
        let store = PluginMailStorage::new(open_handle().await);
        let ann = "email:home:ann@example.com";

        assert!(store.add(&mail("1", ann, 1, 1, true)).await.unwrap());
        assert!(!store.add(&mail("1", ann, 1, 1, true)).await.unwrap());
        let mut mine_msg = mail("2", ann, 2, 10, true);
        mine_msg.from_me = true;
        assert!(store.add(&mine_msg).await.unwrap());
        assert!(
            store
                .add(&mail("3", "email:home:news@example.com", 3, 3, false))
                .await
                .unwrap()
        );

        assert!(store.has("home:2").await.unwrap());
        assert!(!store.has("home:missing").await.unwrap());
        assert_eq!(store.count("home").await.unwrap(), 3);
        assert_eq!(store.count("work").await.unwrap(), 0);

        // conversations() excludes quiet mail, counts mine, sorts newest first.
        let conversations = store.conversations(at(0)).await.unwrap();
        assert_eq!(conversations.len(), 1);
        assert_eq!(conversations[0].messages, 2);
        assert_eq!(conversations[0].mine, 1);
        assert_eq!(conversations[0].last_at, at(2));

        // changes() filters by got > since.
        let changes = store.changes(at(5)).await.unwrap();
        assert_eq!(changes.len(), 1);
        assert_eq!(changes[0].messages, 1);

        // messages() and new_since() oldest first.
        let msgs = store.messages(ann, 10).await.unwrap();
        assert_eq!(
            msgs.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(),
            ["home:1", "home:2"]
        );
        let recent = store.new_since(ann, at(5), 10).await.unwrap();
        assert_eq!(recent.len(), 1);
        assert_eq!(recent[0].id, "home:2");

        // search() includes quiet mail, filters by account and at > since.
        assert_eq!(
            store.search("home", "subject 3", at(0), 10).await.unwrap()[0].id,
            "home:3"
        );
        assert_eq!(
            store
                .search("away", "lunch", at(0), 10)
                .await
                .unwrap()
                .len(),
            0
        );

        // Conversations capped at 60 newest.
        for idx in 0..65_i64 {
            let mut m = mail(
                &format!("bulk-{idx}"),
                &format!("email:home:p{idx}@example.com"),
                100 + idx,
                100 + idx,
                true,
            );
            m.who = format!("Person {idx}");
            store.add(&m).await.unwrap();
        }
        let capped = store.conversations(at(0)).await.unwrap();
        assert_eq!(capped.len(), 60);
        assert_eq!(capped[0].chat, "email:home:p64@example.com");
    }

    fn seen_note(id: &str) -> SeenNote {
        SeenNote {
            id: id.to_owned(),
            source: VoiceSource::of_mac_id(id),
            reference: id.to_owned(),
            name: Some("voice.m4a".to_owned()),
            seconds: None,
            chat: Some("wa:12".to_owned()),
            chat_name: None,
            sender: Some("Ann".to_owned()),
            msg_at: Some(at(1)),
            msg: None,
        }
    }

    #[tokio::test]
    async fn voice_note_storage_seen_due_and_done_lifecycle() {
        let store = PluginVoiceNoteStorage::new(open_handle().await);

        let first = store.seen(&seen_note("wa:m1"), at(2)).await.unwrap();
        assert_eq!(first.status, VoiceStatus::New);
        assert_eq!(first.source, VoiceSource::WhatsApp);

        // Second sighting updates ref and fills missing fields only.
        let mut again = seen_note("wa:m1");
        again.reference = "wa:m1:v2".to_owned();
        again.chat_name = Some("Ann Lee".to_owned());
        again.seconds = Some(12.0);
        again.sender = Some("Someone Else".to_owned());
        let kept = store.seen(&again, at(3)).await.unwrap();
        assert_eq!(kept.reference, "wa:m1:v2");
        assert_eq!(kept.chat_name.as_deref(), Some("Ann Lee"));
        assert_eq!(kept.sender.as_deref(), Some("Ann"));
        assert_eq!(kept.seconds, Some(12.0));
        assert_eq!(kept.at, at(2));

        // due() checks stale new notes and failed notes whose next_at <= now.
        assert_eq!(
            store.due(at(10), at(1)).await.unwrap(),
            Vec::<String>::new()
        );
        assert_eq!(store.due(at(10), at(5)).await.unwrap(), ["wa:m1"]);

        store
            .finish(
                "wa:m1",
                &VoiceNoteOutcome::Failed {
                    error: "fetch failed".to_owned(),
                    tries: 1,
                    next_at: Some(at(20)),
                },
                at(10),
            )
            .await
            .unwrap();
        assert_eq!(
            store.due(at(19), at(0)).await.unwrap(),
            Vec::<String>::new()
        );
        assert_eq!(store.due(at(20), at(0)).await.unwrap(), ["wa:m1"]);

        store
            .finish(
                "wa:m1",
                &VoiceNoteOutcome::Done {
                    text: "see you at five".to_owned(),
                    seconds: None,
                },
                at(21),
            )
            .await
            .unwrap();
        let done = store.get("wa:m1").await.unwrap().unwrap();
        assert_eq!(done.status, VoiceStatus::Done);
        assert_eq!(done.seconds, Some(12.0));
        assert_eq!(done.error, None);
        assert_eq!(done.done_at, Some(at(21)));

        // search() filters by source IN ('wa','im'), status='done', msg_at/at > since.
        assert_eq!(store.search("FIVE", at(0), 5).await.unwrap().len(), 1);
        assert_eq!(store.search("five", at(1), 5).await.unwrap().len(), 0);
    }

    #[tokio::test]
    async fn voice_note_storage_long_done_after_slack_retry_and_shown() {
        let store = PluginVoiceNoteStorage::new(open_handle().await);

        let mut wa = seen_note("wa:m1");
        wa.seconds = Some(10.0);
        store.seen(&wa, at(1)).await.unwrap();
        store
            .finish(
                "wa:m1",
                &VoiceNoteOutcome::Done {
                    text: "five pm".to_owned(),
                    seconds: None,
                },
                at(21),
            )
            .await
            .unwrap();

        let mut long_note = seen_note("im:a2");
        long_note.source = VoiceSource::IMessage;
        long_note.msg_at = None;
        store.seen(&long_note, at(5)).await.unwrap();
        store
            .finish(
                "im:a2",
                &VoiceNoteOutcome::Long {
                    seconds: Some(900.0),
                },
                at(6),
            )
            .await
            .unwrap();
        let long_fetched = store.get("im:a2").await.unwrap().unwrap();
        assert_eq!(long_fetched.status, VoiceStatus::Long);
        assert_eq!(long_fetched.seconds, Some(900.0));

        // Done Slack note excluded from search() (WA/iMessage only) but returned by done_after().
        let slack_done = SeenNote {
            source: VoiceSource::Slack,
            reference: "acme|https://files.example/F2".to_owned(),
            ..seen_note("slack:F2")
        };
        store.seen(&slack_done, at(3)).await.unwrap();
        store
            .finish(
                "slack:F2",
                &VoiceNoteOutcome::Done {
                    text: "five o'clock".to_owned(),
                    seconds: Some(8.5),
                },
                at(25),
            )
            .await
            .unwrap();
        assert_eq!(store.search("five", at(0), 5).await.unwrap().len(), 1);
        let all_done = store.done_after(None, 10).await.unwrap();
        assert_eq!(
            all_done.iter().map(|n| n.id.as_str()).collect::<Vec<_>>(),
            ["wa:m1", "slack:F2"]
        );
        let after_21 = store.done_after(Some(at(21)), 10).await.unwrap();
        assert_eq!(after_21.len(), 1);
        assert_eq!(after_21[0].id, "slack:F2");

        // Slack GaveUp -> retry_slack resets status/tries/next_at; set_shown persists.
        let slack_fail = SeenNote {
            source: VoiceSource::Slack,
            reference: "acme|https://files.example/F1".to_owned(),
            ..seen_note("slack:F1")
        };
        store.seen(&slack_fail, at(1)).await.unwrap();
        store
            .finish(
                "slack:F1",
                &VoiceNoteOutcome::Failed {
                    error: "needs files:read".to_owned(),
                    tries: 4,
                    next_at: None,
                },
                at(2),
            )
            .await
            .unwrap();
        assert_eq!(
            store.get("slack:F1").await.unwrap().unwrap().status,
            VoiceStatus::GaveUp
        );
        assert_eq!(store.retry_slack(at(30)).await.unwrap(), 1);
        let retried = store.get("slack:F1").await.unwrap().unwrap();
        assert_eq!(
            (retried.status, retried.tries, retried.next_at),
            (VoiceStatus::Failed, 0, Some(at(30)))
        );
        store.set_shown("slack:F1", "[voice] hi").await.unwrap();
        assert_eq!(
            store
                .get("slack:F1")
                .await
                .unwrap()
                .unwrap()
                .shown
                .as_deref(),
            Some("[voice] hi")
        );
    }

    fn wa_chat(jid: &str, name: &str, kind: ChatKind) -> WaChat {
        WaChat {
            jid: jid.to_owned(),
            kind,
            name: Some(name.to_owned()),
            status: ChatStatus::Pending,
            via: None,
            task: None,
            room: None,
            topics: None,
            by: Some("owner".to_owned()),
            added: at(0),
            updated: at(0),
        }
    }

    fn wa_msg(chat: &str, id: &str, minutes: i64, asked: bool) -> WaMessage {
        WaMessage {
            chat: chat.to_owned(),
            id: id.to_owned(),
            sender: Some("15550100100@s.whatsapp.net".to_owned()),
            who: Some("Ann".to_owned()),
            text: Some(format!("text {id}")),
            at: at(minutes),
            from_me: false,
            asked,
            answered: false,
        }
    }

    #[tokio::test]
    async fn whatsapp_storage_chats_allowlist_and_partial_changes() {
        let store = PluginWhatsAppStorage::new(open_handle().await);
        let group = "1203630001@g.us";

        assert!(
            store
                .add_chat(&wa_chat(group, "Book Club", ChatKind::Group))
                .await
                .unwrap()
        );
        assert!(
            !store
                .add_chat(&wa_chat(group, "Other", ChatKind::Group))
                .await
                .unwrap()
        );
        store
            .add_chat(&wa_chat("15550100100@s.whatsapp.net", "Ann", ChatKind::Dm))
            .await
            .unwrap();

        store
            .change(
                group,
                WaChatChange {
                    status: Some(ChatStatus::Allowed),
                    task: Some(7),
                    room: Some(Some(RoomId::MAIN)),
                    topics: Some(Some("books".to_owned())),
                    ..WaChatChange::default()
                },
                at(5),
            )
            .await
            .unwrap();
        let kept = store.chat(group).await.unwrap().unwrap();
        assert_eq!(kept.status, ChatStatus::Allowed);
        assert_eq!(kept.room, Some(RoomId::MAIN));
        assert_eq!(kept.topics.as_deref(), Some("books"));
        assert_eq!(kept.by.as_deref(), Some("owner"));
        assert_eq!(kept.updated, at(5));

        // Clearing nullable fields with Some(None).
        store
            .change(
                group,
                WaChatChange {
                    room: Some(None),
                    topics: Some(None),
                    ..WaChatChange::default()
                },
                at(6),
            )
            .await
            .unwrap();
        let cleared = store.chat(group).await.unwrap().unwrap();
        assert_eq!(cleared.room, None);
        assert_eq!(cleared.topics, None);
        assert_eq!(cleared.updated, at(6));

        // chats() puts allowed first, then by name; chats_named() is case-insensitive.
        assert_eq!(store.chats().await.unwrap()[0].jid, group);
        assert_eq!(store.chats_named("book club").await.unwrap().len(), 1);
        assert!(store.pending_on(7).await.unwrap().is_none());

        store
            .change(
                "15550100100@s.whatsapp.net",
                WaChatChange {
                    via: Some("9988@lid".to_owned()),
                    task: Some(8),
                    ..WaChatChange::default()
                },
                at(6),
            )
            .await
            .unwrap();
        assert!(store.chat_via("9988@lid").await.unwrap().is_some());
        assert!(store.pending_on(8).await.unwrap().is_some());
    }

    #[tokio::test]
    async fn whatsapp_storage_messages_pruning_claims_and_sent_log() {
        let store = PluginWhatsAppStorage::new(open_handle().await);
        let group = "1203630001@g.us";

        // keep() inserts, deduplicates, and prunes to newest N per chat.
        for n in 0..5 {
            assert!(
                store
                    .keep(&wa_msg(group, &format!("m{n}"), n, n % 2 == 0), 3)
                    .await
                    .unwrap()
            );
        }
        assert!(!store.keep(&wa_msg(group, "m4", 4, true), 3).await.unwrap());
        let context = store.messages(group, 10).await.unwrap();
        assert_eq!(
            context.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(),
            ["m2", "m3", "m4"]
        );

        // asks_since, open_asks, and single-winner set_answered.
        assert_eq!(store.asks_since(at(0)).await.unwrap(), 2);
        let open = store.open_asks(group, at(0)).await.unwrap();
        assert_eq!(open[0].id, "m4");
        assert!(store.set_answered(group, "m4", true).await.unwrap());
        assert!(!store.set_answered(group, "m4", true).await.unwrap());
        assert!(store.is_answered(group, "m4").await.unwrap());
        assert!(store.set_answered(group, "m4", false).await.unwrap());
        assert!(!store.is_answered(group, "m4").await.unwrap());

        // log_sent, sent_count, sent_since, last_sent_in, recent_sent.
        let sent1 = store
            .log_sent(&NewWaSentRecord {
                chat: group.to_owned(),
                name: Some("Book Club".to_owned()),
                at: at(10),
                text: "Friday works".to_owned(),
                msg: Some("out1".to_owned()),
                reply_to: Some("m4".to_owned()),
                room: Some(RoomId::MAIN),
            })
            .await
            .unwrap();
        let sent2 = store
            .log_sent(&NewWaSentRecord {
                chat: group.to_owned(),
                name: Some("Book Club".to_owned()),
                at: at(12),
                text: "See you then".to_owned(),
                msg: Some("out2".to_owned()),
                reply_to: None,
                room: None,
            })
            .await
            .unwrap();
        assert!(sent2.id > sent1.id);
        assert_eq!(sent1.text, "Friday works");
        assert_eq!(store.sent_count().await.unwrap(), 2);
        assert_eq!(store.sent_since(at(9)).await.unwrap(), 2);
        assert_eq!(store.sent_since(at(10)).await.unwrap(), 1);
        assert_eq!(store.sent_since(at(12)).await.unwrap(), 0);
        assert_eq!(store.last_sent_in(group).await.unwrap(), Some(at(12)));
        assert_eq!(store.last_sent_in("120363000099@g.us").await.unwrap(), None);
        let recent = store.recent_sent(10).await.unwrap();
        assert_eq!(recent[0].id, sent2.id);
        assert_eq!(recent[1].id, sent1.id);
    }

    #[tokio::test]
    async fn plugin_messaging_settings_crud_atomic_update_and_typed_wrapper() {
        let handle = open_handle().await;
        let settings_store = Arc::new(PluginMessagingSettings::new(handle));

        assert_eq!(settings_store.get_json("missing").await.unwrap(), None);
        assert!(!settings_store.remove_json("missing").await.unwrap());

        // Null values are treated as absent on read but removable.
        settings_store
            .set_json("nullable", Value::Null)
            .await
            .unwrap();
        assert_eq!(settings_store.get_json("nullable").await.unwrap(), None);
        assert!(settings_store.remove_json("nullable").await.unwrap());
        assert!(!settings_store.remove_json("nullable").await.unwrap());

        // Typed MessagingSettings::from_storage round-trip.
        let typed = MessagingSettings::from_storage(Arc::clone(&settings_store) as _);
        let flag: SettingKey<bool> = SettingKey::new("waOn");
        assert!(typed.get_or(&flag, true).await.unwrap());
        typed.set(&flag, &false).await.unwrap();
        assert_eq!(typed.get(&flag).await.unwrap(), Some(false));
        assert!(typed.remove(&flag).await.unwrap());
        assert_eq!(typed.get(&flag).await.unwrap(), None);

        // Failed update closure leaves stored value untouched.
        let counter: SettingKey<i64> = SettingKey::new("counter");
        typed.set(&counter, &10).await.unwrap();
        let err = settings_store
            .update_json(
                "counter",
                Box::new(|_| Err(MessagingStorageError("boom".to_owned()))),
            )
            .await
            .unwrap_err();
        assert_eq!(err.0, "boom");
        assert_eq!(typed.get(&counter).await.unwrap(), Some(10));

        // Concurrent atomic updates do not lose increments.
        let mut tasks = Vec::new();
        for _ in 0..16 {
            let typed_clone = typed.clone();
            tasks.push(tokio::spawn(async move {
                typed_clone
                    .update(&counter, 0, |val| {
                        *val += 1;
                        *val
                    })
                    .await
                    .unwrap()
            }));
        }
        for handle in tasks {
            handle.await.unwrap();
        }
        assert_eq!(typed.get(&counter).await.unwrap(), Some(26));
    }

    const LEGACY_CORE_DDL: &[&str] = &[
        "CREATE TABLE slack (id TEXT PRIMARY KEY NOT NULL, workspace TEXT NOT NULL, \
         who TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, \
         from_me BOOLEAN NOT NULL DEFAULT 0, sender TEXT, channel TEXT)",
        "CREATE TABLE mail (id TEXT PRIMARY KEY NOT NULL, account TEXT NOT NULL, \
         chat TEXT NOT NULL, who TEXT NOT NULL, sender TEXT NOT NULL, \
         from_me BOOLEAN NOT NULL DEFAULT 0, subject TEXT NOT NULL, body TEXT NOT NULL, \
         at INTEGER NOT NULL, got INTEGER NOT NULL, loud BOOLEAN NOT NULL DEFAULT 1, \
         thread TEXT)",
        "CREATE TABLE voice_notes (id TEXT PRIMARY KEY NOT NULL, source TEXT NOT NULL, \
         ref TEXT NOT NULL, name TEXT, seconds REAL, status TEXT NOT NULL DEFAULT 'new', \
         text TEXT, error TEXT, tries INTEGER NOT NULL DEFAULT 0, next_at INTEGER, \
         chat TEXT, chat_name TEXT, sender TEXT, msg_at INTEGER, msg TEXT, shown TEXT, \
         at INTEGER NOT NULL, done_at INTEGER)",
        "CREATE TABLE wa_chats (jid TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, \
         name TEXT, status TEXT NOT NULL DEFAULT 'pending', via TEXT, task INTEGER, \
         room INTEGER, topics TEXT, \"by\" TEXT, added INTEGER NOT NULL, \
         updated INTEGER NOT NULL)",
        "CREATE TABLE wa_msgs (chat TEXT NOT NULL, id TEXT NOT NULL, sender TEXT, \
         who TEXT, text TEXT, at INTEGER NOT NULL, from_me BOOLEAN NOT NULL DEFAULT 0, \
         asked BOOLEAN NOT NULL DEFAULT 0, answered BOOLEAN NOT NULL DEFAULT 0, \
         PRIMARY KEY (chat, id))",
        "CREATE TABLE wa_sent (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, \
         chat TEXT NOT NULL, name TEXT, at INTEGER NOT NULL, text TEXT NOT NULL, \
         msg TEXT, reply_to TEXT, room INTEGER)",
    ];

    const LEGACY_CORE_SEEDS: &[&str] = &[
        "INSERT INTO slack VALUES ('s1', 'Acme', 'Ann', 'hi', 1000, 1, 'Owner', 'C1')",
        "INSERT INTO mail VALUES ('home:m1', 'home', 'email:home:ann@example.com', 'Ann', \
         'Ann <ann@example.com>', 0, 'Hi', 'Body', 1000, 1001, 1, 't1')",
        "INSERT INTO voice_notes VALUES ('wa:v1', 'wa', 'ref1', 'a.m4a', 12.5, 'done', \
         'hello', NULL, 0, NULL, 'wa:1', 'Ann', 'Ann', 1000, 'm1', '[voice] hello', \
         1000, 1005)",
        "INSERT INTO wa_chats VALUES ('group1@example.com', 'group', 'Club', 'allowed', NULL, 5, 1, \
         'books', 'owner', 1000, 1002)",
        "INSERT INTO wa_msgs VALUES ('group1@example.com', 'w1', 'user2@example.com', 'Ann', 'hey', \
         1000, 0, 1, 1)",
        "INSERT INTO wa_sent VALUES (42, 'group1@example.com', 'Club', 1005, 'reply', 'out1', 'w1', 1)",
    ];

    #[tokio::test]
    async fn migration_0002_supports_lossless_copy_from_legacy_core_tables() {
        let mut opts = ConnectOptions::new("sqlite::memory:");
        opts.max_connections(1);
        let conn = Database::connect(opts).await.unwrap();
        let backend = conn.get_database_backend();

        for sql in LEGACY_CORE_DDL.iter().chain(LEGACY_CORE_SEEDS.iter()) {
            conn.execute_raw(Statement::from_string(backend, (*sql).to_owned()))
                .await
                .unwrap();
        }
        for raw in MIGRATION_0002.split(';') {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            validate_messaging_sql(trimmed).unwrap();
            conn.execute_raw(Statement::from_string(backend, trimmed.to_owned()))
                .await
                .unwrap();
        }

        for (legacy, plugin_tbl) in [
            ("slack", "plugin_messaging_slack"),
            ("mail", "plugin_messaging_mail"),
            ("voice_notes", "plugin_messaging_voice_notes"),
            ("wa_chats", "plugin_messaging_wa_chats"),
            ("wa_msgs", "plugin_messaging_wa_msgs"),
            ("wa_sent", "plugin_messaging_wa_sent"),
        ] {
            let copy = format!("INSERT OR IGNORE INTO {plugin_tbl} SELECT * FROM {legacy}");
            let res = conn
                .execute_raw(Statement::from_string(backend, copy))
                .await
                .unwrap();
            assert_eq!(
                res.rows_affected(),
                1,
                "failed lossless copy for {plugin_tbl}"
            );
        }

        let handle = PluginStoreHandle::new(Arc::new(SqliteMessagingStorage {
            conn,
            settings: Mutex::new(BTreeMap::new()),
        }));
        assert_eq!(
            PluginSlackStorage::new(handle.clone())
                .get("s1")
                .await
                .unwrap()
                .unwrap()
                .body,
            "hi"
        );
        assert!(
            PluginMailStorage::new(handle.clone())
                .has("home:m1")
                .await
                .unwrap()
        );
        assert_eq!(
            PluginVoiceNoteStorage::new(handle.clone())
                .get("wa:v1")
                .await
                .unwrap()
                .unwrap()
                .text
                .as_deref(),
            Some("hello")
        );
        let wa = PluginWhatsAppStorage::new(handle);
        assert_eq!(
            wa.chat("group1@example.com")
                .await
                .unwrap()
                .unwrap()
                .by
                .as_deref(),
            Some("owner")
        );
        assert!(wa.is_answered("group1@example.com", "w1").await.unwrap());
        assert_eq!(wa.recent_sent(1).await.unwrap()[0].id, 42);
    }

    #[test]
    fn sql_validator_rejects_forbidden_constructs_and_unprefixed_tables() {
        assert!(validate_messaging_sql("INSERT INTO slack VALUES ('a')").is_err());
        assert!(
            validate_messaging_sql(
                "INSERT INTO plugin_messaging_slack VALUES ('a') ON CONFLICT DO NOTHING"
            )
            .is_err()
        );
        assert!(validate_messaging_sql("PRAGMA table_info(plugin_messaging_slack)").is_err());
        assert!(
            validate_messaging_sql(
                "CREATE TABLE plugin_messaging_x (a TEXT REFERENCES plugin_messaging_slack(id))"
            )
            .is_err()
        );
        assert!(validate_messaging_sql("SELECT * FROM plugin_messaging_slack").is_ok());
        assert_eq!(json!(1), Value::from(1));
    }
}
