//! Isolated SQLite persistence for the off-the-record Dark Room (`dark.db`).
//!
//! Keeps its own single-connection database file beside the server's main database so backups
//! never copy it and no other store opens it. Uses `journal_mode=Delete`, `secure_delete=on`,
//! and runs `VACUUM` on [`DarkLineStore::clear`] so a cleared chat leaves nothing behind in a
//! side file or in freed pages.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use futures_util::future::BoxFuture;
use jiff::Timestamp;
use opensecond_core::dark::DarkRole;
use sea_orm::sqlx::sqlite::{
    SqliteConnectOptions, SqliteJournalMode, SqlitePool, SqlitePoolOptions,
};
use sea_orm::sqlx::{self, Row as _};

use crate::host::{DarkLineRecord, DarkLineStore, DarkStoreError, DarkStoreOpener};

/// The off-the-record room's isolated SQLite file name inside the server's data folder.
pub const DARK_FILE: &str = "dark.db";

const BUSY_TIMEOUT: Duration = Duration::from_secs(5);

const CREATE_DARK_MESSAGES_SQL: &str = "CREATE TABLE IF NOT EXISTS dark_messages (\
    id INTEGER PRIMARY KEY AUTOINCREMENT, \
    role TEXT NOT NULL, \
    text TEXT NOT NULL, \
    at INTEGER NOT NULL\
)";

/// Opened handle to the off-the-record room's isolated SQLite database (`dark.db`).
#[derive(Clone, Debug)]
pub struct SqliteDarkStore {
    pool: SqlitePool,
    path: PathBuf,
}

impl SqliteDarkStore {
    /// Opens (creating if needed) the isolated Dark Room database at `path` with
    /// `journal_mode=Delete`, `secure_delete=on`, and a 5-second busy timeout.
    ///
    /// # Errors
    ///
    /// Returns [`DarkStoreError`] if the file cannot be opened or the `dark_messages` table
    /// cannot be initialized.
    pub async fn open(path: &Path) -> Result<Self, DarkStoreError> {
        if let Some(parent) = path.parent()
            && !parent.as_os_str().is_empty()
        {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|err| DarkStoreError(format!("create dark store directory: {err}")))?;
        }
        let options = SqliteConnectOptions::new()
            .filename(path)
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Delete)
            .pragma("secure_delete", "on")
            .busy_timeout(BUSY_TIMEOUT);
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .map_err(|err| DarkStoreError(format!("open dark store: {err}")))?;
        sqlx::query(CREATE_DARK_MESSAGES_SQL)
            .execute(&pool)
            .await
            .map_err(|err| DarkStoreError(format!("initialize dark_messages table: {err}")))?;
        Ok(Self {
            pool,
            path: path.to_path_buf(),
        })
    }

    /// Returns the filesystem path of this isolated Dark Room database.
    #[must_use]
    pub fn path(&self) -> &Path {
        &self.path
    }
}

impl DarkLineStore for SqliteDarkStore {
    fn lines(&self) -> BoxFuture<'_, Result<Vec<DarkLineRecord>, DarkStoreError>> {
        Box::pin(async move {
            let rows = sqlx::query("SELECT id, role, text, at FROM dark_messages ORDER BY id ASC")
                .fetch_all(&self.pool)
                .await
                .map_err(|err| DarkStoreError(err.to_string()))?;
            rows.into_iter()
                .map(|row| {
                    let id: i64 = row
                        .try_get("id")
                        .map_err(|err| DarkStoreError(err.to_string()))?;
                    let role: String = row
                        .try_get("role")
                        .map_err(|err| DarkStoreError(err.to_string()))?;
                    let text: String = row
                        .try_get("text")
                        .map_err(|err| DarkStoreError(err.to_string()))?;
                    let at_ms: i64 = row
                        .try_get("at")
                        .map_err(|err| DarkStoreError(err.to_string()))?;
                    let at = Timestamp::from_millisecond(at_ms).map_err(|_| {
                        DarkStoreError(format!("stored instant out of range: {at_ms} ms"))
                    })?;
                    Ok(DarkLineRecord {
                        id,
                        role: DarkRole::parse(&role),
                        text,
                        at,
                    })
                })
                .collect()
        })
    }

    fn add<'a>(
        &'a self,
        role: DarkRole,
        text: &'a str,
        now: Timestamp,
    ) -> BoxFuture<'a, Result<DarkLineRecord, DarkStoreError>> {
        Box::pin(async move {
            let res = sqlx::query("INSERT INTO dark_messages (role, text, at) VALUES (?, ?, ?)")
                .bind(role.as_str())
                .bind(text)
                .bind(now.as_millisecond())
                .execute(&self.pool)
                .await
                .map_err(|err| DarkStoreError(err.to_string()))?;
            Ok(DarkLineRecord {
                id: res.last_insert_rowid(),
                role,
                text: text.to_owned(),
                at: now,
            })
        })
    }

    fn clear(&self) -> BoxFuture<'_, Result<(), DarkStoreError>> {
        Box::pin(async move {
            sqlx::query("DELETE FROM dark_messages")
                .execute(&self.pool)
                .await
                .map_err(|err| DarkStoreError(err.to_string()))?;
            sqlx::query("VACUUM")
                .execute(&self.pool)
                .await
                .map_err(|err| DarkStoreError(err.to_string()))?;
            Ok(())
        })
    }
}

