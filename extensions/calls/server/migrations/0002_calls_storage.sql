CREATE TABLE IF NOT EXISTS plugin_calls_records (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    task INTEGER,
    room_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    tracks TEXT NOT NULL DEFAULT '[]',
    source TEXT,
    transcript TEXT,
    error TEXT,
    seconds REAL,
    at INTEGER NOT NULL,
    done_at INTEGER,
    audio_gone INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS plugin_calls_records_status_at_idx
    ON plugin_calls_records (status, at);

CREATE INDEX IF NOT EXISTS plugin_calls_records_at_idx
    ON plugin_calls_records (at DESC);

CREATE TABLE IF NOT EXISTS plugin_calls_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    call_id TEXT NOT NULL,
    track TEXT NOT NULL,
    t REAL NOT NULL,
    text TEXT NOT NULL,
    lang TEXT,
    sure INTEGER NOT NULL DEFAULT 0,
    at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_calls_lines_call_t_idx
    ON plugin_calls_lines (call_id, t, id);

CREATE INDEX IF NOT EXISTS plugin_calls_lines_at_idx
    ON plugin_calls_lines (at);

CREATE TABLE IF NOT EXISTS plugin_calls_hints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    call_id TEXT NOT NULL,
    t REAL,
    text TEXT NOT NULL,
    at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS plugin_calls_hints_call_idx
    ON plugin_calls_hints (call_id, id);
