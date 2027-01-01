//! Domain-neutral persistence, recall bridge, and plugin-isolated telemetry for Notes & Diary.

use std::collections::BTreeMap;
use std::fmt;
use std::sync::{Mutex, PoisonError};

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::memory::notes::{Note, NoteAuthor, assistant_uid};
use opensecond_core::memory::recall::Found;
use opensecond_core::memory::wire;
use opensecond_plugin_sdk::{PluginError, PluginStoreHandle, SqlParam, SqlRow};
use serde_json::Value;

use crate::service::NOTES_SEEN_KEY;

/// Maximum telemetry entries retained in `plugin_notes_activity`.
const MAX_ACTIVITY_KEPT: usize = 200;

/// Error returned by a [`NoteStorage`] or [`NoteRecallBridge`] backend.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{0}")]
pub struct NoteStorageError(pub String);

/// Owned payload representing an owner quick note to insert or update.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OwnerNoteSave {
    /// Client-assigned stable note ID.
    pub uid: String,
    /// Trimmed note text.
    pub text: String,
    /// Timestamp when the note was written.
    pub at: Timestamp,
    /// Local calendar day (`YYYY-MM-DD`).
    pub day: String,
}

/// Domain-neutral persistence port injected by the microkernel host.
pub trait NoteStorage: fmt::Debug + Send + Sync {
    /// Returns notes within `from..=to` (inclusive; `None` means unbounded), newest first.
    fn list(
        &self,
        from: Option<&str>,
        to: Option<&str>,
    ) -> BoxFuture<'_, Result<Vec<Note>, NoteStorageError>>;

    /// Deletes the owner note identified by `uid` (no-op if absent).
    fn delete_owners(&self, uid: &str) -> BoxFuture<'_, Result<(), NoteStorageError>>;

    /// Inserts or updates an owner note, preserving its original `at` timestamp on edits.
    fn save_owners(
        &self,
        note: OwnerNoteSave,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<Note, NoteStorageError>>;

    /// Replaces the assistant's diary entry for `day`.
    fn write_assistants(
        &self,
        day: String,
        text: String,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<Note, NoteStorageError>>;

    /// Returns owner notes created or updated strictly after `seen` (all when `None`).
    fn owners_changed_after(
        &self,
        seen: Option<Timestamp>,
    ) -> BoxFuture<'_, Result<Vec<Note>, NoteStorageError>>;

    /// Reads the `notesSeen` watermark string.
    fn get_notes_seen(&self) -> BoxFuture<'_, Result<Option<String>, NoteStorageError>>;

    /// Persists the `notesSeen` watermark string.
    fn set_notes_seen(&self, iso: String) -> BoxFuture<'_, Result<(), NoteStorageError>>;

    /// Returns a single note by `uid`, if present.
    fn get(&self, uid: &str) -> BoxFuture<'_, Result<Option<Note>, NoteStorageError>> {
        let uid = uid.to_owned();
        Box::pin(async move {
            Ok(self
                .list(None, None)
                .await?
                .into_iter()
                .find(|note| note.uid == uid))
        })
    }

    /// Returns a compact watermark (`"<count> @ <max_updated_ms>"`) that changes whenever a note
    /// is written or deleted.
    fn stamp(&self) -> BoxFuture<'_, Result<String, NoteStorageError>> {
        Box::pin(async move {
            let rows = self.list(None, None).await?;
            let count = rows.len();
            let last = rows
                .iter()
                .map(|note| note.updated.as_millisecond())
                .max()
                .unwrap_or(0);
            Ok(format!("{count} @ {last}"))
        })
    }
}

/// Narrow bridge delegating `note_search` queries to the kernel's recall index.
pub trait NoteRecallBridge: fmt::Debug + Send + Sync {
    /// Searches indexed quick notes for `query`, returning up to `limit` hits.
    fn search_notes<'a>(
        &'a self,
        query: &'a str,
        limit: usize,
    ) -> BoxFuture<'a, Result<Found, NoteStorageError>>;
}