/// Lazily opens [`SqliteDarkStore`] at a configured path (`<folder>/dark.db`) only when the
/// Dark Room is actually accessed.
#[derive(Clone, Debug)]
pub struct SqliteDarkStoreOpener {
    path: PathBuf,
}

impl SqliteDarkStoreOpener {
    /// Creates an opener targeting the explicit database file `path`.
    #[must_use]
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// Creates an opener targeting [`DARK_FILE`] (`dark.db`) inside `folder`.
    #[must_use]
    pub fn in_folder(folder: &Path) -> Self {
        Self {
            path: folder.join(DARK_FILE),
        }
    }

    /// Returns the target database file path.
    #[must_use]
    pub fn path(&self) -> &Path {
        &self.path
    }
}

impl DarkStoreOpener for SqliteDarkStoreOpener {
    fn open(&self) -> BoxFuture<'_, Result<Arc<dyn DarkLineStore>, DarkStoreError>> {
        let path = self.path.clone();
        Box::pin(async move {
            let store = SqliteDarkStore::open(&path).await?;
            Ok(Arc::new(store) as Arc<dyn DarkLineStore>)
        })
    }

    fn is_initialized(&self) -> bool {
        self.path.is_file()
    }

    fn file_name(&self) -> &'static str {
        DARK_FILE
    }
}

#[cfg(test)]
mod tests {
    use jiff::SignedDuration;

    use super::*;

    #[tokio::test]
    async fn sqlite_dark_store_opener_creates_adds_lists_and_clears_with_vacuum() {
        let dir = tempfile::tempdir().unwrap();
        let opener = SqliteDarkStoreOpener::in_folder(dir.path());
        assert_eq!(opener.file_name(), DARK_FILE);
        assert_eq!(opener.path(), dir.path().join("dark.db"));
        assert!(!opener.is_initialized());

        let store = opener.open().await.unwrap();
        assert!(opener.is_initialized());
        assert!(dir.path().join(DARK_FILE).is_file());
        assert_eq!(store.lines().await.unwrap(), Vec::<DarkLineRecord>::new());

        let t0: Timestamp = "2026-10-21T10:00:00Z".parse().unwrap();
        let t1 = t0 + SignedDuration::from_secs(5);
        let sample_phrase = "Please keep this off-the-record conversation ephemeral.";

        let user_line = store.add(DarkRole::User, sample_phrase, t0).await.unwrap();
        let assistant_line = store
            .add(
                DarkRole::Assistant,
                "Understood, staying off the record.",
                t1,
            )
            .await
            .unwrap();
        assert_eq!(user_line.role, DarkRole::User);
        assert_eq!(user_line.text, sample_phrase);
        assert_eq!(user_line.at, t0);
        assert!(assistant_line.id > user_line.id);

        let listed = store.lines().await.unwrap();
        assert_eq!(listed, vec![user_line, assistant_line]);

        // Verify SQLite privacy pragmas on a fresh direct handle.
        let direct = SqliteDarkStore::open(opener.path()).await.unwrap();
        let journal_mode: String = sqlx::query_scalar("PRAGMA journal_mode")
            .fetch_one(&direct.pool)
            .await
            .unwrap();
        assert_eq!(journal_mode.to_ascii_lowercase(), "delete");
        let secure_delete: i64 = sqlx::query_scalar("PRAGMA secure_delete")
            .fetch_one(&direct.pool)
            .await
            .unwrap();
        assert_eq!(secure_delete, 1);
        assert_eq!(direct.lines().await.unwrap().len(), 2);

        // Clear deletes rows and runs VACUUM so freed pages retain no secret bytes.
        store.clear().await.unwrap();
        assert_eq!(store.lines().await.unwrap(), Vec::<DarkLineRecord>::new());
        assert_eq!(direct.lines().await.unwrap(), Vec::<DarkLineRecord>::new());

        let raw_bytes = tokio::fs::read(opener.path()).await.unwrap();
        assert!(
            !raw_bytes
                .windows(sample_phrase.len())
                .any(|window| window == sample_phrase.as_bytes()),
            "cleared and vacuumed dark.db must not retain deleted message bytes"
        );
    }
}
