CREATE TABLE IF NOT EXISTS plugin_notes_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL UNIQUE,
    who TEXT NOT NULL,
    day TEXT NOT NULL,
    at INTEGER NOT NULL,
    text TEXT NOT NULL,
    created INTEGER NOT NULL,
    updated INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_notes_entries_day_at_idx
    ON plugin_notes_entries (day, at);

CREATE INDEX IF NOT EXISTS plugin_notes_entries_updated_idx
    ON plugin_notes_entries (updated DESC);

CREATE TABLE IF NOT EXISTS plugin_notes_kv (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);