/// Default recall bridge returning zero hits until bound by the kernel host.
#[derive(Clone, Copy, Debug, Default)]
pub struct NoNoteRecall;

impl NoteRecallBridge for NoNoteRecall {
    fn search_notes<'a>(
        &'a self,
        _query: &'a str,
        _limit: usize,
    ) -> BoxFuture<'a, Result<Found, NoteStorageError>> {
        Box::pin(async {
            Ok(Found {
                hits: Vec::new(),
                meaning: false,
                indexed: 0,
                embedded: 0,
            })
        })
    }
}

/// In-memory [`NoteStorage`] implementation for standalone unit tests.
#[derive(Debug, Default)]
pub struct MemoryNoteStorage {
    state: Mutex<MemoryState>,
}

#[derive(Debug, Default)]
struct MemoryState {
    notes: BTreeMap<String, Note>,
    notes_seen: Option<String>,
}

impl MemoryNoteStorage {
    /// Creates an empty in-memory note store.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }
}

impl NoteStorage for MemoryNoteStorage {
    fn list(
        &self,
        from: Option<&str>,
        to: Option<&str>,
    ) -> BoxFuture<'_, Result<Vec<Note>, NoteStorageError>> {
        let from = from.map(ToOwned::to_owned);
        let to = to.map(ToOwned::to_owned);
        Box::pin(async move {
            let guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            let mut out: Vec<Note> = guard
                .notes
                .values()
                .filter(|note| {
                    from.as_deref()
                        .is_none_or(|start| note.day.as_str() >= start)
                        && to.as_deref().is_none_or(|end| note.day.as_str() <= end)
                })
                .cloned()
                .collect();
            out.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| b.uid.cmp(&a.uid)));
            Ok(out)
        })
    }

    fn delete_owners(&self, uid: &str) -> BoxFuture<'_, Result<(), NoteStorageError>> {
        let uid = uid.to_owned();
        Box::pin(async move {
            let mut guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            if guard
                .notes
                .get(&uid)
                .is_some_and(|n| n.who == NoteAuthor::Owner)
            {
                guard.notes.remove(&uid);
            }
            Ok(())
        })
    }

    fn save_owners(
        &self,
        note: OwnerNoteSave,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<Note, NoteStorageError>> {
        Box::pin(async move {
            let mut guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            let saved = if let Some(existing) = guard.notes.get(&note.uid) {
                Note {
                    uid: existing.uid.clone(),
                    who: NoteAuthor::Owner,
                    day: existing.day.clone(),
                    at: existing.at,
                    text: note.text,
                    created: existing.created,
                    updated: now,
                }
            } else {
                Note {
                    uid: note.uid.clone(),
                    who: NoteAuthor::Owner,
                    day: note.day,
                    at: note.at,
                    text: note.text,
                    created: now,
                    updated: now,
                }
            };
            guard.notes.insert(note.uid, saved.clone());
            Ok(saved)
        })
    }

    fn write_assistants(
        &self,
        day: String,
        text: String,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<Note, NoteStorageError>> {
        Box::pin(async move {
            let mut guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            let uid = assistant_uid(&day);
            let created = guard
                .notes
                .get(&uid)
                .map_or(now, |existing| existing.created);
            let saved = Note {
                uid: uid.clone(),
                who: NoteAuthor::Assistant,
                day,
                at: now,
                text,
                created,
                updated: now,
            };
            guard.notes.insert(uid, saved.clone());
            Ok(saved)
        })
    }

    fn owners_changed_after(
        &self,
        seen: Option<Timestamp>,
    ) -> BoxFuture<'_, Result<Vec<Note>, NoteStorageError>> {
        Box::pin(async move {
            let guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            let mut out: Vec<Note> = guard
                .notes
                .values()
                .filter(|note| {
                    note.who == NoteAuthor::Owner && seen.is_none_or(|ts| note.updated > ts)
                })
                .cloned()
                .collect();
            out.sort_by(|a, b| a.updated.cmp(&b.updated).then_with(|| a.uid.cmp(&b.uid)));
            Ok(out)
        })
    }

    fn get_notes_seen(&self) -> BoxFuture<'_, Result<Option<String>, NoteStorageError>> {
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .notes_seen
                .clone())
        })
    }

    fn set_notes_seen(&self, iso: String) -> BoxFuture<'_, Result<(), NoteStorageError>> {
        Box::pin(async move {
            self.state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .notes_seen = Some(iso);
            Ok(())
        })
    }

    fn get(&self, uid: &str) -> BoxFuture<'_, Result<Option<Note>, NoteStorageError>> {
        let uid = uid.to_owned();
        Box::pin(async move {
            Ok(self
                .state
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .notes
                .get(&uid)
                .cloned())
        })
    }

    fn stamp(&self) -> BoxFuture<'_, Result<String, NoteStorageError>> {
        Box::pin(async move {
            let guard = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            let count = guard.notes.len();
            let last = guard
                .notes
                .values()
                .map(|note| note.updated.as_millisecond())
                .max()
                .unwrap_or(0);
            Ok(format!("{count} @ {last}"))
        })
    }
}

