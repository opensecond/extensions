CREATE TABLE IF NOT EXISTS plugin_hands_chrome_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    label TEXT,
    token TEXT NOT NULL,
    email TEXT,
    machine TEXT,
    os TEXT,
    version TEXT,
    agent TEXT,
    ext TEXT,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER,
    revoked_at INTEGER
);

CREATE INDEX IF NOT EXISTS plugin_hands_chrome_devices_token_idx
    ON plugin_hands_chrome_devices (token);

CREATE INDEX IF NOT EXISTS plugin_hands_chrome_devices_revoked_idx
    ON plugin_hands_chrome_devices (revoked_at);
