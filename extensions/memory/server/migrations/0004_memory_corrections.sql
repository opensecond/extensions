CREATE TABLE IF NOT EXISTS plugin_memory_corrections (
    id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    at INTEGER NOT NULL,
    said TEXT NOT NULL,
    wrong TEXT NOT NULL,
    lesson TEXT,
    source TEXT NOT NULL,
    trial TEXT,
    trial_by TEXT,
    trial_at INTEGER,
    rule INTEGER,
    lesson_to_owner TEXT,
    triaged TEXT
);

CREATE INDEX IF NOT EXISTS plugin_memory_corrections_at_idx
    ON plugin_memory_corrections (at);