/// Plugin-isolated SQLite [`NoteStorage`] backed by `plugin_notes_entries` and `plugin_notes_kv`.
#[derive(Clone, Debug)]
pub struct PluginNoteStorage {
    store: PluginStoreHandle,
}

impl PluginNoteStorage {
    /// Creates a plugin-scoped note store over `store`.
    #[must_use]
    pub fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    /// Reads the note identified by `uid`, if present.
    ///
    /// # Errors
    ///
    /// [`NoteStorageError`] when querying or decoding fails.
    pub async fn get(&self, uid: &str) -> Result<Option<Note>, NoteStorageError> {
        let rows = self
            .store
            .query(
                "SELECT uid, who, day, at, text, created, updated \
                 FROM plugin_notes_entries \
                 WHERE uid = ? LIMIT 1",
                vec![SqlParam::Text(uid.to_owned())],
            )
            .await
            .map_err(|err| NoteStorageError(err.to_string()))?;
        rows.first().map(decode_note_row).transpose()
    }

    /// Returns `"<count> @ <max_updated_ms>"` reflecting the current state of
    /// `plugin_notes_entries`.
    ///
    /// # Errors
    ///
    /// [`NoteStorageError`] when querying fails.
    pub async fn stamp(&self) -> Result<String, NoteStorageError> {
        let rows = self
            .store
            .query(
                "SELECT COUNT(*) AS cnt, COALESCE(MAX(updated), 0) AS last_updated \
                 FROM plugin_notes_entries",
                Vec::new(),
            )
            .await
            .map_err(|err| NoteStorageError(err.to_string()))?;
        let count = rows
            .first()
            .and_then(|r| r.get("cnt"))
            .and_then(Value::as_i64)
            .unwrap_or(0)
            .max(0);
        let last = rows
            .first()
            .and_then(|r| r.get("last_updated"))
            .and_then(Value::as_i64)
            .unwrap_or(0);
        Ok(format!("{count} @ {last}"))
    }
}

impl NoteStorage for PluginNoteStorage {
    fn list(
        &self,
        from: Option<&str>,
        to: Option<&str>,
    ) -> BoxFuture<'_, Result<Vec<Note>, NoteStorageError>> {
        let from = from.map(ToOwned::to_owned);
        let to = to.map(ToOwned::to_owned);
        Box::pin(async move {
            let mut sql = String::from(
                "SELECT uid, who, day, at, text, created, updated FROM plugin_notes_entries",
            );
            let mut params = Vec::new();
            let mut clauses = Vec::new();
            if let Some(start) = from {
                clauses.push("day >= ?");
                params.push(SqlParam::Text(start));
            }
            if let Some(end) = to {
                clauses.push("day <= ?");
                params.push(SqlParam::Text(end));
            }
            if !clauses.is_empty() {
                sql.push_str(" WHERE ");
                sql.push_str(&clauses.join(" AND "));
            }
            sql.push_str(" ORDER BY at DESC, id DESC");
            let rows = self
                .store
                .query(&sql, params)
                .await
                .map_err(|err| NoteStorageError(err.to_string()))?;
            rows.iter().map(decode_note_row).collect()
        })
    }

    fn delete_owners(&self, uid: &str) -> BoxFuture<'_, Result<(), NoteStorageError>> {
        let uid = uid.to_owned();
        Box::pin(async move {
            let _ = self
                .store
                .execute(
                    "DELETE FROM plugin_notes_entries WHERE uid = ? AND who = ?",
                    vec![SqlParam::Text(uid), SqlParam::Text(wire::OWNER.to_owned())],
                )
                .await
                .map_err(|err| NoteStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn save_owners(
        &self,
        note: OwnerNoteSave,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<Note, NoteStorageError>> {
        Box::pin(async move {
            let now_ms = millis(now);
            let found = self.get(&note.uid).await?;
            match found {
                None => {
                    let at_ms = millis(note.at);
                    let _ = self
                        .store
                        .execute(
                            "INSERT INTO plugin_notes_entries \
                             (uid, who, day, at, text, created, updated) \
                             VALUES (?, ?, ?, ?, ?, ?, ?)",
                            vec![
                                SqlParam::Text(note.uid.clone()),
                                SqlParam::Text(wire::OWNER.to_owned()),
                                SqlParam::Text(note.day.clone()),
                                SqlParam::Integer(at_ms),
                                SqlParam::Text(note.text.clone()),
                                SqlParam::Integer(now_ms),
                                SqlParam::Integer(now_ms),
                            ],
                        )
                        .await
                        .map_err(|err| NoteStorageError(err.to_string()))?;
                    Ok(Note {
                        uid: note.uid,
                        who: NoteAuthor::Owner,
                        day: note.day,
                        at: instant(at_ms)?,
                        text: note.text,
                        created: instant(now_ms)?,
                        updated: instant(now_ms)?,
                    })
                }
                Some(existing)
                    if existing.who == NoteAuthor::Owner && existing.text != note.text =>
                {
                    let _ = self
                        .store
                        .execute(
                            "UPDATE plugin_notes_entries \
                             SET text = ?, updated = ? \
                             WHERE uid = ? AND who = ?",
                            vec![
                                SqlParam::Text(note.text.clone()),
                                SqlParam::Integer(now_ms),
                                SqlParam::Text(existing.uid.clone()),
                                SqlParam::Text(wire::OWNER.to_owned()),
                            ],
                        )
                        .await
                        .map_err(|err| NoteStorageError(err.to_string()))?;
                    Ok(Note {
                        text: note.text,
                        updated: instant(now_ms)?,
                        ..existing
                    })
                }
                Some(existing) => Ok(existing),
            }
        })
    }

    fn write_assistants(
        &self,
        day: String,
        text: String,
        now: Timestamp,
    ) -> BoxFuture<'_, Result<Note, NoteStorageError>> {
        Box::pin(async move {
            let uid = assistant_uid(&day);
            let now_ms = millis(now);
            let found = self.get(&uid).await?;
            if let Some(existing) = found {
                let _ = self
                    .store
                    .execute(
                        "UPDATE plugin_notes_entries \
                         SET text = ?, updated = ? \
                         WHERE uid = ?",
                        vec![
                            SqlParam::Text(text.clone()),
                            SqlParam::Integer(now_ms),
                            SqlParam::Text(uid),
                        ],
                    )
                    .await
                    .map_err(|err| NoteStorageError(err.to_string()))?;
                Ok(Note {
                    text,
                    updated: instant(now_ms)?,
                    ..existing
                })
            } else {
                let _ = self
                    .store
                    .execute(
                        "INSERT INTO plugin_notes_entries \
                         (uid, who, day, at, text, created, updated) \
                         VALUES (?, ?, ?, ?, ?, ?, ?)",
                        vec![
                            SqlParam::Text(uid.clone()),
                            SqlParam::Text(wire::ASSISTANT.to_owned()),
                            SqlParam::Text(day.clone()),
                            SqlParam::Integer(now_ms),
                            SqlParam::Text(text.clone()),
                            SqlParam::Integer(now_ms),
                            SqlParam::Integer(now_ms),
                        ],
                    )
                    .await
                    .map_err(|err| NoteStorageError(err.to_string()))?;
                let ts = instant(now_ms)?;
                Ok(Note {
                    uid,
                    who: NoteAuthor::Assistant,
                    day,
                    at: ts,
                    text,
                    created: ts,
                    updated: ts,
                })
            }
        })
    }

    fn owners_changed_after(
        &self,
        seen: Option<Timestamp>,
    ) -> BoxFuture<'_, Result<Vec<Note>, NoteStorageError>> {
        Box::pin(async move {
            let mut sql = String::from(
                "SELECT uid, who, day, at, text, created, updated \
                 FROM plugin_notes_entries \
                 WHERE who = ?",
            );
            let mut params = vec![SqlParam::Text(wire::OWNER.to_owned())];
            if let Some(after) = seen {
                sql.push_str(" AND updated > ?");
                params.push(SqlParam::Integer(millis(after)));
            }
            sql.push_str(" ORDER BY at ASC, id ASC");
            let rows = self
                .store
                .query(&sql, params)
                .await
                .map_err(|err| NoteStorageError(err.to_string()))?;
            rows.iter().map(decode_note_row).collect()
        })
    }

    fn get_notes_seen(&self) -> BoxFuture<'_, Result<Option<String>, NoteStorageError>> {
        Box::pin(async move {
            let rows = self
                .store
                .query(
                    "SELECT value FROM plugin_notes_kv WHERE key = ? LIMIT 1",
                    vec![SqlParam::Text(NOTES_SEEN_KEY.to_owned())],
                )
                .await
                .map_err(|err| NoteStorageError(err.to_string()))?;
            Ok(rows
                .first()
                .and_then(|row| row.get("value"))
                .and_then(Value::as_str)
                .map(ToOwned::to_owned))
        })
    }

    fn set_notes_seen(&self, iso: String) -> BoxFuture<'_, Result<(), NoteStorageError>> {
        Box::pin(async move {
            let _ = self
                .store
                .execute(
                    "INSERT OR REPLACE INTO plugin_notes_kv (key, value) VALUES (?, ?)",
                    vec![
                        SqlParam::Text(NOTES_SEEN_KEY.to_owned()),
                        SqlParam::Text(iso),
                    ],
                )
                .await
                .map_err(|err| NoteStorageError(err.to_string()))?;
            Ok(())
        })
    }

    fn get(&self, uid: &str) -> BoxFuture<'_, Result<Option<Note>, NoteStorageError>> {
        let uid = uid.to_owned();
        Box::pin(async move { Self::get(self, &uid).await })
    }

    fn stamp(&self) -> BoxFuture<'_, Result<String, NoteStorageError>> {
        Box::pin(async move { Self::stamp(self).await })
    }
}

fn millis(ts: Timestamp) -> i64 {
    ts.as_millisecond()
}

fn instant(ms: i64) -> Result<Timestamp, NoteStorageError> {
    Timestamp::from_millisecond(ms)
        .map_err(|_| NoteStorageError(format!("timestamp millis out of range: {ms}")))
}

fn row_str(row: &SqlRow, col: &str) -> Result<String, NoteStorageError> {
    match row.get(col) {
        Some(Value::String(s)) => Ok(s.clone()),
        Some(other) => Err(NoteStorageError(format!(
            "expected text column '{col}', got {other}"
        ))),
        None => Err(NoteStorageError(format!(
            "missing column '{col}' in plugin_notes_entries row"
        ))),
    }
}

fn row_i64(row: &SqlRow, col: &str) -> Result<i64, NoteStorageError> {
    match row.get(col) {
        Some(val) => val
            .as_i64()
            .ok_or_else(|| NoteStorageError(format!("expected integer column '{col}', got {val}"))),
        None => Err(NoteStorageError(format!(
            "missing column '{col}' in plugin_notes_entries row"
        ))),
    }
}

fn decode_note_row(row: &SqlRow) -> Result<Note, NoteStorageError> {
    let who = if row_str(row, "who")? == wire::ASSISTANT {
        NoteAuthor::Assistant
    } else {
        NoteAuthor::Owner
    };
    let at = instant(row_i64(row, "at")?)?;
    let updated = instant(row_i64(row, "updated")?)?;
    let created = match row.get("created").and_then(Value::as_i64) {
        Some(ms) => instant(ms)?,
        None => at,
    };
    Ok(Note {
        uid: row_str(row, "uid")?,
        who,
        day: row_str(row, "day")?,
        at,
        text: row_str(row, "text")?,
        created,
        updated,
    })
}

/// Plugin-isolated SQLite telemetry store backed by `plugin_notes_activity`.
#[derive(Clone, Debug)]
pub(crate) struct NotesTelemetryStore {
    store: PluginStoreHandle,
}

impl NotesTelemetryStore {
    pub(crate) fn new(store: PluginStoreHandle) -> Self {
        Self { store }
    }

    pub(crate) async fn record(
        &self,
        entry_id: String,
        action: &str,
        day: Option<String>,
        created_at_secs: i64,
    ) -> Result<(), PluginError> {
        let day_param = day.map_or(SqlParam::Null, SqlParam::Text);
        self.store
            .execute(
                "INSERT OR REPLACE INTO plugin_notes_activity \
                 (entry_id, action, day, created_at_secs) \
                 VALUES (?, ?, ?, ?)",
                vec![
                    SqlParam::Text(entry_id),
                    SqlParam::Text(action.to_owned()),
                    day_param,
                    SqlParam::Integer(created_at_secs),
                ],
            )
            .await?;
        self.prune().await
    }

    async fn prune(&self) -> Result<(), PluginError> {
        let offset = i64::try_from(MAX_ACTIVITY_KEPT).unwrap_or(200);
        let stale = self
            .store
            .query(
                "SELECT entry_id FROM plugin_notes_activity \
                 ORDER BY created_at_secs DESC, entry_id DESC \
                 LIMIT 50 OFFSET ?",
                vec![SqlParam::Integer(offset)],
            )
            .await?;
        for row in stale {
            if let Some(id) = row.get("entry_id").and_then(Value::as_str) {
                let _ = self
                    .store
                    .execute(
                        "DELETE FROM plugin_notes_activity WHERE entry_id = ?",
                        vec![SqlParam::Text(id.to_owned())],
                    )
                    .await?;
            }
        }
        Ok(())
    }

    #[cfg(test)]
    pub(crate) async fn count(&self) -> Result<usize, PluginError> {
        let rows = self
            .store
            .query(
                "SELECT COUNT(*) AS cnt FROM plugin_notes_activity",
                Vec::new(),
            )
            .await?;
        let cnt = rows
            .first()
            .and_then(|r| r.get("cnt"))
            .and_then(Value::as_i64)
            .unwrap_or(0)
            .max(0);
        Ok(usize::try_from(cnt).unwrap_or(0))
    }
}
